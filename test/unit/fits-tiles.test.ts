import { expect, test } from "bun:test";
import { gzipSync } from "node:zlib";
import { checkSource } from "../../src/check/stages.ts";
import { chooseImage, readPlane } from "../../src/fits/image.ts";
import { readFits } from "../../src/fits/reader.ts";
import { renderFitsPng } from "../../src/fits/render.ts";
import { decodeRice } from "../../src/fits/rice.ts";
import { imageFile } from "../support/fits-files.ts";
import { tiled } from "../support/fits-tiles.ts";
import { renderIsolated } from "../support/test-registry.ts";

const read = (bytes: Uint8Array, plane?: number) => readPlane(bytes, chooseImage(readFits(bytes), { plane }));
const values = (bytes: Uint8Array, plane?: number) => [...read(bytes, plane).values];
const limits = { maxMathChars: 8000, maxChemChars: 1000, maxCadNodes: 1000, maxCadFacets: 1000 };

test("both Gzip methods read P and Q descriptors, the heap gap and the edge tile", async () => {
  const plain = imageFile(16, [3, 2], [1, 2, 3, 4, 5, 6]);
  for (const method of ["GZIP_1", "GZIP_2"]) {
    for (const q of [true, false]) {
      const bytes = tiled({ method, q });
      expect(values(bytes)).toEqual(values(plain));
      expect(renderFitsPng(bytes, { hdu: 1 }, 64).png).toEqual(renderFitsPng(plain, {}, 64).png);
      expect(await checkSource("fits", bytes, limits)).toEqual([]);
    }
  }
  const result = await renderIsolated({ type: "fits", source: tiled(), format: "json" });
  const header = JSON.parse(new TextDecoder().decode(result.bytes)).units[1];
  expect(header.kind).toBe("bintable");
  expect(header.cards.some((c: {keyword: string}) => c.keyword === "ZIMAGE")).toBe(true);
});

test("a tile can span several planes and unquantized floating point samples", () => {
  const data = [[1,2,4,5,11,12,14,15], [3,6,13,16]];
  const source = tiled({ cube: true, bitpix: -64, values: data, method: "GZIP_2" });
  expect(values(source, 2)).toEqual([11,12,13,14,15,16]);
});

test("Rice packet vectors from CFITSIO include negative differences, all-equal blocks and raw blocks", () => {
  const rice = (hex: string, count: number, bytes: number) => [...decodeRice(Buffer.from(hex, "hex"), count, bytes, 32)];
  expect(rice("0700", 5, 1)).toEqual([7,7,7,7,7]);
  expect(rice("0056900b", 6, 1)).toEqual([0,255,0,1,8,7]);
  expect(rice("00002b480580", 6, 2)).toEqual([0,-1,0,1,8,7]);
  expect(rice("0000000015a402c0", 6, 4)).toEqual([0,-1,0,1,8,7]);
  expect(rice("0000f00008000800100020", 4, 2)).toEqual([0,16384,-1,0]);
  expect(rice("00000000d000000004000000040000000800000010", 4, 4)).toEqual([0,1073741824,-1,0]);
  expect(values(tiled({ method: "RICE_1", width: 2, data: [Buffer.from("00011924", "hex")] }))).toEqual([1,2,3,4]);
  for (const bad of ["", "0001", "000119", "00011925", "0001192400", "00010001"]) {
    expect(() => rice(bad, 4, 2)).toThrow(/Rice/);
  }
});

test("quantized images use scale, zero, blank, dither, special zero and fallback Gzip", () => {
  expect(values(tiled({ quantize: "NO_DITHER" }))).toEqual([12,14,16,18,20,22]);
  const input = [[1, -2147483648, -2147483647, 5], [3, 6]];
  const dither = values(tiled({ quantize: "SUBTRACTIVE_DITHER_2", values: input }));
  expect(dither[1]).toBeNaN();
  expect(dither[3]).toBe(0);
  const normal = values(tiled({ quantize: "SUBTRACTIVE_DITHER_1" }));
  expect(normal[0]).toBeCloseTo(12.999984347, 6);
  expect(normal[1]).toBeCloseTo(14.7369244, 6);
  expect(normal[4]).toBe(dither[4]);
  expect(values(tiled({ quantize: "NO_DITHER", fallback: true, q: true }))).toEqual([1,2,3,4,5,6]);
});

test("tile descriptors and codec bounds reject before an oversized decode", async () => {
  for (const offset of [-1, 1, 2000000000]) {
    const bytes = tiled({ offset });
    expect(() => values(bytes)).toThrow(/heap/);
    expect((await checkSource("fits", bytes, limits))[0]?.code).toBe("E_INPUT");
  }
  for (const method of ["HCOMPRESS_1", "PLIO_1"]) {
    expect(() => values(tiled({ method }))).toThrow(method);
  }
  expect(() => values(tiled({ width: 100 }))).toThrow(/row/);
  expect(() => values(tiled({ data: [gzipSync(new Uint8Array(5)), gzipSync(new Uint8Array(4))] }))).toThrow(/Gzip/);
  expect(() => values(tiled({ data: [gzipSync(new Uint8Array(10000)), gzipSync(new Uint8Array(4))] }))).toThrow(/Gzip/);
  expect(() => renderFitsPng(tiled(), {}, 0.00011)).toThrow(/memory/);
});
