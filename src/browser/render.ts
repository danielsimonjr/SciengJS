import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { basename, join } from "node:path";
import { DEFAULT_PROFILE_REMOVE_MS } from "../config.ts";
import { RenderError, withCleanupFailure } from "../errors.ts";
import { sleep, startTimer } from "../timer.ts";
import { CdpConnection, connectCdp } from "./cdp.ts";
import { checkElementReport, ELEMENT_FINDER } from "./element.ts";
import { forcedBrowserFlags } from "./flags.ts";
import { checkImageSize, DEFAULT_QUALITY, MAX_DEVICE_PIXELS, MAX_SIDE, type RasterFormat } from "./input.ts";
import { launchBrowser, parentRecordCheck, type BrowserProcess } from "./launcher.ts";
import { groupHasLiveProcess, isRecordedBrowser, waitForGroupsGone } from "./processes.ts";
import { forgetBrowser, hasProfileRoot, makeOwnJobFolder, makeProfile, recordBrowser, removeProfile } from "./profile.ts";
import { reapJob, type ReapDeps } from "./reap.ts";
import { startRefusingProxy, type RefusingProxy } from "./proxy.ts";

/**
 * The most refused URLs that one render keeps. A page can send requests without end, so the record keeps the first ones
 * and counts the rest. Each kept URL is cut to MAX_BLOCKED_URL_CHARS, so the record holds at most about 2 MB.
 */
export const MAX_BLOCKED_URLS = 1000;
/** The most characters of one kept refused URL. */
export const MAX_BLOCKED_URL_CHARS = 2048;

/** The address of the page that the client loads. The client answers it from memory, so it names no host. */
export const PAGE_URL = "http://sciengjs-page.invalid/";
/** The icon address of the page host. The client answers it locally, as the browser asks for it on its own. */
const FAVICON_URL = "http://sciengjs-page.invalid/favicon.ico";

/**
 * The share of the render time that the page work may use. The rest is the budget for stopping the browser
 * and removing the profile. The budget comes from the worker time limit, so the cleanup runs before the worker ends.
 */
const PAGE_SHARE = 0.8;
const POLL_MS = 100;
const PORT_FILE = "DevToolsActivePort";
/**
 * The Windows variable that sets an application compatibility layer. Edge starts itself again outside its own process
 * tree when the variable reaches it, and the first process exits with 0. The browser gets no copy of the variable.
 */
const COMPAT_LAYER_VARIABLE = "__COMPAT_LAYER";
/** Codes of a read that Windows holds while the browser writes the port file. Such a read is polled again. */
const HELD_READ_CODES = new Set(["EBUSY", "EPERM", "ENOENT"]);
const IS_WINDOWS = process.platform === "win32";

/** The output of the browser stage for a page. The svg format returns the SVG that the page reports. */
export type HtmlFormat = RasterFormat | "pdf" | "svg" | "dom";

/** A pinned file that the client fulfils for one exact URL, with its bytes read before the browser starts. */
export interface PinnedBytes {
  bytes: Uint8Array;
  mime: string;
}

interface HtmlPageBase {
  html: string;
  /** Path of the browser executable. */
  browser: string;
  /** The time limit of the render, in milliseconds. */
  timeoutMs: number;
  /**
   * The longest wait to remove the profile folder after the browser was killed, in milliseconds. The window starts when
   * the removal starts, and it does not shrink with the time that the page work used. A caller that gives no value gets
   * `DEFAULT_PROFILE_REMOVE_MS`. A value that is not a finite number of 0 or more rejects with E_CONFIG.
   */
  profileRemoveMs?: number;
  /** The Content-Security-Policy that the client sends as a response header of the page. A page the engine builds from its own SVG has one. */
  policy?: string;
  /** Called with the profile folder of this render once the folder exists. A test uses it to find leaks. */
  onProfile?: (profile: string) => void;
  /** The exact pinned URLs that the client fulfils from memory. Every other request is refused. */
  pinned?: ReadonlyMap<string, PinnedBytes>;
  /**
   * The page sets window.__sciengDone to {ok, svg} or {ok, message}. The capture waits for that value. A page
   * that reports ok false rejects with E_INPUT. A png or pdf then draws the diagram in the element sciengjs-diagram.
   */
  awaitDone?: boolean;
  /**
   * The page sets window.__sciengDone, as with awaitDone, but the capture is a plain screenshot of the viewport and
   * the report holds no svg. A viewer page of WebGL uses it. A page that reports ok false rejects with E_INTERNAL
   * when internal is true, else with E_INPUT.
   */
  awaitReady?: boolean;
  /**
   * The page is an engine page with one diagram in the element sciengjs-diagram. A pdf then gets the page size of
   * the diagram box. The fact comes from the caller as data: a user page that holds the same id keeps its pages.
   */
  fitToDiagram?: boolean;
  /**
   * The page is an engine page whose SVG the raster stage also draws. The raster stage counts 72 units for each inch,
   * and the browser counts 96. The capture multiplies a root size in an absolute unit by 0.75, so that the screenshot
   * has the pixel size of the png of the raster stage.
   */
  rasterUnits?: boolean;
}

/** One screenshot: its format, its size in CSS pixels and its device scale. */
export interface ScreenshotRequest {
  format: RasterFormat;
  width: number;
  height: number;
  scale: number;
  selector?: string;
  /** Capture the entire scrollable page instead of the viewport when no element or diagram is selected. */
  fullPage?: boolean;
  /** The quality of a webp or a jpeg, a whole number from 1 to 100. An absent value gives DEFAULT_QUALITY. A png has none. */
  quality?: number;
  /** The memory limit of the render, in megabytes. A full page, webp or jpeg whose RGBA pixels need more rejects with E_LIMIT. */
  maxMemoryMb?: number;
}

/**
 * One page to draw. A screenshot (png, webp or jpeg) has a size and a device scale. A screenshot with no awaitDone can
 * also have a selector. The image then shows the box of the first element that the selector matches, and not the page.
 * A screenshot with awaitDone or fitToDiagram shows the box of the diagram, and its width and height are not read.
 * A pdf has neither. An svg needs awaitDone.
 */
