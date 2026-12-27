/** The pairs of the FITS stage through the public render path: the json output, the options, the limits and the check. */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { checkSource } from "../../src/check/stages.ts";
import { checkWithDeps, renderWithRegistry } from "../../src/core.ts";
import { pngInSvg } from "../../src/fits/backend-image.ts";
import { fitsBytes } from "../../src/fits/source.ts";
import { BINARY_INPUT_TYPES } from "../../src/types.ts";
import { STRUCTURE_SCHEMAS } from "../../src/structure/schemas.ts";
import { sanitizeSvg } from "../../src/svg/safe.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { GOOD_FITS } from "../support/fits-corpus.ts";
import { imageFile, rawCard, primaryCards, unit } from "../support/fits-files.ts";
import { decodeGreyPng } from "../support/fits-png.ts";
import { undeclaredFields, validate, type Schema } from "../support/json-schema.ts";
import { rejection, rejectionOf } from "../support/rejections.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";

const render = (source: string | Uint8Array, format: "json" | "png" | "webp" | "jpeg", options: Record<string, unknown> = {}, config = {}) =>
  renderWithRegistry({ type: "fits", source, format, options }, config, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
const fault = async (promise: Promise<unknown>) => {
  const err = await rejectionOf(promise);
  return `${err.code}: ${err.message}`;
};
const small = imageFile(16, [3, 2], [0, 5, 10, 10, 2, 4]);
const LIMITS = { maxMathChars: 8000, maxChemChars: 1000, maxCadNodes: 1000, maxCadFacets: 1000 };

describe("fits to json", () => {
  test("the output is the fits schema with each card of each unit", async () => {
    const out = await render(GOOD_FITS["cards.fits"]!.bytes, "json");
    const text = new TextDecoder("utf-8", { fatal: true }).decode(out.bytes);
    expect(text.startsWith('{\n  "schema": "fits",\n  "version": 1,\n  "source": "fits",\n  "units": [')).toBe(true);
    expect(text.endsWith("}\n")).toBe(true);
    const value = JSON.parse(text) as { units: unknown[] };
    const schema = JSON.parse(readFileSync(join(import.meta.dir, "..", "..", "src", "structure", "schemas", "fits.schema.json"), "utf8")) as Schema;
    expect(validate(schema, value)).toEqual([]);
    expect(undeclaredFields(schema, value)).toEqual([]);
    expect(STRUCTURE_SCHEMAS.fits).toEqual(schema);
    expect(value.units).toEqual([
      {
        index: 0,
        kind: "image",
        bitpix: 8,
        axes: [],
        dataBytes: 0,
        cards: [
          { keyword: "SIMPLE", value: true, comment: "file conforms to the standard" },
          { keyword: "BITPIX", value: 8 },
          { keyword: "NAXIS", value: 0 },
          { keyword: "OBJECT", value: "M 31", comment: "the target" },
          { keyword: "OBSERVER", value: "O'HARA", comment: "a quote in a string" },
          { keyword: "LONGSTR", value: "This string is longer than one card can hold, so the value goes on in the next card and ends here.", comment: "joined by the CONTINUE convention" },
          { keyword: "EXPTIME", value: 1200.5, comment: "seconds" },
          { keyword: "EQUINOX", value: 2000, comment: "exponent letter D" },
          { keyword: "NCOMBINE", value: 7 },
          { keyword: "FLAG", value: false, comment: "a logical value" },
          { keyword: "FREE", value: 42, comment: "free format" },
          { keyword: "NOVALUE", comment: "no value" },
          { keyword: "COMPLEX", value: "(1.5, -2.0)", comment: "a form that the reader does not know" },
          { keyword: "HIERARCH", comment: "ESO DET CHIP1 ID = 'CCD-42'" },
          { keyword: "COMMENT", comment: "a comment card" },
          { keyword: "HISTORY", comment: "made by the corpus script" },
          { keyword: "" },
        ],
      },
    ]);
  });
  test("a table unit has its name and its shape", async () => {
    const out = await render(GOOD_FITS["tables.fits"]!.bytes, "json");
    const value = JSON.parse(new TextDecoder().decode(out.bytes)) as { units: Record<string, unknown>[] };
    const { cards: _cards, ...table } = value.units[2]!;
    expect(table).toEqual({ index: 2, kind: "bintable", name: "LIGHTCURVE", bitpix: 8, axes: [12, 3], dataBytes: 43, columns: [{ name: "TIME", format: "1E" }, { name: "FLUX", format: "1D" }] });
    expect("name" in value.units[0]!).toBe(false);
    expect(validate(STRUCTURE_SCHEMAS.fits as Schema, value)).toEqual([]);
  });
  test("the pair takes no option", async () => {
    expect(await fault(render(small, "json", { hdu: 0 }))).toContain("E_INPUT: ");
    const backend = await import("../../src/fits/backend-json.ts");
    const request = { type: "fits", format: "json", source: small, options: { hdu: 0, x: 1 }, settings: { maxMemoryMb: 64 } } as never;
    expect(await fault(backend.render(request))).toBe("E_INPUT: fits to json takes no options; got hdu, x");
  });
  test("an output over maxMemoryMb rejects with E_LIMIT", async () => {
    const backend = await import("../../src/fits/backend-json.ts");
    const request = { type: "fits", format: "json", source: small, options: {}, settings: { maxMemoryMb: 0.0001 } } as never;
    expect(await fault(backend.render(request))).toContain("E_LIMIT: the json output needs");
  });
  test("a character that XML forbids cannot be in a header, so the writer gives no warning", async () => {
    const out = await render(unit([...primaryCards(8, []), rawCard("COMMENT ~ & < > \" '")]), "json");
    expect(out.warnings).toEqual([]);
    expect(new TextDecoder().decode(out.bytes)).toContain('"comment": "~ & < > \\" \'"');
  });
});

describe("fits to png", () => {
  test("the public call draws the image with the options of the table", async () => {
    const out = await render(small, "png", { percentile: 100, stretch: "linear", hdu: 0 });
    expect(out.mime).toBe("image/png");
    expect([...decodeGreyPng(out.bytes).pixels]).toEqual([255, 51, 102, 0, 128, 255]);
    expect(out.warnings).toEqual([]);
  });
  test("the option table rejects a bad value before the worker starts", async () => {
    expect(await fault(render(small, "png", { percentile: 50 }))).toContain("E_INPUT: option percentile");
    expect(await fault(render(small, "png", { stretch: "cube" }))).toContain("E_INPUT: option stretch");
    expect(await fault(render(small, "png", { hdu: 1000 }))).toContain("E_INPUT: option hdu");
    expect(await fault(render(small, "png", { plane: 0 }))).toContain("E_INPUT: option plane");
    expect(await fault(render(small, "png", { scale: 2 }))).toContain("E_INPUT: ");
    expect(await fault(render(small, "png", { quality: 80 }))).toContain("E_INPUT: ");
    expect(await fault(render(small, "png", { hdu: 999 }))).toBe("E_INPUT: option hdu is 999; the file has the units 0 to 0");
  });
  test("a text source and a source over maxSourceBytes reject", async () => {
    expect(BINARY_INPUT_TYPES).toContain("fits");
    expect(await fault(render("SIMPLE  =", "png"))).toContain("E_INPUT: ");
    expect(await fault(render(small, "png", {}, { maxSourceBytes: 5759 }))).toBe("E_LIMIT: source is 5760 bytes; the limit is 5759");
    expect(rejection(() => fitsBytes("text")).code).toBe("E_INTERNAL");
    expect(fitsBytes(small)).toBe(small);
  });
  test("the memory limit of the configuration reaches the image", async () => {
    const wide = imageFile(8, [3000, 2000], new Array(6000000).fill(1));
    expect(await fault(render(wide, "png", {}, { maxMemoryMb: 64 }))).toBe("E_LIMIT: the image of 3000 by 2000 pixels needs 108000000 bytes of work memory; the limit of maxMemoryMb is 67108864 bytes");
  });
});

describe("fits to webp and jpeg", () => {
  test("the SVG of the image passes the sanitiser with no change", async () => {
    const png = (await render(small, "png")).bytes;
    const svg = pngInSvg(png, 3, 2);
    const data = Buffer.from(png).toString("base64");
    expect(svg).toBe(`<svg xmlns="http://www.w3.org/2000/svg" width="3" height="2" viewBox="0 0 3 2"><image width="3" height="2" href="data:image/png;base64,${data}"/></svg>`);
    expect(sanitizeSvg(svg)).toEqual({ svg, warnings: [] });
    const larger = new Uint8Array(png.length + 10);
    larger.set(png, 5);
    expect(pngInSvg(larger.subarray(5, 5 + png.length), 3, 2)).toBe(svg);
  });
  test("a PNG over the SVG limits cannot yield a blank capture", () => {
    for (const [bytes, width, height] of [[4194305, 1, 1], [1, 8193, 1], [1, 1, 8193], [1, 4097, 4096]]) {
      expect(() => pngInSvg(new Uint8Array(bytes), width, height)).toThrow(expect.objectContaining({ code: "E_LIMIT" }));
    }
  });
  test("with no browser the pair rejects with E_STAGE_MISSING, after the checks of the options", async () => {
    for (const format of ["webp", "jpeg"] as const) {
      expect(await fault(render(small, format, {}))).toBe("E_STAGE_MISSING: the browser stage needs SCIENG_BROWSER or the browser configuration key");
      expect(await fault(render(small, format, { quality: 0 }))).toContain("E_INPUT: option quality");
      expect(await fault(render(small, format, { scale: 2 }))).toContain("E_INPUT: ");
      expect(await fault(render(small, format, { percentile: 101 }))).toContain("E_INPUT: option percentile");
    }
  });
  test("the backend rejects another format and reads the image options after the browser path", async () => {
    const backend = await import("../../src/fits/backend-image.ts");
    const settings = { maxMemoryMb: 64, browser: "/nonexistent/browser" };
    expect(await fault(backend.render({ type: "fits", format: "png", source: small, options: {}, settings } as never))).toBe("E_INTERNAL: this backend writes webp and jpeg, not png");
    expect(await fault(backend.render({ type: "fits", format: "webp", source: small, options: { quality: 50, hdu: 3 }, settings } as never))).toBe("E_INPUT: option hdu is 3; the file has the units 0 to 0");
    expect(await fault(backend.render({ type: "fits", format: "jpeg", source: small, options: { scale: 2 }, settings } as never))).toBe("E_INPUT: fits to an image takes no option scale");
    expect(await fault(backend.render({ type: "fits", format: "jpeg", source: small, options: { quality: 101 }, settings } as never))).toBe("E_INPUT: option quality must be a whole number from 1 to 100");
    expect(await fault(backend.render({ type: "fits", format: "webp", source: small, options: { hdu: 3 }, settings: { maxMemoryMb: 64 } } as never))).toContain("E_STAGE_MISSING");
  });
});

describe("the check of a fits source", () => {
  const check = (source: unknown, config = {}) => checkWithDeps({ type: "fits", source } as never, config, ISOLATED_CONFIG_DEPS);
  test("a good file gives no diagnostic, and the check reads no pixel option", async () => {
    expect((await check(small)).diagnostics).toEqual([]);
    expect((await check(GOOD_FITS["tiles.fits"]!.bytes)).diagnostics).toEqual([]);
  });
  test("a warning of the reader is a W_STAGE diagnostic", async () => {
    expect((await check(small.subarray(0, 2880 + 12))).diagnostics).toEqual([{ code: "W_STAGE", severity: "warning", message: "the last unit does not fill its last block of 2880 bytes" }]);
  });
  test("a source over the size limit gives one E_LIMIT diagnostic, and a text source rejects", async () => {
    expect((await check(small, { maxSourceBytes: 100 })).diagnostics).toEqual([{ code: "E_LIMIT", limit: "maxSourceBytes", severity: "error", message: "source is 5760 bytes; the limit is 100" }]);
    expect((await rejectionOf(check("SIMPLE"))).code).toBe("E_INPUT");
  });
  test("a source of the other kind has no reader", async () => {
    expect(await checkSource("fits", "text", LIMITS)).toEqual([{ code: "I_NO_CHECK", severity: "info", message: "the fits stage has no check; only a render finds a fault of this source" }]);
    expect((await checkSource("dot", new Uint8Array(4), LIMITS))[0]!.code).toBe("I_NO_CHECK");
    expect(await checkSource("fits", small, LIMITS)).toEqual([]);
    expect((await checkSource("fits", new Uint8Array(10), LIMITS))[0]).toEqual({ code: "E_INPUT", severity: "error", message: "a FITS file has 2880 bytes or more; the source has 10" });
  });
});
