/**
 * The USD sources of the mesh stage (design section "USD input"): the reader of a render request with the input type
 * `usda` or `usdz`. A `usda` source is text, and a `usdz` source is bytes. The reader takes no option. The warnings of
 * the reader go into the list of the caller.
 */
import { RenderError } from "../errors.ts";
import type { WorkerJob } from "../worker/protocol.ts";
import type { CadMesh } from "./read.ts";
import { readUsdc } from "./usdc.ts";
import { readUsda } from "./usda-mesh.ts";
import { readUsdz } from "./usdz-read.ts";

/** The input types that this module reads. */
export const USD_SOURCE_TYPES: readonly string[] = ["usda", "usdc", "usdz"];

/**
 * Reads the meshes of a render request with a USD source. A `usda` source is text: bytes reject with E_INPUT. A `usdz`
 * source is bytes: text rejects with E_INPUT. A USD source takes no option: each option rejects with E_INPUT. The
 * facet limit of the request bounds the reader. The warnings of the reader go into `warnings`, in the order of the
 * reader.
 */
export function readUsdRequest(request: WorkerJob["request"], warnings: string[] = []): CadMesh[] {
  for (const key of Object.keys(request.options)) throw new RenderError("E_INPUT", `${request.type} takes no option ${key}`);
  const { source } = request;
  const { maxCadFacets } = request.settings;
  if (request.type === "usdc") {
    if (typeof source === "string") throw new RenderError("E_INPUT", "usdc takes bytes, not text");
    const file = readUsdc(source, maxCadFacets);
    warnings.push(...file.warnings);
    return file.meshes;
  }
  if (request.type === "usdz") {
    if (typeof source === "string") throw new RenderError("E_INPUT", "usdz takes bytes, not text");
    const file = readUsdz(source, maxCadFacets);
    warnings.push(...file.warnings);
    return file.meshes;
  }
  if (typeof source !== "string") throw new RenderError("E_INPUT", "usda takes text, not bytes");
  const file = readUsda(source, maxCadFacets);
  warnings.push(...file.warnings);
  return file.meshes;
}