export type HtmlPageRequest =
  | (HtmlPageBase & ScreenshotRequest)
  | (HtmlPageBase & { format: "pdf" })
  | (HtmlPageBase & { format: "svg"; awaitDone: true })
  | (HtmlPageBase & { format: "dom" });

/** The bytes that the browser drew, and the requests that it asked for and the client refused. */
export interface HtmlPageResult {
  bytes: Uint8Array;
  /** The first MAX_BLOCKED_URLS URLs that the page asked for and the client refused, in order. */
  blocked: string[];
  /** The number of requests that the client refused, also those beyond MAX_BLOCKED_URLS. */
  blockedCount: number;
  /** The warnings of the capture itself. Only a png of one element gives them. */
  warnings?: string[];
}

/** The report of a page that sets window.__sciengDone. */
type DoneReport = { ok: true; svg: string } | { ok: false; internal?: boolean; message: string };

/** The box of the diagram in CSS pixels. The png clip and the pdf page size come from it. */
interface DiagramBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** What the client learns about the browser process while it runs. */
interface LaunchState {
  browser: string;
  error?: Error;
  exited: boolean;
  code: number | null;
  signal: NodeJS.Signals | null;
}

/** Tracks a browser for the render and the start soak. */
export function watchChild(child: BrowserProcess, browser: string): LaunchState {
  const state: LaunchState = { browser, exited: hasExited(child), code: child.exitCode, signal: child.signalCode };
  child.once("error", (err) => {
    state.error = err;
  });
  child.once("exit", (code, signal) => {
    state.exited = true;
    state.code = code;
    state.signal = signal;
  });
  return state;
}

/** What the wait for the port file saw. The E_TIMEOUT message of the wait reports it. */
export interface PortWait {
  /** Milliseconds from the start of the render to the launch of the browser. */
  launchMs: number;
  /** Milliseconds from the launch to the deadline. */
  waitedMs: number;
  /** True when the port file existed at one look. */
  fileSeen: boolean;
  /** The code of the last read of the port file that failed, if any. */
  readError?: string;
  /** True when the browser process still ran at the deadline. */
  running: boolean;
  /** The entries of the profile folder at the deadline. */
  entries: readonly string[];
}

/** The E_TIMEOUT message of the wait for the port file. It names each fact that tells a slow start from a hung one. */
export function portTimeoutMessage(wait: PortWait): string {
  const file = wait.fileSeen ? `the port file existed${wait.readError === undefined ? "" : ` (last read error ${wait.readError})`}` : "the port file never existed";
  const entries = wait.entries.length === 0 ? "none" : wait.entries.slice(0, 20).join(", ");
  return (
    `the browser did not publish its DevTools port in time: the launch came ${(wait.launchMs / 1000).toFixed(1)} s after the render start, ` +
    `the wait took ${(wait.waitedMs / 1000).toFixed(1)} s, ${file}, the browser ${wait.running ? "is still running" : "has exited"}, and the profile holds: ${entries}`
  );
}

function profileEntries(profile: string): string[] {
  try {
    return readdirSync(profile);
  } catch (err) {
    return [`(cannot read: ${(err as NodeJS.ErrnoException).code ?? "error"})`];
  }
}

/** Waits for the DevTools port file. Returns the WebSocket address of the browser. `launchMs` is the launch delay for the message. */
export async function waitForBrowser(
  profile: string,
  state: LaunchState,
  deadline: number,
  launchMs: number,
  pollMs = POLL_MS,
  clock = { now: Date.now, sleep },
): Promise<string> {
  const file = join(profile, PORT_FILE);
  const started = clock.now();
  let fileSeen = false;
  let readError: string | undefined;
  for (;;) {
    if (state.error !== undefined) {
      throw new RenderError("E_STAGE_MISSING", `cannot start the browser at ${state.browser}: ${state.error.message}`);
    }
    if (state.exited) {
      throw new RenderError(
        "E_STAGE_MISSING",
        `the browser exited with ${state.code ?? state.signal} before it published its DevTools port`,
      );
    }
    let address: string | undefined;
    if (existsSync(file)) {
      fileSeen = true;
      try {
        const lines = readFileSync(file, "utf8").split(/\r?\n/);
        const port = Number(lines[0]);
        if (Number.isInteger(port) && port > 0 && (lines[1] ?? "") !== "") {
          address = `ws://127.0.0.1:${port}${lines[1]}`;
        }
      } catch (err) {
        readError = (err as NodeJS.ErrnoException).code ?? "";
        if (!HELD_READ_CODES.has(readError)) throw err;
      }
    }
    // A late wake or a slow read can consume the rest of the page budget, even with a valid file.
    const now = clock.now();
    const left = deadline - now;
    if (left <= 0) {
      if (address !== undefined) {
        throw new RenderError("E_TIMEOUT",
          `the DevTools port was read with no time left to open the DevTools socket: launch delay ${launchMs} ms, ` +
          `port wait ${now - started} ms, ${-left} ms past the deadline, the browser is still running`,
        );
      }
      const wait: PortWait = { launchMs, waitedMs: now - started, fileSeen, running: !state.exited, entries: profileEntries(profile) };
      if (readError !== undefined) wait.readError = readError;
      throw new RenderError("E_TIMEOUT", portTimeoutMessage(wait));
    }
    if (address !== undefined) return address;
    // Keep the normal interval for a cold start. Spend at most a tenth of the time left on one sleep.
    await clock.sleep(Math.min(pollMs, Math.ceil(left / 10)));
  }
}

