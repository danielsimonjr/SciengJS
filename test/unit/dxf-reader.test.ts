import { describe, expect, test } from "bun:test";
import {
  BY_LAYER,
  DXF_KINDS,
  DXF_UNITS,
  MAX_DXF_BLOCKS,
  MAX_DXF_ENTITIES,
  MAX_DXF_GROUPS,
  MAX_DXF_KINDS,
  MAX_DXF_LAYERS,
  MAX_DXF_NAME_CHARS,
  MAX_DXF_TEXT_CHARS,
  MAX_DXF_VERTICES,
  readDxf,
  recordReader,
  unitName,
  type DxfEntity,
  type DxfRecord,
} from "../../src/dxf/reader.ts";
import { dxfFile, entities, groups, section } from "../support/dxf.ts";
import { rejection } from "../support/rejections.ts";

/** Each record of a source. */
function records(source: string): DxfRecord[] {
  const next = recordReader(source);
  const out: DxfRecord[] = [];
  for (let record = next(); record !== undefined; record = next()) out.push(record);
  return out;
}

/** The error of a source that the reader rejects: its code, its message and its line. */
function fault(source: string): { code: string; message: string; line: number | undefined } {
  const error = rejection(() => readDxf(source));
  return { code: error.code, message: error.message, line: error.line };
}

const one = (...list: (number | string)[]): DxfEntity => {
  const drawing = readDxf(entities(...list));
  expect(drawing.entities.length).toBe(1);
  return drawing.entities[0] as DxfEntity;
};

describe("the record reader of DXF", () => {
  test("a group is a code line and a value line, and a group 0 starts a record", () => {
    expect(records("0\nSECTION\n2\nHEADER\n0\nENDSEC\n0\nEOF\n")).toEqual([
      { type: "SECTION", line: 1, groups: [{ code: 2, value: "HEADER", line: 3 }] },
      { type: "ENDSEC", line: 5, groups: [] },
      { type: "EOF", line: 7, groups: [] },
    ]);
  });

  test("a line ends with LF or with CR LF, and the last line needs no line end", () => {
    expect(records("0\r\nLINE\r\n  8\r\nwalls\r\n0\r\nEOF")).toEqual([
      { type: "LINE", line: 1, groups: [{ code: 8, value: "walls", line: 3 }] },
      { type: "EOF", line: 5, groups: [] },
    ]);
  });

  test("the space around a code and around a record type is ignored, and a value keeps its space", () => {
    expect(records("  0 \n LINE \n\t1\n  a b \r\n")).toEqual([{ type: "LINE", line: 1, groups: [{ code: 1, value: "  a b ", line: 3 }] }]);
  });

  test("a value can be an empty line, and a CR alone is not removed inside a value", () => {
    expect(records("0\nTEXT\n1\n\n1\na\rb\n")[0]?.groups).toEqual([
      { code: 1, value: "", line: 3 },
      { code: 1, value: "a\rb", line: 5 },
    ]);
  });

  test("a negative code is a group", () => {
    expect(records("0\nX\n-5\nref\n")[0]?.groups).toEqual([{ code: -5, value: "ref", line: 3 }]);
  });

  test("a comment group is in no record, also before the first record", () => {
    expect(records("999\nmade by a script\n0\nLINE\n999\nnote\n8\nA\n0\nEOF\n")).toEqual([
      { type: "LINE", line: 3, groups: [{ code: 8, value: "A", line: 7 }] },
      { type: "EOF", line: 9, groups: [] },
    ]);
  });

  test("the reader does not read the text after the end mark", () => {
    const next = recordReader("0\nEOF\nnot a code\n");
    expect(next()).toEqual({ type: "EOF", line: 1, groups: [] });
  });

  test("blank lines at the end of the source are no group", () => {
    expect(records("0\nLINE\n\n  \n\n")).toEqual([{ type: "LINE", line: 1, groups: [] }]);
    expect(records("")).toEqual([]);
    expect(records("\n")).toEqual([]);
  });

  test("a blank code line before more text rejects", () => {
    const error = rejection(() => records("0\nLINE\n\n8\nA\n"));
    expect([error.code, error.message, error.line]).toEqual(["E_INPUT", 'line 3: a group code must be an integer, not ""', 3]);
  });

  test("a code that is not an integer rejects with its line", () => {
    for (const code of ["LINE", "1.5", "1e2", "12345", "+1", "- 1", "0x10"]) {
      const error = rejection(() => records(`0\nLINE\n${code}\nvalue\n`));
      expect([error.code, error.message, error.line]).toEqual(["E_INPUT", `line 3: a group code must be an integer, not "${code}"`, 3]);
    }
    expect(rejection(() => records("x".repeat(50) + "\n1\n")).message).toBe(`line 1: a group code must be an integer, not "${"x".repeat(20)}"`);
  });

  test("a code of four digits is a group", () => {
    expect(records("0\nX\n1071\n5\n")[0]?.groups[0]?.code).toBe(1071);
  });

  test("a code with no value line rejects", () => {
    const error = rejection(() => records("0\nLINE\n 8\n"));
    expect([error.code, error.message, error.line]).toEqual(["E_INPUT", "line 3: the group code 8 has no value line", 3]);
  });

  test("a file that does not start with a group 0 rejects", () => {
    const error = rejection(() => records("8\nA\n0\nEOF\n"));
    expect([error.code, error.message, error.line]).toEqual(["E_INPUT", "line 1: the file must start with a group 0, not with a group 8", 1]);
  });

  test("a binary file rejects with E_UNSUPPORTED", () => {
    const error = rejection(() => recordReader("AutoCAD Binary DXF\r\n\u001a\u0000"));
    expect([error.code, error.message]).toEqual(["E_UNSUPPORTED", "a binary DXF file is not supported; save the drawing as ASCII DXF"]);
    expect(rejection(() => readDxf("AutoCAD Binary DXF")).code).toBe("E_UNSUPPORTED");
  });

  test("a record type over the name limit rejects with E_LIMIT", () => {
    expect(records(`0\n${"A".repeat(MAX_DXF_NAME_CHARS)}\n`).length).toBe(1);
    const error = rejection(() => records(`0\nLINE\n0\n${"A".repeat(MAX_DXF_NAME_CHARS + 1)}\n`));
    expect([error.code, error.message, error.line]).toEqual(["E_LIMIT", "a name has more than 255 characters", 3]);
  });

  test("the group limit counts each group, also a comment", () => {
    expect(MAX_DXF_GROUPS).toBe(2_000_000);
    const body = "999\nc\n".repeat(MAX_DXF_GROUPS - 2);
    expect(records(`0\nLINE\n${body}0\nEOF\n`).length).toBe(2);
    const error = rejection(() => records(`0\nLINE\n${body}8\nA\n0\nEOF\n`));
    expect([error.code, error.message, error.line]).toEqual(["E_LIMIT", "the file has more than 2000000 groups", 2 * MAX_DXF_GROUPS + 1]);
  });
});

