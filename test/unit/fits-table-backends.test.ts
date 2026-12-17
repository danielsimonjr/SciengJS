/** The table pairs of the FITS stage through the public render path: the selection of the content, the options, the json columns and the check. */
import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join as joinPath } from "node:path";
import { fileURLToPath } from "node:url";
import { capabilitiesWithRegistry, checkWithDeps, renderWithRegistry } from "../../src/core.ts";
import { chooseContent, FIGURE_FORMATS, IMAGE_ONLY_OPTIONS, readContent, TABLE_BACKEND_NAMES } from "../../src/fits/content.ts";
import { readFits } from "../../src/fits/reader.ts";
import { OPTION_TABLE } from "../../src/options.ts";
import { findPair } from "../../src/pairs.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { makeAssetsFolder, realFiles } from "../support/assets-fixture.ts";
import { GOOD_FITS } from "../support/fits-corpus.ts";
import { arrayData, card, extensionCards, imageFile, join, primaryCards, unit } from "../support/fits-files.ts";
import { asciiTable, binaryTable } from "../support/fits-table-files.ts";
import { undeclaredFields, validate, type Schema } from "../support/json-schema.ts";
import { rejection, rejectionOf } from "../support/rejections.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";

// The PNG of a table reads the WASM of the raster stage from a scratch assets folder, as CI has no built assets.
const scratch = mkdtempSync(joinPath(tmpdir(), "scieng-fits-table-"));
const ASSETS = makeAssetsFolder(scratch, "assets", realFiles());
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const render = (source: Uint8Array, format: string, options: Record<string, unknown> = {}, config: Record<string, unknown> = {}) =>
  renderWithRegistry({ type: "fits", source, format, options } as never, config, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
const fault = async (promise: Promise<unknown>) => {
  const err = await rejectionOf(promise);
  return `${err.code}: ${err.message}`;
};
const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);
const empty = unit(primaryCards(8, []));
const CURVE = binaryTable(
  [
    { form: "E", name: "TIME", unit: "s", values: [1, 2, 3, 4] },
    { form: "D", name: "FLUX <1>", unit: "Jy", values: [10, 20, Number.NaN, 15] },
    { form: "3A", name: "FLAG", values: ["ok ", "ok ", "bad", "ok "] },
  ],
  { name: "CURVE" },
);
const MAGS = asciiTable([{ form: "F6.2", name: "PHASE", fields: ["0.0", "0.5", "1.0"] }, { form: "F6.2", name: "MAG", unit: "mag", fields: ["12.5", "13.25", "12.75"] }]);
const IMAGE = unit([...extensionCards("IMAGE", 16, [2, 2])], arrayData(16, [1, 2, 3, 4]));
/** A file with a table only. */
const TABLE_ONLY = join(empty, CURVE);
/** A file with an image in unit 1 and tables in the units 2 and 3. */
const MIXED = join(empty, IMAGE, CURVE, MAGS);
const TILES = GOOD_FITS["tiles.fits"]!.bytes;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** Whether the PNG has the colour type 0: the grey image of the stage. The PNG of a figure has a colour type with colours. */
const isGrey = (png: Uint8Array): boolean => png[25] === 0;

