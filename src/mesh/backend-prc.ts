import { RenderError } from "../errors.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { type GlbDeps, readMeshes } from "./backend-glb.ts";
import { writePrc } from "./prc.ts";
import { readCad, type CadProduct, type LinearUnit } from "./read.ts";
import { USD_METERS_PER_UNIT } from "./usd.ts";

/** Reads mesh data and the CAD product tree and writes one tessellated PRC file. */
export async function prcScene(request: WorkerJob["request"], deps: Partial<GlbDeps> = {}) {
  let root: CadProduct | undefined;
  const warnings: string[] = [];
  const meshes = await readMeshes(request, {
    ...deps,
    readCad: (format, bytes, unit) => (deps.readCad ?? readCad)(format, bytes, unit, (tree) => { root = tree; }),
  }, warnings);
  const count = meshes.reduce((sum, m) => sum + m.indices.length / 3, 0);
  if (count > request.settings.maxCadFacets) throw new RenderError("E_LIMIT", "the PRC input exceeds the triangle limit", { limit: "maxCadFacets" });
  const unit = (request.options.linearUnit ?? "millimeter") as LinearUnit;
  const bytes = writePrc(meshes, USD_METERS_PER_UNIT[unit] * 1000, Math.floor(request.settings.maxMemoryMb * 1048576), root);
  return { bytes, meshes, warnings };
}

/** Return the standalone file without the mesh used by the PDF poster. */
export async function render(request: WorkerJob["request"], deps: Partial<GlbDeps> = {}): Promise<BackendOutput> {
  const { bytes, warnings } = await prcScene(request, deps);
  return { bytes, warnings: warnings.length ? warnings : undefined };
}