/** Rejects when the promise does not settle before the deadline. */
async function withDeadline<T>(work: Promise<T>, deadline: number, message: string | (() => string)): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_, reject) => {
    timer = startTimer(() => reject(new RenderError("E_TIMEOUT", typeof message === "string" ? message : message())), Math.max(0, Math.ceil(deadline - Date.now())));
  });
  try {
    return await Promise.race([work, expired]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The script that runs before each document of a page, a frame in another process or a pop-up. It removes the
 * WebRTC interfaces and WebTransport. The launch flags are the first layer; this script is the second.
 */
export const REMOVE_PEER_INTERFACES =
  "(() => { for (const name of Object.getOwnPropertyNames(globalThis)) { " +
  'if (/^(webkit)?RTC[A-Za-z]*$/.test(name) || name === "WebTransport" || name === "WebTransportError") { ' +
  "try { delete globalThis[name]; } catch {} } } })();";

/** The request interception of one page. It answers the page and the icon, and refuses every other request. */
class Interceptor {
  readonly blocked: string[] = [];
  blockedCount = 0;
  readonly faults: Error[] = [];
  private readonly guarded = new Set<string>();
  private readonly sessions = new Map<string, string>();
  private readonly failedTargets = new Map<string, Error>();
  private readonly sessionWaiters = new Map<string, { resolve: (sessionId: string) => void; reject: (err: Error) => void }>();

  private readonly cdp: CdpConnection;
  private readonly html: string;
  private readonly pinned: ReadonlyMap<string, PinnedBytes>;
  private readonly policy: string | undefined;

  constructor(cdp: CdpConnection, html: string, pinned: ReadonlyMap<string, PinnedBytes>, policy: string | undefined) {
    this.cdp = cdp;
    this.html = html;
    this.pinned = pinned;
    this.policy = policy;
  }

  record = (err: unknown): void => {
    this.faults.push(err instanceof Error ? err : new Error(String(err)));
  };

  /**
   * Intercepts every request of the session and auto-attaches its child targets (frames in another process,
   * workers, pop-ups) paused, so that each child is guarded the same way before it runs. A dedicated worker has no
   * Fetch domain: the session of its page intercepts its requests.
   */
  async guard(sessionId: string, type = "page"): Promise<void> {
    if (this.guarded.has(sessionId)) return;
    this.guarded.add(sessionId);
    const cdp = this.cdp;
    cdp.on("Fetch.requestPaused", sessionId, (params) => this.paused(sessionId, params));
    cdp.on("Target.attachedToTarget", sessionId, (params) => this.attached(params));
    if (type !== "worker") await cdp.send("Fetch.enable", { patterns: [{ urlPattern: "*" }] }, sessionId);
    if (type === "page" || type === "iframe") {
      await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: REMOVE_PEER_INTERFACES, runImmediately: true }, sessionId);
    }
    await cdp.send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }, sessionId);
  }

  /** Guards a new child target, then lets it run. A child that cannot be guarded fails the render. */
  attached(params: unknown): void {
    const { sessionId, targetInfo } = params as { sessionId: string; targetInfo: { targetId: string; type: string } };
    this.guard(sessionId, targetInfo.type)
      .then(() => {
        this.sessions.set(targetInfo.targetId, sessionId);
        this.sessionWaiters.get(targetInfo.targetId)?.resolve(sessionId);
        return this.cdp.send("Runtime.runIfWaitingForDebugger", {}, sessionId);
      })
      .catch((err: unknown) => {
        // A target that cannot be guarded fails the render at once. Its waiter gets the cause, not the deadline.
        const cause = err instanceof Error ? err : new Error(String(err));
        this.failedTargets.set(targetInfo.targetId, cause);
        this.sessionWaiters.get(targetInfo.targetId)?.reject(cause);
        this.record(err);
      });
  }

  /** The session of a target, once the target is attached and guarded. */
  sessionOf(targetId: string): Promise<string> {
    const known = this.sessions.get(targetId);
    if (known !== undefined) return Promise.resolve(known);
    const failed = this.failedTargets.get(targetId);
    if (failed !== undefined) return Promise.reject(failed);
    return new Promise((resolve, reject) => this.sessionWaiters.set(targetId, { resolve, reject }));
  }

  private paused(sessionId: string, params: unknown): void {
    const cdp = this.cdp;
    const paused = params as { requestId: string; request: { url: string } };
    if (paused.request.url === FAVICON_URL) {
      // The browser asks for an icon of the page host by itself. The client answers it with no content, so no
      // request leaves the process and the icon is not counted as a request of the page.
      cdp
        .send("Fetch.fulfillRequest", { requestId: paused.requestId, responseCode: 204, responseHeaders: [], body: "" }, sessionId)
        .catch(this.record);
      return;
    }
    if (paused.request.url === PAGE_URL) {
      cdp
        .send(
          "Fetch.fulfillRequest",
          {
            requestId: paused.requestId,
            responseCode: 200,
            responseHeaders: [
              { name: "Content-Type", value: "text/html; charset=utf-8" },
              ...(this.policy === undefined ? [] : [{ name: "Content-Security-Policy", value: this.policy }]),
            ],
            body: Buffer.from(this.html, "utf8").toString("base64"),
          },
          sessionId,
        )
        .catch(this.record);
      return;
    }
    const asset = this.pinned.get(paused.request.url);
    if (asset !== undefined) {
      // A pinned build is fulfilled from the bytes that the caller read from the engine package. No request leaves the process.
      cdp
        .send(
          "Fetch.fulfillRequest",
          {
            requestId: paused.requestId,
            responseCode: 200,
            // A module script and a script with integrity are cross-origin requests, so the reply allows any origin.
            responseHeaders: [
              { name: "Content-Type", value: asset.mime },
              { name: "Access-Control-Allow-Origin", value: "*" },
            ],
            body: Buffer.from(asset.bytes).toString("base64"),
          },
          sessionId,
        )
        .catch(this.record);
      return;
    }
    this.blockedCount++;
    if (this.blocked.length < MAX_BLOCKED_URLS) this.blocked.push(paused.request.url.slice(0, MAX_BLOCKED_URL_CHARS));
    cdp.send("Fetch.failRequest", { requestId: paused.requestId, errorReason: "BlockedByClient" }, sessionId).catch(this.record);
  }
}

/**
 * Loads the page in a new target, refuses every request that is not the page, then captures it. Every request
 * to the browser carries the deadline, and the whole capture runs under it. The load wait keys on the loader of
 * the navigation, so a load event of an earlier document does not count.
 */
