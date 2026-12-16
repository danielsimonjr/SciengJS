import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chemToSvg, loadChemToolkit, type ChemToolkit } from "../../src/chem/draw.ts";
import { gridSvg, readSdfOptions, sdfLabel, sdfToSvg, SDF_CELL_HEIGHT, SDF_CELL_WIDTH, SDF_LABEL_HEIGHT, MAX_SDF_LABEL_CHARS } from "../../src/chem/sdf-draw.ts";
import { MAX_SDF_GRID } from "../../src/chem/sdf.ts";
import { xmlErrors } from "../support/xml-wellformed.ts";

const CORPUS = fileURLToPath(new URL("../corpus/", import.meta.url));
const corpus = (file: string): string => readFileSync(join(CORPUS, file), "utf8");
const ETHANOL = corpus("mol/ethanol.mol");
const MOL = ETHANOL.slice(0, ETHANOL.indexOf("M  END") + 7);
const record = (fields = ""): string => MOL + fields + "$$$$\n";

/** A loader that counts its calls, so a test can prove that a rejection came before the toolkit. */
function countingLoader(): { load: () => Promise<ChemToolkit>; calls: () => number } {
  let calls = 0;
  return {
    load: () => {
      calls++;
      return loadChemToolkit();
    },
    calls: () => calls,
  };
}

async function fault(run: () => Promise<unknown>): Promise<{ code?: string; message?: string; line?: number }> {
  try {
    await run();
  } catch (error) {
    const { code, message, line } = error as { code?: string; message?: string; line?: number };
    return line === undefined ? { code, message } : { code, message, line };
  }
  return {};
}

describe("sdfToSvg: one record", () => {
  test("the default is record 1, and its bytes are the bytes of a mol render of its Molfile", async () => {
    const drawing = await sdfToSvg(corpus("sdf/one.sdf"));
    expect(drawing).toEqual(await chemToSvg("mol", ETHANOL));
    expect(await sdfToSvg(corpus("sdf/three.sdf"), {})).toEqual(drawing);
  });

  test("the option record selects a record", async () => {
    const glycine = await chemToSvg("mol", corpus("mol/glycine-zwitterion.mol"));
    expect(await sdfToSvg(corpus("sdf/three.sdf"), { record: 2 })).toEqual(glycine);
    expect((await sdfToSvg(corpus("sdf/three.sdf"), { record: 3 })).svg).not.toBe(glycine.svg);
  });

  test("a record number over the count rejects before the toolkit loads", async () => {
    const loader = countingLoader();
    expect(await fault(() => sdfToSvg(corpus("sdf/three.sdf"), { record: 4 }, loader.load))).toEqual({
      code: "E_INPUT",
      message: "the option record is 4; the SD file has 3 records",
    });
    expect(loader.calls()).toBe(0);
  });

  test("only the selected record is checked, and its fault names the record before the toolkit loads", async () => {
    const loader = countingLoader();
    const source = corpus("sdf/bad/bad-molfile.sdf");
    expect((await sdfToSvg(source, { record: 1 })).svg).toBe((await chemToSvg("mol", ETHANOL)).svg);
    expect(await fault(() => sdfToSvg(source, { record: 2 }, loader.load))).toEqual({
      code: "E_INPUT",
      message: "SDF record 2: Molfile line 9: the bond names an atom outside the atom block",
      line: 23,
    });
    expect(loader.calls()).toBe(0);
  });

  test("a fault of the reader rejects before the toolkit loads", async () => {
    const loader = countingLoader();
    expect((await fault(() => sdfToSvg(corpus("sdf/bad/many-records.sdf"), {}, loader.load))).code).toBe("E_LIMIT");
    expect(loader.calls()).toBe(0);
  });

  test("a Molfile that the toolkit cannot read rejects with the number of the record", async () => {
    const broken: ChemToolkit = { Molecule: { fromSmiles: () => { throw new Error("no"); }, fromMolfile: () => { throw new Error("Class$S12: bad atom"); } } };
    expect(await fault(() => sdfToSvg(record() + record(), { record: 2 }, async () => broken))).toEqual({
      code: "E_INPUT",
      message: "the toolkit cannot read the Molfile of record 2: bad atom",
    });
  });

  test("label without columns, and record with columns, reject", async () => {
    const loader = countingLoader();
    expect(await fault(() => sdfToSvg(record(), { label: "NAME" }, loader.load))).toEqual({ code: "E_INPUT", message: "the option label needs the option columns" });
    expect(await fault(() => sdfToSvg(record(), { record: 1, columns: 2 }, loader.load))).toEqual({
      code: "E_INPUT",
      message: "the options record and columns cannot be used together",
    });
    expect(loader.calls()).toBe(0);
  });
});

