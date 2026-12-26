import { expect } from "bun:test";
import { inflateSync } from "node:zlib";

/** Decodes fields of a test section without the writer code. */
export function reader(bytes: Uint8Array) {
  let pos = 0;
  function bits(n: number) {
    let result = 0;
    for (let i = 0; i < n; i++, pos++) result = result * 2 + (bytes[pos >> 3]! >> (7 - pos % 8) & 1);
    return result;
  }
  function uint() {
    let result = 0;
    for (let step = 1; bits(1); step *= 256) result += bits(8) * step;
    return result;
  }
  function string() {
    if (!bits(1)) return "";
    return new TextDecoder().decode(Uint8Array.from({ length: uint() }, () => bits(8)));
  }
  // Exponent codes for the test values only.
  const exponents = new Map<string, number>([["1000", -1], ["10011", 0], ["11011", 1], ["11010", 5], ["00010110", 10],
    ["1110101000011000111100", -149], ["1110101000011110010101", 127]] as const);
  function number(): number {
    let prefix = "";
    for (let i = 0; i < 22; i++) {
      prefix += bits(1);
      if (prefix === "01") return 0;
      const exponent = exponents.get(prefix);
      if (exponent === undefined) continue;
      const scale = (bits(1) ? -1 : 1) * 2 ** exponent;
      if (!bits(1)) return scale;
      let mantissa = bits(4);
      for (let j = 0; j < 6; j++) {
        expect(bits(1)).toBe(1);
        mantissa = mantissa * 256 + bits(8);
      }
      return scale * (1 + mantissa / 2 ** 52);
    }
    throw new Error("unknown test exponent");
  }
  return { bits, uint, number, string };
}

/** Checks the file directory and inflates all six sections. */
export function sections(bytes: Uint8Array) {
  const v = new DataView(bytes.buffer, bytes.byteOffset);
  const word = (offset: number) => v.getUint32(offset, true);
  expect(new TextDecoder().decode(bytes.subarray(0, 3))).toBe("PRC");
  expect([word(3), word(7), word(43), word(67)]).toEqual([8137, 8137, 1, 6]);
  expect(word(71)).toBe(107);
  expect(word(75)).toBe(154);
  expect(word(99)).toBe(bytes.length);
  expect(bytes.slice(47, 63)).toEqual(bytes.slice(118, 134));
  return Array.from({ length: 6 }, (_, i) => reader(inflateSync(bytes.slice(word(75 + i * 4), word(79 + i * 4)))));
}