export async function capturePage(
  cdp: CdpConnection,
  req: HtmlPageRequest,
  deadline: number,
  context?: () => string,
): Promise<HtmlPageResult> {
  const began = Date.now();
  const step: CaptureStep = { name: "Target.setAutoAttach", at: began, began, done: [], faults: [], away: () => undefined };
  const away = new Promise<never>((_, reject) => {
    step.away = reject;
  });
  // A capture that ends first leaves the promise pending. A capture that fails first must not leave a rejection unhandled.
  away.catch(() => undefined);
  return withDeadline(Promise.race([capture(cdp, req, step), away]), deadline, () => {
    const now = Date.now();
    return describeCaptureTimeout({
      step: step.name,
      stepMs: now - step.at,
      done: step.done,
      elapsedMs: now - began,
      leftAtStartMs: deadline - began,
      lateMs: now - deadline,
      fault: step.faults[0]?.message,
      context: context?.(),
    });
  });
}

/** A step of a capture that has ended, with the time that it took in milliseconds. */
export interface StepRecord {
  name: string;
  ms: number;
}

/** The facts of a capture that ran out of time. Each time is in milliseconds. */
export interface CaptureTimeoutFacts {
  /** The step that ran at the deadline, and the time that it ran. */
  step: string;
  stepMs: number;
  /** The steps that ended before it, in order. */
  done: StepRecord[];
  /** The time since the capture began, and the time that was left at that moment. */
  elapsedMs: number;
  leftAtStartMs: number;
  /** The time between the deadline and the moment that the timer fired. A large value means that the process was starved. */
  lateMs: number;
  /** The text of the first request that the guard of the page refused. */
  fault?: string | undefined;
  /** The facts of the start of the browser, from the caller. */
  context?: string | undefined;
}

/**
 * The message of a capture that did not end before the deadline. It names the step at the deadline, the time of each
 * earlier step, the time of the capture against the time that was left when it began, and how late the timer fired.
 * Then a failure of the capture can be told apart: a slow early step, a stalled step, or a process that did not run.
 */
export function describeCaptureTimeout(facts: CaptureTimeoutFacts): string {
  const seconds = (ms: number): string => (Math.max(0, ms) / 1000).toFixed(1);
  const cause = facts.fault === undefined ? "" : `; the browser rejected a page request: ${facts.fault}`;
  const earlier = facts.done.length === 0 ? "" : `; earlier steps: ${facts.done.map((d) => `${d.name} ${seconds(d.ms)} s`).join(", ")}`;
  const budget = `; the capture ran ${seconds(facts.elapsedMs)} s of the ${seconds(facts.leftAtStartMs)} s that were left when it began`;
  const late = `; the timer fired ${Math.max(0, Math.round(facts.lateMs))} ms after the deadline`;
  const more = facts.context === undefined ? "" : `; ${facts.context}`;
  return `the page did not load in time: the capture was at the step "${facts.step}" for ${seconds(facts.stepMs)} s${cause}${earlier}${budget}${late}${more}`;
}

/**
 * The step of a capture that runs now, its start time (a Date.now() time), and the guard faults of the capture.
 * A timeout message names the step and the first fault.
 */
interface CaptureStep {
  name: string;
  at: number;
  /** The time that the capture began. */
  began: number;
  /** The steps that ended, with their times. */
  done: StepRecord[];
  faults: Error[];
  /** Ends the capture at once with the error of a page that navigates away. */
  away: (err: RenderError) => void;
}

/** The reason of a navigation that the page asks for, in the words of a message. */
function navigationCause(reason: string): string {
  if (reason === "metaTagRefresh" || reason === "httpHeaderRefresh") return "a refresh";
  if (reason.startsWith("formSubmission")) return "a form submit";
  if (reason === "reload") return "a reload";
  return "a script or a link";
}

/** True when the URL is the page itself or a fragment of it: a navigation inside the document. */
function samePage(url: string): boolean {
  return url === PAGE_URL || url.startsWith(PAGE_URL + "#");
}

