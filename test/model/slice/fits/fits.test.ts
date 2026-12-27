import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { renderFitsPng } from "../../../../src/fits/render.ts";
import { readFits } from "../../../../src/fits/reader.ts";
import { readModelContainer } from "../../../../src/model/reader.ts";
import { fitsToScng, readPhysical, scngToPng, imageRanges } from "./route.ts";

const corpus = new URL("../../../corpus/", import.meta.url);
const fixtures = [
  { file: "bitpix16", dtype: "int16", scale: 1, offset: 32768, min: 2000, max: 18000 },
  { file: "float32", dtype: "float32", scale: 1, offset: 0, min: 5, max: 25 },
  { file: "float64", dtype: "float64", scale: 2, offset: -1e-7, min: -6e-8, max: 3e-7 },
];

for (const { file, dtype, scale, offset, min, max } of fixtures) {
  const input = () => readFileSync(new URL("fits/" + file + ".fits", corpus));

  test(file + " has a single stored big-endian plane and generic physical values", () => {
    const bytes = input();
    const encoded = fitsToScng(bytes);
    const checked = readModelContainer(encoded);
    const array = checked.model.root.children![0].props!.value as { chunks: { offset: number; length: number }[] };
    expect(array).toMatchObject({ dtype, scale, offset, shape: [3, 4], dims: ["_y", "_x"] });
    expect(array.chunks).toHaveLength(1);
    const [chunk] = array.chunks;
    expect(chunk).toMatchObject({ endian: "big", codecs: [] });
    const unit = readFits(bytes).units[0];
    expect(encoded.slice(chunk.offset, chunk.offset + chunk.length)).toEqual(
      new Uint8Array(bytes.subarray(unit.dataOffset, unit.dataOffset + unit.dataBytes)));
    if (file === "bitpix16") expect(array).toHaveProperty("mask");
    else expect(array).not.toHaveProperty("mask");
    const plane = readPhysical(checked);
    for (let i = 0; i < 12; i++) {
      const sample = i * 20;
      const expected = file === "bitpix16" ? i ? sample * 100 : undefined :
        file === "float32" ? i === 5 ? NaN : sample / 8 : -1e-7 + 2 * (sample * 1e-9);
      expect(plane.at(i)).toBe(expected);
    }
    expect(() => plane.at(12)).toThrow();
  });

  test(file + " matches native PNG at default and physical limits even at an odd container offset", () => {
    const bytes = input();
    const container = fitsToScng(bytes);
    const odd = new Uint8Array(container.length + 7).subarray(3, 3 + container.length);
    odd.set(container);
    for (const options of [{}, { min, max }, { percentile: 100, stretch: "asinh" }]) {
      const { png } = renderFitsPng(bytes, options, 128);
      expect(scngToPng(container, options)).toEqual(png);
      expect(scngToPng(odd, options)).toEqual(png);
    }
  });
}

test("damaged pixel data fails before any drawing", () => {
  const input = readFileSync(new URL("fits/bitpix16.fits", corpus));
  const bytes = fitsToScng(input);
  const { model } = readModelContainer(bytes);
  const values = model.root.children![0].props!.value as { chunks: { offset: number }[] };
  bytes[values.chunks[0].offset] ^= 1;
  expect(() => scngToPng(bytes)).toThrow(expect.objectContaining({ code: "E_INPUT" }));
});

test("the test route cannot draw bad chunk vectors", () => {
  for (const name of ["records", "vectors"]) {
    const cases = JSON.parse(readFileSync(new URL("model/container/" + name + ".json", corpus), "utf8"));
    for (const item of cases) if (item.error) {
      expect(() => scngToPng(Buffer.from(item.hex, "hex")), item.name).toThrow(expect.objectContaining({ code: item.error }));
    }
  }
});

for (const { file } of fixtures) {
  test(file + " accounts for every card, pixel and padding byte", () => {
    const bytes = readFileSync(new URL("fits/" + file + ".fits", corpus));
    const unit = readFits(bytes).units[0];
    const { model } = readModelContainer(fitsToScng(bytes));
    expect(model.root.children).toHaveLength(unit.cards.length + 1);
    for (const [i,card] of unit.cards.entries()) {
      const entry = model.root.children![i+1];
      expect(entry.props?.name).toBe(card.keyword);
      const value = entry.props?.value as { values: unknown[] };
      expect(value.values[0]).toBe(card.value);
      expect(entry.children?.[0]?.props?.text).toBe(card.comment);
    }
    const coverage = imageRanges(bytes, model);
    let at = 0;
    for (const range of coverage) {
      expect(range.start).toBe(at);
      expect(range.end).toBeGreaterThan(range.start);
      at = range.end;
    }
    expect(at).toBe(bytes.length);
    const bad = Buffer.from(bytes);
    bad[bytes.length-1] = 1;
    expect(() => imageRanges(bad, model)).toThrow();
  });
}
