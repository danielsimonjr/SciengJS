import { describe, expect, test } from "bun:test";
import { CdpConnection, type CdpSocket } from "../../src/browser/cdp.ts";
import { capturePage, describeCaptureTimeout, type HtmlPageRequest } from "../../src/browser/render.ts";
import { RenderError } from "../../src/errors.ts";

type Sent = { id: number; method: string; params?: unknown; sessionId?: string };

/**
 * A scripted browser. It answers each request with an empty result, except the methods in `silent` (no answer)
 * and `failing` (a protocol error). Target.createTarget answers T1 and attaches session S1. Page.navigate answers
 * loader L1. No load event is sent unless `load` is true.
 */
class ScriptedBrowser implements CdpSocket {
  readonly sent: Sent[] = [];
  private readonly listeners = new Map<string, Array<(ev: { data?: unknown }) => void>>();

  constructor(private readonly script: { silent?: string[]; failing?: string[]; load?: boolean; holdCreateReplyMs?: number } = {}) {}

  send(text: string): void {
    const msg = JSON.parse(text) as Sent;
    this.sent.push(msg);
    queueMicrotask(() => this.answer(msg));
  }

  close(): void {
    this.deliver("close", {});
  }

  addEventListener(type: string, listener: (ev: { data?: unknown }) => void): void {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }

  private deliver(type: string, ev: { data?: unknown }): void {
    for (const listener of this.listeners.get(type) ?? []) listener(ev);
  }

  private message(payload: unknown): void {
    this.deliver("message", { data: JSON.stringify(payload) });
  }

  private answer(msg: Sent): void {
    if (this.script.silent?.includes(msg.method)) return;
    const base = msg.sessionId === undefined ? {} : { sessionId: msg.sessionId };
    if (this.script.failing?.includes(msg.method)) {
      this.message({ id: msg.id, ...base, error: { message: `${msg.method} refused` } });
      return;
    }
    if (msg.method === "Target.createTarget") {
      const reply = (): void => this.message({ id: msg.id, result: { targetId: "T1" } });
      if (this.script.holdCreateReplyMs !== undefined) {
        // The attach (and so the guard and its failure) comes before the reply of Target.createTarget.
        this.message({ method: "Target.attachedToTarget", params: { sessionId: "S1", targetInfo: { targetId: "T1", type: "page" } } });
        setTimeout(reply, this.script.holdCreateReplyMs);
        return;
      }
      reply();
      this.message({ method: "Target.attachedToTarget", params: { sessionId: "S1", targetInfo: { targetId: "T1", type: "page" } } });
      return;
    }
    if (msg.method === "Page.navigate") {
      this.message({ id: msg.id, ...base, result: { loaderId: "L1" } });
      if (this.script.load === true) {
        this.message({ method: "Page.lifecycleEvent", sessionId: "S1", params: { name: "load", loaderId: "L1" } });
      }
      return;
    }
    this.message({ id: msg.id, ...base, result: {} });
  }
}

const REQ: HtmlPageRequest = { html: "<p>x</p>", format: "dom" } as HtmlPageRequest;

async function captureError(browser: ScriptedBrowser, budgetMs = 300): Promise<RenderError> {
  try {
    await capturePage(new CdpConnection(browser), REQ, Date.now() + budgetMs);
  } catch (err) {
    return err as RenderError;
  }
  throw new Error("the capture did not fail");
}

describe("capturePage: a capture that runs out of time names its step", () => {
  test("no load event: E_TIMEOUT names the wait for the load event", async () => {
    const err = await captureError(new ScriptedBrowser());
    expect(err.code).toBe("E_TIMEOUT");
    expect(err.message).toContain("the page did not load in time");
    expect(err.message).toContain("waiting for the load event");
  });

  test("no answer to Page.navigate: E_TIMEOUT names Page.navigate", async () => {
    const err = await captureError(new ScriptedBrowser({ silent: ["Page.navigate"] }));
    expect(err.code).toBe("E_TIMEOUT");
    expect(err.message).toContain("Page.navigate");
  });

  test("the message gives the time spent in the step, in seconds", async () => {
    const err = await captureError(new ScriptedBrowser());
    expect(err.message).toMatch(/for \d+\.\d s/);
  });
});