describe("readSdfOptions", () => {
  const message = (options: Record<string, unknown>): string | undefined => {
    try {
      readSdfOptions(options);
    } catch (error) {
      return (error as Error).message;
    }
    return undefined;
  };

  test("the valid options pass, and an absent option is absent", () => {
    expect(readSdfOptions({})).toEqual({});
    expect(readSdfOptions({ record: 1000, scale: 2 })).toEqual({ record: 1000 });
    expect(readSdfOptions({ columns: 8, label: "N".repeat(80) })).toEqual({ columns: 8, label: "N".repeat(80) });
    expect(readSdfOptions({ columns: 1, label: "N", record: undefined })).toEqual({ columns: 1, label: "N" });
  });

  test("a record that is not an integer from 1 to 1000 rejects", () => {
    for (const value of [0, 1001, 1.5, "1", Number.NaN, null]) {
      expect(message({ record: value })).toBe("the option record must be an integer from 1 to 1000");
    }
  });

  test("columns that is not an integer from 1 to 8 rejects", () => {
    for (const value of [0, 9, 2.5, "2", true]) {
      expect(message({ columns: value })).toBe("the option columns must be an integer from 1 to 8");
    }
  });

  test("a label that is not a string of 1 to 80 characters rejects", () => {
    for (const value of ["", "N".repeat(81), 1, null]) {
      expect(message({ columns: 2, label: value })).toBe("the option label must be a string of 1 to 80 characters");
    }
  });
});

describe("sdfLabel", () => {
  test("the label is the first line of the value without the blanks at its two ends", () => {
    expect(sdfLabel("ethanol")).toBe("ethanol");
    expect(sdfLabel("  a zwitterion \nwith two lines")).toBe("a zwitterion");
    expect(sdfLabel("")).toBe("");
  });

  test("a label over 40 characters is cut to 37 characters and three dots", () => {
    expect(MAX_SDF_LABEL_CHARS).toBe(40);
    expect(sdfLabel("x".repeat(40))).toBe("x".repeat(40));
    expect(sdfLabel("x".repeat(41))).toBe("x".repeat(37) + "...");
  });

  test("the cut counts characters and does not split a character outside the Basic Multilingual Plane", () => {
    const flask = "\u{1F9EA}";
    expect(sdfLabel(flask.repeat(40))).toBe(flask.repeat(40));
    expect(sdfLabel(flask.repeat(41))).toBe(flask.repeat(37) + "...");
  });
});

