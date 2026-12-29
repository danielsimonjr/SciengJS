/** The PNG writer of the FITS stage: the bytes of each chunk, the CRC-32 and the image data. */
import { describe, expect, test } from "bun:test";
import { crc32 as zlibCrc32 } from "node:zlib";
import { crc32, writeGreyPng } from "../../src/fits/png.ts";
import { crc32Fallback } from "../../src/mesh/zip.ts";
import { ascii } from "../support/fits-files.ts";
import { decodeGreyPng } from "../support/fits-png.ts";
import { rejection } from "../support/rejections.ts";

const hex = (bytes: Uint8Array): string => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join(" ");

describe("crc32", () => {
  test("the check value of the standard, the empty input and the IEND chunk", () => {
    expect(crc32(ascii("123456789"))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array(0))).toBe(0);
    expect(crc32(ascii("IEND"))).toBe(0xae426082);
    expect(crc32(new Uint8Array([0]))).toBe(0xd202ef8d);
    expect(crc32(new Uint8Array([255]))).toBe(0xff000000);
  });
  test("it agrees with the CRC-32 of node:zlib on each byte value", () => {
    const all = Uint8Array.from({ length: 1024 }, (_, i) => (i * 7) & 0xff);
    expect(crc32(all)).toBe(zlibCrc32(all));
    // The portable path handles the final zero to three bytes separately.
    for (let n = 0; n <= all.length; n++) {
      const part = all.subarray(0, n);
      expect(crc32Fallback(part)).toBe(zlibCrc32(part));
    }
    for (let b = 0; b < 256; b++) expect(crc32(new Uint8Array([b, 255 - b]))).toBe(zlibCrc32(new Uint8Array([b, 255 - b])));
  });
});

describe("writeGreyPng", () => {
  // The image is made in each test, so that a fault of the writer fails the test that reads it.
  const small = (): Uint8Array => writeGreyPng(2, 3, new Uint8Array([0, 255, 128, 1, 7, 9]));
  test("the signature, the IHDR chunk and the IEND chunk have their fixed bytes", () => {
    const png = small();
    expect(hex(png.subarray(0, 8))).toBe("89 50 4e 47 0d 0a 1a 0a");
    expect(hex(png.subarray(8, 29))).toBe("00 00 00 0d 49 48 44 52 00 00 00 02 00 00 00 03 08 00 00 00 00");
    expect(new DataView(png.buffer, png.byteOffset).getUint32(29)).toBe(zlibCrc32(png.subarray(12, 29)));
    expect(hex(png.subarray(png.byteLength - 12))).toBe("00 00 00 00 49 45 4e 44 ae 42 60 82");
  });
  test("the IDAT chunk follows IHDR and holds the rows with the filter 0", () => {
    const png = small();
    const view = new DataView(png.buffer, png.byteOffset);
    const length = view.getUint32(33);
    expect(hex(png.subarray(37, 41))).toBe("49 44 41 54");
    expect(png.byteLength).toBe(8 + 25 + 12 + length + 12);
    const decoded = decodeGreyPng(png);
    expect(decoded.chunks).toEqual(["IHDR", "IDAT", "IEND"]);
    expect([decoded.width, decoded.height]).toEqual([2, 3]);
    expect([...decoded.pixels]).toEqual([0, 255, 128, 1, 7, 9]);
  });
  test("a larger image comes back with each pixel", () => {
    const pixels = Uint8Array.from({ length: 300 * 200 }, (_, i) => (i * 31 + (i >> 8)) & 0xff);
    const decoded = decodeGreyPng(writeGreyPng(300, 200, pixels));
    expect([decoded.width, decoded.height]).toEqual([300, 200]);
    expect(Buffer.from(decoded.pixels).equals(Buffer.from(pixels))).toBe(true);
  });
  test("a width over 16 bits keeps its high bytes", () => {
    const decoded = decodeGreyPng(writeGreyPng(70000, 1, new Uint8Array(70000).fill(3)));
    expect([decoded.width, decoded.height, decoded.pixels[69999]]).toEqual([70000, 1, 3]);
  });
  test("a size that is not a positive integer, and a pixel count that differs, reject with E_INTERNAL", () => {
    for (const [w, h, n] of [[0, 1, 0], [1, 0, 0], [1.5, 2, 3], [2, 1.5, 3], [2, 2, 3], [2, 2, 5], [-1, -4, 4]] as const) {
      const err = rejection(() => writeGreyPng(w, h, new Uint8Array(n)));
      expect(err.code).toBe("E_INTERNAL");
      expect(err.message).toBe(`the PNG writer got ${n} pixels for an image of ${w} by ${h}`);
    }
  });
});
