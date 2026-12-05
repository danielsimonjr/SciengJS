// One case of the small stack test. Start it as `node --stack-size=<kb> cad-small-stack.mjs <kind> <depth>`.
// kind is `control` (a plain recursion of <depth> calls), `check-<shape>` or `build-<shape>`. The script prints one JSON line.
import { deep } from "./cad-deep.ts";
import { buildCad } from "../../src/mesh/cad-build.ts";
import { checkCadDocument } from "../../src/mesh/cad-document.ts";

const [kind, depthText] = process.argv.slice(2);
const depth = Number(depthText);
const limits = { maxNodes: 1_000_000, maxFacets: 2_000_000 };
const out = { control: "none", ok: false };

function recurse(n) {
  return n === 0 ? 0 : 1 + recurse(n - 1);
}

try {
  if (kind === "control") {
    try {
      recurse(depth);
    } catch (error) {
      out.control = error instanceof RangeError ? "RangeError" : String(error);
    }
    out.ok = true;
  } else if (kind.startsWith("check-")) {
    out.nodes = checkCadDocument(deep(kind.slice(6), depth), limits).nodes;
    out.ok = true;
  } else {
    const checked = checkCadDocument(deep(kind.slice(6), depth), limits);
    const { mesh } = await buildCad(checked.document, limits.maxFacets);
    out.triangles = mesh.indices.length / 3;
    out.ok = true;
  }
} catch (error) {
  out.error = `${error?.name}: ${error?.message}`.slice(0, 200);
}
console.log(JSON.stringify(out));