describe("capturePage: a page that cannot be guarded fails at once with the cause", () => {
  test("Fetch.enable refused on the page session: the capture rejects before the deadline and names the refusal", async () => {
    const started = Date.now();
    const err = await captureError(new ScriptedBrowser({ failing: ["Fetch.enable"] }), 5000);
    expect(Date.now() - started).toBeLessThan(2000);
    expect(err.message).not.toContain("did not load in time");
    expect(err.message).toContain("Fetch.enable refused");
  });

  test("the guard fails before the capture asks for the session: the capture still rejects at once with the cause", async () => {
    const started = Date.now();
    const err = await captureError(new ScriptedBrowser({ failing: ["Fetch.enable"], holdCreateReplyMs: 50 }), 5000);
    expect(Date.now() - started).toBeLessThan(2000);
    expect(err.message).not.toContain("did not load in time");
    expect(err.message).toContain("Fetch.enable refused");
  });
});

describe("capturePage: a guard fault after the session is known is named by the timeout", () => {
  test("Runtime.runIfWaitingForDebugger refused: E_TIMEOUT names the step and the refusal", async () => {
    const err = await captureError(new ScriptedBrowser({ failing: ["Runtime.runIfWaitingForDebugger"] }));
    expect(err.code).toBe("E_TIMEOUT");
    expect(err.message).toContain("waiting for the load event");
    expect(err.message).toContain("Runtime.runIfWaitingForDebugger refused");
  });

  test("no fault: the timeout message names no rejection", async () => {
    const err = await captureError(new ScriptedBrowser());
    expect(err.message).not.toContain("rejected");
  });
});

describe("describeCaptureTimeout: the message gives the facts that tell a stalled capture from a slow start", () => {
  const facts = {
    step: "the output of the page",
    stepMs: 14700,
    done: [
      { name: "Target.setAutoAttach", ms: 120 },
      { name: "Page.navigate", ms: 33900 },
    ],
    elapsedMs: 48600,
    leftAtStartMs: 48000,
    lateMs: 612.4,
    context: "the browser published its port 1.0 s after the launch, the socket opened 0.4 s later, and the browser is still running",
  };

  test("names the step, each earlier step, the time against the budget, the late timer and the start of the browser", () => {
    expect(describeCaptureTimeout(facts)).toBe(
      'the page did not load in time: the capture was at the step "the output of the page" for 14.7 s' +
        "; earlier steps: Target.setAutoAttach 0.1 s, Page.navigate 33.9 s" +
        "; the capture ran 48.6 s of the 48.0 s that were left when it began" +
        "; the timer fired 612 ms after the deadline" +
        "; the browser published its port 1.0 s after the launch, the socket opened 0.4 s later, and the browser is still running",
    );
  });

  test("the first refused page request follows the step, as before", () => {
    const message = describeCaptureTimeout({ ...facts, fault: "Fetch.enable refused" });
    expect(message).toContain('for 14.7 s; the browser rejected a page request: Fetch.enable refused; earlier steps:');
  });

  test("no earlier step and no context leave out those parts, and a timer that fired early gives no negative time", () => {
    const message = describeCaptureTimeout({ step: "Target.setAutoAttach", stepMs: 30, done: [], elapsedMs: 30, leftAtStartMs: 30, lateMs: -2 });
    expect(message).toBe(
      'the page did not load in time: the capture was at the step "Target.setAutoAttach" for 0.0 s' +
        "; the capture ran 0.0 s of the 0.0 s that were left when it began; the timer fired 0 ms after the deadline",
    );
  });
});

describe("capturePage: the timeout message lists the steps that ended", () => {
  test("a page with no load event: each step before the wait is listed with its time", async () => {
    const err = await captureError(new ScriptedBrowser());
    expect(err.message).toMatch(/earlier steps: Target\.setAutoAttach \d+\.\d s, Target\.createTarget \d+\.\d s, the guard of the page session \d+\.\d s,/);
    expect(err.message).toMatch(/Page\.navigate \d+\.\d s; the capture ran \d+\.\d s of the \d+\.\d s that were left when it began/);
    expect(err.message).toMatch(/the timer fired \d+ ms after the deadline/);
  });
});