describe("gridSvg: the layout", () => {
  const cell = (id: string, width: number, height: number, label?: string) => ({
    svg: `<svg id="${id}" xmlns="http://www.w3.org/2000/svg" version="1.1" width="${width}px" height="${height}px" viewBox="7 9 ${width} ${height}">\n  <line id="x" />\n</svg>`,
    ...(label === undefined ? {} : { label }),
  });

  test("the cell sizes are the sizes of the design", () => {
    expect([SDF_CELL_WIDTH, SDF_CELL_HEIGHT, SDF_LABEL_HEIGHT]).toEqual([240, 180, 24]);
  });

  test("the rows fill from left to right, and each drawing is in the center of its cell", () => {
    const svg = gridSvg([cell("chem-1", 100, 80), cell("chem-2", 240, 180), cell("chem-3", 41, 21)], 2, false);
    expect(svg.split("\n")).toEqual([
      '<svg id="chem" xmlns="http://www.w3.org/2000/svg" version="1.1" width="480px" height="360px" viewBox="0 0 480 360">',
      '<svg id="chem-1" x="70" y="50" width="100" height="80" viewBox="7 9 100 80">',
      '  <line id="x" />',
      "</svg>",
      '<svg id="chem-2" x="240" y="0" width="240" height="180" viewBox="7 9 240 180">',
      '  <line id="x" />',
      "</svg>",
      '<svg id="chem-3" x="99.5" y="259.5" width="41" height="21" viewBox="7 9 41 21">',
      '  <line id="x" />',
      "</svg>",
      "</svg>",
    ]);
  });

  test("the grid is not wider than its cells, and one column gives one cell on each row", () => {
    expect(gridSvg([cell("chem-1", 100, 80)], 8, false).split("\n")[0]).toContain('width="240px" height="180px" viewBox="0 0 240 180"');
    const column = gridSvg([cell("chem-1", 100, 80), cell("chem-2", 100, 80)], 1, false).split("\n");
    expect(column[0]).toContain('width="240px" height="360px"');
    expect(column[4]).toBe('<svg id="chem-2" x="70" y="230" width="100" height="80" viewBox="7 9 100 80">');
    expect(gridSvg([cell("a", 10, 10), cell("b", 10, 10), cell("c", 10, 10)], 3, false).split("\n")[0]).toContain('width="720px" height="180px"');
    expect(gridSvg([cell("a", 10, 10), cell("b", 10, 10), cell("c", 10, 10), cell("d", 10, 10)], 3, false).split("\n")[0]).toContain('width="720px" height="360px"');
  });

  test("a label is under its structure, in the center of the cell, and its text is escaped", () => {
    const svg = gridSvg([cell("chem-1", 100, 80, "a & <b>"), cell("chem-2", 100, 80), cell("chem-3", 100, 80, "")], 2, true).split("\n");
    expect(svg[0]).toContain('width="480px" height="408px" viewBox="0 0 480 408"');
    expect(svg[4]).toBe('<text x="120" y="196" font-family="sans-serif" font-size="13" text-anchor="middle" fill="rgb(0,0,0)" stroke="none">a &amp; &lt;b&gt;</text>');
    expect(svg[5]).toBe('<svg id="chem-2" x="310" y="50" width="100" height="80" viewBox="7 9 100 80">');
    expect(svg[8]).toBe('<svg id="chem-3" x="70" y="254" width="100" height="80" viewBox="7 9 100 80">');
    expect(svg.filter((line) => line.startsWith("<text"))).toHaveLength(1);
  });

  test("a drawing larger than its cell is scaled down to the cell", () => {
    const wide = gridSvg([cell("chem-1", 480, 180)], 1, false).split("\n");
    expect(wide[1]).toBe('<svg id="chem-1" x="0" y="45" width="240" height="90" viewBox="7 9 480 180">');
    const tall = gridSvg([cell("chem-1", 120, 720)], 1, false).split("\n");
    expect(tall[1]).toBe('<svg id="chem-1" x="105" y="0" width="30" height="180" viewBox="7 9 120 720">');
  });

  test("a position has two decimals at most", () => {
    expect(gridSvg([cell("chem-1", 100.333, 80)], 1, false).split("\n")[1]).toBe('<svg id="chem-1" x="69.83" y="50" width="100.33" height="80" viewBox="7 9 100.333 80">');
    // 69.875 is between two values of two decimals: the larger value is the result.
    expect(gridSvg([cell("chem-1", 100.25, 80)], 1, false).split("\n")[1]).toBe('<svg id="chem-1" x="69.88" y="50" width="100.25" height="80" viewBox="7 9 100.25 80">');
  });

  test("a drawing with no size in its first tag rejects with E_INTERNAL", () => {
    expect(() => gridSvg([{ svg: '<svg id="chem-1">\n</svg>' }], 1, false)).toThrow("the toolkit gave a drawing with no size for a cell of the grid");
  });
});

