import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { checkSource } from "./stages.ts";

/**
 * The worker side of the call `check`. The worker calls this function in place of the `render` of a backend. The
 * output holds the diagnostics and no bytes. A byte source has no check, so its text is never read.
 */
export async function check(request: WorkerJob["request"]): Promise<BackendOutput> {
  const source = typeof request.source === "string" ? request.source : "";
  const diagnostics = await checkSource(request.type, source, request.settings);
  return { bytes: new Uint8Array(0), diagnostics };
}
