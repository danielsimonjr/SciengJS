import { parentPort, workerData } from "node:worker_threads";
import { RenderError, RENDER_ERROR_CODES, isRenderError, type RenderErrorCode } from "../errors.ts";
import type { BackendOutput, PooledWorkerInit, WorkerInputType, WorkerJob, WorkerMessage } from "./protocol.ts";
import { cappedDiagnostics, cappedWarnings } from "../diagnostics.ts";
import { stackOverflowError } from "../nesting.ts";
import { describeThrown } from "./thrown.ts";
import { installWasmLimit, type WasmLimit } from "./wasm-limit.ts";

type BackendModule = Partial<Record<string, (req: WorkerJob<WorkerInputType>["request"]) => BackendOutput | Promise<BackendOutput>>>;

const moduleCache = new Map<string, BackendModule>();

async function loadBackend(moduleUrl: string): Promise<BackendModule> {
  let mod = moduleCache.get(moduleUrl);
  if (mod === undefined) {
    mod = (await import(moduleUrl)) as BackendModule;
    moduleCache.set(moduleUrl, mod);
  }
  return mod;
}

/**
 * The worker side of a render. The worker loads the backend module, runs one request and posts one message. The message
 * holds the warnings and the diagnostics with the cap of the API, so that the structured clone of a long list stays small.
 * A backend error that is a RenderError keeps its code. A refused WebAssembly growth and a full call stack map to
 * E_LIMIT. Any other thrown value maps to E_INTERNAL, with a message that names its kind and its content.
 */
async function run(job: WorkerJob<WorkerInputType>, wasm: WasmLimit | undefined, reportWasmBytes: boolean): Promise<WorkerMessage> {
  try {
    const call = job.call === "check" ? "check" : "render";
    const mod = await loadBackend(job.moduleUrl);
    const fn = mod[call];
    if (typeof fn !== "function") {
      throw new RenderError("E_INTERNAL", `backend module ${job.moduleUrl} exports no ${call} function`);
    }
    const out = await fn(job.request);
    return {
      ok: true,
      bytes: out.bytes,
      ...(out.restored && { restored: out.restored }),
      warnings: cappedWarnings(out.warnings ?? []),
      backend: out.backend,
      assets: out.assets,
      ...(out.diagnostics === undefined ? {} : { diagnostics: cappedDiagnostics(out.diagnostics) }),
      ...(reportWasmBytes && wasm !== undefined ? { wasmBytes: wasm.bytes() } : {}),
    };
  } catch (err) {
    if (wasm?.tripped()) {
      return { ok: false, code: "E_LIMIT", limit: "maxMemoryMb", message: `render exceeded the WebAssembly memory limit of ${wasm.limitMb} MB` };
    }
    const overflow = stackOverflowError(err);
    if (overflow !== undefined) return { ok: false, code: overflow.code, limit: overflow.limit, message: overflow.message };
    if (isRenderError(err)) {
      return { ok: false, code: err.code, limit: err.limit, message: err.message, line: err.line, column: err.column };
    }
    return { ok: false, code: "E_INTERNAL", message: describeThrown(err) };
  }
}

function isWholeArrayBuffer(view: Uint8Array): view is Uint8Array<ArrayBuffer> {
  return view.buffer instanceof ArrayBuffer && view.byteOffset === 0 && view.byteLength === view.buffer.byteLength;
}

function postReply(message: WorkerMessage): void {
  if (!message.ok && !(RENDER_ERROR_CODES as readonly string[]).includes(message.code)) {
    message.code = "E_INTERNAL" satisfies RenderErrorCode;
  }
  if (message.ok) {
    const assets = message.assets;
    if (assets === undefined || assets.length === 0) {
      if (isWholeArrayBuffer(message.bytes)) {
        parentPort?.postMessage(message, [message.bytes.buffer]);
        return;
      }
    } else {
      const buffers = new Set<ArrayBuffer>();
      if (isWholeArrayBuffer(message.bytes)) buffers.add(message.bytes.buffer);
      for (let i = 0; i < assets.length; i++) {
        const bytes = assets[i]!.bytes;
        if (isWholeArrayBuffer(bytes)) buffers.add(bytes.buffer);
      }
      if (buffers.size > 0) {
        parentPort?.postMessage(message, [...buffers]);
        return;
      }
    }
  }
  parentPort?.postMessage(message);
}

const init = workerData as WorkerJob<WorkerInputType> | PooledWorkerInit;
if ("pooled" in init && init.pooled === true) {
  const wasm = installWasmLimit(init.maxMemoryMb);
  parentPort?.on("message", (job: WorkerJob<WorkerInputType>) => {
    void run(job, wasm, true).then(postReply);
  });
} else {
  const job = init as WorkerJob<WorkerInputType>;
  if (job.jobDir !== undefined) {
    const { setProfileRoot } = await import("../browser/profile.ts");
    setProfileRoot(job.jobDir);
  }
  // The parent starts each browser, so that the parent reads its exit after this worker ends at any point.
  if (parentPort !== null) {
    const { parentLauncher, setBrowserLauncher } = await import("../browser/launcher.ts");
    setBrowserLauncher(parentLauncher(parentPort));
  }
  const wasm = job.maxMemoryMb === undefined ? undefined : installWasmLimit(job.maxMemoryMb);
  const message = await run(job, wasm, false);
  postReply(message);
}
