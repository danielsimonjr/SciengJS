import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { type GlbDeps, readMeshes } from "./backend-glb.ts";
import type { LinearUnit } from "./read.ts";
import { writeU3d } from "./u3d.ts";
import { USD_METERS_PER_UNIT } from "./usd.ts";

/** Render the same triangle meshes and length units as the USD writer. */
export async function render(request: WorkerJob["request"], deps: Partial<GlbDeps> = {}): Promise<BackendOutput> {
  const warnings: string[] = [];
  const meshes = await readMeshes(request, deps, warnings);
  const unit = (request.options.linearUnit ?? "millimeter") as LinearUnit;
  const bytes = writeU3d(meshes, request.settings.maxMemoryMb, USD_METERS_PER_UNIT[unit]);
  return { bytes, warnings: warnings.length ? warnings : undefined };
}
