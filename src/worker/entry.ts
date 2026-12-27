import type { RenderInputType } from "../types.ts";
import { parentPort, workerData } from "node:worker_threads";
import { RenderError, RENDER_ERROR_CODES, isRenderError, type RenderErrorCode } from "../errors.ts";
import type { BackendOutput, WorkerJob, WorkerMessage } from "./protocol.ts";
import { cappedDiagnostics, cappedWarnings } from "../diagnostics.ts";
import { setProfileRoot } from "../browser/profile.ts";
import { parentLauncher, setBrowserLauncher } from "../browser/launcher.ts";
import { stackOverflowError } from "../nesting.ts";
import { describeThrown } from "./thrown.ts";
import { installWasmLimit, type WasmLimit } from "./wasm-limit.ts";

/**
 * The worker side of a render. The worker loads the backend module, runs one request and posts one message. The message
 * holds the warnings and the diagnostics with the cap of the API, so that the structured clone of a long list stays small.
 * A backend error that is a RenderError keeps its code. A refused WebAssembly growth and a full call stack map to
 * E_LIMIT. Any other thrown value maps to E_INTERNAL, with a message that names its kind and its content.
 */
async function run(job: WorkerJob<RenderInputType>, wasm: WasmLimit | undefined): Promise<WorkerMessage> {
  try {
    const call = job.call === "check" ? "check" : "render";
    const mod = (await import(job.moduleUrl)) as Partial<Record<string, (req: WorkerJob<RenderInputType>["request"]) => BackendOutput | Promise<BackendOutput>>>;
    const run = mod[call];
    if (typeof run !== "function") {
      throw new RenderError("E_INTERNAL", `backend module ${job.moduleUrl} exports no ${call} function`);
    }
    const out = await run(job.request);
    return {
      ok: true,
      bytes: out.bytes,
      ...(out.restored && { restored: out.restored }),
      warnings: cappedWarnings(out.warnings ?? []),
      backend: out.backend,
      assets: out.assets,
      ...(out.diagnostics === undefined ? {} : { diagnostics: cappedDiagnostics(out.diagnostics) }),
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

const job = workerData as WorkerJob<RenderInputType>;
setProfileRoot(job.jobDir);
// The parent starts each browser, so that the parent reads its exit after this worker ends at any point.
if (parentPort !== null) setBrowserLauncher(parentLauncher(parentPort));
const wasm = job.maxMemoryMb === undefined ? undefined : installWasmLimit(job.maxMemoryMb);
const message = await run(job, wasm);
if (!message.ok && !(RENDER_ERROR_CODES as readonly string[]).includes(message.code)) {
  message.code = "E_INTERNAL" satisfies RenderErrorCode;
}
parentPort?.postMessage(message);