async function capture(cdp: CdpConnection, req: HtmlPageRequest, step: CaptureStep): Promise<HtmlPageResult> {
  const enter = (name: string): void => {
    const now = Date.now();
    step.done.push({ name: step.name, ms: now - step.at });
    step.name = name;
    step.at = now;
  };
  const guard = new Interceptor(cdp, req.html, req.pinned ?? new Map(), req.policy);
  step.faults = guard.faults;
  // A new page that the page opens (window.open) is a new target of the browser. The browser-level auto-attach
  // pauses it until it is guarded. A target of the browser itself (for example a built-in extension) is not a
  // target of the page: the client lets it run, and the forced flags keep its connections on the proxy.
  cdp.on("Target.attachedToTarget", undefined, (params) => {
    const { sessionId, targetInfo } = params as { sessionId: string; targetInfo: { type: string } };
    if (targetInfo.type === "page") {
      guard.attached(params);
    } else {
      cdp.send("Runtime.runIfWaitingForDebugger", {}, sessionId).catch(guard.record);
    }
  });
  await cdp.send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
  enter("Target.createTarget");
  const target = (await cdp.send("Target.createTarget", { url: "about:blank" })) as { targetId: string };
  // The browser-level auto-attach attaches the new target and guards it. The client waits for that session.
  enter("the guard of the page session");
  const s = await guard.sessionOf(target.targetId);

  // The document under capture is the first document of the page. A navigation of the main frame away from it is
  // refused: the capture rejects at once with E_INPUT and names the cause. A navigation inside the document (a
  // fragment, pushState) stays. The client's own Page.navigate is not a navigation of the page.
  let navigated = false;
  const awayFrom = (cause: string, url: string): void => {
    step.away(new RenderError("E_INPUT", `the page navigated away from the document under capture by ${cause} to ${url.slice(0, 200)}; a page must not navigate`));
  };
  cdp.on("Page.frameRequestedNavigation", s, (params) => {
    const event = params as { frameId: string; reason: string; url: string };
    if (event.frameId !== target.targetId) return;
    if (event.reason !== "reload" && samePage(event.url)) return;
    awayFrom(navigationCause(event.reason), event.url);
  });
  cdp.on("Page.frameNavigated", s, (params) => {
    const event = params as { frame: { id: string; parentId?: string; url: string; loaderId: string }; type?: string };
    if (event.frame.parentId !== undefined || event.frame.id !== target.targetId) return;
    if (!navigated) {
      if (event.frame.url === PAGE_URL) navigated = true;
      return;
    }
    awayFrom("a new document", event.frame.url);
  });
  const loads = new Set<string>();
  let onLoad: (() => void) | undefined;
  cdp.on("Page.lifecycleEvent", s, (params) => {
    const event = params as { name: string; loaderId: string };
    if (event.name === "load") {
      loads.add(event.loaderId);
      onLoad?.();
    }
  });
  enter("Page.enable");
  await cdp.send("Page.enable", {}, s);
  enter("Page.setLifecycleEventsEnabled");
  await cdp.send("Page.setLifecycleEventsEnabled", { enabled: true }, s);
  if (isScreenshot(req) && req.awaitDone !== true && req.fitToDiagram !== true) {
    enter("Emulation.setDeviceMetricsOverride");
    await cdp.send(
      "Emulation.setDeviceMetricsOverride",
      { width: req.width, height: req.height, deviceScaleFactor: req.scale, mobile: false },
      s,
    );
  }
  enter("Page.navigate");
  const nav = (await cdp.send("Page.navigate", { url: PAGE_URL }, s)) as { loaderId?: string; errorText?: string };
  if (nav.errorText !== undefined && nav.errorText !== "") {
    throw new RenderError("E_INTERNAL", `the browser did not load the page: ${nav.errorText}`);
  }
  const loaderId = nav.loaderId ?? "";
  // The load event can come before the reply of Page.navigate, so the seen loaders are checked first.
  enter("waiting for the load event");
  if (!loads.has(loaderId)) {
    await new Promise<void>((resolve) => {
      onLoad = () => {
        if (loads.has(loaderId)) resolve();
      };
    });
  }

  enter("the output of the page");
  let bytes: Uint8Array;
  let warnings: string[] | undefined;
  if (req.awaitReady === true) {
    const done = await awaitDoneReport(cdp, s);
    if (!done.ok) throw new RenderError(done.internal === true ? "E_INTERNAL" : "E_INPUT", done.message);
  }
  if (req.awaitDone === true) {
    const done = await awaitDoneReport(cdp, s);
    // A page that cannot run the pinned build is a fault of the engine, not of the source.
    if (!done.ok) throw new RenderError(done.internal === true ? "E_INTERNAL" : "E_INPUT", done.message);
    if (req.format === "svg") {
      bytes = new TextEncoder().encode(done.svg);
    } else {
      bytes = await drawDiagram(cdp, s, req);
    }
  } else if (req.format === "pdf") {
    if (req.fitToDiagram === true) await fitPageToDiagram(cdp, s);
    bytes = await printPdf(cdp, s);
  } else if (isScreenshot(req) && req.fitToDiagram === true) {
    if (req.rasterUnits === true) await useRasterUnits(cdp, s);
    bytes = await drawDiagram(cdp, s, req);
  } else if (isScreenshot(req) && (req.selector !== undefined || req.fullPage === true)) {
    const shot = await screenshotBox(cdp, s, req);
    bytes = shot.bytes;
    warnings = shot.warnings;
  } else if (isScreenshot(req)) {
    const data = (await cdp.send("Page.captureScreenshot", { ...encoding(req), captureBeyondViewport: false }, s)) as { data: string };
    bytes = Buffer.from(data.data, "base64");
  } else if (req.format === "dom") {
    // The DOM after the page scripts run. The converter of html to md reads it.
    const reply = (await cdp.send("Runtime.evaluate", { expression: "document.documentElement.outerHTML", returnByValue: true }, s)) as {
      result?: { value?: unknown };
    };
    bytes = new TextEncoder().encode(typeof reply.result?.value === "string" ? reply.result.value : "");
  } else {
    throw new RenderError("E_INTERNAL", "the page format is not drawn by this stage");
  }
  if (guard.faults.length > 0) {
    throw new RenderError("E_INTERNAL", `the browser rejected a page request: ${guard.faults[0]?.message ?? "unknown"}`);
  }
  return { bytes, blocked: guard.blocked, blockedCount: guard.blockedCount, warnings };
}

/** Tells whether a page request is a screenshot: a png, a webp or a jpeg. */
function isScreenshot(req: HtmlPageRequest): req is HtmlPageBase & ScreenshotRequest {
  return req.format === "png" || req.format === "webp" || req.format === "jpeg";
}

/** The format arguments of Page.captureScreenshot. A webp or a jpeg has a quality. A png has none. */
export function encoding(shot: Pick<ScreenshotRequest, "format" | "quality">): { format: RasterFormat; quality?: number } {
  return shot.format === "png" ? { format: "png" } : { format: shot.format, quality: shot.quality ?? DEFAULT_QUALITY };
}

/** The factor from the units of the browser (96 for each inch) to the units of the raster stage (72 for each inch). */
export const RASTER_UNIT_FACTOR = 0.75;

/**
 * The script of useRasterUnits. SVGLength names the unit of a length by a number: 6 is cm, 7 is mm, 8 is in, 9 is pt
 * and 10 is pc. 5 is px. A root size in one of the five absolute units becomes its pixel value times RASTER_UNIT_FACTOR.
 */
export const RASTER_UNITS_SCRIPT =
  '(() => { const e = document.querySelector("#sciengjs-diagram svg"); if (!e) return; ' +
  'for (const side of ["width", "height"]) { const len = e[side].baseVal; ' +
  `if (len.unitType >= 6 && len.unitType <= 10) len.newValueSpecifiedUnits(5, len.value * ${RASTER_UNIT_FACTOR}); } })()`;

/** Gives the root SVG of an engine page the size that the raster stage gives it. See HtmlPageBase.rasterUnits. */
async function useRasterUnits(cdp: CdpConnection, s: string): Promise<void> {
  await cdp.send("Runtime.evaluate", { expression: RASTER_UNITS_SCRIPT }, s);
}

/** Waits until the page sets window.__sciengDone. The wait is one promise that the browser resolves. */
async function awaitDoneReport(cdp: CdpConnection, s: string): Promise<DoneReport> {
  const expression =
    "new Promise((resolve) => { const poll = () => (window.__sciengDone ? resolve(window.__sciengDone) : setTimeout(poll, 50)); poll(); })";
  const reply = (await cdp.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, s)) as {
    result?: { value?: DoneReport };
    exceptionDetails?: unknown;
  };
  const value = reply.result?.value;
  if (reply.exceptionDetails !== undefined || value === undefined) {
    throw new RenderError("E_INTERNAL", "the page did not report a result");
  }
  return value;
}