describe("the sections of a DXF file", () => {
  test("a file with no section is an empty drawing", () => {
    const drawing = readDxf("0\nEOF\n");
    expect(drawing.entities).toEqual([]);
    expect([drawing.units, drawing.extents, drawing.layers.size, drawing.blocks.size, drawing.counts, drawing.skipped, drawing.warnings]).toEqual([0, undefined, 0, 0, [], [], []]);
  });

  test("the header gives the units and the two corners", () => {
    const drawing = readDxf(dxfFile(section("HEADER", 9, "$ACADVER", 1, "AC1015", 9, "$INSUNITS", 70, " 4", 9, "$EXTMIN", 10, "-1.5", 20, 2, 30, 0, 9, "$EXTMAX", 10, 100, 20, "5e1", 30, 0, 9, "$OTHER", 70, 9)));
    expect(drawing.units).toBe(4);
    expect(drawing.extents).toEqual({ min: [-1.5, 2], max: [100, 50] });
  });

  test("a header with one corner only gives no corners", () => {
    expect(readDxf(dxfFile(section("HEADER", 9, "$EXTMIN", 10, 1, 20, 2))).extents).toBeUndefined();
    expect(readDxf(dxfFile(section("HEADER", 9, "$EXTMAX", 10, 1, 20, 2))).extents).toBeUndefined();
    expect(readDxf(dxfFile(section("HEADER", 9, "$EXTMIN", 10, 1, 20, 2, 9, "$EXTMAX", 10, 3))).extents).toBeUndefined();
    expect(readDxf(dxfFile(section("HEADER", 9, "$EXTMIN", 20, 2, 9, "$EXTMAX", 10, 3, 20, 4))).extents).toBeUndefined();
  });

  test("a group of another header variable is not read", () => {
    const drawing = readDxf(dxfFile(section("HEADER", 9, "$LUNITS", 70, 2, 9, "$LIMMIN", 10, 7, 20, 8, 9, "$INSUNITS", 10, 3, 9, "$EXTMIN", 70, 6)));
    expect([drawing.units, drawing.extents]).toEqual([0, undefined]);
    // A group that the reader does not read can hold any text: the Z of a corner, and a group 10 of another variable.
    const text = readDxf(dxfFile(section("HEADER", 9, "$EXTMIN", 10, 1, 20, 2, 30, "z", 9, "$LIMMIN", 10, "x", 20, "y", 9, "$EXTMAX", 10, 3, 20, 4)));
    expect(text.extents).toEqual({ min: [1, 2], max: [3, 4] });
  });

  test("a line end of CR LF after an empty value, and a CR at the start of the source", () => {
    expect(records("0\r\nTEXT\r\n1\r\n\r\n")[0]?.groups).toEqual([{ code: 1, value: "", line: 3 }]);
    expect(rejection(() => records("\r\n0\r\nEOF\r\n")).message).toBe('line 1: a group code must be an integer, not ""');
  });

  test("the names of the units", () => {
    expect([...DXF_UNITS]).toEqual(["unitless", "inches", "feet", "miles", "millimeters", "centimeters", "meters", "kilometers"]);
    expect([unitName(0), unitName(4), unitName(7), unitName(8), unitName(-1), unitName(1.5)]).toEqual(["unitless", "millimeters", "kilometers", "unknown", "unknown", "unknown"]);
  });

  test("the layer table gives the name, the colour and the two states of each layer", () => {
    const drawing = readDxf(
      dxfFile(
        section("TABLES", 0, "TABLE", 2, "LTYPE", 0, "LTYPE", 2, "DASHED", 0, "LAYER", 2, "not a layer", 0, "ENDTAB", 0, "TABLE", 2, " LAYER ", 70, 3, 0, "LAYER", 2, " walls ", 62, 1, 70, 0, 0, "LAYER", 2, "hidden", 62, -3, 0, "LAYER", 2, "frozen", 70, 1, 0, "LAYER", 2, "locked", 62, 0, 70, 4, 0, "ENDTAB", 0, "LAYER", 2, "after the table"),
      ),
    );
    expect([...drawing.layers.values()]).toEqual([
      { name: "walls", colour: 1, on: true, frozen: false, defined: true },
      { name: "hidden", colour: 3, on: false, frozen: false, defined: true },
      { name: "frozen", colour: 7, on: true, frozen: true, defined: true },
      { name: "locked", colour: 0, on: true, frozen: false, defined: true },
    ]);
  });

  test("a second entry of a layer replaces the first and keeps its position", () => {
    const drawing = readDxf(dxfFile(section("TABLES", 0, "TABLE", 2, "LAYER", 0, "LAYER", 2, "a", 62, 1, 0, "LAYER", 2, "b", 0, "LAYER", 2, "a", 62, 5, 0, "ENDTAB")));
    expect([...drawing.layers.values()].map((layer) => [layer.name, layer.colour])).toEqual([["a", 5], ["b", 7]]);
  });

  test("a layer that only an entity names is a layer with the colour 7", () => {
    const drawing = readDxf(dxfFile(section("TABLES", 0, "TABLE", 2, "LAYER", 0, "LAYER", 2, "a", 62, 2, 0, "ENDTAB"), section("ENTITIES", 0, "LINE", 8, "b", 10, 0, 20, 0, 11, 1, 21, 1, 0, "LINE", 8, "a", 10, 0, 20, 0, 11, 1, 21, 1, 0, "LINE", 10, 0, 20, 0, 11, 1, 21, 1)));
    expect([...drawing.layers.values()]).toEqual([
      { name: "a", colour: 2, on: true, frozen: false, defined: true },
      { name: "b", colour: 7, on: true, frozen: false, defined: false },
      { name: "0", colour: 7, on: true, frozen: false, defined: false },
    ]);
    expect(drawing.entities.map((entity) => entity.layer)).toEqual(["b", "a", "0"]);
  });

  test("the reader skips each other section", () => {
    const drawing = readDxf(dxfFile(section("CLASSES", 0, "CLASS", 1, "X"), section("ENTITIES", 0, "LINE", 10, 0, 20, 0, 11, 1, 21, 1), section("OBJECTS", 0, "DICTIONARY", 0, "LINE")));
    expect(drawing.entities.length).toBe(1);
    expect(drawing.skipped).toEqual([]);
  });

  test("a file with no end mark rejects", () => {
    expect(fault(section("ENTITIES"))).toEqual({ code: "E_INPUT", message: "line 5: the file does not end with the group 0 EOF", line: 5 });
    expect(fault("")).toEqual({ code: "E_INPUT", message: "line 1: the file does not end with the group 0 EOF", line: 1 });
  });

  test("a record outside a section rejects", () => {
    expect(fault(groups(0, "LINE", 8, "a", 0, "EOF"))).toEqual({ code: "E_INPUT", message: "line 1: a LINE is outside a section", line: 1 });
    expect(fault(section("ENTITIES") + groups(0, "ENDSEC", 0, "EOF"))).toEqual({ code: "E_INPUT", message: "line 7: a ENDSEC is outside a section", line: 7 });
  });

  test("a section with no name rejects", () => {
    expect(fault(groups(0, "SECTION", 0, "ENDSEC", 0, "EOF"))).toEqual({ code: "E_INPUT", message: "line 1: a SECTION needs the group 2", line: 1 });
  });

  test("a section with no end rejects, for each section kind", () => {
    for (const name of ["HEADER", "TABLES", "BLOCKS", "ENTITIES", "OBJECTS"]) {
      expect(fault(groups(0, "SECTION", 2, name, 0, "EOF"))).toEqual({ code: "E_INPUT", message: `line 5: the section ${name} has no ENDSEC`, line: 5 });
      expect(fault(groups(0, "SECTION", 2, name, 0, "SECTION", 2, "ENTITIES", 0, "ENDSEC", 0, "EOF")).message).toBe(`line 5: the section ${name} has no ENDSEC`);
      expect(fault(groups(0, "SECTION", 2, name))).toEqual({ code: "E_INPUT", message: `line 1: the section ${name} has no ENDSEC`, line: 1 });
    }
  });

  test("a name over the limit rejects with E_LIMIT", () => {
    const long = "n".repeat(MAX_DXF_NAME_CHARS + 1);
    const ok = "n".repeat(MAX_DXF_NAME_CHARS);
    expect(readDxf(entities(0, "LINE", 8, ` ${ok} `, 10, 0, 20, 0, 11, 1, 21, 1)).layers.has(ok)).toBe(true);
    expect(fault(entities(0, "LINE", 8, long, 10, 0, 20, 0, 11, 1, 21, 1))).toEqual({ code: "E_LIMIT", message: "a name has more than 255 characters", line: 7 });
    expect(fault(dxfFile(section("TABLES", 0, "TABLE", 2, "LAYER", 0, "LAYER", 2, long)))).toEqual({ code: "E_LIMIT", message: "a name has more than 255 characters", line: 11 });
    expect(fault(dxfFile(section("BLOCKS", 0, "BLOCK", 2, long, 0, "ENDBLK"))).line).toBe(7);
    expect(fault(entities(0, "INSERT", 2, long, 10, 0, 20, 0)).code).toBe("E_LIMIT");
    expect(fault(groups(0, "SECTION", 2, long, 0, "ENDSEC", 0, "EOF")).code).toBe("E_LIMIT");
  });

  test("the layer limit counts the layers of the table and the layers of the entities", () => {
    expect(MAX_DXF_LAYERS).toBe(1000);
    const table = (count: number): (number | string)[] => [0, "TABLE", 2, "LAYER", ...Array.from({ length: count }, (_, index) => [0, "LAYER", 2, `L${index}`]).flat(), 0, "ENDTAB"];
    expect(readDxf(dxfFile(section("TABLES", ...table(MAX_DXF_LAYERS)))).layers.size).toBe(MAX_DXF_LAYERS);
    expect(readDxf(dxfFile(section("TABLES", ...table(MAX_DXF_LAYERS), 0, "TABLE", 2, "LAYER", 0, "LAYER", 2, "L5", 62, 4, 0, "ENDTAB"))).layers.get("L5")?.colour).toBe(4);
    expect(fault(dxfFile(section("TABLES", ...table(MAX_DXF_LAYERS + 1))))).toEqual({ code: "E_LIMIT", message: "the file has more than 1000 layers", line: 4 * MAX_DXF_LAYERS + 9 });
    const line = [10, 0, 20, 0, 11, 1, 21, 1];
    expect(readDxf(dxfFile(section("TABLES", ...table(MAX_DXF_LAYERS)), section("ENTITIES", 0, "LINE", 8, "L7", ...line))).entities.length).toBe(1);
    expect(fault(dxfFile(section("TABLES", ...table(MAX_DXF_LAYERS)), section("ENTITIES", 0, "LINE", 8, "new", ...line))).message).toBe("the file has more than 1000 layers");
  });
});

