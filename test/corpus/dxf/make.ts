/**
 * Writes the DXF corpus: the drawings of this folder and the bad files of `bad/`. Run it with `bun test/corpus/dxf/make.ts`.
 * With `--approve`, it also writes the expected SVG and JSON of each drawing from the engine. Read each new picture
 * before you commit it. The file `engine-outline.dxf` comes from the DXF writer of the mesh stage.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { render as renderJson } from "../../../src/dxf/backend-json.ts";
import { renderDxfSvg } from "../../../src/dxf/render.ts";
import { render } from "../../../src/index.ts";
import { dxfFile, groups, section } from "../../support/dxf.ts";
import { testSettings } from "../../support/settings.ts";

const DIR = fileURLToPath(new URL("./", import.meta.url));
const BAD = join(DIR, "bad");
type List = (number | string)[];

const layer = (name: string, colour: number, flags = 0): List => [0, "LAYER", 2, name, 70, flags, 62, colour, 6, "CONTINUOUS"];
const layers = (...list: List[]): string => section("TABLES", 0, "TABLE", 2, "LAYER", 70, list.length, ...list.flat(), 0, "ENDTAB");
const line = (name: string, x1: number, y1: number, x2: number, y2: number, ...more: List): List => [0, "LINE", 8, name, ...more, 10, x1, 20, y1, 30, 0, 11, x2, 21, y2, 31, 0];
const circle = (name: string, x: number, y: number, r: number): List => [0, "CIRCLE", 8, name, 10, x, 20, y, 30, 0, 40, r];
const insert = (name: string, block: string, x: number, y: number, ...more: List): List => [0, "INSERT", 8, name, 2, block, 10, x, 20, y, 30, 0, ...more];
const block = (name: string, x: number, y: number, ...inner: List): List => [0, "BLOCK", 8, "0", 2, name, 70, 0, 10, x, 20, y, 30, 0, ...inner, 0, "ENDBLK", 8, "0"];
const BULGE_QUARTER = 0.41421356237;

const GOOD: Record<string, string> = {
  // A plate with round corners, four holes and two centre lines. The header gives the units and the box.
  "plate.dxf": dxfFile(
    groups(999, "A plate with four holes, written by test/corpus/dxf/make.ts"),
    section("HEADER", 9, "$ACADVER", 1, "AC1015", 9, "$INSUNITS", 70, 4, 9, "$EXTMIN", 10, 0, 20, 0, 30, 0, 9, "$EXTMAX", 10, 120, 20, 80, 30, 0),
    layers(layer("outline", 7), layer("holes", 1), layer("centre", 3)),
    section(
      "ENTITIES",
      ...[0, "LWPOLYLINE", 8, "outline", 90, 8, 70, 1],
      ...[10, 10, 20, 0, 10, 110, 20, 0, 42, BULGE_QUARTER, 10, 120, 20, 10, 10, 120, 20, 70, 42, BULGE_QUARTER],
      ...[10, 110, 20, 80, 10, 10, 20, 80, 42, BULGE_QUARTER, 10, 0, 20, 70, 10, 0, 20, 10, 42, BULGE_QUARTER],
      ...circle("holes", 20, 20, 6),
      ...circle("holes", 100, 20, 6),
      ...circle("holes", 100, 60, 6),
      ...circle("holes", 20, 60, 6),
      ...circle("holes", 60, 40, 15),
      ...line("centre", 40, 40, 80, 40),
      ...line("centre", 60, 20, 60, 60),
    ),
  ),
  // Each curve kind: arcs, a full ellipse and a part of an ellipse, bulges of the two signs, and a POLYLINE of release 12. The lines end with CR LF.
  "curves.dxf": dxfFile(
    section("HEADER", 9, "$ACADVER", 1, "AC1009"),
    section(
      "ENTITIES",
      ...[0, "ARC", 8, "0", 10, 0, 20, 0, 40, 20, 50, 0, 51, 90],
      ...[0, "ARC", 8, "0", 62, 5, 10, 0, 20, 0, 40, 15, 50, 300, 51, 60],
      ...[0, "ARC", 8, "0", 62, 1, 10, 0, 20, 0, 40, 10, 50, 180, 51, 270],
      ...[0, "ELLIPSE", 8, "0", 62, 3, 10, 60, 20, 0, 30, 0, 11, 25, 21, 0, 31, 0, 40, 0.4, 41, 0, 42, 6.283185307179586],
      ...[0, "ELLIPSE", 8, "0", 62, 6, 10, 60, 20, 0, 30, 0, 11, 10, 21, 10, 31, 0, 40, 0.5, 41, 0, 42, 3.141592653589793],
      ...[0, "LWPOLYLINE", 8, "0", 62, 4, 90, 4, 70, 0, 10, 100, 20, -20, 42, 1, 10, 100, 20, 0, 42, -1, 10, 100, 20, 20, 42, 0.5, 10, 120, 20, 20],
      ...[0, "POLYLINE", 8, "0", 62, 2, 66, 1, 10, 0, 20, 0, 30, 0, 70, 1],
      ...[0, "VERTEX", 8, "0", 10, 130, 20, -20, 30, 0, 0, "VERTEX", 8, "0", 10, 160, 20, -20, 30, 0, 42, 0.6, 0, "VERTEX", 8, "0", 10, 160, 20, 20, 30, 0, 0, "VERTEX", 8, "0", 10, 130, 20, 20, 30, 0, 42, -0.3],
      ...[0, "SEQEND", 8, "0"],
    ),
  ).replaceAll("\n", "\r\n"),
  // Blocks: a scale, a rotation, a grid, a block in a block, the layer 0 and the colour of the insert.
  "blocks.dxf": dxfFile(
    layers(layer("0", 7), layer("frame", 5), layer("bolts", 1)),
    section(
      "BLOCKS",
      ...block("bolt", 0, 0, ...circle("0", 0, 0, 2), ...line("0", -3, 0, 3, 0, 62, 0), ...line("0", 0, -3, 0, 3, 62, 0)),
      ...block("flange", 0, 0, ...circle("frame", 0, 0, 12), ...insert("0", "bolt", 8, 0), ...insert("0", "bolt", -8, 0), ...insert("0", "bolt", 0, 8, 62, 3), ...insert("0", "bolt", 0, -8, 62, 3)),
      ...block("corner", 5, 5, ...[0, "LWPOLYLINE", 8, "0", 90, 3, 70, 0, 10, 5, 20, 15, 10, 5, 20, 5, 10, 15, 20, 5]),
    ),
    section(
      "ENTITIES",
      ...insert("bolts", "flange", 20, 20),
      ...insert("bolts", "flange", 60, 20, 41, 1.5, 42, 0.75, 50, 30),
      ...insert("bolts", "bolt", 90, 5, 70, 4, 71, 3, 44, 8, 45, 10, 50, 15),
      ...insert("frame", "corner", 0, 0),
      ...insert("frame", "corner", 130, 0, 50, 90),
      ...insert("frame", "corner", 130, 45, 50, 180),
      ...insert("frame", "corner", 0, 45, 50, 270),
    ),
  ),
  // Text, splines and the kinds that the engine does not draw.
  "notes.dxf": dxfFile(
    layers(layer("text", 5), layer("shape", 7)),
    section(
      "ENTITIES",
      ...[0, "TEXT", 8, "text", 10, 0, 20, 40, 30, 0, 40, 5, 1, "%%c12 %%p0.05 at 45%%d"],
      ...[0, "TEXT", 8, "text", 62, 1, 10, 0, 20, 0, 30, 0, 40, 4, 1, "turned \\U+00e9", 50, 30],
      ...[0, "MTEXT", 8, "text", 10, 60, 20, 45, 30, 0, 40, 4, 71, 1, 3, "{\\fArial|b1;Bold} and \\Lunder\\l", 1, "\\Psecond line \\S1^2;\\Pa < b & c"],
      ...[0, "SPLINE", 8, "shape", 70, 8, 71, 3, 74, 4, 11, 60, 21, 0, 31, 0, 11, 75, 21, 12, 31, 0, 11, 90, 21, -5, 31, 0, 11, 110, 21, 8, 31, 0],
      ...[0, "SPLINE", 8, "shape", 62, 3, 70, 9, 71, 3, 73, 4, 10, 120, 20, 0, 30, 0, 10, 140, 20, 0, 30, 0, 10, 140, 20, 20, 30, 0, 10, 120, 20, 20, 30, 0],
      ...[0, "DIMENSION", 8, "text", 2, "*D1", 10, 0, 20, 0, 0, "HATCH", 8, "shape", 2, "SOLID", 0, "HATCH", 8, "shape", 2, "SOLID", 0, "3DFACE", 8, "shape"],
      ...line("shape", 0, -10, 140, -10, 210, 0, 220, 0, 230, -1),
    ),
  ),
  // Layers that are on, off and frozen, and each colour of the index.
  "layers.dxf": dxfFile(
    layers(layer("0", 7), layer("visible", 4), layer("off", -1), layer("frozen", 2, 1)),
    section(
      "ENTITIES",
      ...Array.from({ length: 10 }, (_, index) => line("0", index * 10, 0, index * 10, 30, 62, index + 1)).flat(),
      ...line("visible", 0, 40, 90, 40),
      ...line("off", 0, 50, 90, 50),
      ...line("frozen", 0, 60, 90, 60),
      ...line("new", 0, 70, 90, 70),
    ),
  ),
};

/** The good sources with a second expected SVG: the options of that render and the ending of its file. */
const VARIANTS: Record<string, { options: { width?: number; height?: number; layers?: string[] }; ending: string }> = {
  "layers.dxf": { options: { layers: ["off", "frozen", "visible"], width: 400, height: 200 }, ending: ".selected.svg" },
  "plate.dxf": { options: { layers: ["holes"], width: 300 }, ending: ".selected.svg" },
};