/**
 * Read the box of the first matching element. The selector goes to ELEMENT_FINDER as data, never as script text.
 */
async function elementReport(cdp: CdpConnection, s: string, selector: string): Promise<unknown> {
  const root = (await cdp.send("Runtime.evaluate", { expression: "document" }, s)) as { result?: { objectId?: string } };
  const objectId = root.result?.objectId;
  if (objectId === undefined) throw new RenderError("E_INTERNAL", "the page has no document object");
  const reply = (await cdp.send(
    "Runtime.callFunctionOn",
    { objectId, functionDeclaration: ELEMENT_FINDER, arguments: [{ value: selector }], returnByValue: true },
    s,
  )) as { result?: { value?: unknown }; exceptionDetails?: unknown };
  if (reply.exceptionDetails !== undefined) throw new RenderError("E_INTERNAL", "the page did not report the element");
  return reply.result?.value;
}

/** Apply the element size limits to a selected element or to the entire page before the browser captures pixels. */
async function screenshotBox(cdp: CdpConnection, s: string, shot: ScreenshotRequest): Promise<{ bytes: Uint8Array; warnings: string[] }> {
  const { selector, scale } = shot;
  let report: unknown;
  if (selector !== undefined) {
    report = await elementReport(cdp, s, selector);
  } else {
    // The scrollable area includes content that extends beyond the root element's bounding box.
    const metrics = (await cdp.send("Page.getLayoutMetrics", {}, s)) as { cssContentSize: DiagramBox };
    report = { count: 1, ...metrics.cssContentSize };
  }
  const { clip, warnings } = checkElementReport(selector ?? ":root", report, scale);
  if (selector === undefined || shot.format !== "png") {
    checkImageSize(shot.format, Math.round(clip.width * scale), Math.round(clip.height * scale), shot.maxMemoryMb ?? Number.POSITIVE_INFINITY);
  }
  const data = (await cdp.send(
    "Page.captureScreenshot",
    { ...encoding(shot), captureBeyondViewport: true, clip: { ...clip, scale: 1 } },
    s,
  )) as { data: string };
  return { bytes: Buffer.from(data.data, "base64"), warnings };
}

/** Reads the box of the first SVG of the diagram element, or undefined when the page has no diagram. */
async function diagramBox(cdp: CdpConnection, s: string): Promise<DiagramBox | undefined> {
  const expression =
    '(() => { const e = document.querySelector("#sciengjs-diagram svg"); if (!e) return null; const r = e.getBoundingClientRect(); ' +
    "return { x: r.x, y: r.y, width: Math.ceil(r.width), height: Math.ceil(r.height) }; })()";
  const reply = (await cdp.send("Runtime.evaluate", { expression, returnByValue: true }, s)) as {
    result?: { value?: DiagramBox | null };
  };
  const box = reply.result?.value;
  return box === null || box === undefined || box.width <= 0 || box.height <= 0 ? undefined : box;
}

/** Draws the diagram of an engine page: a pdf of the diagram, or a screenshot clipped to the diagram box. */
async function drawDiagram(cdp: CdpConnection, s: string, req: HtmlPageRequest): Promise<Uint8Array> {
  if (req.format === "svg" || req.format === "dom") throw new RenderError("E_INTERNAL", "an svg or dom is not drawn from a box");
  const box = await diagramBox(cdp, s);
  if (box === undefined) throw new RenderError("E_INPUT", "the diagram has no drawable size");
  if (req.format === "pdf") {
    await fitPageToDiagram(cdp, s);
    return printPdf(cdp, s);
  }
  if (req.format !== "png") {
    checkImageSize(req.format, Math.round(box.width * req.scale), Math.round(box.height * req.scale), req.maxMemoryMb ?? Number.POSITIVE_INFINITY);
  } else {
    if (Math.round(box.width * req.scale) < 1 || Math.round(box.height * req.scale) < 1) {
      throw new RenderError("E_INPUT", `the png of the diagram would have no pixel at scale ${req.scale}`);
    }
    if (box.width * req.scale * (box.height * req.scale) > MAX_DEVICE_PIXELS) {
      throw new RenderError("E_INPUT", `the png must not have more than ${MAX_DEVICE_PIXELS} device pixels`);
    }
  }
  // The viewport takes the size of the diagram and the device scale of the request, so a wide diagram is not
  // clipped and its pixel width is its CSS width times the scale.
  await cdp.send(
    "Emulation.setDeviceMetricsOverride",
    { width: Math.ceil(box.x + box.width), height: Math.ceil(box.y + box.height), deviceScaleFactor: req.scale, mobile: false },
    s,
  );
  const fitted = (await diagramBox(cdp, s)) ?? box;
  const data = (await cdp.send(
    "Page.captureScreenshot",
    {
      ...encoding(req),
      captureBeyondViewport: false,
      clip: { x: fitted.x, y: fitted.y, width: fitted.width, height: fitted.height, scale: 1 },
    },
    s,
  )) as { data: string };
  return Buffer.from(data.data, "base64");
}

/** Sets the pdf page size to the diagram box, so that the pdf holds one page of the diagram. A page with no diagram keeps its size. */
async function fitPageToDiagram(cdp: CdpConnection, s: string): Promise<void> {
  const box = await diagramBox(cdp, s);
  if (box === undefined) return;
  if (box.width > MAX_SIDE || box.height > MAX_SIDE) {
    throw new RenderError("E_LIMIT", `the diagram is ${box.width} by ${box.height} CSS pixels; a pdf page side must not be more than ${MAX_SIDE}`, { limit: "unregistered" });
  }
  const css = `@page { size: ${box.width}px ${box.height}px; margin: 0 }`;
  await cdp.send(
    "Runtime.evaluate",
    { expression: `(() => { const st = document.createElement("style"); st.textContent = ${JSON.stringify(css)}; document.head.appendChild(st); })()` },
    s,
  );
}

