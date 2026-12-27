import { LIMITS } from "../../../src/limits.ts";
import { readCad, type CadFormat, type CadProduct } from "../../../src/mesh/read.ts";
import { read3mf } from "../../../src/mesh/read-3mf.ts";
import { readGlb } from "../../../src/mesh/read-glb.ts";
import { readObj } from "../../../src/mesh/read-obj.ts";
import { readPly } from "../../../src/mesh/read-ply.ts";
import { readStl } from "../../../src/mesh/read-stl.ts";
import { buildUsdMeshes } from "../../../src/mesh/usda-mesh.ts";
import { parseUsda } from "../../../src/mesh/usda-parse.ts";
import { readUsdc } from "../../../src/mesh/usdc.ts";
import { readUsdz, readUsdzLayer } from "../../../src/mesh/usdz-read.ts";

const maxFacets = LIMITS.maxCadFacets.default;
const decoder = new TextDecoder("utf-8", { fatal: true });

function cad(format: CadFormat) {
  return async (bytes: Uint8Array) => {
    let product: CadProduct | undefined;
    const meshes = await readCad(format, bytes, "millimeter", root => { product = root; });
    return { product, meshes };
  };
}

// Only the USD text layer retains source lines and columns. Mesh positions are vertex coordinates.
export const positions: string[] = ["usda"];

export const geometry: Record<string, (bytes: Uint8Array) => unknown | Promise<unknown>> = {
  step: cad("step"),
  iges: cad("iges"),
  brep: cad("brep"),
  stl(bytes) {
    const warnings: string[] = [];
    return { meshes: readStl(bytes, maxFacets, warnings), warnings };
  },
  glb: bytes => ({ meshes: readGlb(bytes, maxFacets) }),
  obj: bytes => readObj(decoder.decode(bytes), maxFacets),
  "3mf": bytes => read3mf(bytes, maxFacets),
  ply: bytes => readPly(bytes, maxFacets, LIMITS.maxMemoryMb.default),
  usda(bytes) {
    // The mesh builder skips invisible prims. Keep the parsed layer as well.
    const layer = parseUsda(decoder.decode(bytes), maxFacets);
    return { layer, ...buildUsdMeshes(layer, maxFacets) };
  },
  usdc: bytes => readUsdc(bytes, maxFacets),
  usdz(bytes) {
    // Keep package metadata and the reader's warnings. The layer bytes belong to the input.
    const { name, others } = readUsdzLayer(bytes);
    return { name, others, ...readUsdz(bytes, maxFacets) };
  },
};
