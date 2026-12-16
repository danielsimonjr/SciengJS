import { sanitizeSvg } from "../svg/safe.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import type { GlbDeps } from "./backend-glb.ts";
import { cadDrawingSvg } from "./backend-pdf.ts";

/**
 * Renders a CAD document, or a STEP, IGES or BREP file, to the SVG of the third-angle drawing. The worker calls this
 * function. The drawing is the one that the pdf render prints, with the same option title, the same limits and the
 * same warnings. No browser starts. The SVG goes through the shared sanitiser before it leaves the engine, and each
 * warning shows one time. The deps give the readers of a file; a test gives fake readers.
 */
export async function render(request: WorkerJob["request"], deps: Partial<GlbDeps> = {}): Promise<BackendOutput> {
  const drawing = await cadDrawingSvg(request, deps);
  const safe = sanitizeSvg(drawing.svg);
  const warnings = [...new Set([...drawing.warnings, ...safe.warnings])];
  return { bytes: new TextEncoder().encode(safe.svg), warnings };
}
