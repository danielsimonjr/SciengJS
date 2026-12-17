/**
 * The OBJ reader (design section "OBJ and 3MF"): the statements, the vertex references, the solids, the warnings, the
 * limits and the rejections. The text comes from the builders of test/support/obj-files.ts.
 */
import { describe, expect, test } from "bun:test";
import { MAX_OBJ_STATEMENT, OBJ_FAN_WARNING, OBJ_LINES_WARNING, OBJ_MATERIAL_WARNING, readObj } from "../../src/mesh/read-obj.ts";
import { bounds, boxTriangles, volume6 } from "../support/mesh-files.ts";
import { boxObj, objQuads, objTriangles, objVertices, trianglesOf } from "../support/obj-files.ts";
import { rejection, returned } from "../support/rejections.ts";

const read = (text: string, maxFacets = 1000) => returned(() => readObj(text, maxFacets))!;
const where = (text: string, maxFacets = 1000) => {
  const err = rejection(() => readObj(text, maxFacets));
  return { code: err.code as string, line: err.line, message: err.message };
};
const BOX = boxTriangles([10, 20, 30]);
/** Three vertices of one triangle. */
const TRIANGLE = "v 0 0 0\nv 1 0 0\nv 0 1 0\n";

describe("the vertices and the faces of an OBJ file", () => {
  test("a box of triangles gives one mesh with 8 vertices, 12 triangles, no colour and the name model", () => {
    const { meshes, warnings } = read(boxObj());
    expect(warnings).toEqual([]);
    expect(meshes.length).toBe(1);
    const mesh = meshes[0]!;
    expect(mesh.name).toBe("model");
    expect(mesh.normals).toBeUndefined();
    expect(mesh.positions.length).toBe(24);
    expect(mesh.indices.length).toBe(36);
    expect(mesh.faces).toEqual([{ first: 0, last: 11, color: null }]);
    expect(trianglesOf(meshes)).toEqual(BOX);
    expect(bounds(meshes)).toEqual({ min: [0, 0, 0], max: [10, 20, 30] });
    expect(volume6(meshes)).toBe(6 * 6000);
  });

  test("a face of four corners becomes a fan of two triangles, with one warning for the file", () => {
    const { meshes, warnings } = read(objVertices([10, 20, 30]) + objQuads());
    expect(warnings).toEqual([OBJ_FAN_WARNING]);
    expect(trianglesOf(meshes)).toEqual(BOX);
  });

  test("a face of five corners becomes three triangles from its first vertex", () => {
    const { meshes } = read("v 0 0 0\nv 2 0 0\nv 3 1 0\nv 1 2 0\nv -1 1 0\nf 1 2 3 4 5\n");
    expect([...meshes[0]!.indices]).toEqual([0, 1, 2, 0, 2, 3, 0, 3, 4]);
    expect(meshes[0]!.faces).toEqual([{ first: 0, last: 2, color: null }]);
  });

  test("the forms i/t, i//n and i/t/n give the vertex i", () => {
    for (const form of [(i: number) => `${i}/7`, (i: number) => `${i}//9`, (i: number) => `${i}/7/9`, (i: number) => `${i}/-1/-2`, (i: number) => `${i}//-2`]) {
      expect(trianglesOf(read(objVertices([10, 20, 30]) + objQuads(0, form)).meshes)).toEqual(BOX);
    }
  });

  test("a negative index counts from the last vertex that the reader has read", () => {
    const text = TRIANGLE + "f -3 -2 -1\nv 5 5 5\nf -1 -2 -4\n";
    expect(trianglesOf(read(text).meshes)).toEqual([
      [0, 0, 0, 1, 0, 0, 0, 1, 0],
      [5, 5, 5, 0, 1, 0, 0, 0, 0],
    ]);
    expect(trianglesOf(read(objVertices([10, 20, 30]) + objQuads(0, (i) => String(i - 9))).meshes)).toEqual(BOX);
  });

  test("the reader ignores the weight and a vertex colour after z", () => {
    const { meshes } = read("v 1 2 3 0.5\nv 4 5 6 1 0 0\nv 7 8 9 1 0.1 0.2 0.3 junk\nf 1 2 3\n");
    expect([...meshes[0]!.positions]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  test("a number has an optional sign, fraction and exponent", () => {
    const { meshes } = read("v +1.5 -.25 2.\nv 1e1 1E-1 -2.5e+1\nv 1e-60 0 0\nf 1 2 3\n");
    expect([...meshes[0]!.positions]).toEqual([1.5, -0.25, 2, 10, Math.fround(0.1), -25, 0, 0, 0]);
  });

  test("blanks, tabs, CR LF, empty lines and comment lines are permitted", () => {
    const text = "# a box\r\n\r\n  \t\r\n" + objVertices([10, 20, 30], [0, 0, 0], "\r\n").replace(/ /g, " \t ") + "   # more\r\n" + objTriangles(0, "  \r\n").replace(/^f/gm, "\tf");
    const { meshes, warnings } = read(text);
    expect(warnings).toEqual([]);
    expect(trianglesOf(meshes)).toEqual(BOX);
  });

  test("a file with no final line end is read to its last character", () => {
    expect(trianglesOf(read(TRIANGLE + "f 1 2 3").meshes).length).toBe(1);
  });

  test("an empty file and a file of comments give no mesh", () => {
    expect(read("")).toEqual({ meshes: [], warnings: [] });
    expect(read("# nothing\n\n# here")).toEqual({ meshes: [], warnings: [] });
    expect(read(TRIANGLE)).toEqual({ meshes: [], warnings: [] });
  });

  test("the arrays grow past their first room with the values in place", () => {
    let text = "";
    const count = 700;
    for (let i = 0; i < count; i++) text += `v ${i} ${i + 0.5} ${-i - 1}\n`;
    for (let i = 0; i + 2 < count; i++) text += `f ${i + 1} ${i + 2} ${i + 3}\n`;
    const { meshes } = read(text, 1000);
    const mesh = meshes[0]!;
    expect(mesh.positions.length).toBe(3 * count);
    expect(mesh.indices.length).toBe(3 * (count - 2));
    for (const i of [0, 255, 256, 257, 511, 512, 699]) expect([...mesh.positions.subarray(3 * i, 3 * i + 3)]).toEqual([i, i + 0.5, -i - 1]);
    for (const t of [0, 255, 256, 511, 512, 697]) expect([...mesh.indices.subarray(3 * t, 3 * t + 3)]).toEqual([t, t + 1, t + 2]);
    expect(mesh.faces).toEqual([{ first: 0, last: count - 3, color: null }]);
  });

  test("a face of many corners grows the index array one time, to the needed room", () => {
    let text = "";
    const count = 2000;
    for (let i = 0; i < count; i++) text += `v ${Math.cos(i)} ${Math.sin(i)} 0\n`;
    text += `f ${Array.from({ length: count }, (_, i) => i + 1).join(" ")}\n`;
    const mesh = read(text, 5000).meshes[0]!;
    expect(mesh.indices.length).toBe(3 * (count - 2));
    expect([...mesh.indices.subarray(3 * 1997, 3 * 1998)]).toEqual([0, 1998, 1999]);
  });
});

describe("the solids of an OBJ file", () => {
  const twoBoxes = "o left\n" + objVertices([10, 20, 30]) + objTriangles() + "g right side\n" + objVertices([5, 5, 5], [40, 0, 0]) + objTriangles(8);

  test("o and g start a new mesh with the rest of the line as its name", () => {
    const { meshes, warnings } = read(twoBoxes);
    expect(warnings).toEqual([]);
    expect(meshes.map((m) => m.name)).toEqual(["left", "right side"]);
    expect(trianglesOf([meshes[0]!])).toEqual(BOX);
    expect(trianglesOf([meshes[1]!])).toEqual(boxTriangles([5, 5, 5], [40, 0, 0]));
  });

  test("a mesh holds only the vertices that its faces use, each one time", () => {
    const { meshes } = read(twoBoxes);
    expect(meshes.map((m) => m.positions.length)).toEqual([24, 24]);
    expect(Math.max(...meshes[1]!.indices)).toBe(7);
    expect(meshes[1]!.faces).toEqual([{ first: 0, last: 11, color: null }]);
  });

  test("two solids that use one vertex each get a copy of the vertex", () => {
    const { meshes } = read(TRIANGLE + "v 0 0 1\no a\nf 1 2 3\nf 3 2 1\no b\nf 4 3 2\no c\nf 2 3 4\n");
    expect(meshes.map((m) => [...m.positions])).toEqual([
      [0, 0, 0, 1, 0, 0, 0, 1, 0],
      [0, 0, 1, 0, 1, 0, 1, 0, 0],
      [1, 0, 0, 0, 1, 0, 0, 0, 1],
    ]);
    expect(meshes.map((m) => [...m.indices])).toEqual([[0, 1, 2, 2, 1, 0], [0, 1, 2], [0, 1, 2]]);
  });

  test("a solid with no face gives no mesh, and a solid with no name has the name model", () => {
    const { meshes } = read("o empty\n" + TRIANGLE + "g\nf 1 2 3\no \t \nf 3 2 1\ng last\n");
    expect(meshes.map((m) => m.name)).toEqual(["model", "model"]);
  });

  test("the faces before the first o or g are a mesh with the name model", () => {
    const { meshes } = read(TRIANGLE + "f 1 2 3\no named\nf 3 2 1\n");
    expect(meshes.map((m) => m.name)).toEqual(["model", "named"]);
  });

  test("a name keeps its first 256 characters", () => {
    const { meshes } = read(`o ${"n".repeat(255)}xy\n${TRIANGLE}f 1 2 3\n`);
    expect(meshes[0]!.name).toBe("n".repeat(255) + "x");
    expect(read(`g ${"n".repeat(256)}\n${TRIANGLE}f 1 2 3\n`).meshes[0]!.name.length).toBe(256);
  });
});

describe("the statements that the OBJ reader skips", () => {
  test("vt, vn, vp and s are skipped with no warning", () => {
    const { meshes, warnings } = read("vt 0 0\nvn 0 0 1\nvp 0.5\ns 1\ns off\n" + TRIANGLE + "f 1/1/1 2/1/1 3/1/1\n");
    expect(warnings).toEqual([]);
    expect(meshes.length).toBe(1);
  });

  test("mtllib and usemtl give one warning, and no file is read", () => {
    expect(read("mtllib ../../secret.mtl\n" + TRIANGLE + "usemtl red\nf 1 2 3\nusemtl blue\nf 3 2 1\n").warnings).toEqual([OBJ_MATERIAL_WARNING]);
    expect(read(TRIANGLE + "usemtl red\nf 1 2 3\n").warnings).toEqual([OBJ_MATERIAL_WARNING]);
    expect(read("mtllib a.mtl\n" + TRIANGLE + "f 1 2 3\n").warnings).toEqual([OBJ_MATERIAL_WARNING]);
  });

  test("l and p give one warning", () => {
    expect(read(TRIANGLE + "l 1 2 3\np 1\nl 2 3\nf 1 2 3\n").warnings).toEqual([OBJ_LINES_WARNING]);
    expect(read(TRIANGLE + "p 1 2\nf 1 2 3\n").warnings).toEqual([OBJ_LINES_WARNING]);
  });

  test("the statements of free-form geometry and of display give one warning with the first word and its line", () => {
    const { warnings } = read(TRIANGLE + "cstype bezier\ndeg 3\ncurv 0 1 1 2 3\nparm u 0 1\nend\nlod 2\nf 1 2 3\n");
    expect(warnings).toEqual(["the obj file has statements of free-form geometry or of display, first cstype on line 4; the reader skips them"]);
    for (const word of ["deg", "bmat", "step", "curv", "curv2", "surf", "parm", "trim", "hole", "scrv", "sp", "end", "con", "mg", "bevel", "c_interp", "d_interp", "lod", "maplib", "usemap", "shadow_obj", "trace_obj", "ctech", "stech"]) {
      expect(read(`${word} 1\n`).warnings).toEqual([`the obj file has statements of free-form geometry or of display, first ${word} on line 1; the reader skips them`]);
    }
  });

  test("the warnings have a fixed order", () => {
    const { warnings } = read("mg 1 1\np 1\nusemtl a\n" + objVertices([1, 1, 1]) + objQuads());
    expect(warnings).toEqual([
      OBJ_FAN_WARNING,
      OBJ_MATERIAL_WARNING,
      OBJ_LINES_WARNING,
      "the obj file has statements of free-form geometry or of display, first mg on line 1; the reader skips them",
    ]);
  });

  test("the key words are read with regard to the case of the letters", () => {
    expect(where("V 0 0 0\n")).toEqual({ code: "E_INPUT", line: 1, message: 'line 1: the obj file has the statement "V", which the reader does not know' });
    expect(where(TRIANGLE + "F 1 2 3\n").line).toBe(4);
  });
});

describe("a backslash at the end of a line", () => {
  test("joins the line with the next line, with a blank between them", () => {
    const { meshes } = read(TRIANGLE + "f 1 2\\\n3\n");
    expect([...meshes[0]!.indices]).toEqual([0, 1, 2]);
    expect(read("v 0 0 \\\r\n 0\nv 1 0 0\nv 0 \\\n 1 \\\n 0\nf 1 \\\r\n 2 \\\r\n 3\r\n").meshes[0]!.positions.length).toBe(9);
  });

  test("an error of a joined statement has the line of its first part, and the later lines keep their numbers", () => {
    expect(where(TRIANGLE + "f 1 2 \\\n 3 \\\n 9\n")).toEqual({
      code: "E_INPUT",
      line: 4,
      message: 'line 4: the face names the vertex "9"; the file has 3 vertices before this line, and an index starts at 1',
    });
    expect(where(TRIANGLE + "f 1 2 \\\n 3\nbad\n").line).toBe(6);
  });

  test("a backslash at the end of the file ends the statement", () => {
    expect(trianglesOf(read(TRIANGLE + "f 1 2 3\\").meshes).length).toBe(1);
    expect(trianglesOf(read(TRIANGLE + "f 1 2 3 \\\n").meshes).length).toBe(1);
  });

  test("a backslash in a line is not a join", () => {
    expect(where("v 0 0 0\nv 1 \\ 0 0\n").message).toBe('line 2: the obj file has "\\\\" where a finite number must be');
  });
});

describe("the rejections of the OBJ reader", () => {
  test("an index of 0 rejects with E_INPUT and the line", () => {
    const expected = (word: string) => ({
      code: "E_INPUT",
      line: 5,
      message: `line 5: the face names the vertex "${word}"; the file has 3 vertices before this line, and an index starts at 1`,
    });
    expect(where("# c\n" + TRIANGLE + "f 1 0 3\n")).toEqual(expected("0"));
    expect(where("# c\n" + TRIANGLE + "f 1 2 -0\n")).toEqual(expected("-0"));
    expect(where("# c\n" + TRIANGLE + "f 0/1/1 2 3\n")).toEqual(expected("0"));
  });

  test("an index out of range rejects with E_INPUT and the line", () => {
    expect(where(TRIANGLE + "f 1 2 4\n").message).toBe('line 4: the face names the vertex "4"; the file has 3 vertices before this line, and an index starts at 1');
    expect(where(TRIANGLE + "f 1 2 -4\n").message).toContain('the vertex "-4"');
    expect(where(TRIANGLE + "f 1 2 3 99999999999999999999999\n").code).toBe("E_INPUT");
    expect(read(TRIANGLE + "f 3 2 1\nf -3 -2 -1\n").meshes[0]!.indices.length).toBe(6);
  });

  test("a face cannot name a vertex that comes after it", () => {
    expect(where("v 0 0 0\nv 1 0 0\nf 1 2 3\nv 0 1 0\n")).toEqual({
      code: "E_INPUT",
      line: 3,
      message: 'line 3: the face names the vertex "3"; the file has 2 vertices before this line, and an index starts at 1',
    });
  });

  test("a word that is not a vertex reference rejects", () => {
    for (const word of ["a", "1.0", "+1", "1/", "1/2/", "1/2/3/4", "/1", "1//", "1/a", "1//b", "1/2/c", "--1", "1/2//3", "#"]) {
      expect(where(TRIANGLE + `f 1 2 ${word}\n`)).toEqual({
        code: "E_INPUT",
        line: 4,
        message: `line 4: the face has ${JSON.stringify(word)} where a vertex reference must be; a reference is i, i/t, i//n or i/t/n`,
      });
    }
  });

  test("a face with fewer than three vertices rejects", () => {
    expect(where(TRIANGLE + "f 1 2\n")).toEqual({ code: "E_INPUT", line: 4, message: "line 4: the face has 2 vertices; a face has 3 or more" });
    expect(where(TRIANGLE + "f\n").message).toBe("line 4: the face has 0 vertices; a face has 3 or more");
  });

  test("a vertex with fewer than three coordinates rejects", () => {
    expect(where("v 1 2\n")).toEqual({ code: "E_INPUT", line: 1, message: "line 1: the vertex has 2 coordinates; a vertex has x, y and z" });
    expect(where("\nv\n").message).toBe("line 2: the vertex has 0 coordinates; a vertex has x, y and z");
  });

  test("a coordinate that is not a finite single-precision number rejects", () => {
    for (const word of ["nan", "NaN", "inf", "-Infinity", "0x10", "1e39", "-1e39", "1e999", "1,5", "e5", ".", "1e", "--1"]) {
      expect(where(`v 0 0 0\nv 1 ${word} 0\n`)).toEqual({ code: "E_INPUT", line: 2, message: `line 2: the obj file has ${JSON.stringify(word)} where a finite number must be` });
    }
    expect(where("v 0 0 nan\n").line).toBe(1);
    expect(where("v nan 0 0\n").line).toBe(1);
  });

  test("a statement that the reader does not know rejects, and the message cuts a long word", () => {
    expect(where(TRIANGLE + "solid box\n")).toEqual({ code: "E_INPUT", line: 4, message: 'line 4: the obj file has the statement "solid", which the reader does not know' });
    expect(where("w".repeat(40) + "\n").message).toBe(`line 1: the obj file has the statement "${"w".repeat(40)}", which the reader does not know`);
    expect(where("w".repeat(41) + "\n").message).toBe(`line 1: the obj file has the statement "${"w".repeat(40)}...", which the reader does not know`);
    expect(where("\u0000\u0001 1\n").message).toBe('line 1: the obj file has the statement "\\u0000\\u0001", which the reader does not know');
    expect(where("vx 1\n").code).toBe("E_INPUT");
    expect(where("ff 1 2 3\n").code).toBe("E_INPUT");
  });
});

describe("the limits of the OBJ reader", () => {
  test("a statement of 65536 characters is read, and one more character rejects with E_LIMIT", () => {
    const fill = (length: number) => "v 0 0 0 " + "1".repeat(length - 8);
    expect(MAX_OBJ_STATEMENT).toBe(65536);
    expect(read(fill(65536) + "\n").meshes).toEqual([]);
    expect(where("# c\n" + fill(65537) + "\n")).toEqual({ code: "E_LIMIT", line: 2, message: "line 2: a statement of the obj file is longer than 65536 characters" });
  });

  test("the limit of a statement counts the lines that a backslash joins", () => {
    const part = "#" + "c".repeat(32767);
    expect(read(`${part}\\\n${part.slice(1)}\n`).meshes).toEqual([]);
    expect(where(`${part}\\\n${part}\n`)).toEqual({ code: "E_LIMIT", line: 1, message: "line 1: a statement of the obj file is longer than 65536 characters" });
  });

  test("a triangle count over maxFacets rejects with E_LIMIT and the line", () => {
    const text = objVertices([1, 1, 1]) + objTriangles();
    expect(read(text, 12).meshes[0]!.indices.length).toBe(36);
    expect(where(text, 11)).toEqual({ code: "E_LIMIT", line: 20, message: "line 20: the obj file has more than 11 triangles; the limit is 11" });
  });

  test("a fan that passes the limit rejects before its first triangle", () => {
    const text = objVertices([1, 1, 1]) + "f 1 2 3 4 5 6 7 8\n";
    expect(read(text, 6).meshes[0]!.indices.length).toBe(18);
    expect(where(text, 5)).toEqual({ code: "E_LIMIT", line: 9, message: "line 9: the obj file has more than 5 triangles; the limit is 5" });
  });

  test("the triangles of each fan count against the limit of the faces after it", () => {
    const text = objVertices([1, 1, 1]) + objQuads();
    expect(read(text, 12).meshes[0]!.indices.length).toBe(36);
    expect(where(text, 11)).toEqual({ code: "E_LIMIT", line: 14, message: "line 14: the obj file has more than 11 triangles; the limit is 11" });
  });

  test("the triangles of all solids count against the limit", () => {
    const text = TRIANGLE + "o a\nf 1 2 3\no b\nf 1 2 3\no c\nf 3 2 1\n";
    expect(read(text, 3).meshes.length).toBe(3);
    expect(where(text, 2).line).toBe(9);
  });

  test("a vertex count over three times maxFacets rejects with E_LIMIT and the line", () => {
    const text = TRIANGLE.repeat(2) + "f 1 2 3\n";
    expect(read(text, 2).meshes[0]!.positions.length).toBe(9);
    expect(where(text + "v 0 0 0\n", 2)).toEqual({
      code: "E_LIMIT",
      line: 8,
      message: "line 8: the obj file has more than 6 vertices; the limit is three times the facet limit 2",
    });
  });
});
