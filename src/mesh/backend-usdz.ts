import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import type { GlbDeps } from "./backend-glb.ts";
import { renderUsd } from "./backend-usda.ts";

/**
 * Renders a CAD document, a STEP, IGES or BREP file, or an STL or glTF binary file, to a USD package. The worker calls
 * this function. The package is a ZIP archive with the USD text file as its one stored entry.
 */
export async function render(request: WorkerJob["request"], deps: Partial<GlbDeps> = {}): Promise<BackendOutput> {
  return renderUsd("usdz", request, deps);
}