describe("the entities of a DXF file", () => {
  test("a LINE has two points, a layer, a colour and its line", () => {
    expect(one(0, "LINE", 8, "walls", 62, 3, 10, " 1.5", 20, "-2", 30, 9, 11, "3e1", 21, ".5", 31, 9)).toEqual({ kind: "LINE", layer: "walls", colour: 3, line: 5, x1: 1.5, y1: -2, x2: 30, y2: 0.5 });
  });

  test("an entity with no layer and no colour is on layer 0 with the colour of the layer", () => {
    expect(BY_LAYER).toBe(256);
    expect(one(0, "LINE", 10, 0, 20, 0, 11, 1, 21, 1)).toMatchObject({ layer: "0", colour: 256 });
  });

  test("a CIRCLE and an ARC", () => {
    expect(one(0, "CIRCLE", 10, 1, 20, 2, 40, 3)).toEqual({ kind: "CIRCLE", layer: "0", colour: 256, line: 5, cx: 1, cy: 2, r: 3 });
    expect(one(0, "ARC", 10, 1, 20, 2, 40, 3, 50, 30, 51, 120)).toEqual({ kind: "ARC", layer: "0", colour: 256, line: 5, cx: 1, cy: 2, r: 3, start: 30, end: 120 });
  });

  test("an LWPOLYLINE has its vertices in sequence, each with its bulge", () => {
    expect(one(0, "LWPOLYLINE", 90, 3, 70, 1, 42, 9, 10, 0, 20, 0, 42, 0.5, 10, 4, 20, 0, 10, 4, 20, 3, 42, -1)).toEqual({
      kind: "LWPOLYLINE",
      layer: "0",
      colour: 256,
      line: 5,
      closed: true,
      vertices: [
        { x: 0, y: 0, bulge: 0.5 },
        { x: 4, y: 0, bulge: 0 },
        { x: 4, y: 3, bulge: -1 },
      ],
    });
  });

  test("the closed flag is bit 1 of the flags", () => {
    const flag = (value: number | string): unknown => (one(0, "LWPOLYLINE", 70, value, 10, 0, 20, 0, 10, 1, 20, 1) as { closed: boolean }).closed;
    expect([flag(0), flag(1), flag(128), flag(129), flag(2)]).toEqual([false, true, false, true, false]);
    expect((one(0, "LWPOLYLINE", 10, 0, 20, 0, 10, 1, 20, 1) as { closed: boolean }).closed).toBe(false);
  });

  test("a POLYLINE has the vertices of its VERTEX records", () => {
    expect(one(0, "POLYLINE", 8, "a", 66, 1, 10, 0, 20, 0, 70, 1, 0, "VERTEX", 8, "a", 10, 1, 20, 2, 42, 1, 0, "VERTEX", 10, 3, 20, 4, 0, "SEQEND", 8, "a")).toEqual({
      kind: "POLYLINE",
      layer: "a",
      colour: 256,
      line: 5,
      closed: true,
      vertices: [
        { x: 1, y: 2, bulge: 1 },
        { x: 3, y: 4, bulge: 0 },
      ],
    });
    expect((one(0, "POLYLINE", 0, "VERTEX", 10, 1, 20, 2, 0, "VERTEX", 10, 3, 20, 4, 0, "SEQEND") as { closed: boolean }).closed).toBe(false);
  });

  test("a 3D polyline draws, and a 3D mesh is skipped with one warning", () => {
    const vertices = [0, "VERTEX", 10, 1, 20, 2, 0, "VERTEX", 10, 3, 20, 4, 0, "SEQEND"];
    expect(readDxf(entities(0, "POLYLINE", 70, 8, ...vertices)).entities.length).toBe(1);
    const drawing = readDxf(entities(0, "POLYLINE", 70, 16, ...vertices, 0, "POLYLINE", 70, 64, ...vertices, 0, "POLYLINE", 70, 81, ...vertices, 0, "LINE", 10, 0, 20, 0, 11, 1, 21, 1));
    expect(drawing.entities.map((entity) => entity.kind)).toEqual(["LINE"]);
    expect(drawing.warnings).toEqual(["the engine does not draw a 3D mesh: 3 POLYLINE skipped"]);
    expect(drawing.counts).toEqual([{ kind: "LINE", count: 1 }]);
  });

  test("an ELLIPSE has a centre, a major axis, a ratio and two parameters", () => {
    expect(one(0, "ELLIPSE", 10, 1, 20, 2, 11, 3, 21, 4, 40, 0.5, 41, 0.25, 42, 3)).toEqual({ kind: "ELLIPSE", layer: "0", colour: 256, line: 5, cx: 1, cy: 2, mx: 3, my: 4, ratio: 0.5, start: 0.25, end: 3 });
    expect(one(0, "ELLIPSE", 10, 1, 20, 2, 11, 0, 21, 4, 40, 1)).toMatchObject({ ratio: 1, start: 0, end: 2 * Math.PI, mx: 0, my: 4 });
    expect(one(0, "ELLIPSE", 10, 1, 20, 2, 11, 4, 21, 0, 40, 1)).toMatchObject({ mx: 4, my: 0 });
  });

  test("an INSERT has a block, a point, a scale, a rotation and a grid", () => {
    expect(one(0, "INSERT", 2, " door ", 10, 1, 20, 2, 41, 3, 42, 4, 50, 45, 70, 2, 71, 3, 44, 10, 45, 20)).toEqual({
      kind: "INSERT", layer: "0", colour: 256, line: 5, block: "door", x: 1, y: 2, sx: 3, sy: 4, rotation: 45, columns: 2, rows: 3, columnSpacing: 10, rowSpacing: 20,
    });
    expect(one(0, "INSERT", 2, "door", 10, 1, 20, 2)).toMatchObject({ sx: 1, sy: 1, rotation: 0, columns: 1, rows: 1, columnSpacing: 0, rowSpacing: 0 });
    expect(one(0, "INSERT", 2, "door", 10, 1, 20, 2, 70, 0, 71, -4)).toMatchObject({ columns: 1, rows: 1 });
    expect(one(0, "INSERT", 2, "door", 10, 1, 20, 2, 70, 2.9, 71, 3.9)).toMatchObject({ columns: 2, rows: 3 });
  });

  test("a TEXT has a decoded text, a point, a height and a rotation", () => {
    expect(one(0, "TEXT", 10, 1, 20, 2, 40, 2.5, 1, " 45%%d {x}\\P", 50, 90)).toEqual({ kind: "TEXT", layer: "0", colour: 256, line: 5, x: 1, y: 2, height: 2.5, rotation: 90, text: " 45\u00b0 {x}\\P" });
    expect(one(0, "TEXT", 10, 1, 20, 2, 40, 2.5)).toMatchObject({ text: "", rotation: 0 });
  });

  test("an MTEXT joins its parts in sequence and decodes the format codes", () => {
    expect(one(0, "MTEXT", 10, 1, 20, 2, 40, 3, 1, "end", 3, "{\\fArial;one ", 3, "two}\\P", 50, 30)).toEqual({ kind: "MTEXT", layer: "0", colour: 256, line: 5, x: 1, y: 2, height: 3, rotation: 30, text: "one two\nend" });
  });

  test("a text with no height above 0 is not drawn, with one warning", () => {
    const drawing = readDxf(entities(0, "TEXT", 10, 1, 20, 2, 1, "a", 0, "MTEXT", 10, 1, 20, 2, 40, 0, 1, "b", 0, "TEXT", 10, 1, 20, 2, 40, -1, 1, "c", 0, "TEXT", 10, 1, 20, 2, 40, 0.001, 1, "d"));
    expect(drawing.entities.map((entity) => (entity as { text: string }).text)).toEqual(["d"]);
    expect(drawing.warnings).toEqual(["a text with no height above 0 is not drawn: 3 skipped"]);
  });

  test("a SPLINE takes its fit points, or its control points when it has no fit point", () => {
    expect(one(0, "SPLINE", 70, 8, 42, 0.5, 10, 0, 20, 0, 42, 0.5, 10, 9, 20, 9, 11, 1, 21, 2, 11, 3, 21, 4)).toEqual({
      kind: "SPLINE", layer: "0", colour: 256, line: 5, closed: false, fit: true,
      vertices: [{ x: 1, y: 2, bulge: 0 }, { x: 3, y: 4, bulge: 0 }],
    });
    expect(one(0, "SPLINE", 70, 1, 10, 0, 20, 0, 42, 0.5, 10, 9, 20, 8)).toEqual({
      kind: "SPLINE", layer: "0", colour: 256, line: 5, closed: true, fit: false,
      vertices: [{ x: 0, y: 0, bulge: 0 }, { x: 9, y: 8, bulge: 0 }],
    });
    // A group 42 after a fit point is not a bulge.
    expect(one(0, "SPLINE", 11, 1, 21, 2, 42, 0.5, 11, 3, 21, 4, 42, 0.5)).toMatchObject({ fit: true, vertices: [{ x: 1, y: 2, bulge: 0 }, { x: 3, y: 4, bulge: 0 }] });
    // One fit point is no curve, so the control points give the shape.
    expect(one(0, "SPLINE", 10, 0, 20, 0, 10, 9, 20, 8, 11, 5, 21, 5)).toMatchObject({ fit: false, closed: false, vertices: [{ x: 0, y: 0, bulge: 0 }, { x: 9, y: 8, bulge: 0 }] });
  });

  test("each drawn SPLINE counts to one warning that the curve is approximate", () => {
    const fit = [0, "SPLINE", 11, 1, 21, 2, 11, 3, 21, 4];
    const control = [0, "SPLINE", 10, 1, 20, 2, 10, 3, 20, 4];
    expect(readDxf(entities(...fit, ...control, ...fit)).warnings).toEqual(["a SPLINE draws as straight lines between its points, so the curve is approximate: 3 drawn, 1 through the control points"]);
    expect(readDxf(entities(...fit)).warnings).toEqual(["a SPLINE draws as straight lines between its points, so the curve is approximate: 1 drawn, 0 through the control points"]);
    const inBlock = readDxf(dxfFile(section("BLOCKS", 0, "BLOCK", 2, "b", ...control, 0, "ENDBLK")));
    expect(inBlock.warnings).toEqual(["a SPLINE draws as straight lines between its points, so the curve is approximate: 1 drawn, 1 through the control points"]);
  });

  test("a polyline or a spline with fewer than two points is not drawn, with one warning", () => {
    const drawing = readDxf(entities(0, "LWPOLYLINE", 10, 1, 20, 2, 0, "POLYLINE", 0, "SEQEND", 0, "SPLINE", 11, 1, 21, 1, 0, "SPLINE", 0, "POLYLINE", 0, "VERTEX", 10, 1, 20, 1, 0, "SEQEND"));
    expect(drawing.entities).toEqual([]);
    expect(drawing.warnings).toEqual(["a polyline or a spline with fewer than 2 points is not drawn: 5 skipped"]);
  });

  test("each other kind is not drawn, with one warning for each kind", () => {
    const drawing = readDxf(dxfFile(section("BLOCKS", 0, "BLOCK", 2, "b", 0, "HATCH", 0, "ATTDEF", 0, "ENDBLK"), section("ENTITIES", 0, "DIMENSION", 0, "HATCH", 0, "LINE", 10, 0, 20, 0, 11, 1, 21, 1, 0, "DIMENSION", 0, "3DFACE", 0, "INSERT", 2, "b", 10, 0, 20, 0, 66, 1, 0, "ATTRIB", 0, "SEQEND", 0, "line")));
    expect(drawing.skipped).toEqual([
      { kind: "HATCH", count: 2 },
      { kind: "ATTDEF", count: 1 },
      { kind: "DIMENSION", count: 2 },
      { kind: "3DFACE", count: 1 },
      { kind: "ATTRIB", count: 1 },
      { kind: "line", count: 1 },
    ]);
    expect(drawing.warnings).toEqual([
      "the engine does not draw the entity kind HATCH: 2 skipped",
      "the engine does not draw the entity kind ATTDEF: 1 skipped",
      "the engine does not draw the entity kind DIMENSION: 2 skipped",
      "the engine does not draw the entity kind 3DFACE: 1 skipped",
      "the engine does not draw the entity kind ATTRIB: 1 skipped",
      "the engine does not draw the entity kind line: 1 skipped",
    ]);
    expect(drawing.counts).toEqual([
      { kind: "LINE", count: 1 },
      { kind: "INSERT", count: 1 },
    ]);
    expect(drawing.layers.size).toBe(1);
  });

  test("the kinds that the engine draws", () => {
    expect([...DXF_KINDS]).toEqual(["LINE", "CIRCLE", "ARC", "LWPOLYLINE", "POLYLINE", "ELLIPSE", "INSERT", "TEXT", "MTEXT", "SPLINE"]);
  });

  test("the counts are of the section ENTITIES, in the sequence of the first of each kind", () => {
    const line = [0, "LINE", 10, 0, 20, 0, 11, 1, 21, 1];
    const drawing = readDxf(dxfFile(section("BLOCKS", 0, "BLOCK", 2, "b", ...line, 0, "ENDBLK"), section("ENTITIES", 0, "CIRCLE", 10, 0, 20, 0, 40, 1, ...line, ...line)));
    expect(drawing.counts).toEqual([
      { kind: "CIRCLE", count: 1 },
      { kind: "LINE", count: 2 },
    ]);
  });

  test("an extrusion direction other than (0, 0, 1) gives one warning with the number", () => {
    const line = [0, "LINE", 10, 0, 20, 0, 11, 1, 21, 1];
    const drawing = readDxf(entities(...line, 210, 0, 220, 0, 230, 1, ...line, 230, -1, ...line, 210, 0.1, ...line, 220, 1, 230, 1, ...line, 0, "HATCH", 230, -1));
    expect(drawing.entities.length).toBe(5);
    expect(drawing.warnings).toEqual(["the engine does not draw the entity kind HATCH: 1 skipped", "an extrusion direction other than (0, 0, 1) is ignored: 3 entities draw as in the XY plane"]);
  });

  test("an INSERT of a block that the file does not hold gives one warning with the number", () => {
    const drawing = readDxf(dxfFile(section("BLOCKS", 0, "BLOCK", 2, "a", 0, "INSERT", 2, "none", 10, 0, 20, 0, 0, "INSERT", 2, "later", 10, 0, 20, 0, 0, "ENDBLK", 0, "BLOCK", 2, "later", 0, "ENDBLK"), section("ENTITIES", 0, "INSERT", 2, "a", 10, 0, 20, 0, 0, "INSERT", 2, "A", 10, 0, 20, 0)));
    expect(drawing.warnings).toEqual(["an INSERT of a block that the file does not hold is not drawn: 2 skipped"]);
  });

  test("the warnings have a fixed sequence", () => {
    const drawing = readDxf(entities(0, "SPLINE", 11, 1, 21, 2, 11, 3, 21, 4, 230, -1, 0, "INSERT", 2, "none", 10, 0, 20, 0, 0, "TEXT", 10, 0, 20, 0, 0, "SPLINE", 0, "POLYLINE", 70, 16, 0, "SEQEND", 0, "HATCH"));
    expect(drawing.warnings.map((warning) => warning.split(":")[0])).toEqual([
      "the engine does not draw the entity kind HATCH",
      "the engine does not draw a 3D mesh",
      "a polyline or a spline with fewer than 2 points is not drawn",
      "a text with no height above 0 is not drawn",
      "an INSERT of a block that the file does not hold is not drawn",
      "an extrusion direction other than (0, 0, 1) is ignored",
      "a SPLINE draws as straight lines between its points, so the curve is approximate",
    ]);
  });
});

