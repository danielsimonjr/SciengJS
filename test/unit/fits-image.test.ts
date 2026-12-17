/** The image of the FITS stage: the choice of the unit and the plane, the read of the pixels, the limits and the PNG. */
import { describe, expect, test } from "bun:test";
import { checkImageMemory, chooseImage, MAX_PIXELS, MAX_SIDE, readPlane } from "../../src/fits/image.ts";
import { readFits } from "../../src/fits/reader.ts";
import { renderFitsPng } from "../../src/fits/render.ts";
import { arrayData, card, extensionCards, imageFile, join, primaryCards, unit } from "../support/fits-files.ts";
import { decodeGreyPng } from "../support/fits-png.ts";
import { rejection } from "../support/rejections.ts";

const empty = unit(primaryCards(8, []));
const plane = (bytes: Uint8Array, options: { hdu?: number; plane?: number } = {}) => {
  const read = readPlane(bytes, chooseImage(readFits(bytes), options));
  return { values: [...read.values], blank: read.blank };
};
const fault = (fn: () => unknown) => {
  const err = rejection(fn);
  return `${err.code}: ${err.message}`;
};
const NAN = Number.NaN;

describe("readPlane", () => {
  test("BITPIX 8 is unsigned", () => {
    expect(plane(imageFile(8, [2, 2], [0, 127, 128, 255]))).toEqual({ values: [0, 127, 128, 255], blank: 0 });
  });
  test("BITPIX 16 and 32 are signed and big-endian", () => {
    expect(plane(imageFile(16, [2, 2], [-32768, -1, 258, 32767])).values).toEqual([-32768, -1, 258, 32767]);
    expect(plane(imageFile(32, [2, 2], [-2147483648, -1, 65538, 2147483647])).values).toEqual([-2147483648, -1, 65538, 2147483647]);
  });
  test("BITPIX 64 becomes a number", () => {
    expect(plane(imageFile(64, [2, 2], [-5, 0, 4294967298, 9007199254740991])).values).toEqual([-5, 0, 4294967298, 9007199254740991]);
  });
  test("BITPIX -32 and -64 read floating point, and a value that is not finite has no value", () => {
    expect(plane(imageFile(-32, [3, 2], [1.5, -2.25, NAN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0]))).toEqual({ values: [1.5, -2.25, NAN, NAN, NAN, 0], blank: 3 });
    expect(plane(imageFile(-64, [2, 1], [1e-300, 0.1])).values).toEqual([1e-300, 0.1]);
  });
  test("the value is BZERO plus BSCALE times the stored number", () => {
    expect(plane(imageFile(16, [2, 1], [-32768, 32767], [card("BZERO", 32768)])).values).toEqual([0, 65535]);
    expect(plane(imageFile(16, [2, 1], [3, -4], [card("BSCALE", 2), card("BZERO", 10)])).values).toEqual([16, 2]);
    expect(plane(imageFile(-32, [2, 1], [3, -4], [card("BSCALE", 0.5), card("BZERO", -1)])).values).toEqual([0.5, -3]);
    expect(plane(imageFile(8, [2, 1], [3, 4], [card("BSCALE", 1e308), card("BZERO", 0)]))).toEqual({ values: [NAN, NAN], blank: 2 });
  });
  test("a stored number that equals BLANK has no value, before the scaling", () => {
    expect(plane(imageFile(16, [3, 1], [5, -999, 7], [card("BLANK", -999), card("BZERO", 100)]))).toEqual({ values: [105, NAN, 107], blank: 1 });
    expect(plane(imageFile(8, [3, 1], [5, 105, 7], [card("BZERO", 100), card("BLANK", 5)])).values).toEqual([NAN, 205, 107]);
    expect(plane(imageFile(64, [2, 1], [5, 6], [card("BLANK", 6)])).values).toEqual([5, NAN]);
    expect(plane(imageFile(32, [2, 1], [5, 6], [card("BLANK", 5)])).values).toEqual([NAN, 6]);
  });
  test("BLANK does nothing in a floating point image", () => {
    expect(plane(imageFile(-32, [2, 1], [5, 6], [card("BLANK", 5)]))).toEqual({ values: [5, 6], blank: 0 });
    expect(plane(imageFile(-64, [2, 1], [5, 6], [card("BLANK", 5)]))).toEqual({ values: [5, 6], blank: 0 });
  });
  test("a plane of a cube starts after the planes before it", () => {
    const cube = imageFile(16, [2, 2, 3], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(plane(cube).values).toEqual([1, 2, 3, 4]);
    expect(plane(cube, { plane: 2 }).values).toEqual([5, 6, 7, 8]);
    expect(plane(cube, { plane: 3 }).values).toEqual([9, 10, 11, 12]);
  });
  test("an image of an extension starts at the data of its unit", () => {
    const bytes = join(empty, unit(extensionCards("IMAGE", -64, [2, 1]), arrayData(-64, [0.25, 8])));
    expect(plane(bytes).values).toEqual([0.25, 8]);
  });
  test("a source that is a view of a larger buffer reads its own bytes", () => {
    const bytes = imageFile(16, [2, 1], [7, 9]);
    const larger = new Uint8Array(bytes.byteLength + 10);
    larger.set(bytes, 10);
    expect(plane(larger.subarray(10)).values).toEqual([7, 9]);
  });
});

describe("chooseImage", () => {
  const table = unit(extensionCards("BINTABLE", 8, [4, 1]), new Uint8Array(4));
  const image = unit(extensionCards("IMAGE", 8, [3, 2]), new Uint8Array(6));
  const cube = unit(extensionCards("IMAGE", 8, [3, 2, 4]), new Uint8Array(24));
  const tiles = unit([...extensionCards("BINTABLE", 8, [4, 1]), card("ZIMAGE", true)], new Uint8Array(4));
  const choose = (bytes: Uint8Array, options: { hdu?: number; plane?: number } = {}) => {
    const { unit: chosen, ...rest } = chooseImage(readFits(bytes), options);
    return { index: chosen.index, ...rest };
  };
  test("the default is the first unit with an image of two or three axes", () => {
    expect(choose(join(empty, table, image, cube))).toEqual({ index: 2, width: 3, height: 2, planes: 1, plane: 1, warnings: [] });
    expect(choose(join(empty, cube, image))).toEqual({ index: 1, width: 3, height: 2, planes: 4, plane: 1, warnings: ["unit 1 is a cube of 4 planes; the image shows plane 1 (see the option plane)"] });
    expect(choose(imageFile(8, [5, 1], [1, 2, 3, 4, 5])).index).toBe(0);
  });
  test("the default passes an image with an axis of length 0 and an image of one or four axes", () => {
    const zero = unit(extensionCards("IMAGE", 8, [0, 2]));
    const line = unit(extensionCards("IMAGE", 8, [4]), new Uint8Array(4));
    const four = unit(extensionCards("IMAGE", 8, [1, 1, 1, 1]), new Uint8Array(1));
    expect(choose(join(empty, zero, line, four, image)).index).toBe(4);
  });
  test("hdu names a unit", () => {
    expect(choose(join(empty, image, cube), { hdu: 2, plane: 4 })).toEqual({ index: 2, width: 3, height: 2, planes: 4, plane: 4, warnings: [] });
    expect(choose(join(empty, image, cube), { hdu: 1 }).index).toBe(1);
  });
  test("a cube with one plane gives no warning", () => {
    expect(choose(imageFile(8, [2, 1, 1], [1, 2])).warnings).toEqual([]);
    expect(choose(imageFile(8, [2, 1, 1], [1, 2]), { plane: 1 }).plane).toBe(1);
  });
  test("hdu outside the file, and a unit that is no image, reject", () => {
    const bytes = join(empty, table, unit(extensionCards("IMAGE", 8, [4]), new Uint8Array(4)), unit(extensionCards("IMAGE", 8, [0, 2])), unit(extensionCards("IMAGE", 8, [1, 1, 1, 1]), new Uint8Array(1)));
    expect(fault(() => choose(bytes, { hdu: 5 }))).toBe("E_INPUT: option hdu is 5; the file has the units 0 to 4");
    expect(fault(() => choose(bytes, { hdu: 1 }))).toBe("E_INPUT: unit 1 is a bintable unit, not an image");
    expect(fault(() => choose(bytes, { hdu: 0 }))).toBe("E_INPUT: unit 0 has 0 axes; an image output needs 2 or 3");
    expect(fault(() => choose(bytes, { hdu: 2 }))).toBe("E_INPUT: unit 2 has 1 axes; an image output needs 2 or 3");
    expect(fault(() => choose(bytes, { hdu: 3 }))).toBe("E_INPUT: unit 3 has an axis of length 0");
    expect(fault(() => choose(bytes, { hdu: 4 }))).toBe("E_INPUT: unit 4 has 4 axes; an image output needs 2 or 3");
    expect(fault(() => choose(bytes))).toBe("E_INPUT: the file holds no image of two or three axes");
  });
  test("a tile-compressed image and random groups are not supported", () => {
    const message = "E_UNSUPPORTED: unit 1 holds a tile-compressed image; the engine does not read the tile compression convention";
    expect(fault(() => choose(join(empty, tiles), { hdu: 1 }))).toBe(message);
    expect(fault(() => choose(join(empty, tiles)))).toBe(message);
    expect(choose(join(empty, tiles, image)).index).toBe(2);
    const off = unit([...extensionCards("BINTABLE", 8, [4, 1]), card("ZIMAGE", false)], new Uint8Array(4));
    expect(fault(() => choose(join(empty, off), { hdu: 1 }))).toBe("E_INPUT: unit 1 is a bintable unit, not an image");
    const groups = unit([...primaryCards(8, [0, 2, 2]), card("GROUPS", true)], new Uint8Array(4));
    expect(fault(() => choose(groups, { hdu: 0 }))).toBe("E_UNSUPPORTED: unit 0 holds random groups; the engine draws no random groups");
    expect(fault(() => choose(groups))).toBe("E_INPUT: the file holds no image of two or three axes");
  });
  test("plane needs a cube and a plane of the cube", () => {
    expect(fault(() => choose(join(empty, image), { plane: 1 }))).toBe("E_INPUT: option plane needs a cube; unit 1 has 2 axes");
    expect(fault(() => choose(join(empty, cube), { plane: 5 }))).toBe("E_INPUT: option plane is 5; unit 1 has 4 planes");
  });
});

describe("checkImageMemory", () => {
  test("the pixel limit and the side limit reject with E_LIMIT", () => {
    expect(fault(() => checkImageMemory(8193, 8192, 4096))).toBe("E_LIMIT: the image has 8193 by 8192 pixels; the limit is 67108864 pixels");
    expect(() => checkImageMemory(8192, 8192, 4096)).not.toThrow();
    expect(MAX_PIXELS).toBe(8192 * 8192);
    expect(fault(() => checkImageMemory(MAX_SIDE + 1, 1, 4096))).toBe("E_LIMIT: the image has 65536 by 1 pixels; the limit of a side is 65535 pixels");
    expect(fault(() => checkImageMemory(1, MAX_SIDE + 1, 4096))).toBe("E_LIMIT: the image has 1 by 65536 pixels; the limit of a side is 65535 pixels");
    expect(() => checkImageMemory(MAX_SIDE, 1, 4096)).not.toThrow();
    expect(() => checkImageMemory(1, MAX_SIDE, 4096)).not.toThrow();
  });
  test("the work memory is 18 bytes for each pixel", () => {
    // One megabyte holds 1048576 / 18 = 58254.2 pixels.
    expect(() => checkImageMemory(58254, 1, 1)).not.toThrow();
    expect(fault(() => checkImageMemory(58255, 1, 1))).toBe("E_LIMIT: the image of 58255 by 1 pixels needs 1048590 bytes of work memory; the limit of maxMemoryMb is 1048576 bytes");
    expect(() => checkImageMemory(1024, 512, 9)).not.toThrow();
    // 8.9 megabytes are 9332326.4 bytes: the limit is the whole number below.
    expect(fault(() => checkImageMemory(1024, 512, 8.9))).toBe("E_LIMIT: the image of 1024 by 512 pixels needs 9437184 bytes of work memory; the limit of maxMemoryMb is 9332326 bytes");
  });
});

describe("renderFitsPng", () => {
  const draw = (bytes: Uint8Array, options: Record<string, unknown> = {}, memory = 64) => {
    const out = renderFitsPng(bytes, options, memory);
    const png = decodeGreyPng(out.png);
    expect([png.width, png.height]).toEqual([out.width, out.height]);
    return { size: [png.width, png.height], pixels: [...png.pixels], warnings: out.warnings };
  };
  // Three columns and two rows. Row 1 of the file is 0, 5, 10. Row 2 is 10, 2, 4.
  const small = imageFile(16, [3, 2], [0, 5, 10, 10, 2, 4]);
  test("row 1 of the file is the bottom row of the image", () => {
    expect(draw(small, { percentile: 100 })).toEqual({ size: [3, 2], pixels: [255, 51, 102, 0, 128, 255], warnings: [] });
  });
  test("min and max set the limits, and the stretch maps the values", () => {
    expect(draw(small, { min: 0, max: 20 }).pixels).toEqual([128, 26, 51, 0, 64, 128]);
    expect(draw(small, { min: 5, max: 10 }).pixels).toEqual([255, 0, 0, 0, 0, 255]);
    // sqrt(0.5) * 255 = 180.3, sqrt(0.1) * 255 = 80.6, sqrt(0.2) * 255 = 114.04, sqrt(0.25) * 255 = 127.5.
    expect(draw(small, { min: 0, max: 20, stretch: "sqrt" }).pixels).toEqual([180, 81, 114, 0, 128, 180]);
    expect(draw(small, { percentile: 100, stretch: "linear" }).pixels).toEqual([255, 51, 102, 0, 128, 255]);
  });
  test("the default percentile is 99.5", () => {
    // 201 values from 0 to 200 in one row: the limits are 1 and 199. The value 100 is in the middle.
    const ramp = imageFile(16, [201, 1], Array.from({ length: 201 }, (_, i) => i));
    const pixels = draw(ramp).pixels;
    expect([pixels[0], pixels[1], pixels[2], pixels[100], pixels[198], pixels[199], pixels[200]]).toEqual([0, 0, 1, 128, 254, 255, 255]);
    expect(draw(ramp, { percentile: 75 }).pixels[75]).toBe(64);
  });
  test("log and asinh draw the faint values brighter", () => {
    const ramp = imageFile(16, [3, 1], [0, 99, 1000]);
    // log10(100) / log10(1001) * 255 = 169.98. asinh(0.99) / asinh(10) * 255 = 74.4.
    expect(draw(ramp, { min: 0, max: 1000, stretch: "log" }).pixels).toEqual([0, 170, 255]);
    expect(draw(ramp, { min: 0, max: 1000, stretch: "asinh" }).pixels).toEqual([0, 74, 255]);
    expect(draw(ramp, { min: 0, max: 1000 }).pixels).toEqual([0, 25, 255]);
  });
  test("a pixel with no value draws black, with one warning", () => {
    const one = imageFile(-32, [3, 1], [0, Number.NaN, 10]);
    expect(draw(one, { percentile: 100 })).toEqual({ size: [3, 1], pixels: [0, 0, 255], warnings: ["1 pixel has no value and draws black"] });
    const two = imageFile(16, [3, 1], [7, 7, 10], [card("BLANK", 7)]);
    expect(draw(two, { min: 0, max: 10 })).toEqual({ size: [3, 1], pixels: [0, 0, 255], warnings: ["2 pixels have no value and draw black"] });
    const all = imageFile(-32, [2, 1], [Number.NaN, Number.NaN]);
    expect(draw(all)).toEqual({ size: [2, 1], pixels: [0, 0], warnings: ["2 pixels have no value and draw black"] });
  });
  test("equal limits of the percentiles give a black image and a warning", () => {
    const flat = imageFile(8, [2, 2], [9, 9, 9, 9]);
    expect(draw(flat)).toEqual({ size: [2, 2], pixels: [0, 0, 0, 0], warnings: ["the lower limit and the upper limit are both 9, so each pixel draws black (see the options min and max)"] });
  });
  test("a limit of an option that leaves no range rejects", () => {
    expect(fault(() => draw(small, { min: 10, max: 10 }))).toBe("E_INPUT: the lower limit 10 is not less than the upper limit 10");
    expect(fault(() => draw(small, { min: 11, max: 10 }))).toBe("E_INPUT: the lower limit 11 is not less than the upper limit 10");
    expect(fault(() => draw(small, { min: 10, percentile: 100 }))).toBe("E_INPUT: the lower limit 10 is not less than the upper limit 10");
    expect(fault(() => draw(small, { max: 0, percentile: 100 }))).toBe("E_INPUT: the lower limit 0 is not less than the upper limit 0");
    expect(fault(() => draw(small, { max: -1 }))).toContain("is not less than the upper limit -1");
    expect(fault(() => draw(new Uint8Array(10), { min: 5, max: 5 }))).toBe("E_INPUT: the lower limit 5 is not less than the upper limit 5");
  });
  test("a cube draws the plane of the option, and the default plane gives a warning", () => {
    const cube = imageFile(8, [2, 1, 2], [0, 10, 10, 0]);
    expect(draw(cube, { percentile: 100 })).toEqual({ size: [2, 1], pixels: [0, 255], warnings: ["unit 0 is a cube of 2 planes; the image shows plane 1 (see the option plane)"] });
    expect(draw(cube, { percentile: 100, plane: 2 })).toEqual({ size: [2, 1], pixels: [255, 0], warnings: [] });
  });
  test("the warnings of the reader come first", () => {
    const bytes = imageFile(-32, [2, 1], [Number.NaN, 1]).subarray(0, 2880 + 8);
    expect(draw(bytes, { min: 0, max: 1 }).warnings).toEqual(["the last unit does not fill its last block of 2880 bytes", "1 pixel has no value and draws black"]);
  });
  test("the memory limit rejects before the pixels are read", () => {
    const wide = imageFile(8, [300, 200], new Array(60000).fill(1));
    expect(fault(() => draw(wide, {}, 1))).toBe("E_LIMIT: the image of 300 by 200 pixels needs 1080000 bytes of work memory; the limit of maxMemoryMb is 1048576 bytes");
    expect(draw(wide, { min: 0, max: 2 }, 1.1).pixels[0]).toBe(128);
  });
  test("an option of the wrong kind rejects", () => {
    expect(fault(() => draw(small, { stretch: "cube" }))).toBe("E_INPUT: option stretch must be one of linear, log, sqrt, asinh");
    expect(fault(() => draw(small, { hdu: 1.5 }))).toBe("E_INPUT: option hdu must be an integer that is not negative");
    expect(fault(() => draw(small, { hdu: -1 }))).toBe("E_INPUT: option hdu must be an integer that is not negative");
    expect(fault(() => draw(small, { plane: 0 }))).toBe("E_INPUT: option plane must be an integer of 1 or more");
    expect(fault(() => draw(small, { plane: 1.5 }))).toBe("E_INPUT: option plane must be an integer of 1 or more");
    expect(fault(() => draw(small, { min: "0" }))).toBe("E_INPUT: option min must be a finite number");
    expect(fault(() => draw(small, { max: Number.NaN }))).toBe("E_INPUT: option max must be a finite number");
    expect(fault(() => draw(small, { percentile: 50 }))).toBe("E_INPUT: option percentile must be a number above 50 and not more than 100");
    expect(fault(() => draw(small, { percentile: 100.5 }))).toBe("E_INPUT: option percentile must be a number above 50 and not more than 100");
    expect(fault(() => draw(small, { percentile: "99" }))).toBe("E_INPUT: option percentile must be a number above 50 and not more than 100");
    expect(fault(() => draw(small, { scale: 2 }))).toBe("E_INPUT: fits to an image takes no option scale");
    expect(draw(small, { hdu: 0, percentile: 50.5, stretch: undefined }).size).toEqual([3, 2]);
  });
});
