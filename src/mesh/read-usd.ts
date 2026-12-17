/**
 * The USD sources of the mesh stage (design section "USD input"): the reader of a render request with the input type
 * `usda`. The reader takes text and no option. The warnings of the reader go into the list of the caller.
 */
import { RenderError } from "../errors.ts";
import type { WorkerJob } from "../worker/protocol.ts";
import type { CadMesh } from "./read.ts";
import { readUsda } from "./usda-mesh.ts";

/** The input types that this module reads. */
export const USD_SOURCE_TYPES: readonly string[] = ["usda"];

/**
 * Reads the meshes of a render request with a USD source. A `usda` source is text: bytes reject with E_INPUT. A USD
 * source takes no option: each option rejects with E_INPUT. The facet limit of the request bounds the reader. The
 * warnings of the reader go into `warnings`, in the order of the reader.
 */
export function readUsdRequest(request: WorkerJob["request"], warnings: string[] = []): CadMesh[] {
  for (const key of Object.keys(request.options)) throw new RenderError("E_INPUT", `${request.type} takes no option ${key}`);
  if (typeof request.source !== "string") throw new RenderError("E_INPUT", "usda takes text, not bytes");
  const file = readUsda(request.source, request.settings.maxCadFacets);
  warnings.push(...file.warnings);
  return file.meshes;
}