describe("the blocks of a DXF file", () => {
  test("a block has a name, a base point, its line and its entities", () => {
    const drawing = readDxf(dxfFile(section("BLOCKS", 0, "BLOCK", 8, "0", 2, " door ", 70, 0, 10, 1, 20, 2, 30, 0, 0, "LINE", 8, "a", 10, 0, 20, 0, 11, 1, 21, 1, 0, "ENDBLK", 8, "0", 0, "BLOCK", 2, "empty", 0, "ENDBLK")));
    expect([...drawing.blocks.values()]).toEqual([
      { name: "door", x: 1, y: 2, line: 5, entities: [{ kind: "LINE", layer: "a", colour: 256, line: 19, x1: 0, y1: 0, x2: 1, y2: 1 }] },
      { name: "empty", x: 0, y: 0, line: 35, entities: [] },
    ]);
    expect(drawing.entities).toEqual([]);
    expect(drawing.counts).toEqual([]);
  });

  test("the entities of a block keep the sequence of the source", () => {
    const drawing = readDxf(dxfFile(section("BLOCKS", 0, "BLOCK", 2, "b", 0, "CIRCLE", 10, 0, 20, 0, 40, 1, 0, "LINE", 10, 0, 20, 0, 11, 1, 21, 1, 0, "ARC", 10, 0, 20, 0, 40, 1, 50, 0, 51, 9, 0, "ENDBLK")));
    expect(drawing.blocks.get("b")?.entities.map((entity) => entity.kind)).toEqual(["CIRCLE", "LINE", "ARC"]);
  });

  test("a POLYLINE of a block reads its VERTEX records", () => {
    const drawing = readDxf(dxfFile(section("BLOCKS", 0, "BLOCK", 2, "b", 0, "POLYLINE", 0, "VERTEX", 10, 1, 20, 2, 0, "VERTEX", 10, 3, 20, 4, 0, "SEQEND", 0, "ENDBLK")));
    expect(drawing.blocks.get("b")?.entities.length).toBe(1);
  });

  test("the faults of the section BLOCKS", () => {
    const blocks = (...list: (number | string)[]): string => dxfFile(section("BLOCKS", ...list));
    expect(fault(blocks(0, "BLOCK", 2, "a", 0, "BLOCK", 2, "b", 0, "ENDBLK"))).toEqual({ code: "E_INPUT", message: "line 5: the block a has no ENDBLK", line: 5 });
    expect(fault(blocks(0, "BLOCK", 2, "a"))).toEqual({ code: "E_INPUT", message: "line 5: the block a has no ENDBLK", line: 5 });
    expect(fault(blocks(0, "ENDBLK"))).toEqual({ code: "E_INPUT", message: "line 5: an ENDBLK has no BLOCK before it", line: 5 });
    expect(fault(blocks(0, "BLOCK", 2, "a", 0, "ENDBLK", 0, "ENDBLK")).line).toBe(11);
    expect(fault(blocks(0, "LINE", 10, 0, 20, 0, 11, 1, 21, 1))).toEqual({ code: "E_INPUT", message: "line 5: a LINE of the section BLOCKS is outside a block", line: 5 });
    expect(fault(blocks(0, "BLOCK", 2, "a", 0, "ENDBLK", 0, "HATCH")).message).toBe("line 11: a HATCH of the section BLOCKS is outside a block");
    expect(fault(blocks(0, "BLOCK", 2, "a", 0, "ENDBLK", 0, "BLOCK", 2, " a", 0, "ENDBLK"))).toEqual({ code: "E_INPUT", message: "line 11: the file has two blocks with the name a", line: 11 });
    expect(fault(blocks(0, "BLOCK", 0, "ENDBLK"))).toEqual({ code: "E_INPUT", message: "line 5: a BLOCK needs the group 2", line: 5 });
    expect(fault(groups(0, "SECTION", 2, "BLOCKS", 0, "BLOCK", 2, "a", 0, "EOF")).message).toBe("line 9: the section BLOCKS has no ENDSEC");
  });

  test("the block limit", () => {
    expect(MAX_DXF_BLOCKS).toBe(1000);
    const blocks = (count: number): string => dxfFile(section("BLOCKS", ...Array.from({ length: count }, (_, index) => [0, "BLOCK", 2, `B${index}`, 0, "ENDBLK"]).flat()));
    expect(readDxf(blocks(MAX_DXF_BLOCKS)).blocks.size).toBe(MAX_DXF_BLOCKS);
    expect(fault(blocks(MAX_DXF_BLOCKS + 1))).toEqual({ code: "E_LIMIT", message: "the file has more than 1000 blocks", line: 6 * MAX_DXF_BLOCKS + 5 });
  });
});