const entity = (...list: List): string => dxfFile(section("ENTITIES", ...list));
const blocks = (...list: List): string => dxfFile(section("BLOCKS", ...list));
const selfInsert = (name: string, target: string): List => block(name, 0, 0, ...insert("0", target, 0, 0));
const chain = (depth: number): List => Array.from({ length: depth }, (_, index) => block(`b${index + 1}`, 0, 0, ...(index + 1 === depth ? line("0", 0, 0, 1, 0) : insert("0", `b${index + 2}`, 1, 0)))).flat();
const repeat = (count: number, make: (index: number) => List): List => Array.from({ length: count }, (_, index) => make(index)).flat();

const BAD_FILES: Record<string, string> = {
  "binary.dxf": "AutoCAD Binary DXF\r\n\u001a\u0000",
  "bad-code.dxf": "0\nSECTION\n2\nENTITIES\nLINE\n8\n0\n",
  "no-value.dxf": "0\nSECTION\n2\nENTITIES\n0\nLINE\n8\n",
  "no-start.dxf": "2\nENTITIES\n0\nEOF\n",
  "no-eof.dxf": section("ENTITIES", ...line("0", 0, 0, 1, 1)),
  "outside-section.dxf": groups(...line("0", 0, 0, 1, 1), 0, "EOF"),
  "no-endsec.dxf": groups(0, "SECTION", 2, "ENTITIES", ...line("0", 0, 0, 1, 1), 0, "EOF"),
  "bad-number.dxf": entity(0, "LINE", 8, "0", 10, 0, 20, "1,5", 11, 1, 21, 1),
  "missing-group.dxf": entity(0, "LINE", 8, "0", 10, 0, 20, 0, 11, 1),
  "zero-radius.dxf": entity(0, "CIRCLE", 8, "0", 10, 0, 20, 0, 40, 0),
  "bad-ratio.dxf": entity(0, "ELLIPSE", 8, "0", 10, 0, 20, 0, 11, 5, 21, 0, 40, 1.5),
  "no-major-axis.dxf": entity(0, "ELLIPSE", 8, "0", 10, 0, 20, 0, 11, 0, 21, 0, 40, 0.5),
  "no-point-y.dxf": entity(0, "LWPOLYLINE", 8, "0", 10, 0, 20, 0, 10, 5, 10, 9, 20, 9),
  "no-point-x.dxf": entity(0, "LWPOLYLINE", 8, "0", 20, 0, 10, 5, 20, 9),
  "no-section-name.dxf": groups(0, "SECTION", 0, "ENDSEC", 0, "EOF"),
  "no-seqend.dxf": entity(0, "POLYLINE", 8, "0", 66, 1, 0, "VERTEX", 8, "0", 10, 0, 20, 0, ...line("0", 0, 0, 1, 1)),
  "stray-vertex.dxf": entity(...line("0", 0, 0, 1, 1), 0, "VERTEX", 8, "0", 10, 0, 20, 0),
  "no-endblk.dxf": blocks(0, "BLOCK", 2, "a", ...line("0", 0, 0, 1, 1), 0, "BLOCK", 2, "b", 0, "ENDBLK"),
  "endblk-alone.dxf": blocks(0, "ENDBLK"),
  "outside-block.dxf": blocks(...line("0", 0, 0, 1, 1)),
  "two-blocks.dxf": blocks(...block("a", 0, 0), ...block("a", 0, 0)),
  "self-insert.dxf": dxfFile(section("BLOCKS", ...selfInsert("a", "a")), section("ENTITIES", ...insert("0", "a", 0, 0))),
  "loop-insert.dxf": blocks(...selfInsert("a", "b"), ...selfInsert("b", "c"), ...selfInsert("c", "a")),
  "deep-inserts.dxf": dxfFile(section("BLOCKS", ...chain(17)), section("ENTITIES", ...insert("0", "b1", 0, 0))),
  "insert-bomb.dxf": dxfFile(
    section("BLOCKS", ...block("unit", 0, 0, ...line("0", 0, 0, 1, 0)), ...repeat(6, (index) => block(`b${index + 1}`, 0, 0, ...insert("0", index === 5 ? "unit" : `b${index + 2}`, 0, 0, 70, 10, 44, 1)))),
    section("ENTITIES", ...insert("0", "b1", 0, 0)),
  ),
  "grid-bomb.dxf": dxfFile(section("BLOCKS", ...block("empty", 0, 0)), section("ENTITIES", ...insert("0", "empty", 0, 0, 70, 32767, 71, 32767))),
  "long-name.dxf": entity(...line("n".repeat(256), 0, 0, 1, 1)),
  "long-text.dxf": entity(0, "TEXT", 8, "0", 10, 0, 20, 0, 40, 1, 1, "t".repeat(4097)),
  "too-many-vertices.dxf": entity(0, "LWPOLYLINE", 8, "0", ...repeat(10001, (index) => [10, index, 20, 0])),
  "too-many-layers.dxf": layers(...Array.from({ length: 1001 }, (_, index) => [0, "LAYER", 2, `L${index}`])) + groups(0, "EOF"),
  "too-many-blocks.dxf": blocks(...repeat(1001, (index) => [0, "BLOCK", 2, `B${index}`, 0, "ENDBLK"])),
  "too-many-kinds.dxf": entity(...repeat(65, (index) => [0, `KIND${index}`])),
  "empty.dxf": dxfFile(section("ENTITIES")),
  "only-skipped.dxf": entity(0, "HATCH", 8, "0", 0, "DIMENSION", 8, "0"),
  "huge-scale.dxf": dxfFile(section("BLOCKS", ...block("b", 0, 0, 0, "LINE", 8, "0", 10, 0, 20, 0, 11, "1e300", 21, 0)), section("ENTITIES", ...insert("0", "b", 0, 0, 41, "1e300"))),
};

