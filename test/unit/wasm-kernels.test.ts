import { afterEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { greyPixels } from "../../src/fits/stretch.ts";
import { writeGlb } from "../../src/mesh/glb.ts";
import { writeStl } from "../../src/mesh/stl.ts";
import {
  encodeStlFacets,
  encodeStlFacetsJs,
  getWasmKernels,
  initWasmKernels,
  initWasmKernelsAsync,
  isWasmKernelsAvailable,
  KERNELS_WASM_FILE,
  MESH_BOUNDS_WASM_MIN_VERTS,
  meshBoundsAndFinite,
  meshBoundsAndFiniteJs,
  resetWasmKernels,
  setWasmKernelsEnabled,
  STL_WASM_MIN_FACETS,
  STRETCH_WASM_MIN_PIXELS,
  stretchGreyPixels,
  stretchGreyPixelsJs,
  type WasmStretchKind,
} from "../../src/wasm/index.ts";

const WASM_PATH = join(import.meta.dir, "..", "..", "assets", KERNELS_WASM_FILE);
const SRC_WASM_DIR = join(import.meta.dir, "..", "..", "src", "wasm");

afterEach(() => {
  resetWasmKernels();
});

describe("wasm kernel loader & lifecycle", () => {
  test("auto-loads compiled SIMD kernels and reuses scratch memory", () => {
    resetWasmKernels();
    expect(isWasmKernelsAvailable()).toBe(true);
    const state = getWasmKernels();
    expect(state).toBeDefined();
    const base1 = state!.ensureScratch(4096);
    const base2 = state!.ensureScratch(8192);
    expect(base1).toBeGreaterThan(0);
    expect(base2).toBe(base1);
  });

  test("explicit sync/async init with bytes and WebAssembly.Module succeeds", async () => {
    const bytes = new Uint8Array(readFileSync(WASM_PATH));
    resetWasmKernels();
    expect(initWasmKernels(bytes)).toBe(true);
    expect(isWasmKernelsAvailable()).toBe(true);

    resetWasmKernels();
    const mod = new WebAssembly.Module(bytes);
    expect(initWasmKernels(mod)).toBe(true);
    expect(isWasmKernelsAvailable()).toBe(true);

    resetWasmKernels();
    expect(await initWasmKernelsAsync(bytes)).toBe(true);
    expect(isWasmKernelsAvailable()).toBe(true);

    resetWasmKernels();
    expect(await initWasmKernelsAsync()).toBe(true);
    expect(isWasmKernelsAvailable()).toBe(true);
  });

  test("invalid bytes fail gracefully and disabled mode forces pure-JS fallback", () => {
    resetWasmKernels();
    expect(initWasmKernels(new Uint8Array([0, 1, 2, 3]))).toBe(false);

    resetWasmKernels();
    setWasmKernelsEnabled(false);
    expect(getWasmKernels()).toBeUndefined();
    expect(isWasmKernelsAvailable()).toBe(false);
    // Kernels still produce exact results when WASM is disabled.
    const pos = new Float32Array(1800);
    for (let i = 0; i < pos.length; i++) pos[i] = i - 500;
    const res = meshBoundsAndFinite(pos);
    expect(res).toEqual(meshBoundsAndFiniteJs(pos));
  });

  test("browser compatibility: src/wasm/ holds zero top-level node:* imports", () => {
    for (const file of ["loader.ts", "kernels.ts", "index.ts"]) {
      const text = readFileSync(join(SRC_WASM_DIR, file), "utf8");
      expect(text).not.toMatch(/^\s*import\s+[^;]*["']node:/m);
    }
  });
});

describe("encodeStlFacets", () => {
  test("is bit-identical to writeStl and pure-JS encoder above and below crossover", () => {
    for (const facets of [10, STL_WASM_MIN_FACETS - 1, STL_WASM_MIN_FACETS, 2000]) {
      const verts = Math.max(16, facets);
      const positions = new Float32Array(verts * 3);
      for (let i = 0; i < positions.length; i++) {
        positions[i] = Math.sin(i * 0.37) * 50;
      }
      const indices = new Uint32Array(facets * 3);
      for (let t = 0; t < facets; t++) {
        indices[t * 3] = t % verts;
        indices[t * 3 + 1] = (t * 3 + 1) % verts;
        indices[t * 3 + 2] = (t * 7 + 2) % verts;
      }
      // Make facet 0 degenerate (zero-area) and facet 1 tiny (sub-normal scale)
      indices[0] = 0;
      indices[1] = 0;
      indices[2] = 0;
      positions[3] = 1e-22;
      positions[4] = 0;
      positions[5] = 0;
      positions[6] = 0;
      positions[7] = 1e-22;
      positions[8] = 0;
      indices[3] = 0;
      indices[4] = 1;
      indices[5] = 2;

      const wasmRes = encodeStlFacets(positions, indices);
      const jsRes = encodeStlFacetsJs(positions, indices);
      expect(wasmRes.ok).toBe(true);
      expect(jsRes.ok).toBe(true);
      if (wasmRes.ok && jsRes.ok) {
        expect(Buffer.compare(wasmRes.bytes, jsRes.bytes)).toBe(0);
        // Compare against src/mesh/stl.ts writeStl facet payload (after 84-byte header)
        const stl = writeStl([{ name: "m", positions, normals: undefined, indices, faces: [] }]);
        expect(Buffer.compare(wasmRes.bytes, stl.subarray(84))).toBe(0);
      }
    }
  });

  test("writes into caller-provided dest at destOffset (84-byte STL header offset)", () => {
    const facets = STL_WASM_MIN_FACETS + 17;
    const positions = new Float32Array(facets * 3);
    for (let i = 0; i < positions.length; i++) positions[i] = Math.cos(i * 0.21) * 10;
    const indices = new Uint32Array(facets * 3);
    for (let i = 0; i < indices.length; i++) indices[i] = i % facets;

    const dest = new Uint8Array(84 + facets * 50);
    dest[0] = 0x42;
    const res = encodeStlFacets(positions, indices, dest, 84);
    expect(res.ok).toBe(true);
    expect(dest[0]).toBe(0x42);
    const ref = encodeStlFacetsJs(positions, indices);
    expect(ref.ok).toBe(true);
    if (ref.ok) {
      expect(Buffer.compare(dest.subarray(84), ref.bytes)).toBe(0);
    }
  });

  test("reports exact badIndex on out-of-bounds vertex index in all 3 triangle slots", () => {
    const facets = STL_WASM_MIN_FACETS + 10;
    const verts = 100;
    const positions = new Float32Array(verts * 3);
    for (const slot of [0, 1, 2]) {
      const indices = new Uint32Array(facets * 3);
      const badIdx = (facets - 3) * 3 + slot;
      indices[badIdx] = verts;
      const wasmRes = encodeStlFacets(positions, indices);
      const jsRes = encodeStlFacetsJs(positions, indices);
      expect(wasmRes).toEqual({ ok: false, badIndex: badIdx });
      expect(jsRes).toEqual({ ok: false, badIndex: badIdx });
    }
  });
});

describe("meshBoundsAndFinite", () => {
  test("matches pure-JS bit-for-bit across odd/even vertex counts and empty input", () => {
    expect(meshBoundsAndFinite(new Float32Array(0))).toEqual({
      finite: true,
      min: [Infinity, Infinity, Infinity],
      max: [-Infinity, -Infinity, -Infinity],
    });

    for (const verts of [1, 17, MESH_BOUNDS_WASM_MIN_VERTS - 1, MESH_BOUNDS_WASM_MIN_VERTS, 1001, 1002, 1003, 5000]) {
      const pos = new Float32Array(verts * 3);
      for (let i = 0; i < pos.length; i++) pos[i] = Math.sin(i * 0.19) * 1000 - 12.5;
      expect(meshBoundsAndFinite(pos)).toEqual(meshBoundsAndFiniteJs(pos));
    }
  });

  test("returns exact first non-finite index for NaN, +Infinity, -Infinity in SIMD body and tail", () => {
    const verts = MESH_BOUNDS_WASM_MIN_VERTS + 19; // non-multiple of 4 to cover tail too
    for (const badVal of [NaN, Infinity, -Infinity]) {
      for (const badIndex of [0, 1, 11, 12, 37, verts * 3 - 4, verts * 3 - 1]) {
        const pos = new Float32Array(verts * 3);
        pos[badIndex] = badVal;
        expect(meshBoundsAndFinite(pos)).toEqual({ finite: false, badIndex });
        expect(meshBoundsAndFiniteJs(pos)).toEqual({ finite: false, badIndex });
      }
    }
  });
});

describe("stretchGreyPixels", () => {
  const kinds: readonly WasmStretchKind[] = ["linear", "sqrt", "log", "asinh"];

  test("is bit-identical to src/fits/stretch.ts greyPixels across all 4 stretch kinds, odd widths, NaN/Inf, and boundaries", () => {
    for (const [w, h] of [
      [17, 13],
      [64, 64],
      [101, 99], // odd width exercises SIMD 4-wide loop + scalar tail
      [256, 256],
    ]) {
      const n = w * h;
      const values = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        if (i % 193 === 0) values[i] = NaN;
        else if (i % 197 === 0) values[i] = Infinity;
        else if (i % 199 === 0) values[i] = -Infinity;
        else values[i] = Math.sin(i * 0.031) * 150 + 50;
      }
      // Inject exact half-integer boundaries for linear stretch
      const lim = Math.min(256, n);
      for (let k = 0; k < lim; k++) {
        values[k] = -50 + ((k + 0.5) / 255) * 200;
      }

      for (const kind of kinds) {
        const ref = greyPixels(values, w, h, { low: -50, high: 150 }, kind);
        const jsOut = stretchGreyPixelsJs(values, w, h, -50, 150, kind);
        const wasmOut = stretchGreyPixels(values, w, h, -50, 150, kind);
        expect(Buffer.compare(jsOut, ref)).toBe(0);
        expect(Buffer.compare(wasmOut, ref)).toBe(0);
      }
    }
  });

  test("handles degenerate limits (low >= high) and empty images", () => {
    const values = new Float64Array(STRETCH_WASM_MIN_PIXELS).fill(42);
    const out = stretchGreyPixels(values, 64, 64, 10, 10, "linear");
    expect(out.length).toBe(4096);
    expect(out.every((v) => v === 0)).toBe(true);
    expect(stretchGreyPixels(new Float64Array(0), 0, 0, 0, 1, "linear").length).toBe(0);
  });
});

describe("Phase 2A: writeStl and writeGlb WASM/JS parity", () => {
  function makeTestMesh(name: string, verts: number, facets: number, withColors = false) {
    const positions = new Float32Array(verts * 3);
    const normals = new Float32Array(verts * 3);
    const colors = withColors ? new Float32Array(verts * 3) : undefined;
    for (let i = 0; i < verts; i++) {
      positions[i * 3] = Math.sin(i * 0.17) * 50;
      positions[i * 3 + 1] = Math.cos(i * 0.13) * 50;
      positions[i * 3 + 2] = Math.sin(i * 0.09 + 0.5) * 25;
      normals[i * 3] = 0;
      normals[i * 3 + 1] = 0;
      normals[i * 3 + 2] = 1;
      if (colors !== undefined) {
        colors[i * 3] = 0.2;
        colors[i * 3 + 1] = 0.5;
        colors[i * 3 + 2] = 0.8;
      }
    }
    const indices = new Uint32Array(facets * 3);
    for (let t = 0; t < facets; t++) {
      indices[t * 3] = (t * 3) % verts;
      indices[t * 3 + 1] = (t * 3 + 1) % verts;
      indices[t * 3 + 2] = (t * 3 + 2) % verts;
    }
    return { name, positions, normals, colors, indices, faces: [] };
  }

  test("writeStl produces bit-identical bytes with WASM enabled vs disabled (small, large, multi-mesh)", () => {
    const small = makeTestMesh("small", 40, 50);
    const large = makeTestMesh("large", 1200, 2000);
    const second = makeTestMesh("second", 600, 800);

    for (const input of [[small], [large], [small, large], [large, second]]) {
      setWasmKernelsEnabled(true);
      const wasmBytes = writeStl(input);
      setWasmKernelsEnabled(false);
      const jsBytes = writeStl(input);
      expect(Buffer.compare(wasmBytes, jsBytes)).toBe(0);
    }
  });

  test("writeGlb produces bit-identical bytes with WASM enabled vs disabled (small, large, normals, colors)", () => {
    const small = makeTestMesh("small", 40, 50, false);
    const large = makeTestMesh("large", 1500, 2000, false);
    const colored = makeTestMesh("colored", 1000, 1200, true);

    for (const input of [[small], [large], [colored], [small, large]]) {
      setWasmKernelsEnabled(true);
      const wasmBytes = writeGlb(input);
      setWasmKernelsEnabled(false);
      const jsBytes = writeGlb(input);
      expect(Buffer.compare(wasmBytes, jsBytes)).toBe(0);
    }
  });

  test("writeStl and writeGlb throw identical E_INPUT messages with WASM enabled vs disabled", () => {
    const catchMsg = (fn: () => void): string => {
      try {
        fn();
        return "NO_ERROR";
      } catch (err) {
        return err instanceof Error ? err.message : String(err);
      }
    };

    // 1. writeStl non-finite position
    const badPos = makeTestMesh("badPos", 700, 600);
    badPos.positions[1505] = Infinity;
    setWasmKernelsEnabled(true);
    const stlPosWasm = catchMsg(() => writeStl([badPos]));
    setWasmKernelsEnabled(false);
    const stlPosJs = catchMsg(() => writeStl([badPos]));
    expect(stlPosWasm).toBe(stlPosJs);
    expect(stlPosWasm).toContain("positions[1505] = Infinity");

    // 2. writeStl OOB vertex index (single mesh)
    const badIdx = makeTestMesh("badIdx", 700, 600);
    badIdx.indices[1499] = 700;
    setWasmKernelsEnabled(true);
    const stlIdxWasm = catchMsg(() => writeStl([badIdx]));
    setWasmKernelsEnabled(false);
    const stlIdxJs = catchMsg(() => writeStl([badIdx]));
    expect(stlIdxWasm).toBe(stlIdxJs);
    expect(stlIdxWasm).toContain("indices[1499] = 700");

    // 3. writeStl cross-mesh error precedence (mesh 0 OOB index before mesh 1 NaN position)
    const badPos2 = makeTestMesh("badPos2", 700, 600);
    badPos2.positions[10] = NaN;
    setWasmKernelsEnabled(true);
    const crossWasm = catchMsg(() => writeStl([badIdx, badPos2]));
    setWasmKernelsEnabled(false);
    const crossJs = catchMsg(() => writeStl([badIdx, badPos2]));
    expect(crossWasm).toBe(crossJs);
    expect(crossWasm).toContain('mesh "badIdx" indices[1499]');

    // 4. writeGlb NaN in positions, normals, colors
    for (const field of ["positions", "normals", "colors"] as const) {
      const m = makeTestMesh("glbBad", 700, 600, field === "colors");
      m[field]![1600] = NaN;
      setWasmKernelsEnabled(true);
      const glbWasm = catchMsg(() => writeGlb([m]));
      setWasmKernelsEnabled(false);
      const glbJs = catchMsg(() => writeGlb([m]));
      expect(glbWasm).toBe(glbJs);
      expect(glbWasm).toContain("[1600] = NaN");
    }
  });
});

describe("Phase 2B: greyPixels WASM SIMD+LUT vs Track-A JS LUT parity", () => {
  const kinds: readonly WasmStretchKind[] = ["linear", "sqrt", "log", "asinh"];

  test("greyPixels produces bit-identical bytes with WASM enabled vs disabled across all 4 stretches and edge cases", () => {
    for (const [w, h] of [
      [17, 13],
      [64, 64],
      [101, 99],
      [256, 256],
    ]) {
      const n = w * h;
      const values = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        if (i % 193 === 0) values[i] = NaN;
        else if (i % 197 === 0) values[i] = Infinity;
        else if (i % 199 === 0) values[i] = -Infinity;
        else if (i % 17 === 0) values[i] = -50 + (i % 50) * 1e-4; // exercise fine region (0, 1/64)
        else values[i] = Math.sin(i * 0.031) * 150 + 50;
      }
      for (let k = 0; k < Math.min(256, n); k++) {
        values[k] = -50 + ((k + 0.5) / 255) * 200;
      }

      for (const kind of kinds) {
        setWasmKernelsEnabled(true);
        const wasmOut = greyPixels(values, w, h, { low: -50, high: 150 }, kind);
        setWasmKernelsEnabled(false);
        const jsOut = greyPixels(values, w, h, { low: -50, high: 150 }, kind);
        expect(Buffer.compare(wasmOut, jsOut)).toBe(0);
      }
    }
  });

  test("greyPixels matches JS on extreme spans (overflowing span=Infinity and tiny span=1e-300)", () => {
    const w = 64;
    const h = 64;
    const n = w * h;
    const huge = new Float64Array(n);
    const tiny = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      huge[i] = (i / n - 0.5) * 2e307;
      tiny[i] = (i / n) * 1e-300;
    }
    for (const kind of kinds) {
      setWasmKernelsEnabled(true);
      const wHuge = greyPixels(huge, w, h, { low: -1e308, high: 1e308 }, kind);
      const wTiny = greyPixels(tiny, w, h, { low: 0, high: 1e-300 }, kind);
      setWasmKernelsEnabled(false);
      const jHuge = greyPixels(huge, w, h, { low: -1e308, high: 1e308 }, kind);
      const jTiny = greyPixels(tiny, w, h, { low: 0, high: 1e-300 }, kind);
      expect(Buffer.compare(wHuge, jHuge)).toBe(0);
      expect(Buffer.compare(wTiny, jTiny)).toBe(0);
    }
  });
});