describe("the faults of an entity", () => {
  test("an entity with no group that it needs rejects with the line of the entity", () => {
    const cases: [string, (number | string)[], number][] = [
      ["LINE", [10, 0, 20, 0, 11, 1], 21],
      ["LINE", [10, 0, 20, 0, 21, 1], 11],
      ["LINE", [10, 0, 11, 1, 21, 1], 20],
      ["LINE", [20, 0, 11, 1, 21, 1], 10],
      ["CIRCLE", [10, 0, 20, 0], 40],
      ["CIRCLE", [10, 0, 40, 1], 20],
      ["CIRCLE", [20, 0, 40, 1], 10],
      ["ARC", [10, 0, 20, 0, 40, 1, 51, 9], 50],
      ["ARC", [10, 0, 20, 0, 40, 1, 50, 9], 51],
      ["ELLIPSE", [10, 0, 20, 0, 11, 1, 21, 1], 40],
      ["ELLIPSE", [10, 0, 20, 0, 21, 1, 40, 1], 11],
      ["ELLIPSE", [10, 0, 20, 0, 11, 1, 40, 1], 21],
      ["ELLIPSE", [20, 0, 11, 1, 21, 1, 40, 1], 10],
      ["ELLIPSE", [10, 0, 11, 1, 21, 1, 40, 1], 20],
      ["INSERT", [10, 0, 20, 0], 2],
      ["INSERT", [2, "b", 20, 0], 10],
      ["INSERT", [2, "b", 10, 0], 20],
      ["TEXT", [1, "a", 20, 0, 40, 1], 10],
      ["TEXT", [1, "a", 10, 0, 40, 1], 20],
      ["MTEXT", [1, "a", 20, 0, 40, 1], 10],
    ];
    for (const [type, list, code] of cases) {
      expect(fault(entities(0, "LINE", 10, 0, 20, 0, 11, 1, 21, 1, 0, type, ...list))).toEqual({ code: "E_INPUT", message: `line 15: a ${type} needs the group ${code}`, line: 15 });
    }
  });

  test("a VERTEX of a POLYLINE needs its two coordinates", () => {
    expect(fault(entities(0, "POLYLINE", 0, "VERTEX", 10, 1, 0, "SEQEND"))).toEqual({ code: "E_INPUT", message: "line 7: a VERTEX needs the group 20", line: 7 });
    expect(fault(entities(0, "POLYLINE", 0, "VERTEX", 20, 1, 0, "SEQEND")).message).toBe("line 7: a VERTEX needs the group 10");
  });

  test("a group that must be a number and is not a finite number rejects with the line of the group", () => {
    for (const value of ["abc", "", "1e999", "0x10", "1,5", "Infinity", "NaN", "1 2", "--1", "1e"]) {
      expect(fault(entities(0, "LINE", 10, 0, 20, value, 11, 1, 21, 1))).toEqual({ code: "E_INPUT", message: `line 9: the group 20 must be a finite number, not "${value}"`, line: 9 });
    }
    expect(fault(entities(0, "LINE", 10, "9".repeat(400), 20, 0, 11, 1, 21, 1)).message).toBe(`line 7: the group 10 must be a finite number, not "${"9".repeat(20)}"`);
  });

  test("a number can have a sign, a fraction and an exponent", () => {
    const x = (value: string): number => (one(0, "LINE", 10, value, 20, 0, 11, 1, 21, 1) as { x1: number }).x1;
    expect([x("+1"), x("-1."), x(".5"), x("1E2"), x("1e-2"), x("\t7 "), x("1.e+1")]).toEqual([1, -1, 0.5, 100, 0.01, 7, 10]);
  });

  test("a group that the reader does not use can hold any text", () => {
    expect(readDxf(entities(0, "LINE", 10, 0, 20, 0, 11, 1, 21, 1, 39, "abc", 6, "DASHED", 62, 1)).entities.length).toBe(1);
  });

  test("a bad number of an optional group rejects", () => {
    expect(fault(entities(0, "LINE", 62, "red", 10, 0, 20, 0, 11, 1, 21, 1)).message).toBe('line 7: the group 62 must be a finite number, not "red"');
    expect(fault(entities(0, "LINE", 10, 0, 20, 0, 11, 1, 21, 1, 230, "up")).line).toBe(15);
    expect(fault(entities(0, "LINE", 10, 0, 20, 0, 11, 1, 21, 1, 210, "up")).line).toBe(15);
    expect(fault(entities(0, "LINE", 10, 0, 20, 0, 11, 1, 21, 1, 220, "up")).line).toBe(15);
    expect(fault(entities(0, "LWPOLYLINE", 10, 0, 20, 0, 42, "b", 10, 1, 20, 1)).line).toBe(11);
    expect(fault(dxfFile(section("HEADER", 9, "$INSUNITS", 70, "mm"))).line).toBe(7);
    expect(fault(dxfFile(section("HEADER", 9, "$EXTMIN", 10, "a", 20, 0))).line).toBe(7);
    expect(fault(dxfFile(section("TABLES", 0, "TABLE", 2, "LAYER", 0, "LAYER", 2, "a", 62, "red"))).line).toBe(13);
    expect(fault(dxfFile(section("TABLES", 0, "TABLE", 2, "LAYER", 0, "LAYER", 2, "a", 70, "f"))).line).toBe(13);
    expect(fault(dxfFile(section("TABLES", 0, "TABLE", 2, "LAYER", 0, "LAYER", 62, 1))).message).toBe("line 9: a LAYER needs the group 2");
  });

  test("a radius that is not above 0 rejects with the line of the radius", () => {
    expect(fault(entities(0, "CIRCLE", 10, 0, 20, 0, 40, 0))).toEqual({ code: "E_INPUT", message: "line 11: the radius of a CIRCLE must be above 0", line: 11 });
    expect(fault(entities(0, "ARC", 40, -1, 10, 0, 20, 0, 50, 0, 51, 9))).toEqual({ code: "E_INPUT", message: "line 7: the radius of a ARC must be above 0", line: 7 });
  });

  test("an ELLIPSE with a bad ratio or with no major axis rejects", () => {
    for (const ratio of [0, -0.5, 1.0001]) {
      expect(fault(entities(0, "ELLIPSE", 10, 0, 20, 0, 11, 1, 21, 0, 40, ratio))).toEqual({ code: "E_INPUT", message: "line 15: the ratio of an ELLIPSE must be above 0 and not above 1", line: 15 });
    }
    expect(fault(entities(0, "ELLIPSE", 10, 0, 20, 0, 11, 0, 21, 0, 40, 1))).toEqual({ code: "E_INPUT", message: "line 5: the major axis of an ELLIPSE has no length", line: 5 });
  });

  test("a POLYLINE with no SEQEND rejects with the line of the POLYLINE", () => {
    expect(fault(entities(0, "LINE", 10, 0, 20, 0, 11, 1, 21, 1, 0, "POLYLINE", 0, "VERTEX", 10, 1, 20, 2, 0, "LINE", 10, 0, 20, 0, 11, 1, 21, 1))).toEqual({ code: "E_INPUT", message: "line 15: a POLYLINE has no SEQEND", line: 15 });
    expect(fault(entities(0, "POLYLINE", 0, "VERTEX", 10, 1, 20, 2)).message).toBe("line 5: a POLYLINE has no SEQEND");
    expect(fault(dxfFile(section("BLOCKS", 0, "BLOCK", 2, "b", 0, "POLYLINE", 0, "ENDBLK"))).message).toBe("line 9: a POLYLINE has no SEQEND");
    expect(fault(groups(0, "SECTION", 2, "ENTITIES", 0, "POLYLINE", 70, 16, 0, "EOF")).message).toBe("line 9: the section ENTITIES has no ENDSEC");
    expect(fault(groups(0, "SECTION", 2, "BLOCKS", 0, "BLOCK", 2, "b", 0, "POLYLINE", 0, "EOF")).message).toBe("line 11: the section BLOCKS has no ENDSEC");
  });

  test("a VERTEX outside a POLYLINE rejects, and a SEQEND outside a POLYLINE is no entity", () => {
    expect(fault(entities(0, "VERTEX", 10, 1, 20, 2))).toEqual({ code: "E_INPUT", message: "line 5: a VERTEX is outside a POLYLINE", line: 5 });
    const drawing = readDxf(entities(0, "SEQEND"));
    expect([drawing.entities, drawing.skipped]).toEqual([[], []]);
  });

  test("a point of an LWPOLYLINE or of a SPLINE needs its two coordinates", () => {
    expect(fault(entities(0, "LWPOLYLINE", 10, 0, 20, 0, 10, 1, 10, 2, 20, 2))).toEqual({ code: "E_INPUT", message: "line 11: a point of a LWPOLYLINE has a group 10 and no group 20", line: 11 });
    expect(fault(entities(0, "LWPOLYLINE", 10, 0, 20, 0, 10, 1))).toEqual({ code: "E_INPUT", message: "line 11: a point of a LWPOLYLINE has a group 10 and no group 20", line: 11 });
    expect(fault(entities(0, "LWPOLYLINE", 20, 0, 10, 1, 20, 1))).toEqual({ code: "E_INPUT", message: "line 7: a group 20 of a LWPOLYLINE has no group 10 before it", line: 7 });
    expect(fault(entities(0, "LWPOLYLINE", 10, 0, 20, 0, 20, 5)).line).toBe(11);
    expect(fault(entities(0, "SPLINE", 11, 0, 21, 0, 11, 1)).message).toBe("line 11: a point of a SPLINE has a group 11 and no group 21");
    expect(fault(entities(0, "SPLINE", 21, 0)).message).toBe("line 7: a group 21 of a SPLINE has no group 11 before it");
    expect(fault(entities(0, "SPLINE", 10, 0)).message).toBe("line 7: a point of a SPLINE has a group 10 and no group 20");
  });
});

