import { RenderError } from "../errors.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { type GlbDeps, readMeshes } from "./backend-glb.ts";
import type { LinearUnit } from "./read.ts";
import { USD_METERS_PER_UNIT, usdaByteLength, usdzByteLength, writeUsda, writeUsdz } from "./usd.ts";

/** The size bound and the writer of each USD output format. */
const WRITERS = { usda: { byteLength: usdaByteLength, write: writeUsda }, usdz: { byteLength: usdzByteLength, write: writeUsdz } };

/**
 * Renders a mesh source to one of the USD output formats. A package can select its up axis.
 * A STEP or IGES render takes linearUnit. The value of metersPerUnit follows linearUnit.
 * An output over maxMemoryMb rejects with E_LIMIT before the writer starts.
 */
export async function renderUsd(format: "usda" | "usdz", request: WorkerJob["request"], deps: Partial<GlbDeps> = {}): Promise<BackendOutput> {
  const warnings: string[] = [];
  const { upAxis = "Z", ...options } = request.options;
  if (format === "usdz" && upAxis !== "Y" && upAxis !== "Z") {
    throw new RenderError("E_INPUT", "usdz upAxis must be Y or Z");
  }
  const input = format === "usdz" ? { ...request, options } : request;
  const meshes = await readMeshes(input, deps, warnings);
  const unit = (request.options.linearUnit ?? "millimeter") as LinearUnit;
  const { byteLength, write } = WRITERS[format];
  const needed = byteLength(meshes);
  const limitBytes = Math.floor(request.settings.maxMemoryMb * 1048576);
  if (needed > limitBytes) {
    throw new RenderError("E_LIMIT", "the " + format + " output needs " + needed + " bytes; the limit is " + limitBytes + " bytes", { limit: "maxMemoryMb" });
  }
  return { bytes: write(meshes, { upAxis: upAxis === "Y" ? "Y" : "Z", metersPerUnit: USD_METERS_PER_UNIT[unit] }), warnings: warnings.length > 0 ? warnings : undefined };
}

/**
 * Renders a CAD document, a STEP, IGES or BREP file, or an STL or glTF binary file, to a USD text file. The worker
 * calls this function. The file keeps the colours and the names of the model, in millimetres with the Z axis up.
 */
export async function render(request: WorkerJob["request"], deps: Partial<GlbDeps> = {}): Promise<BackendOutput> {
  return renderUsd("usda", request, deps);
}
