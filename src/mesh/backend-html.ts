import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { render as renderGlb, type GlbDeps } from "./backend-glb.ts";
import { viewerPageHtml } from "./viewer.ts";

/**
 * Embed the GLB of a CAD document or mesh in a WebGL viewer page. The page uses the pinned fourJS Math
 * modules. The worker passes the same options as for GLB output.
 */
export async function render(request: WorkerJob["request"], deps: Partial<GlbDeps> = {}): Promise<BackendOutput> {
  const glb = await renderGlb(request, deps);
  const html = viewerPageHtml(glb.bytes, { title: `${request.type} model`, controls: true });
  return { bytes: new TextEncoder().encode(html), warnings: glb.warnings };
}