describe("the limits of a DXF file", () => {
  test("the vertex limit of an LWPOLYLINE, of a SPLINE and of a POLYLINE", () => {
    expect(MAX_DXF_VERTICES).toBe(10_000);
    const points = (count: number, x: number, y: number): number[] => Array.from({ length: count }, (_, index) => [x, index, y, index]).flat();
    expect((one(0, "LWPOLYLINE", ...points(MAX_DXF_VERTICES, 10, 20)) as { vertices: unknown[] }).vertices.length).toBe(MAX_DXF_VERTICES);
    expect(fault(entities(0, "LWPOLYLINE", ...points(MAX_DXF_VERTICES + 1, 10, 20)))).toEqual({ code: "E_LIMIT", message: "a LWPOLYLINE has more than 10000 vertices", line: 4 * MAX_DXF_VERTICES + 7 });
    expect(fault(entities(0, "SPLINE", ...points(MAX_DXF_VERTICES + 1, 11, 21))).message).toBe("a SPLINE has more than 10000 vertices");
    const vertices = (count: number): (number | string)[] => Array.from({ length: count }, (_, index) => [0, "VERTEX", 10, index, 20, index]).flat();
    expect((one(0, "POLYLINE", ...vertices(MAX_DXF_VERTICES), 0, "SEQEND") as { vertices: unknown[] }).vertices.length).toBe(MAX_DXF_VERTICES);
    expect(fault(entities(0, "POLYLINE", ...vertices(MAX_DXF_VERTICES + 1), 0, "SEQEND"))).toEqual({ code: "E_LIMIT", message: "a POLYLINE has more than 10000 vertices", line: 6 * MAX_DXF_VERTICES + 7 });
  });

  test("the entity limit counts the entities of the blocks and the kinds that the engine does not draw", () => {
    expect(MAX_DXF_ENTITIES).toBe(100_000);
    const many = (count: number): (number | string)[] => Array.from({ length: count }, () => [0, "POINT"]).flat();
    const inBlock = section("BLOCKS", 0, "BLOCK", 2, "b", 0, "LINE", 10, 0, 20, 0, 11, 1, 21, 1, 0, "POLYLINE", 0, "VERTEX", 10, 0, 20, 0, 0, "VERTEX", 10, 0, 20, 0, 0, "SEQEND", 0, "ENDBLK");
    expect(readDxf(dxfFile(inBlock, section("ENTITIES", ...many(MAX_DXF_ENTITIES - 2)))).skipped).toEqual([{ kind: "POINT", count: MAX_DXF_ENTITIES - 2 }]);
    expect(fault(dxfFile(inBlock, section("ENTITIES", ...many(MAX_DXF_ENTITIES - 1))))).toEqual({ code: "E_LIMIT", message: "the file has more than 100000 entities", line: 39 + 2 * MAX_DXF_ENTITIES });
  });

  test("the limit of the kinds that the engine does not draw", () => {
    expect(MAX_DXF_KINDS).toBe(64);
    const kinds = (count: number): (number | string)[] => Array.from({ length: count }, (_, index) => [0, `K${index}`]).flat();
    expect(readDxf(entities(...kinds(MAX_DXF_KINDS), 0, "K3")).skipped.length).toBe(MAX_DXF_KINDS);
    expect(fault(entities(...kinds(MAX_DXF_KINDS + 1)))).toEqual({ code: "E_LIMIT", message: "the file has more than 64 entity kinds that the engine does not draw", line: 2 * MAX_DXF_KINDS + 5 });
  });

  test("the text limit counts the joined parts before the decode", () => {
    expect(MAX_DXF_TEXT_CHARS).toBe(4096);
    const text = (kind: string, ...parts: (number | string)[]): string => entities(0, kind, 10, 0, 20, 0, 40, 1, ...parts);
    expect((one(0, "TEXT", 10, 0, 20, 0, 40, 1, 1, "a".repeat(MAX_DXF_TEXT_CHARS)) as { text: string }).text.length).toBe(MAX_DXF_TEXT_CHARS);
    expect(fault(text("TEXT", 1, "a".repeat(MAX_DXF_TEXT_CHARS + 1)))).toEqual({ code: "E_LIMIT", message: "a text has more than 4096 characters", line: 5 });
    expect(fault(text("MTEXT", 3, "{".repeat(MAX_DXF_TEXT_CHARS), 1, "a")).code).toBe("E_LIMIT");
    expect(fault(text("MTEXT", 3, "a".repeat(2048), 3, "b".repeat(2048), 1, "c")).code).toBe("E_LIMIT");
    expect((one(0, "MTEXT", 10, 0, 20, 0, 40, 1, 3, "a".repeat(2048), 3, "b".repeat(2047), 1, "c") as { text: string }).text.length).toBe(MAX_DXF_TEXT_CHARS);
  });
});
