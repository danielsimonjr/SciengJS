import { RenderError } from "../errors.ts";
import { STRUCTURE_VERSION, type SolidStructure } from "../structure/types.ts";
import { writeStructure } from "../structure/write.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { readCadRequest } from "./backend-glb.ts";
import { sizeCad } from "./cad-build.ts";
import { assertFinite } from "./finite.ts";
import { solidNodes } from "./structure.ts";

/**
 * Renders a CAD document to json: the solid schema of the structure output. The output gives the CSG tree as a flat
 * node list, and the bounds, the volume and the area of the built solid. The backend takes no options. A value of the
 * solid that is not finite rejects with E_INPUT. The worker calls this function for the cad:json pair.
 */
export async function render(request: WorkerJob["request"], deps: { size?: typeof sizeCad } = {}): Promise<BackendOutput> {
  const names = Object.keys(request.options);
  if (names.length > 0) {
    throw new RenderError("E_INPUT", `cad to json takes no options; got ${names.join(", ")}`);
  }
  const document = readCadRequest(request);
  const size = await (deps.size ?? sizeCad)(document, request.settings.maxCadFacets);
  assertFinite("json", "the bounding box minimum", size.min);
  assertFinite("json", "the bounding box maximum", size.max);
  assertFinite("json", "the volume and the area", [size.volume, size.area]);
  const structure: SolidStructure = {
    schema: "solid",
    version: STRUCTURE_VERSION,
    source: "cad",
    nodes: solidNodes(document),
    bounds: { min: size.min, max: size.max },
    volume: size.volume,
    area: size.area,
  };
  const out = writeStructure(structure, request.settings.maxMemoryMb);
  return { bytes: out.bytes, warnings: out.warnings };
}