describe("sdfToSvg: the grid", () => {
  test("each structure is a nested svg with its own id and its own style rules", async () => {
    const drawing = await sdfToSvg(corpus("sdf/three.sdf"), { columns: 2, label: "NAME" });
    expect(drawing.warnings).toEqual([]);
    expect(xmlErrors(drawing.svg)).toEqual([]);
    const ids = [...drawing.svg.matchAll(/ id="([^"]*)"/g)].map((match) => match[1]);
    expect(ids).toEqual(["chem", "chem-1", "chem-2", "chem-3"]);
    for (const id of ["chem-1", "chem-2", "chem-3"]) {
      expect(drawing.svg.split(`<style> #${id} text {font-family: sans-serif;} #${id} line { stroke-linecap:round; } #${id} polygon { stroke-linejoin:round; } </style>`)).toHaveLength(2);
    }
    expect(drawing.svg).not.toContain("#chem ");
    expect(drawing.svg).not.toContain('class="event"');
    expect(drawing.svg.split("\n")[0]).toBe('<svg id="chem" xmlns="http://www.w3.org/2000/svg" version="1.1" width="480px" height="408px" viewBox="0 0 480 408">');
    expect([...drawing.svg.matchAll(/<text x="\d+" y="\d+" font-family="sans-serif"[^>]*>([^<]*)<\/text>/g)].map((match) => match[1])).toEqual(["ethanol", "glycine", "benzene"]);
  });

  test("the same request gives the same bytes", async () => {
    expect(await sdfToSvg(corpus("sdf/three.sdf"), { columns: 3 })).toEqual(await sdfToSvg(corpus("sdf/three.sdf"), { columns: 3 }));
  });

  test("a grid with no label has no label row and no label text", async () => {
    const drawing = await sdfToSvg(corpus("sdf/three.sdf"), { columns: 3 });
    expect(drawing.svg.split("\n")[0]).toContain('width="720px" height="180px"');
    expect(drawing.svg).not.toContain("font-family=");
  });

  test("the text of a label goes through escapeXml", async () => {
    const drawing = await sdfToSvg(corpus("sdf/three.sdf"), { columns: 1, label: "COMMENT" });
    expect(drawing.svg).toContain(">a zwitterion at pH 7</text>");
    const hostile = await sdfToSvg(record('>  <N>\n</text><script>alert(1)</script> & "quote"\n\n'), { columns: 1, label: "N" });
    expect(hostile.svg).toContain(">&lt;/text&gt;&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;q...</text>");
    expect(hostile.svg).not.toContain("<script");
    expect(xmlErrors(hostile.svg)).toEqual([]);
  });

  test("records without the field give one warning with their count", async () => {
    const drawing = await sdfToSvg(corpus("sdf/three.sdf"), { columns: 2, label: "BOILING.POINT" });
    expect(drawing.warnings).toEqual(["1 record of the grid has no data field BOILING.POINT"]);
    const two = await sdfToSvg(record() + record(">  <A>\n1\n\n") + record(), { columns: 2, label: "A" });
    expect(two.warnings).toEqual(["2 records of the grid have no data field A"]);
  });

  test("a label that no record of the grid has rejects before the toolkit loads", async () => {
    const loader = countingLoader();
    expect(await fault(() => sdfToSvg(corpus("sdf/three.sdf"), { columns: 2, label: "name" }, loader.load))).toEqual({
      code: "E_INPUT",
      message: "no record of the grid has the data field name",
    });
    expect(loader.calls()).toBe(0);
  });

  test("each record of the grid is checked before the toolkit loads", async () => {
    const loader = countingLoader();
    expect(await fault(() => sdfToSvg(corpus("sdf/bad/dense-record.sdf"), { columns: 2 }, loader.load))).toEqual({
      code: "E_LIMIT",
      message: "SDF record 3: atom 1 of the structure has more than 8 bonds",
      line: 23,
    });
    expect(loader.calls()).toBe(0);
  });

  test("a grid holds the first 64 records, warns about the others and does not check them", async () => {
    const broken = MOL.replace("  2  3  1  0", "  2  9  1  0") + "$$$$\n";
    const full = await sdfToSvg(record().repeat(MAX_SDF_GRID), { columns: 8 });
    expect(full.warnings).toEqual([]);
    expect(full.svg.split("\n")[0]).toContain('width="1920px" height="1440px"');
    const over = await sdfToSvg(record().repeat(MAX_SDF_GRID) + broken, { columns: 8 });
    expect(over.warnings).toEqual(["the grid shows the first 64 of 65 records"]);
    expect(over.svg).toBe(full.svg);
    expect([...over.svg.matchAll(/<svg id="chem-(\d+)"/g)].map((match) => match[1])).toEqual(Array.from({ length: 64 }, (_, i) => String(i + 1)));
    expect((await fault(() => sdfToSvg(record().repeat(MAX_SDF_GRID - 1) + broken, { columns: 8 }))).message).toBe(
      "SDF record 64: Molfile line 9: the bond names an atom outside the atom block",
    );
  });

  test("the toolkit loads one time for a grid", async () => {
    const loader = countingLoader();
    await sdfToSvg(corpus("sdf/five.sdf"), { columns: 3 }, loader.load);
    expect(loader.calls()).toBe(1);
  });
});

