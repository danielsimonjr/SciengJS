import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { checkSource } from "./stages.ts";

/**
 * The worker side of the call `check`. The worker calls this function in place of the `render` of a backend. The
 * output holds the diagnostics and no bytes. The reader of the stage gets the source as the request holds it: text, or
 * bytes for a byte source.
 */
export async function check(request: WorkerJob["request"]): Promise<BackendOutput> {
  const diagnostics = await checkSource(request.type, request.source, request.settings);
  return { bytes: new Uint8Array(0), diagnostics };
}