async function printPdf(cdp: CdpConnection, s: string): Promise<Uint8Array> {
  const data = (await cdp.send("Page.printToPDF", { printBackground: true, preferCSSPageSize: true }, s)) as { data: string };
  return Buffer.from(data.data, "base64");
}

function hasExited(child: BrowserProcess): boolean {
  return child.exitCode !== null || child.signalCode !== null;
}

/** How often the wait for an exit asks the system whether the process is gone, in milliseconds. */
const EXIT_POLL_MS = 100;

/**
 * True when the system has no process with this id. On a loaded machine the `exit` event of a killed browser can come
 * seconds after the process ended, so the wait does not rely on the event alone. A process that the caller is not allowed
 * to signal still exists, and an unknown id is not gone.
 */
function processGone(pid: number | undefined): boolean {
  if (pid === undefined) return false;
  try {
    process.kill(pid, 0);
    return false;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "ESRCH";
  }
}

/** True when the browser has exited, by its exit event or by the answer of the system. */
function hasEnded(child: BrowserProcess): boolean {
  return hasExited(child) || processGone(child.pid);
}

/**
 * Waits for the browser to exit, by its exit event or by the answer of the system, whichever comes first. Returns false
 * when it is still running at the deadline.
 */
export async function waitForExit(child: BrowserProcess, deadline: number): Promise<boolean> {
  if (hasEnded(child)) return true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const exited = new Promise<boolean>((resolve) => {
    child.once("exit", () => resolve(true));
    // The exit event can come late, so each poll asks the system. The last poll is at the deadline.
    const poll = (): void => {
      if (processGone(child.pid)) return resolve(true);
      const left = Math.max(0, Math.ceil(deadline - Date.now()));
      if (left === 0) return resolve(hasEnded(child));
      timer = startTimer(poll, Math.min(EXIT_POLL_MS, left));
    };
    poll();
  });
  const result = await exited;
  clearTimeout(timer);
  return result;
}

/**
 * Kills the browser and every process that it started. On POSIX the browser leads its own process group, so the
 * group dies with one signal, also after the browser itself exited. On Windows `taskkill /T` walks the tree of a
 * live process id. After the browser exited, Windows can give its id to an unrelated process, so the call is
 * skipped then. A process that is already gone is not an error. macOS refuses the group signal with EPERM when only
 * zombies are left in the group. After the browser exited, EPERM also means that no process is left to kill.
 * `deps` holds the platform and the kill function, so that tests drive the POSIX branch on every platform.
 */
export function killTree(
  child: BrowserProcess,
  deps: { windows: boolean; kill: (pid: number, signal: NodeJS.Signals) => boolean } = { windows: IS_WINDOWS, kill: process.kill.bind(process) },
): void {
  const pid = child.pid;
  if (pid === undefined) return;
  if (deps.windows) {
    if (hasExited(child)) return;
    spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
    return;
  }
  try {
    deps.kill(-pid, "SIGKILL");
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ESRCH" || (code === "EPERM" && hasExited(child))) return;
    throw err;
  }
}

/**
 * Kills the browser with its process tree while the browser process is still alive, then waits for its exit until the
 * deadline. The profile is thrown away, so the browser gets no clean close. A clean close first would let the browser
 * exit before the kill, and on Windows the tree kill then has no live root and leaves the helper processes. The result is
 * false when the browser is still running at the deadline: a loaded machine can need longer to end a killed process,
 * so the caller decides what follows.
 */
async function stopBrowser(cdp: CdpConnection | undefined, child: BrowserProcess, deadline: number): Promise<boolean> {
  cdp?.close();
  killTree(child);
  // The kill is sure to end the process, but its exit event needs a moment. The wait gets a short floor.
  const end = Math.max(deadline, Date.now() + 1000);
  if (!(await waitForExit(child, end))) return false;
  // The group of the browser holds its helpers, also the crash handler, whose command line names the job folder. The stop
  // ends when no process of the group runs, so that no helper outlives the render.
  if (IS_WINDOWS || child.pid === undefined) return true;
  return (await waitForGroupsGone([child.pid], end)).length === 0;
}

/**
 * The environment of the browser. Chrome on macOS and Linux keeps its crash database in the folder that
 * BREAKPAD_DUMP_LOCATION names, else in the folder of the user account. The variable puts it in the profile, so that the
 * crash handler writes nothing outside the job folder. Windows keeps the database in the profile already. The copy of
 * the environment holds no compatibility layer variable, in any letter case, because Windows names a variable with no
 * regard to the case. A host that sets the variable makes Edge start itself again outside the process tree of the
 * render, so that the cleanup cannot reach the second browser.
 */
export function browserEnv(profile: string, base: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [name, value] of Object.entries(base)) {
    if (name.toUpperCase() !== COMPAT_LAYER_VARIABLE) env[name] = value;
  }
  env.BREAKPAD_DUMP_LOCATION = join(profile, "Crashpad");
  return env;
}

/** The calls of `renderHtmlPage` that a test replaces. */
export interface RenderDeps {
  /** Removes the profile folder of the browser, with the retry window in milliseconds. */
  removeProfile: (profile: string, windowMs: number) => Promise<void>;
  /** Reaps the own job folder of a direct caller, with the wait in milliseconds, and returns the problems. */
  reapJob: (folder: string, waitMs: number, deps?: Partial<ReapDeps>) => Promise<string[]>;
}

/**
 * Draws one HTML page in a new headless browser and returns the bytes of a PNG or a PDF.
 * The browser runs with a new profile, the forced flags and a refusing proxy. The browser sandbox stays on.
 * The profile, the proxy and the browser are removed on every path before the function returns. The stop of the browser
 * uses the cleanup budget of the time limit, and the removal of the profile has its own window, `profileRemoveMs`. Each step
 * of the cleanup runs after a failure of an earlier step. A failure of the cleanup never replaces the error of the render:
 * it becomes the `cause` of that error. A render that worked and then failed in its cleanup rejects with the failure,
 * except in a worker. A worker records the id of the browser in its job folder, and its parent reaps that folder after the
 * worker ends. The parent kills a browser that the worker did not see exit, removes the folder and reports its own
 * problems, so the worker leaves a failure of its cleanup to that reap and returns the result. `deps` gives a test the
 * removal of the profile, to make it fail on purpose.
 */