describe("the table pairs of fits", () => {
  test("the pair table, the registry and the option table hold the figure formats", () => {
    expect(FIGURE_FORMATS).toEqual(["svg", "pdf", "html"]);
    expect(["svg", "pdf", "html"].map((format) => findPair("fits", format as never)?.stage)).toEqual(["plot", "browser", "plot"]);
    expect(["svg", "pdf", "html"].map((format) => DEFAULT_REGISTRY[`fits:${format}`]?.backend)).toEqual(["fits/table+plot/svg", "fits/table+plot/svg+browser/chromium", "fits/table+plot/plotly"]);
    for (const format of FIGURE_FORMATS) {
      expect(existsSync(fileURLToPath(DEFAULT_REGISTRY[`fits:${format}`]!.moduleUrl))).toBe(true);
      expect(Object.keys(OPTION_TABLE[`fits:${format}` as "fits:svg"]).sort()).toEqual(["hdu", "title", "type", "x", "y"]);
    }
    const image = ["hdu", "max", "min", "percentile", "plane", "stretch", "title", "type", "x", "y"];
    expect(Object.keys(OPTION_TABLE["fits:png"]).sort()).toEqual(image);
    expect(Object.keys(OPTION_TABLE["fits:webp"]).sort()).toEqual([...image, "quality"].sort());
    expect(Object.keys(OPTION_TABLE["fits:jpeg"]).sort()).toEqual([...image, "quality"].sort());
    expect(IMAGE_ONLY_OPTIONS).toEqual(["plane", "stretch", "min", "max", "percentile"]);
    expect(TABLE_BACKEND_NAMES).toEqual({ png: "fits/table+plot/svg+raster/resvg", webp: "fits/table+plot/svg+browser/chromium", jpeg: "fits/table+plot/svg+browser/chromium" });
  });
  test("capabilities reports svg and html as ready, and pdf as not ready with no browser", async () => {
    const caps = await capabilitiesWithRegistry({}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
    const ready = (format: string) => caps.find((c) => c.type === "fits" && c.format === format)?.ready;
    expect([ready("svg"), ready("html"), ready("pdf")]).toEqual([true, true, false]);
  });
});

describe("fits to svg", () => {
  test("the first table draws as a figure, with the titles from TTYPE and TUNIT", async () => {
    const out = await render(MIXED, "svg", { x: "TIME", title: "A & B" });
    expect([out.mime, out.backend]).toEqual(["image/svg+xml", "fits/table+plot/svg"]);
    expect(out.warnings).toEqual(["1 point has no value and is not in the figure"]);
    const svg = text(out.bytes);
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain(">A &amp; B</text>");
    expect(svg).toContain(">TIME (s)</text>");
    expect(svg).toContain(">FLUX &lt;1&gt; (Jy)</text>");
    expect(svg).not.toContain("<1>");
    expect(svg.split('<path d="M').length).toBeGreaterThanOrEqual(2);
  });
  test("the option hdu names the table, and an ASCII table draws", async () => {
    const svg = text((await render(MIXED, "svg", { hdu: 3, x: "PHASE", type: "scatter" })).bytes);
    expect(svg).toContain(">PHASE</text>");
    expect(svg).toContain(">MAG (mag)</text>");
    expect(svg).not.toContain("TIME");
    const bars = await render(MIXED, "svg", { hdu: 3, x: "1", y: "2", type: "bar" });
    expect(text(bars.bytes)).toContain("<rect");
  });
  test("a unit that is not a table rejects", async () => {
    expect(await fault(render(MIXED, "svg", { hdu: 1 }))).toBe("E_INPUT: unit 1 is an image; the format svg shows a table (the formats png, webp and jpeg show an image)");
    expect(await fault(render(MIXED, "html", { hdu: 0 }))).toBe("E_INPUT: unit 0 is an image; the format html shows a table (the formats png, webp and jpeg show an image)");
    expect(await fault(render(MIXED, "svg", { hdu: 4 }))).toBe("E_INPUT: option hdu is 4; the file has the units 0 to 3");
    expect(await fault(render(imageFile(8, [2, 2], [1, 2, 3, 4]), "svg"))).toBe("E_INPUT: the file holds no table");
    expect(await fault(render(TILES, "svg"))).toBe("E_INPUT: the file holds no table");
    expect(await fault(render(TILES, "svg", { hdu: 1 }))).toBe("E_UNSUPPORTED: unit 1 holds a tile-compressed image; the engine does not read the tile compression convention");
    const other = join(empty, unit([...extensionCards("FOREIGN", 8, [])]));
    expect(await fault(render(other, "svg", { hdu: 1 }))).toBe("E_INPUT: unit 1 is a other unit, not a table");
  });
  test("an option of an image rejects, and a fault of a table option rejects", async () => {
    const backend = await import("../../src/fits/backend-plot.ts");
    const direct = (options: Record<string, unknown>, source: Uint8Array = TABLE_ONLY, format = "svg") => backend.render({ type: "fits", format, source, options, settings: { maxMemoryMb: 64 } } as never);
    expect(await fault(direct({ stretch: "log" }))).toBe("E_INPUT: fits to a figure of a table takes no option stretch");
    expect(await fault(direct({ scale: 2 }))).toBe("E_INPUT: fits to a figure of a table takes no option scale");
    expect(await fault(direct({ quality: 80 }))).toBe("E_INPUT: fits to a figure of a table takes no option quality");
    expect(await fault(render(TABLE_ONLY, "svg", { stretch: "log" }))).toContain("E_INPUT: ");
    // The check of an option value comes before the read of the file.
    const garbage = new Uint8Array(10);
    expect(await fault(direct({ x: 1 }, garbage))).toBe("E_INPUT: option x must be a string");
    expect(await fault(direct({ type: "area" }, garbage))).toBe("E_INPUT: option type must be one of line, scatter, bar");
    expect(await fault(direct({ hdu: -1 }, garbage))).toBe("E_INPUT: option hdu must be an integer that is not negative");
    expect(await fault(direct({}, garbage))).toBe("E_INPUT: a FITS file has 2880 bytes or more; the source has 10");
    expect(await fault(render(TABLE_ONLY, "svg", { y: "FLAG" }))).toContain('E_INPUT: unit 1: the column "FLAG" has the format "3A"');
    expect(await fault(render(TABLE_ONLY, "svg", { x: "NONE" }))).toBe('E_INPUT: option x: "NONE" names no column of the table');
  });
  test("a fault of the table keywords and a column of a heap reject", async () => {
    const bad = join(empty, unit([...extensionCards("BINTABLE", 8, [5, 1]), card("TFIELDS", 1), card("TFORM1", "E")], new Uint8Array(5)));
    expect(await fault(render(bad, "svg"))).toBe("E_INPUT: unit 1: NAXIS1 is 5; the fields of the table have 4 bytes");
    const heap = join(empty, binaryTable([{ form: "E", name: "T", values: [1] }, { form: "1PE(2)", name: "SPEC", values: [[0, 0, 0, 2, 0, 0, 0, 0]] }], { heap: 8 }));
    expect(await fault(render(heap, "svg", { y: "SPEC" }))).toBe('E_UNSUPPORTED: unit 1: the column "SPEC" has the format "1PE(2)"; the engine does not read a variable-length array');
    expect(text((await render(heap, "svg")).bytes)).toContain(">T</text>");
  });
  test("the warnings of the reader come before the warning of the figure", async () => {
    const cut = TABLE_ONLY.subarray(0, 2880 * 2 + 60);
    expect((await render(cut, "svg", { x: "TIME" })).warnings).toEqual(["the last unit does not fill its last block of 2880 bytes", "1 point has no value and is not in the figure"]);
  });
});

describe("fits to html", () => {
  test("the page holds the figure of the table", async () => {
    const out = await render(TABLE_ONLY, "html", { x: "TIME", title: "Light" });
    expect([out.mime, out.backend]).toEqual(["text/html; charset=utf-8", "fits/table+plot/plotly"]);
    const html = text(out.bytes);
    expect(html).toContain("<title>Light</title>");
    expect(html).toContain("TIME (s)");
    expect(html).not.toContain("FLUX <1>");
  });
});

describe("fits to png, webp and jpeg with a table", () => {
  test("a table unit draws as a figure through the raster stage", async () => {
    const out = await render(MIXED, "png", { hdu: 2, x: "TIME" }, { assetsUrl: ASSETS });
    expect([...out.bytes.subarray(0, 8)]).toEqual(PNG_SIGNATURE);
    expect([out.mime, out.backend, isGrey(out.bytes)]).toEqual(["image/png", "fits/table+plot/svg+raster/resvg", false]);
    expect(out.warnings).toEqual(["1 point has no value and is not in the figure"]);
  });
  test("without hdu, the first image draws as before, and a file with no image draws its first table", async () => {
    const image = await render(MIXED, "png", { percentile: 100 }, { assetsUrl: ASSETS });
    expect([image.backend, isGrey(image.bytes)]).toEqual(["fits/png", true]);
    const table = await render(TABLE_ONLY, "png", {}, { assetsUrl: ASSETS });
    expect([table.backend, isGrey(table.bytes)]).toEqual(["fits/table+plot/svg+raster/resvg", false]);
    expect(await fault(render(TILES, "png"))).toBe("E_UNSUPPORTED: unit 1 holds a tile-compressed image; the engine does not read the tile compression convention");
    expect((await render(join(TILES, CURVE), "png", {}, { assetsUrl: ASSETS })).backend).toBe("fits/table+plot/svg+raster/resvg");
  });
  test("an option of the other kind rejects", async () => {
    expect(await fault(render(MIXED, "png", { hdu: 2, stretch: "log" }))).toBe("E_INPUT: unit 2 is a table; a figure of a table takes no option stretch");
    expect(await fault(render(MIXED, "png", { hdu: 3, plane: 1 }))).toBe("E_INPUT: unit 3 is a table; a figure of a table takes no option plane");
    expect(await fault(render(TABLE_ONLY, "png", { min: 0 }))).toBe("E_INPUT: unit 1 is a table; a figure of a table takes no option min");
    expect(await fault(render(MIXED, "png", { hdu: 1, x: "TIME" }))).toBe("E_INPUT: fits to an image takes no option x");
    expect(await fault(render(MIXED, "png", { title: "T" }))).toBe("E_INPUT: fits to an image takes no option title");
    expect(await fault(render(MIXED, "png", { x: 5 }))).toContain("E_INPUT: ");
  });
  test("the backends check each option value before the read of the file", async () => {
    const png = await import("../../src/fits/backend-png.ts");
    const garbage = new Uint8Array(10);
    const direct = (options: Record<string, unknown>) => png.render({ type: "fits", format: "png", source: garbage, options, settings: { maxMemoryMb: 64 } } as never);
    expect(await fault(direct({ type: "area" }))).toBe("E_INPUT: option type must be one of line, scatter, bar");
    expect(await fault(direct({ stretch: "cube" }))).toBe("E_INPUT: option stretch must be one of linear, log, sqrt, asinh");
    expect(await fault(direct({ scale: 2 }))).toBe("E_INPUT: fits to an image takes no option scale");
    expect(await fault(direct({ quality: 2 }))).toBe("E_INPUT: fits to an image takes no option quality");
    expect(await fault(direct({}))).toBe("E_INPUT: a FITS file has 2880 bytes or more; the source has 10");
  });
  test("with no browser, webp, jpeg and pdf of a table reject with E_STAGE_MISSING", async () => {
    for (const format of ["webp", "jpeg", "pdf"]) {
      expect(await fault(render(TABLE_ONLY, format, { x: "TIME" }))).toBe("E_STAGE_MISSING: the browser stage needs SCIENG_BROWSER or the browser configuration key");
    }
    expect(await fault(render(TABLE_ONLY, "webp", { quality: 0 }))).toContain("E_INPUT: option quality");
  });
});

describe("readContent", () => {
  const read = (format: string, options: Record<string, unknown>, source: Uint8Array = MIXED) => {
    const { content } = readContent({ type: "fits", format, source, options, settings: { maxMemoryMb: 64 } } as never);
    return content.kind === "table" ? `table ${content.unit.index}` : "image";
  };
  const reject = (format: string, options: Record<string, unknown>) => {
    const err = rejection(() => read(format, options));
    return `${err.code}: ${err.message}`;
  };
  test("webp and jpeg take quality with a table and with an image", () => {
    expect(["webp", "jpeg"].map((format) => read(format, { quality: 5, hdu: 2, x: "TIME" }))).toEqual(["table 2", "table 2"]);
    expect(["webp", "jpeg"].map((format) => read(format, { quality: 5 }))).toEqual(["image", "image"]);
    expect(reject("png", { quality: 5 })).toBe("E_INPUT: fits to an image takes no option quality");
    expect(reject("pdf", { quality: 5 })).toBe("E_INPUT: fits to a figure of a table takes no option quality");
    expect(reject("webp", { hdu: 2, scale: 2 })).toBe("E_INPUT: fits to an image takes no option scale");
    expect(reject("jpeg", { hdu: 2, header: true })).toBe("E_INPUT: fits to an image takes no option header");
  });
  test("an option of an image with a table rejects, and an option of a table with an image stays for the image render", () => {
    expect(reject("jpeg", { hdu: 2, percentile: 99 })).toBe("E_INPUT: unit 2 is a table; a figure of a table takes no option percentile");
    expect(reject("webp", { hdu: 3, max: 1 })).toBe("E_INPUT: unit 3 is a table; a figure of a table takes no option max");
    expect(read("png", { hdu: 1, x: "TIME", stretch: "log" })).toBe("image");
    expect(read("pdf", { x: "TIME", y: "2", type: "bar", title: "T" })).toBe("table 2");
  });
});

describe("chooseContent", () => {
  const choose = (bytes: Uint8Array, hdu: number | undefined, format: string) => {
    const content = chooseContent(readFits(bytes), hdu, format);
    return content.kind === "table" ? `table ${content.unit.index}` : "image";
  };
  test("the kind of the unit of hdu decides", () => {
    expect([0, 1, 2, 3].map((hdu) => choose(MIXED, hdu, "png"))).toEqual(["image", "image", "table 2", "table 3"]);
    expect([2, 3].map((hdu) => choose(MIXED, hdu, "svg"))).toEqual(["table 2", "table 3"]);
    expect(choose(TILES, 1, "jpeg")).toBe("image");
    expect(rejection(() => choose(MIXED, 4, "png")).message).toBe("option hdu is 4; the file has the units 0 to 3");
  });
  test("without hdu, a figure format takes the first table and an image format takes the first image", () => {
    expect(["svg", "pdf", "html"].map((format) => choose(MIXED, undefined, format))).toEqual(["table 2", "table 2", "table 2"]);
    expect(["png", "webp", "jpeg"].map((format) => choose(MIXED, undefined, format))).toEqual(["image", "image", "image"]);
    expect(["png", "webp", "jpeg"].map((format) => choose(TABLE_ONLY, undefined, format))).toEqual(["table 1", "table 1", "table 1"]);
    expect(choose(join(empty, MAGS, CURVE), undefined, "png")).toBe("table 1");
    expect(choose(TILES, undefined, "png")).toBe("image");
    expect(choose(empty, undefined, "png")).toBe("image");
  });
});

describe("fits to json with a table", () => {
  const schema = JSON.parse(readFileSync(joinPath(import.meta.dir, "..", "..", "src", "structure", "schemas", "fits.schema.json"), "utf8")) as Schema;
  const units = async (source: Uint8Array) => {
    const out = await render(source, "json");
    const value = JSON.parse(text(out.bytes)) as { units: { kind: string; columns?: unknown }[] };
    expect(validate(schema, value)).toEqual([]);
    expect(undeclaredFields(schema, value)).toEqual([]);
    return { columns: value.units.map((item) => item.columns), warnings: out.warnings };
  };
  test("a table unit lists its columns, and each other unit has no such field", async () => {
    expect(await units(MIXED)).toEqual({
      columns: [
        undefined,
        undefined,
        [{ name: "TIME", format: "E", unit: "s" }, { name: "FLUX <1>", format: "D", unit: "Jy" }, { name: "FLAG", format: "3A" }],
        [{ name: "PHASE", format: "F6.2" }, { name: "MAG", format: "F6.2", unit: "mag" }],
      ],
      warnings: [],
    });
    expect((await units(join(empty, binaryTable([{ form: "1PE(2)", values: [] }])))).columns[1]).toEqual([{ format: "1PE(2)" }]);
    expect(await units(TILES)).toEqual({ columns: [undefined, undefined], warnings: [] });
  });
  test("a table with a fault of its keywords has no columns and one warning", async () => {
    const bad = join(empty, unit([...extensionCards("BINTABLE", 8, [4, 0]), card("TFIELDS", 1), card("TFORM1", "1G")]));
    expect(await units(bad)).toEqual({
      columns: [undefined, undefined],
      warnings: ['the output lists no column of a table with a fault: unit 1: TFORM1 is "1G"; the format of a binary table is a repeat count and one of the letters L, X, B, I, J, K, A, E, D, C, M, P, Q'],
    });
  });
});

describe("the check of a fits source with a table", () => {
  const check = (source: Uint8Array) => checkWithDeps({ type: "fits", source } as never, {}, ISOLATED_CONFIG_DEPS);
  test("a good table gives no diagnostic", async () => {
    expect((await check(MIXED)).diagnostics).toEqual([]);
    expect((await check(TILES)).diagnostics).toEqual([]);
  });
  test("the first fault of the table keywords is the fault of the check", async () => {
    const badForm = unit([...extensionCards("BINTABLE", 8, [4, 0]), card("TFIELDS", 1), card("TFORM1", "1G")]);
    const badWidth = unit([...extensionCards("TABLE", 8, [4, 0]), card("TFIELDS", 1), card("TBCOL1", 1), card("TFORM1", "F8.3")]);
    expect((await check(join(empty, CURVE, badWidth, badForm))).diagnostics as unknown[]).toEqual([{ code: "E_INPUT", severity: "error", message: "unit 2: the field of column 1 ends at character 8; NAXIS1 is 4" }]);
  });
});