describe("sdfToSvg: the toolkit output", () => {
  /** A toolkit that gives the same SVG text for each Molfile, with the identifier of the canvas in its first tag. */
  const fake = (body: string, sizes: number[] = []): (() => Promise<ChemToolkit>) => {
    return async () => ({
      Molecule: {
        fromSmiles: () => {
          throw new Error("not used");
        },
        fromMolfile: () => ({
          getAllAtoms: () => 1,
          toSVG: (width: number, height: number, id: string) => {
            sizes.push(width, height);
            return `<svg id="${id}" xmlns="http://www.w3.org/2000/svg" version="1.1" width="10px" height="10px" viewBox="0 0 10 10">\n${body}\n</svg>`;
          },
        }),
      },
    });
  };
  const HOSTILE = '  <script>alert(1)</script>\n  <line x1="0" y1="0" x2="1" y2="1" onclick="x()" />';

  test("the drawing of one record goes through the output sanitiser", async () => {
    const out = await sdfToSvg(record(), {}, fake(HOSTILE));
    expect(out.svg).not.toContain("script");
    expect(out.svg).not.toContain("onclick");
    expect(out.svg).toContain("<line ");
    expect(out.warnings.length).toBeGreaterThan(0);
  });

  test("the grid goes through the output sanitiser, and its warnings follow the warnings of the grid", async () => {
    const out = await sdfToSvg(record().repeat(65), { columns: 8 }, fake('  <text x="1" y="1">a\uFFFFb</text>'));
    expect(out.svg).toContain(">a\uFFFDb</text>");
    expect(out.warnings).toEqual(["the grid shows the first 64 of 65 records", "each character outside the XML 1.0 range is shown as U+FFFD"]);
    const hostile = await sdfToSvg(record() + record(), { columns: 2 }, fake(HOSTILE));
    expect(hostile.svg).not.toContain("script");
    expect(hostile.svg).not.toContain("onclick");
    expect(hostile.svg.match(/<line /g)).toHaveLength(2);
  });

  test("the canvas of a grid cell is the cell less the margin of the crop on each side", async () => {
    const sizes: number[] = [];
    await sdfToSvg(record() + record(), { columns: 2 }, fake("", sizes));
    expect(sizes).toEqual([220, 160, 220, 160]);
    const single: number[] = [];
    await sdfToSvg(record(), {}, fake("", single));
    expect(single).toEqual([800, 600]);
  });

  test("a long chain fills its cell and is not scaled by the grid", async () => {
    const atoms = Array.from({ length: 40 }, (_, i) => `${(i * 1.5).toFixed(4).padStart(10)}${"0.0000".padStart(10)}${"0.0000".padStart(10)} C   0  0  0  0  0  0  0  0  0  0  0  0`);
    const bonds = Array.from({ length: 39 }, (_, i) => `${String(i + 1).padStart(3)}${String(i + 2).padStart(3)}  1  0  0  0  0`);
    const chain = ["chain", "", "", " 40 39  0  0  0  0  0  0  0  0999 V2000", ...atoms, ...bonds, "M  END", "$$$$", ""].join("\n");
    const svg = (await sdfToSvg(chain, { columns: 1 })).svg;
    const [, x, width, boxWidth] = /<svg id="chem-1" x="([0-9.]+)" y="[0-9.]+" width="([0-9.]+)" height="[0-9.]+" viewBox="\S+ \S+ (\S+) \S+">/.exec(svg) as RegExpExecArray;
    expect(Number(width)).toBe(240);
    expect(Number(boxWidth)).toBe(240);
    expect(Number(x)).toBe(0);
  });

  test("a full call stack in the toolkit rejects with E_LIMIT, and an empty structure names the record", async () => {
    const deep: ChemToolkit = { Molecule: { fromSmiles: () => { throw new Error("no"); }, fromMolfile: () => { throw new RangeError("Maximum call stack size exceeded"); } } };
    expect((await fault(() => sdfToSvg(record(), { columns: 1 }, async () => deep))).code).toBe("E_LIMIT");
    const empty: ChemToolkit = { Molecule: { fromSmiles: () => { throw new Error("no"); }, fromMolfile: () => ({ getAllAtoms: () => 0, toSVG: () => "" }) } };
    expect(await fault(() => sdfToSvg(record() + record(), { columns: 1 }, async () => empty))).toEqual({
      code: "E_INPUT",
      message: "the toolkit cannot read the Molfile of record 1: the structure has no atom",
    });
  });
});