mkdirSync(BAD, { recursive: true });
for (const [name, source] of Object.entries(GOOD)) writeFileSync(join(DIR, name), source);
for (const [name, source] of Object.entries(BAD_FILES)) writeFileSync(join(BAD, name), source);

if (process.argv.includes("--approve")) {
  const cad = readFileSync(join(DIR, "../cad/plate-bore.json"), "utf8");
  writeFileSync(join(DIR, "engine-outline.dxf"), (await render({ type: "cad", source: cad, format: "dxf" }, {})).bytes);
  for (const name of readdirSync(DIR).filter((file) => file.endsWith(".dxf"))) {
    const source = readFileSync(join(DIR, name), "utf8");
    const base = name.slice(0, -".dxf".length);
    writeFileSync(join(DIR, `${base}.expected.svg`), renderDxfSvg(source, {}).svg);
    const variant = VARIANTS[name];
    if (variant !== undefined) writeFileSync(join(DIR, base + variant.ending), renderDxfSvg(source, variant.options).svg);
    writeFileSync(join(DIR, `${base}.expected.json`), (await renderJson({ type: "dxf", format: "json", source, options: {}, settings: testSettings() })).bytes);
  }
  const expected: Record<string, { code?: string; message?: string; line?: number }> = {};
  for (const name of Object.keys(BAD_FILES).sort()) {
    try {
      renderDxfSvg(readFileSync(join(BAD, name), "utf8"), {});
      throw new Error(`${name} did not reject`);
    } catch (error) {
      const fault = error as { code?: string; message?: string; line?: number };
      if (fault.code === undefined) throw error;
      expected[name] = { code: fault.code, message: fault.message, ...(fault.line === undefined ? {} : { line: fault.line }) };
    }
  }
  writeFileSync(join(BAD, "expected.json"), "{\n" + Object.entries(expected).map(([name, want]) => `  ${JSON.stringify(name)}: ${JSON.stringify(want)}`).join(",\n") + "\n}\n");
}
