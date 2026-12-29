// Runs under Node 22+ against the BUILT package (dist/wasm/index.js) and assets/scieng-kernels.wasm.
import { test } from "node:test";
import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const distWasm = join(here, "..", "..", "dist", "wasm", "index.js");

test("node loads built dist/wasm/index.js and executes all 3 production SIMD kernels with exact JS parity", async () => {
  const wasm = await import(pathToFileURL(distWasm).href);
  assert.equal(wasm.isWasmKernelsAvailable(), true);

  // 1. Binary STL facet encoder
  const verts = 600;
  const facets = 600;
  const positions = new Float32Array(verts * 3);
  for (let i = 0; i < positions.length; i++) positions[i] = Math.sin(i * 0.27) * 25;
  const indices = new Uint32Array(facets * 3);
  for (let i = 0; i < indices.length; i++) indices[i] = (i * 5 + 1) % verts;
  const stlWasm = wasm.encodeStlFacets(positions, indices);
  const stlJs = wasm.encodeStlFacetsJs(positions, indices);
  assert.equal(stlWasm.ok, true);
  assert.equal(stlJs.ok, true);
  assert.deepEqual(stlWasm.bytes, stlJs.bytes);

  // 2. Mesh AABB + finiteness
  const boundsWasm = wasm.meshBoundsAndFinite(positions);
  const boundsJs = wasm.meshBoundsAndFiniteJs(positions);
  assert.deepEqual(boundsWasm, boundsJs);

  // 3. FITS stretch (linear, sqrt, log, asinh)
  const w = 100;
  const h = 100;
  const values = new Float64Array(w * h);
  for (let i = 0; i < values.length; i++) values[i] = i % 97 === 0 ? NaN : Math.cos(i * 0.05) * 100;
  for (const kind of ["linear", "sqrt", "log", "asinh"]) {
    const outWasm = wasm.stretchGreyPixels(values, w, h, -80, 80, kind);
    const outJs = wasm.stretchGreyPixelsJs(values, w, h, -80, 80, kind);
    assert.deepEqual(outWasm, outJs);
  }
});