export async function renderHtmlPage(req: HtmlPageRequest, deps: Partial<RenderDeps> = {}): Promise<HtmlPageResult> {
  // A bad window fails before any process or folder exists, and it never retries for ever.
  const profileRemoveMs = req.profileRemoveMs ?? DEFAULT_PROFILE_REMOVE_MS;
  if (!Number.isFinite(profileRemoveMs) || profileRemoveMs < 0) {
    throw new RenderError("E_CONFIG", `profileRemoveMs must be a number of milliseconds, got ${String(profileRemoveMs)}`);
  }
  const pageBudgetMs = Math.floor(req.timeoutMs * PAGE_SHARE);
  const cleanupBudgetMs = req.timeoutMs - pageBudgetMs;
  const deadline = Date.now() + pageBudgetMs;
  let proxy: RefusingProxy | undefined;
  let ownJob: string | undefined;
  let profile: string | undefined;
  let child: BrowserProcess | undefined;
  let state: LaunchState | undefined;
  let cdp: CdpConnection | undefined;
  let result: HtmlPageResult | undefined;
  let failed = false;
  let primary: unknown;
  try {
    proxy = await startRefusingProxy();
    // A direct caller has no parent that reaps. The render then owns a job folder of its own and reaps it below.
    if (!hasProfileRoot()) ownJob = makeOwnJobFolder();
    profile = makeProfile(ownJob);
    req.onProfile?.(profile);
    try {
      child = await launchBrowser(req.browser, [...forcedBrowserFlags({ profileDir: profile, proxyPort: proxy.port, softwareGl: req.awaitReady === true }), "about:blank"], {
        stdio: "ignore",
        windowsHide: true,
        // On POSIX the browser leads a new process group, so that the cleanup can kill the whole tree.
        detached: !IS_WINDOWS,
        env: browserEnv(profile),
      });
    } catch (err) {
      // A launch can throw here or return a child with no process id and emit an error.
      throw new RenderError("E_STAGE_MISSING", `cannot start the browser at ${req.browser}: ${(err as Error).message}`);
    }
    if (child.pid !== undefined) {
      try {
        recordBrowser(child.pid, basename(req.browser), ownJob);
      } catch (err) {
        throw new RenderError("E_INTERNAL", `cannot record the browser id in the job folder: ${(err as Error).message}`);
      }
    }
    state = watchChild(child, req.browser);
    const launched = Date.now();
    const launchMs = launched - (deadline - pageBudgetMs);
    const address = await waitForBrowser(profile, state, deadline, launchMs);
    const portMs = Date.now() - launched;
    const portSeconds = (portMs / 1000).toFixed(1);
    const launch = state;
    const browserState = (): string => (launch.exited ? `exited with ${launch.code ?? launch.signal}` : "is still running");
    const connecting = Date.now();
    cdp = await connectCdp(address, deadline, undefined, () =>
      `the launch took ${launchMs} ms, the browser published its port ${portSeconds} s after the launch, and the browser ${browserState()}`,
    );
    const socketSeconds = ((Date.now() - connecting) / 1000).toFixed(1);
    cdp.setDeadline(deadline);
    result = await capturePage(
      cdp,
      req,
      deadline,
      () => `the browser published its port ${portSeconds} s after the launch, the socket opened ${socketSeconds} s later, and the browser ${browserState()}`,
    );
  } catch (err) {
    failed = true;
    primary = err;
  }
  // Each step of the cleanup runs, also after a failure of an earlier step. The first failure is kept.
  const cleanupDeadline = Date.now() + cleanupBudgetMs;
  let cleanupFailed = false;
  let cleanupFailure: unknown;
  const step = async (work: () => Promise<void>): Promise<void> => {
    try {
      await work();
    } catch (err) {
      if (!cleanupFailed) {
        cleanupFailed = true;
        cleanupFailure = err;
      }
    }
  };
  const started = child?.pid === undefined && state?.error !== undefined ? undefined : child;
  const mustStop = started !== undefined && state?.error === undefined;
  let stopped = !mustStop;
  if (mustStop) {
    await step(async () => {
      stopped = await stopBrowser(cdp, started, cleanupDeadline);
      // The browser has exited, so the parent has nothing left to kill by this id.
      if (stopped && started.pid !== undefined) forgetBrowser(started.pid, ownJob);
    });
  }
  await step(async () => {
    await proxy?.close();
  });
  await step(async () => {
    if (profile !== undefined) await (deps.removeProfile ?? removeProfile)(profile, profileRemoveMs);
  });
  if (mustStop && !stopped) {
    // The removal retried for its own window. A browser that exited in that time is gone. Else the cleanup failed.
    await step(async () => {
      if (!hasEnded(started)) throw new RenderError("E_INTERNAL", "the browser did not stop after it was killed");
      if (!IS_WINDOWS && started.pid !== undefined && groupHasLiveProcess(started.pid)) {
        throw new RenderError("E_INTERNAL", "a helper process of the browser still runs after the browser was killed");
      }
      if (started.pid !== undefined) forgetBrowser(started.pid, ownJob);
    });
  }
  if (ownJob !== undefined) {
    // The own job folder of a direct caller gets the reap of a worker job: a browser that did not stop is killed by its
    // recorded id, and the folder goes. A problem of that reap is a failure of the cleanup, with the path of the folder.
    const job = ownJob;
    await step(async () => {
      const problems = await (deps.reapJob ?? reapJob)(job, profileRemoveMs, {
        mustSweep: started !== undefined,
        isRecordedBrowser: parentRecordCheck(started === undefined ? [] : [started], isRecordedBrowser),
      });
      if (problems.length > 0) throw new RenderError("E_INTERNAL", `cleanup of the job folder ${job} failed: ${problems.join("; ")}`);
    });
  }
  if (failed) throw cleanupFailed ? withCleanupFailure(primary, cleanupFailure) : primary;
  // A worker has a parent that reaps its job folder, so a failure of its cleanup does not replace a result.
  if (cleanupFailed && !hasProfileRoot()) throw cleanupFailure;
  return result as HtmlPageResult;
}
