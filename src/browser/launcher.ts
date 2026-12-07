import { spawn, type ChildProcess, type SpawnOptions } from "node:child_process";
import { EventEmitter } from "node:events";
import type { MessagePort } from "node:worker_threads";
import { startTimer } from "../timer.ts";
import type { BrowserRecord } from "./profile.ts";

/**
 * The part of a started browser process that the render reads: its id, its exit and its start error. A `ChildProcess`
 * has this shape, and so has the stand-in that a worker gets from its parent.
 */
export interface BrowserProcess {
  readonly pid?: number | undefined;
  readonly exitCode: number | null;
  readonly signalCode: NodeJS.Signals | null;
  once(event: "exit", listener: (code: number | null, signal: NodeJS.Signals | null) => void): unknown;
  once(event: "error", listener: (err: Error) => void): unknown;
}

/** Starts the browser executable with the arguments and the options. */
export type BrowserLauncher = (file: string, args: readonly string[], options: SpawnOptions) => Promise<BrowserProcess>;

/** Starts the browser as a child of the calling thread. A direct caller of `renderHtmlPage` uses it. */
export const spawnHere: BrowserLauncher = (file, args, options) => {
  try {
    return Promise.resolve(spawn(file, [...args], options));
  } catch (err) {
    return Promise.reject(err);
  }
};

/** The launcher of this thread. A render worker sets the launcher of its parent. */
let launcher: BrowserLauncher = spawnHere;

/** Sets the launcher of this thread. The render worker calls it once, before the render. */
export function setBrowserLauncher(next: BrowserLauncher): void {
  launcher = next;
}

/** Starts a browser through the launcher of this thread. */
export function launchBrowser(file: string, args: readonly string[], options: SpawnOptions): Promise<BrowserProcess> {
  return launcher(file, args, options);
}

/** A message from a worker to its parent: start one browser. */
export interface LaunchRequest {
  kind: "launch";
  id: number;
  file: string;
  args: string[];
  options: SpawnOptions;
}

/** A message from the parent to a worker about one browser that the worker asked for. */
export type LaunchEvent =
  | { kind: "launched"; id: number; pid: number | undefined }
  | { kind: "launch-error"; id: number; message: string }
  | { kind: "exit"; id: number; code: number | null; signal: NodeJS.Signals | null };

/** True when a message of a worker asks its parent to start a browser. */
export function isLaunchRequest(message: unknown): message is LaunchRequest {
  return typeof message === "object" && message !== null && (message as { kind?: unknown }).kind === "launch";
}

/** The stand-in of a browser that the parent started for a worker. The parent sends its exit. */
class RemoteProcess extends EventEmitter implements BrowserProcess {
  exitCode: number | null = null;
  signalCode: NodeJS.Signals | null = null;
  readonly pid: number | undefined;
  constructor(pid: number | undefined) {
    super();
    this.pid = pid;
  }
}

/**
 * The launcher of a worker: the parent thread starts each browser. The browser is then a child of a thread that outlives
 * the worker, so its exit is read (no zombie stays) also after the worker ended by a time limit or a crash. `port` is the
 * port to the parent.
 */
export function parentLauncher(port: MessagePort): BrowserLauncher {
  let next = 0;
  const waiting = new Map<number, { resolve: (child: BrowserProcess) => void; reject: (err: Error) => void }>();
  const running = new Map<number, RemoteProcess>();
  port.on("message", (event: LaunchEvent) => {
    if (event.kind === "launched") {
      const child = new RemoteProcess(event.pid);
      running.set(event.id, child);
      waiting.get(event.id)?.resolve(child);
      waiting.delete(event.id);
    } else if (event.kind === "launch-error") {
      waiting.get(event.id)?.reject(new Error(event.message));
      waiting.delete(event.id);
    } else if (event.kind === "exit") {
      const child = running.get(event.id);
      running.delete(event.id);
      if (child === undefined) return;
      child.exitCode = event.code;
      child.signalCode = event.signal;
      child.emit("exit", event.code, event.signal);
    }
  });
  // The port must not keep the worker alive after the render settled.
  port.unref();
  return (file, args, options) =>
    new Promise<BrowserProcess>((resolve, reject) => {
      const id = next++;
      waiting.set(id, { resolve, reject });
      port.postMessage({ kind: "launch", id, file, args: [...args], options } satisfies LaunchRequest);
    });
}

/**
 * Serves one launch request of a worker in the parent thread. The parent owns the started process: the event loop of the
 * parent reads its exit. `send` posts an event back to the worker, and a worker that has ended drops it.
 */
export function serveLaunch(request: LaunchRequest, send: (event: LaunchEvent) => void): ChildProcess | undefined {
  let child: ChildProcess;
  try {
    child = spawn(request.file, request.args, request.options);
  } catch (err) {
    send({ kind: "launch-error", id: request.id, message: (err as Error).message });
    return undefined;
  }
  child.once("error", (err) => {
    if (child.pid === undefined) send({ kind: "launch-error", id: request.id, message: err.message });
  });
  child.once("exit", (code, signal) => send({ kind: "exit", id: request.id, code, signal }));
  if (child.pid !== undefined) send({ kind: "launched", id: request.id, pid: child.pid });
  return child;
}

/**
 * Waits until the parent has read the exit of each process, or until the time `deadline`. A kill takes effect at once,
 * but the exit is read later by the event loop, and until then the process stays a zombie. Returns the ids that have no
 * exit at the deadline.
 */
export async function waitForExits(children: readonly ChildProcess[], deadline: number): Promise<number[]> {
  const open = children.filter((child) => child.exitCode === null && child.signalCode === null && child.pid !== undefined);
  await Promise.all(
    open.map(
      (child) =>
        new Promise<void>((resolve) => {
          const timer = startTimer(resolve, Math.max(0, Math.ceil(deadline - Date.now())));
          child.once("exit", () => {
            clearTimeout(timer);
            resolve();
          });
        }),
    ),
  );
  return open.filter((child) => child.exitCode === null && child.signalCode === null).map((child) => child.pid as number);
}

/** The check that tells whether the id of a record still names the browser of a job. `undefined` means that it could not run. */
export type RecordCheck = (record: BrowserRecord, folder: string) => boolean | undefined;

/**
 * The record check of a parent that started the browsers of a job. A child whose exit the parent has not read is the
 * browser of the record: the system cannot give its id to another process while the parent holds the process (Windows
 * keeps the handle open, POSIX keeps the zombie). A child whose exit the parent read is gone, so no kill. Only an id that
 * no child of the parent has goes to `fallback`, which lists the processes. On a loaded host a listing through PowerShell
 * takes seconds and blocks the event loop of the parent, so the reap avoids it when the parent knows the answer.
 */
export function parentRecordCheck(children: readonly BrowserProcess[], fallback: RecordCheck): RecordCheck {
  return (record, folder) => {
    const child = children.find((entry) => entry.pid === record.pid);
    if (child === undefined) return fallback(record, folder);
    return child.exitCode === null && child.signalCode === null;
  };
}