describe("sdf corpus", () => {
  const dir = join(CORPUS, "sdf");
  const sources = readdirSync(dir).filter((file) => file.endsWith(".sdf")).sort();
  /** The options of the grid file of each corpus source, and the warnings of that render. */
  const GRIDS: Record<string, { options: { columns: number; label?: string }; warnings: string[] }> = {
    "one.sdf": { options: { columns: 1, label: "FORMULA" }, warnings: [] },
    "three.sdf": { options: { columns: 2, label: "NAME" }, warnings: [] },
    "five.sdf": { options: { columns: 3, label: "NAME" }, warnings: ["1 record of the grid has no data field NAME"] },
  };

  test("the folder holds the files of the design", () => {
    expect(sources).toEqual(["five.sdf", "one.sdf", "three.sdf"]);
    expect(Object.keys(GRIDS).sort()).toEqual(sources);
  });

  for (const file of sources) {
    test(`${file}: record 1 and the grid are byte-exact with their expected svg and are well formed`, async () => {
      const source = readFileSync(join(dir, file), "utf8");
      const one = await sdfToSvg(source);
      expect(one.svg).toBe(readFileSync(join(dir, file.slice(0, -4) + ".expected.svg"), "utf8"));
      expect(one.warnings).toEqual([]);
      const grid = await sdfToSvg(source, GRIDS[file]?.options);
      expect(grid.svg).toBe(readFileSync(join(dir, file.slice(0, -4) + ".grid.expected.svg"), "utf8"));
      expect(grid.warnings).toEqual(GRIDS[file]?.warnings ?? []);
      expect(xmlErrors(grid.svg)).toEqual([]);
    });
  }
});
