/**
 * The 3MF model reader (design section "OBJ and 3MF"): the root, the unit, the objects, the meshes, the components, the
 * build, the transforms, the colours, the extensions, the limits and the rejections. The XML is written by hand.
 */
import { describe, expect, test } from "bun:test";
import { THREEMF_PROPERTY_WARNING, read3mfModel } from "../../src/mesh/threemf-model.ts";
import { bounds, boxTriangles, volume6 } from "../support/mesh-files.ts";
import { trianglesOf } from "../support/obj-files.ts";
import { rejection, returned } from "../support/rejections.ts";
import { BOX_MODEL, CORE_NAMESPACE, MATERIAL_NAMESPACE, PRODUCTION_NAMESPACE, boxMesh, boxObject, model, modelOf } from "../support/threemf-files.ts";

const read = (xml: string, maxFacets = 1000, maxCopies = 100) => returned(() => read3mfModel(xml, maxFacets, maxCopies))!;
const where = (xml: string, maxFacets = 1000, maxCopies = 100) => {
  const err = rejection(() => read3mfModel(xml, maxFacets, maxCopies));
  return { code: err.code as string, line: err.line, message: err.message };
};
const fault = (xml: string, maxFacets = 1000, maxCopies = 100): string => {
  const err = rejection(() => read3mfModel(xml, maxFacets, maxCopies));
  return `${err.code}: ${err.message}`;
};
/** The line of the first line of the text that holds the mark. */
const lineOf = (xml: string, mark: string): number => xml.slice(0, xml.indexOf(mark)).split("\n").length;
const BOX = boxTriangles([10, 20, 30]);
const ITEM = ' <item objectid="1"/>\n';
/** A mesh with one triangle. The caller gives the attributes of the three vertices and of the triangle. */
const triangleMesh = (triangle = 'v1="0" v2="1" v3="2"', vertices = ['x="0" y="0" z="0"', 'x="1" y="0" z="0"', 'x="0" y="1" z="0"']): string =>
  `  <mesh>\n   <vertices>\n${vertices.map((v) => `    <vertex ${v}/>\n`).join("")}   </vertices>\n   <triangles>\n    <triangle ${triangle}/>\n   </triangles>\n  </mesh>\n`;
const triangleObject = (id: number, attributes = "", triangle?: string, vertices?: string[]): string =>
  ` <object id="${id}"${attributes === "" ? "" : " " + attributes}>\n${triangleMesh(triangle, vertices)} </object>\n`;
const components = (id: number, list: string, attributes = ""): string => ` <object id="${id}"${attributes === "" ? "" : " " + attributes}>\n  <components>\n${list}  </components>\n </object>\n`;

describe("the mesh of a 3MF model", () => {
  test("a box gives one mesh with 8 vertices, 12 triangles, no colour and the name of the object", () => {
    const { meshes, warnings } = read(BOX_MODEL);
    expect(warnings).toEqual([]);
    expect(meshes.length).toBe(1);
    const mesh = meshes[0]!;
    expect(mesh.name).toBe("box");
    expect(mesh.normals).toBeUndefined();
    expect(mesh.positions.length).toBe(24);
    expect(mesh.indices.length).toBe(36);
    expect(mesh.faces).toEqual([{ first: 0, last: 11, color: null }]);
    expect(trianglesOf(meshes)).toEqual(BOX);
    expect(volume6(meshes)).toBe(6 * 6000);
  });

  test("an object with no name has the name model, and a name keeps its first 256 characters", () => {
    expect(read(modelOf(boxObject(1), ITEM)).meshes[0]!.name).toBe("model");
    expect(read(modelOf(boxObject(1, 'name=""'), ITEM)).meshes[0]!.name).toBe("model");
    expect(read(modelOf(boxObject(1, `name="${"n".repeat(255)}xy"`), ITEM)).meshes[0]!.name).toBe("n".repeat(255) + "x");
  });

  test("each type of object is read in the same way, and another type rejects", () => {
    for (const type of ["model", "solidsupport", "support", "surface", "other"]) {
      expect(read(modelOf(boxObject(1, `type="${type}"`), ITEM)).meshes.length).toBe(1);
    }
    const xml = modelOf(boxObject(1, 'type="Model"'), ITEM);
    expect(where(xml)).toEqual({ code: "E_INPUT", line: lineOf(xml, "<object"), message: `line ${lineOf(xml, "<object")}: the object 1 of the 3mf model has the type "Model"; a type is model, solidsupport, support, surface or other` });
  });

  test("a vertex and a triangle with a start tag and an end tag are read", () => {
    const xml = BOX_MODEL.replace(/<vertex ([^/]*)\/>/g, "<vertex $1></vertex>").replace(/<triangle ([^/]*)\/>/g, "<triangle $1>\n</triangle>");
    expect(trianglesOf(read(xml).meshes)).toEqual(BOX);
  });

  test("the meshes of two objects do not share a vertex or a triangle", () => {
    const xml = modelOf(boxObject(1, 'name="a"') + triangleObject(2, 'name="b"') + boxObject(3, 'name="c"', [1, 2, 3]), ' <item objectid="3"/>\n <item objectid="2"/>\n <item objectid="1"/>\n');
    const { meshes } = read(xml);
    expect(meshes.map((m) => [m.name, m.positions.length, m.indices.length])).toEqual([["c", 24, 36], ["b", 9, 3], ["a", 24, 36]]);
    expect(trianglesOf([meshes[0]!])).toEqual(boxTriangles([1, 2, 3]));
    expect([...meshes[1]!.positions]).toEqual([0, 0, 0, 1, 0, 0, 0, 1, 0]);
    expect(trianglesOf([meshes[2]!])).toEqual(BOX);
  });

  test("the arrays grow past their first room with the values in place", () => {
    const count = 700;
    let vertices = "";
    let triangles = "";
    for (let i = 0; i < count; i++) vertices += `<vertex x="${i}" y="${i + 0.5}" z="${-i - 1}"/>\n`;
    for (let i = 0; i + 2 < count; i++) triangles += `<triangle v1="${i}" v2="${i + 1}" v3="${i + 2}" pid="5" p1="${i % 2}"/>\n`;
    const xml = modelOf(
      `<basematerials id="5"><base name="a" displaycolor="#FF0000"/><base name="b" displaycolor="#0000FF"/></basematerials>\n<object id="1"><mesh><vertices>\n${vertices}</vertices><triangles>\n${triangles}</triangles></mesh></object>\n`,
      ITEM,
    );
    const mesh = read(xml).meshes[0]!;
    expect(mesh.positions.length).toBe(3 * count);
    expect(mesh.indices.length).toBe(3 * (count - 2));
    for (const i of [0, 255, 256, 257, 511, 512, 699]) expect([...mesh.positions.subarray(3 * i, 3 * i + 3)]).toEqual([i, i + 0.5, -i - 1]);
    for (const t of [0, 255, 256, 511, 512, 697]) expect([...mesh.indices.subarray(3 * t, 3 * t + 3)]).toEqual([t, t + 1, t + 2]);
    expect(mesh.faces.length).toBe(count - 2);
    expect(mesh.faces[256]).toEqual({ first: 256, last: 256, color: [1, 0, 0], name: "a" });
    expect(mesh.faces[697]).toEqual({ first: 697, last: 697, color: [0, 0, 1], name: "b" });
  });

  test("a mesh of 30000 vertices and 30000 triangles is read: the elements do not count against the limits of the XML reader", () => {
    let vertices = "";
    let triangles = "";
    for (let i = 0; i < 30000; i++) {
      vertices += `    <vertex x="${i}" y="0" z="1"/>\n`;
      triangles += `    <triangle v1="${i}" v2="${(i + 1) % 30000}" v3="${(i + 2) % 30000}"/>\n`;
    }
    const xml = modelOf(` <object id="1">\n  <mesh>\n   <vertices>\n${vertices}   </vertices>\n   <triangles>\n${triangles}   </triangles>\n  </mesh>\n </object>\n`, ITEM);
    const mesh = read(xml, 30000).meshes[0]!;
    expect([mesh.positions.length, mesh.indices.length]).toEqual([90000, 90000]);
    expect([...mesh.indices.subarray(89997)]).toEqual([29999, 0, 1]);
  });

  test("the many metadata elements of a model do not count against the element limit", () => {
    const xml = model(`${'<metadata name="k">v</metadata>\n'.repeat(21000)}<resources>\n${boxObject(1)}</resources>\n<build>\n${ITEM}</build>\n`);
    expect(read(xml).meshes.length).toBe(1);
    // Each of 11000 items holds one metadatagroup: 22000 elements in the build, and 11000 of them stay in the tree.
    const many = model(`<resources>\n${boxObject(1)}</resources>\n<build>\n${'<item objectid="1"><metadatagroup><metadata name="k">v</metadata></metadatagroup></item>\n'.repeat(11000)}</build>\n`);
    expect(read(many, 1000000, 100000).meshes.length).toBe(11000);
  });

  test("an object with a mesh of no triangle gives no mesh", () => {
    const empty = ' <object id="1">\n  <mesh>\n   <vertices>\n   </vertices>\n   <triangles>\n   </triangles>\n  </mesh>\n </object>\n';
    expect(read(modelOf(empty + triangleObject(2), ITEM + ' <item objectid="2"/>\n')).meshes.length).toBe(1);
    expect(read(modelOf(empty, ITEM))).toEqual({ meshes: [], warnings: [] });
  });

  test("a build with no item gives no mesh", () => {
    expect(read(modelOf(boxObject(1), "")).meshes).toEqual([]);
  });

  test("metadata is not read", () => {
    const xml = model(`<metadata name="Title">a box</metadata>\n<resources>\n${boxObject(1).replace("<mesh>", "<metadatagroup><metadata name=\"k\">v</metadata></metadatagroup>\n<mesh>")}</resources>\n<build>\n${ITEM}</build>\n`);
    expect(read(xml)).toEqual(read(modelOf(boxObject(1), ITEM)));
  });
});

describe("the root of a 3MF model", () => {
  test("the root is model in the core namespace", () => {
    expect(fault(BOX_MODEL.replace(CORE_NAMESPACE, "urn:other"))).toBe('E_INPUT: line 2: the root of the 3mf model is "model" in the namespace "urn:other"; the root is model in the namespace ' + CORE_NAMESPACE);
    expect(fault(BOX_MODEL.replace(` xmlns="${CORE_NAMESPACE}"`, ""))).toContain('in the namespace ""');
    expect(fault(BOX_MODEL.replace("<model ", "<Model ").replace("</model>", "</Model>"))).toContain('the root of the 3mf model is "Model"');
    expect(read(BOX_MODEL.replace("<model ", `<m:model xmlns:m="${CORE_NAMESPACE}" `).replace("</model>", "</m:model>").replace(/<(\/?)(resources|build|object|mesh|vertices|vertex|triangles|triangle|item)/g, "<$1m:$2")).meshes.length).toBe(1);
  });

  test("the reader converts each unit to millimetres", () => {
    const units: [string, number][] = [["micron", 0.001], ["millimeter", 1], ["centimeter", 10], ["inch", 25.4], ["foot", 304.8], ["meter", 1000]];
    for (const [unit, factor] of units) {
      const { meshes } = read(modelOf(boxObject(1), ITEM, `unit="${unit}"`));
      expect(bounds(meshes).max).toEqual([10, 20, 30].map((v) => Math.fround(v * factor)));
    }
    expect(bounds(read(modelOf(boxObject(1), ITEM, "")).meshes).max).toEqual([10, 20, 30]);
  });

  test("a unit that the specification does not have rejects", () => {
    expect(fault(modelOf(boxObject(1), ITEM, 'unit="yard"'))).toBe('E_INPUT: line 2: the 3mf model has the unit "yard"; a unit is micron, millimeter, centimeter, inch, foot or meter');
    expect(fault(modelOf(boxObject(1), ITEM, 'unit="Inch"'))).toContain('the unit "Inch"');
    expect(fault(modelOf(boxObject(1), ITEM, 'unit="toString"'))).toContain('the unit "toString"');
  });

  test("the unit applies after the transform of an item", () => {
    const { meshes } = read(modelOf(boxObject(1), ' <item objectid="1" transform="1 0 0 0 1 0 0 0 1 1 2 3"/>\n', 'unit="inch"'));
    expect(bounds(meshes)).toEqual({ min: [25.4, 50.8, 76.2].map(Math.fround), max: [11 * 25.4, 22 * 25.4, 33 * 25.4].map(Math.fround) });
  });

  test("a model with a required extension rejects with E_UNSUPPORTED", () => {
    const xml = modelOf(boxObject(1), ITEM, `unit="millimeter" xmlns:p="${PRODUCTION_NAMESPACE}" requiredextensions="p"`);
    expect(where(xml)).toEqual({ code: "E_UNSUPPORTED", line: 2, message: 'line 2: the 3mf model requires the extensions "p"; the reader reads the core specification only' });
    expect(read(modelOf(boxObject(1), ITEM, 'requiredextensions=""')).meshes.length).toBe(1);
    expect(read(modelOf(boxObject(1), ITEM, 'requiredextensions="  "')).meshes.length).toBe(1);
    expect(read(modelOf(boxObject(1), ITEM, `xmlns:p="${PRODUCTION_NAMESPACE}" recommendedextensions="p"`)).warnings).toEqual([]);
  });

  test("a model with no build rejects", () => {
    expect(fault(model(`<resources>\n${boxObject(1)}</resources>\n`))).toBe("E_INPUT: line 2: the 3mf model has no build element");
  });

  test("XML that the strict reader does not permit rejects with its line", () => {
    expect(where(BOX_MODEL.replace("<model ", '<!DOCTYPE model [<!ENTITY a "b">]>\n<model '))).toEqual({
      code: "E_INPUT",
      line: 2,
      message: "line 2: a DOCTYPE declaration is not permitted; the reader reads no DTD and expands no entity",
    });
    expect(where(BOX_MODEL.replace('name="box"', 'name="&box;"')).message).toContain("the entity reference &box; is not predefined");
    expect(where(BOX_MODEL.replace("</model>", "")).code).toBe("E_INPUT");
  });
});

describe("the vertices and the triangles of a 3MF model", () => {
  test("a triangle index that is not less than the vertex count rejects with the line", () => {
    const xml = modelOf(boxObject(1) + triangleObject(2, "", 'v1="0" v2="1" v3="3"'), ITEM);
    const line = lineOf(xml, 'v3="3"/>\n   </triangles>\n  </mesh>\n </object>\n</resources>');
    expect(where(xml)).toEqual({ code: "E_INPUT", line, message: `line ${line}: the triangle of the 3mf model names the vertex 3; its mesh has 3 vertices` });
    expect(fault(modelOf(triangleObject(1, "", 'v1="3" v2="1" v3="2"'), ITEM))).toContain("names the vertex 3; its mesh has 3 vertices");
    expect(fault(modelOf(triangleObject(1, "", 'v1="0" v2="4" v3="2"'), ITEM))).toContain("names the vertex 4; its mesh has 3 vertices");
    expect(read(modelOf(triangleObject(1, "", 'v1="2" v2="2" v3="2"'), ITEM)).meshes.length).toBe(1);
  });

  test("the vertex count of a mesh does not include the vertices of the mesh before it", () => {
    // The first object has 8 vertices. The triangle of the second object names the vertex 7, but its mesh has 3 vertices.
    expect(fault(modelOf(boxObject(1) + triangleObject(2, "", 'v1="0" v2="1" v3="7"'), ITEM))).toContain("names the vertex 7; its mesh has 3 vertices");
  });

  test("an index that is not a decimal number with no sign rejects", () => {
    for (const word of ["-1", "+1", "1.0", "1e0", "a", "", " 1", "0x1", "99999999999999999999"]) {
      const xml = modelOf(triangleObject(1, "", `v1="0" v2="1" v3="${word}"`), ITEM);
      const line = lineOf(xml, "<triangle ");
      expect(where(xml)).toEqual({ code: "E_INPUT", line, message: `line ${line}: the attribute v3 of the triangle of the 3mf model is ${JSON.stringify(word)}; the value is a decimal index` });
    }
    expect(fault(modelOf(triangleObject(1, "", 'v1="x" v2="1" v3="2"'), ITEM))).toContain("the attribute v1 of the triangle");
    expect(fault(modelOf(triangleObject(1, "", 'v1="0" v2="x" v3="2"'), ITEM))).toContain("the attribute v2 of the triangle");
    expect(fault(modelOf(triangleObject(1, "", 'v1="0" v2="1"'), ITEM))).toContain("the triangle of the 3mf model has no attribute v3");
  });

  test("a coordinate that is not a finite single-precision number rejects with the line", () => {
    for (const word of ["nan", "NaN", "INF", "-INF", "0x10", "1e39", "", " 1", "1,5"]) {
      const xml = modelOf(triangleObject(1, "", undefined, ['x="0" y="0" z="0"', `x="1" y="${word}" z="0"`, 'x="0" y="1" z="0"']), ITEM);
      const line = lineOf(xml, 'x="1"');
      expect(where(xml)).toEqual({ code: "E_INPUT", line, message: `line ${line}: the attribute y of the vertex of the 3mf model is ${JSON.stringify(word)}; the value is a finite number` });
    }
    expect(fault(modelOf(triangleObject(1, "", undefined, ['x="a" y="0" z="0"']), ITEM))).toContain("the attribute x of the vertex");
    expect(fault(modelOf(triangleObject(1, "", undefined, ['x="0" y="0" z="b"']), ITEM))).toContain("the attribute z of the vertex");
    expect(fault(modelOf(triangleObject(1, "", undefined, ['x="0" y="0"']), ITEM))).toContain("the vertex of the 3mf model has no attribute z");
    const numbers = read(modelOf(triangleObject(1, "", undefined, ['x="+1.5" y="-.25" z="2."', 'x="1e1" y="1E-1" z="-2.5e+1"', 'x="1e-60" y="0" z="0"']), ITEM));
    expect([...numbers.meshes[0]!.positions]).toEqual([1.5, -0.25, 2, 10, Math.fround(0.1), -25, 0, 0, 0]);
  });

  test("a coordinate that passes the single-precision range after the unit or the transform rejects", () => {
    const big = ['x="3e38" y="0" z="0"', 'x="1" y="0" z="0"', 'x="0" y="1" z="0"'];
    expect(read(modelOf(triangleObject(1, 'name="far"', undefined, big), ITEM)).meshes.length).toBe(1);
    const message = 'E_INPUT: the mesh "far" of the 3mf model has a coordinate that is not a finite single-precision number after its transform and its unit';
    expect(fault(modelOf(triangleObject(1, 'name="far"', undefined, big), ITEM, 'unit="inch"'))).toBe(message);
    expect(fault(modelOf(triangleObject(1, 'name="far"', undefined, big), ' <item objectid="1" transform="2 0 0 0 1 0 0 0 1 0 0 0"/>\n'))).toBe(message);
  });

  test("a mesh has one vertices element and one triangles element, in an object", () => {
    const mesh = triangleMesh();
    const twoVertices = modelOf(` <object id="1">\n${mesh.replace("   <triangles>", "   <vertices>\n   </vertices>\n   <triangles>")} </object>\n`, ITEM);
    expect(where(twoVertices)).toEqual({ code: "E_INPUT", line: lineOf(twoVertices, "<vertices>\n   </vertices>"), message: `line ${lineOf(twoVertices, "<vertices>\n   </vertices>")}: a mesh of the 3mf model has two vertices elements` });
    const twoTriangles = modelOf(` <object id="1">\n${mesh.replace("  </mesh>", "   <triangles>\n   </triangles>\n  </mesh>")} </object>\n`, ITEM);
    expect(fault(twoTriangles)).toContain("a mesh of the 3mf model has two triangles elements");
    const stray = modelOf(` <object id="1">\n   <vertices>\n    <vertex x="0" y="0" z="0"/>\n   </vertices>\n${mesh} </object>\n`, ITEM);
    expect(where(stray)).toEqual({ code: "E_INPUT", line: 5, message: "line 5: the vertices element of the 3mf model is not in a mesh" });
    const strayTriangles = modelOf(` <object id="1">\n${mesh}   <triangles>\n   </triangles>\n </object>\n`, ITEM);
    expect(fault(strayTriangles)).toContain("the triangles element of the 3mf model is not in a mesh");
    const strayMesh = modelOf(`${mesh}${boxObject(1)}`, ITEM);
    expect(where(strayMesh)).toEqual({ code: "E_INPUT", line: 4, message: "line 4: the mesh element of the 3mf model is not in an object" });
  });

  test("a vertex or a triangle outside its list is not read", () => {
    const xml = modelOf(` <object id="1">\n  <vertex x="9" y="9" z="9"/>\n  <triangle v1="9" v2="9" v3="9"/>\n${triangleMesh()} </object>\n`, ITEM);
    expect([...read(xml).meshes[0]!.positions]).toEqual([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  });

  test("an object has one mesh or one components element", () => {
    const none = modelOf(' <object id="1">\n </object>\n', ITEM);
    expect(where(none)).toEqual({ code: "E_INPUT", line: 4, message: "line 4: the object 1 of the 3mf model has 0 mesh or components elements; an object has one" });
    const two = modelOf(` <object id="1">\n${triangleMesh()}${triangleMesh()} </object>\n`, ITEM);
    expect(fault(two)).toContain("the object 1 of the 3mf model has 2 mesh or components elements; an object has one");
    const both = modelOf(triangleObject(2) + ` <object id="1">\n${triangleMesh()}  <components>\n   <component objectid="2"/>\n  </components>\n </object>\n`, ITEM);
    expect(fault(both)).toContain("has 2 mesh or components elements");
  });

  test("an object id is a decimal number, and two objects with one id reject", () => {
    for (const id of ["", "a", "-1", "1.5"]) {
      const xml = modelOf(` <object id="${id}">\n${triangleMesh()} </object>\n`, "");
      expect(fault(xml)).toBe(`E_INPUT: line 4: the attribute id of the object of the 3mf model is ${JSON.stringify(id)}; the value is a decimal index`);
    }
    expect(fault(modelOf(` <object>\n${triangleMesh()} </object>\n`, ""))).toBe("E_INPUT: line 4: the object of the 3mf model has no attribute id");
    const xml = modelOf(triangleObject(7) + triangleObject(8) + triangleObject(7), "");
    const line = lineOf(xml, '<object id="7">\n  <mesh>\n   <vertices>\n    <vertex x="0" y="0" z="0"/>\n    <vertex x="1" y="0" z="0"/>\n    <vertex x="0" y="1" z="0"/>\n   </vertices>\n   <triangles>\n    <triangle v1="0" v2="1" v3="2"/>\n   </triangles>\n  </mesh>\n </object>\n</resources>');
    expect(where(xml)).toEqual({ code: "E_INPUT", line, message: `line ${line}: the 3mf model has two objects with the id 7` });
  });
});

describe("the build and the components of a 3MF model", () => {
  test("an item that names no object rejects with the line", () => {
    const xml = modelOf(boxObject(1), ' <item objectid="1"/>\n <item objectid="2"/>\n');
    const line = lineOf(xml, '<item objectid="2"');
    expect(where(xml)).toEqual({ code: "E_INPUT", line, message: `line ${line}: the item of the 3mf model names the object 2; the model has no such object` });
    expect(fault(modelOf(boxObject(1), " <item/>\n"))).toContain("the item of the 3mf model has no attribute objectid");
    expect(fault(modelOf(boxObject(1), ' <item objectid="x"/>\n'))).toContain('the attribute objectid of the item of the 3mf model is "x"');
  });

  test("an item transform moves the mesh: the last three numbers are the translation", () => {
    const { meshes } = read(modelOf(boxObject(1), ' <item objectid="1" transform="1 0 0 0 1 0 0 0 1 100 200 300"/>\n'));
    expect(bounds(meshes)).toEqual({ min: [100, 200, 300], max: [110, 220, 330] });
    expect(volume6(meshes)).toBeGreaterThan(0);
  });

  test("the matrix has the row order of the 3MF specification", () => {
    // x' = x*m00 + y*m10 + z*m20 + m30. This matrix turns by 90 degrees about Z: the x axis goes to +y, the y axis to -x.
    const { meshes } = read(modelOf(boxObject(1), ' <item objectid="1" transform="0 1 0 -1 0 0 0 0 1 5 0 0"/>\n'));
    expect(bounds(meshes)).toEqual({ min: [-15, 0, 0], max: [5, 10, 30] });
    expect(volume6(meshes)).toBeCloseTo(36000, 0);
    expect([...meshes[0]!.indices.subarray(0, 3)]).toEqual([0, 2, 3]);
    // A matrix with nine different values: each coordinate takes its own column.
    const one = read(modelOf(triangleObject(1, "", undefined, ['x="1" y="2" z="3"', 'x="0" y="0" z="0"', 'x="1" y="0" z="0"']), ' <item objectid="1" transform="2 3 5 7 11 13 17 19 23 29 31 37"/>\n'));
    expect([...one.meshes[0]!.positions]).toEqual([2 + 14 + 51 + 29, 3 + 22 + 57 + 31, 5 + 26 + 69 + 37, 29, 31, 37, 31, 34, 42]);
  });

  test("a transform that mirrors turns the order of each triangle", () => {
    const { meshes } = read(modelOf(boxObject(1), ' <item objectid="1" transform="-1 0 0 0 1 0 0 0 1 0 0 0"/>\n'));
    expect(bounds(meshes)).toEqual({ min: [-10, 0, 0], max: [0, 20, 30] });
    expect(volume6(meshes)).toBe(6 * 6000);
    expect([...meshes[0]!.indices.subarray(0, 6)]).toEqual([0, 3, 2, 0, 1, 3]);
    const plain = read(modelOf(boxObject(1), ' <item objectid="1" transform="2 0 0 0 1 0 0 0 1 0 0 0"/>\n'));
    expect([...plain.meshes[0]!.indices.subarray(0, 6)]).toEqual([0, 2, 3, 0, 3, 1]);
  });

  test("a transform that changes two axes mirrors, and a transform that turns three axes does not", () => {
    const first = (transform: string) => {
      const { meshes } = read(modelOf(boxObject(1), ` <item objectid="1" transform="${transform}"/>\n`));
      expect(volume6(meshes)).toBe(6 * 6000);
      return [...meshes[0]!.indices.subarray(0, 3)];
    };
    // x and y change places, then x and z, then y and z: each one mirrors.
    expect(first("0 1 0 1 0 0 0 0 1 0 0 0")).toEqual([0, 3, 2]);
    expect(first("0 0 1 0 1 0 1 0 0 0 0 0")).toEqual([0, 3, 2]);
    expect(first("1 0 0 0 0 1 0 1 0 0 0 0")).toEqual([0, 3, 2]);
    // x goes to y, y to z and z to x: a turn, with no mirror. The other turn is the same.
    expect(first("0 1 0 0 0 1 1 0 0 0 0 0")).toEqual([0, 2, 3]);
    expect(first("0 0 1 1 0 0 0 1 0 0 0 0")).toEqual([0, 2, 3]);
  });

  test("the transform of an item that turns comes after the transform of a component that turns", () => {
    // The component turns by 90 degrees about Z: (x, y, z) goes to (-y, x, z). The item turns about X: (x, y, z) goes to (x, -z, y).
    const xml = modelOf(boxObject(1) + components(2, '   <component objectid="1" transform="0 1 0 -1 0 0 0 0 1 0 0 0"/>\n'), ' <item objectid="2" transform="1 0 0 0 0 1 0 -1 0 0 0 0"/>\n');
    const { meshes } = read(xml);
    expect(bounds(meshes)).toEqual({ min: [-20, -30, 0], max: [0, 0, 10] });
    expect(volume6(meshes)).toBe(6 * 6000);
  });

  test("a transform has 12 finite numbers", () => {
    const bad = (transform: string) => fault(modelOf(boxObject(1), ` <item objectid="1" transform="${transform}"/>\n`));
    const message = (transform: string) => `E_INPUT: line 34: the transform of the item of the 3mf model is "${transform}"; a transform is 12 finite numbers`;
    for (const transform of ["1 0 0 0 1 0 0 0 1 0 0", "1 0 0 0 1 0 0 0 1 0 0 0 0", "", "1 0 0 0 1 0 0 0 1 0 0 nan", "1 0 0 0 1 0 0 0 1 0 0 1e999", "1,0,0,0,1,0,0,0,1,0,0,0", "a 0 0 0 1 0 0 0 1 0 0 0"]) {
      expect(bad(transform)).toBe(message(transform));
    }
    expect(read(modelOf(boxObject(1), ' <item objectid="1" transform="  1 0 0   0 1 0 0 0 1 0 0 0 "/>\n')).meshes.length).toBe(1);
  });

  test("a component puts an object into an object, with its transform before the transform of the item", () => {
    const xml = modelOf(
      boxObject(1, 'name="part"') + components(2, '   <component objectid="1"/>\n   <component objectid="1" transform="1 0 0 0 1 0 0 0 1 100 0 0"/>\n', 'name="pair"'),
      ' <item objectid="2" transform="2 0 0 0 2 0 0 0 2 0 0 1000"/>\n',
    );
    const { meshes } = read(xml);
    expect(meshes.map((m) => m.name)).toEqual(["part", "part"]);
    expect(bounds([meshes[0]!])).toEqual({ min: [0, 0, 1000], max: [20, 40, 1060] });
    expect(bounds([meshes[1]!])).toEqual({ min: [200, 0, 1000], max: [220, 40, 1060] });
  });

  test("the transforms of nested components apply from the mesh outward", () => {
    // The inner transform turns about Z. The outer transform moves along X. The other order gives another place.
    const xml = modelOf(
      boxObject(1) + components(2, '   <component objectid="1" transform="0 1 0 -1 0 0 0 0 1 0 0 0"/>\n') + components(3, '   <component objectid="2" transform="1 0 0 0 1 0 0 0 1 100 0 0"/>\n'),
      ' <item objectid="3" transform="1 0 0 0 1 0 0 0 2 0 0 0"/>\n',
    );
    expect(bounds(read(xml).meshes)).toEqual({ min: [80, 0, 0], max: [100, 10, 60] });
  });

  test("a component can name an object that comes after it", () => {
    const xml = modelOf(components(2, '   <component objectid="1"/>\n') + boxObject(1), ' <item objectid="2"/>\n');
    expect(trianglesOf(read(xml).meshes)).toEqual(BOX);
  });

  test("a component that names no object rejects with the line", () => {
    const xml = modelOf(boxObject(1) + components(2, '   <component objectid="5"/>\n'), ' <item objectid="2"/>\n');
    const line = lineOf(xml, "<component ");
    expect(where(xml)).toEqual({ code: "E_INPUT", line, message: `line ${line}: the component of the 3mf model names the object 5; the model has no such object` });
    // The check also holds for an object that no item uses.
    expect(fault(modelOf(boxObject(1) + components(2, '   <component objectid="5"/>\n'), ITEM))).toContain("names the object 5");
    expect(fault(modelOf(boxObject(1) + components(2, "   <component/>\n"), ITEM))).toContain("the component of the 3mf model has no attribute objectid");
    expect(fault(modelOf(boxObject(1) + components(2, '   <component objectid="1" transform="1"/>\n'), ITEM))).toContain("the transform of the component of the 3mf model");
  });

  test("a cycle of components rejects with the line of the component that closes it", () => {
    const self = modelOf(components(1, '   <component objectid="1"/>\n'), ITEM);
    expect(where(self)).toEqual({ code: "E_INPUT", line: 6, message: "line 6: the component of the 3mf model names the object 1, which holds this component; the components make a cycle" });
    const three = modelOf(components(1, '   <component objectid="2"/>\n') + components(2, '   <component objectid="3"/>\n') + components(3, '   <component objectid="1"/>\n'), ITEM);
    expect(where(three).message).toContain("names the object 1, which holds this component; the components make a cycle");
    // A cycle that does not go through the first object of the walk rejects in the same way.
    const tail = modelOf(components(1, '   <component objectid="2"/>\n') + components(2, '   <component objectid="3"/>\n') + components(3, '   <component objectid="2"/>\n'), ITEM);
    expect(where(tail).message).toContain("names the object 2, which holds this component; the components make a cycle");
    // A cycle that no item uses also rejects.
    expect(fault(modelOf(boxObject(9) + components(1, '   <component objectid="1"/>\n'), ' <item objectid="9"/>\n'))).toContain("make a cycle");
  });

  test("an object that two components use is not a cycle", () => {
    const xml = modelOf(
      triangleObject(1) + components(2, '   <component objectid="1"/>\n   <component objectid="1"/>\n') + components(3, '   <component objectid="2"/>\n   <component objectid="1"/>\n   <component objectid="2"/>\n'),
      ' <item objectid="3"/>\n <item objectid="2"/>\n',
    );
    expect(read(xml).meshes.length).toBe(7);
  });

  test("a component tree deeper than 256 levels rejects with E_LIMIT", () => {
    const chain = (depth: number): string => {
      let resources = triangleObject(1);
      for (let id = 2; id <= depth; id++) resources += components(id, `   <component objectid="${id - 1}"/>\n`);
      return modelOf(resources, ` <item objectid="${depth}"/>\n`);
    };
    expect(read(chain(256), 1000, 1000).meshes.length).toBe(1);
    expect(fault(chain(257), 1000, 1000)).toContain("E_LIMIT: the component tree of the 3mf model nests deeper than 256 levels");
  });

  test("a build that gives more copies of objects than the limit rejects with E_LIMIT", () => {
    // Each object holds the object before it two times: the object 3 gives 1 + 2 * (1 + 2 * 1) = 7 copies, and 2 items give 14.
    let resources = triangleObject(1);
    for (let id = 2; id <= 3; id++) resources += components(id, `   <component objectid="${id - 1}"/>\n   <component objectid="${id - 1}"/>\n`);
    const twice = ' <item objectid="3"/>\n <item objectid="3"/>\n';
    expect(read(modelOf(resources, twice), 1000, 14).meshes.length).toBe(8);
    expect(fault(modelOf(resources, twice), 1000, 13)).toBe("E_LIMIT: the build of the 3mf model gives more than 13 copies of objects; the limit is 13");
  });

  test("an object with components and no mesh below it counts as a copy", () => {
    let resources = components(1, "");
    for (let id = 2; id <= 3; id++) resources += components(id, `   <component objectid="${id - 1}"/>\n   <component objectid="${id - 1}"/>\n`);
    expect(read(modelOf(resources, ' <item objectid="3"/>\n'), 1000, 7)).toEqual({ meshes: [], warnings: [] });
    expect(fault(modelOf(resources, ' <item objectid="3"/>\n'), 1000, 6)).toBe("E_LIMIT: the build of the 3mf model gives more than 6 copies of objects; the limit is 6");
  });

  test("a path of the production extension on an item or a component rejects with E_UNSUPPORTED", () => {
    const attributes = `unit="millimeter" xmlns:p="${PRODUCTION_NAMESPACE}"`;
    const item = modelOf(boxObject(1), ' <item objectid="1" p:path="/3D/other.model"/>\n', attributes);
    const line = lineOf(item, "<item");
    expect(where(item)).toEqual({ code: "E_UNSUPPORTED", line, message: `line ${line}: the item of the 3mf model names an object in the part "/3D/other.model"; the reader reads one model part only` });
    const component = modelOf(boxObject(1) + components(2, '   <component objectid="1" p:path="/3D/other.model"/>\n'), ITEM, attributes);
    expect(fault(component)).toContain("E_UNSUPPORTED");
    expect(fault(component)).toContain("the component of the 3mf model names an object in the part");
    // A path with no namespace, or of another namespace, is not the path of the production extension.
    expect(read(modelOf(boxObject(1), ' <item objectid="1" path="/3D/other.model"/>\n')).meshes.length).toBe(1);
    expect(read(modelOf(boxObject(1), ' <item objectid="1" q:path="/3D/other.model"/>\n', 'xmlns:q="urn:q"')).warnings.length).toBe(1);
  });
});

describe("the limits of the 3MF model reader", () => {
  test("a triangle count over maxFacets rejects with E_LIMIT and the line, before the arrays grow", () => {
    expect(read(BOX_MODEL, 12).meshes[0]!.indices.length).toBe(36);
    const line = lineOf(BOX_MODEL, '<triangle v1="1" v2="7" v3="5"');
    expect(where(BOX_MODEL, 11)).toEqual({ code: "E_LIMIT", line, message: `line ${line}: the 3mf model has more than 11 triangles; the limit is 11` });
  });

  test("the triangles of all objects count, also of an object that no item uses", () => {
    const xml = modelOf(triangleObject(1) + triangleObject(2) + triangleObject(3), ITEM);
    expect(read(xml, 3).meshes.length).toBe(1);
    expect(where(xml, 2).code).toBe("E_LIMIT");
  });

  test("a vertex count over three times maxFacets rejects with E_LIMIT and the line", () => {
    const seven = Array.from({ length: 7 }, (_, i) => `x="${i}" y="0" z="0"`);
    expect(read(modelOf(triangleObject(1, "", undefined, seven.slice(0, 6)), ITEM), 2).meshes.length).toBe(1);
    const xml = modelOf(triangleObject(1, "", undefined, seven), ITEM);
    const line = lineOf(xml, 'x="6"');
    expect(where(xml, 2)).toEqual({ code: "E_LIMIT", line, message: `line ${line}: the 3mf model has more than 6 vertices; the limit is three times the facet limit 2` });
  });

  test("the triangles of all copies count before the reader allocates a mesh", () => {
    const xml = modelOf(boxObject(1) + components(2, '   <component objectid="1"/>\n   <component objectid="1"/>\n'), ' <item objectid="2"/>\n <item objectid="1"/>\n');
    expect(read(xml, 36).meshes.length).toBe(3);
    expect(fault(xml, 35)).toBe("E_LIMIT: the build of the 3mf model has 36 triangles; the limit is 35");
  });

  test("the vertices of all copies count before the reader allocates a mesh", () => {
    // One triangle with 6 vertices, in 4 copies: 4 triangles and 24 vertices.
    const six = Array.from({ length: 6 }, (_, i) => `x="${i}" y="${i * i}" z="0"`);
    const pair = components(2, '   <component objectid="1"/>\n   <component objectid="1"/>\n');
    const xml = modelOf(triangleObject(1, "", undefined, six) + pair, ' <item objectid="2"/>\n'.repeat(2));
    expect(read(xml, 8).meshes.length).toBe(4);
    expect(fault(xml, 7)).toBe("E_LIMIT: the build of the 3mf model has 24 vertices; the limit is three times the facet limit 7");
  });
});

describe("the colours of a 3MF model", () => {
  const BASES = ' <basematerials id="5">\n  <base name="red" displaycolor="#FF0000"/>\n  <base name="half" displaycolor="#80808040"/>\n  <base displaycolor="#0000ff"/>\n </basematerials>\n';

  test("an object takes the colour and the name of its pid and pindex", () => {
    const { meshes, warnings } = read(modelOf(BASES + boxObject(1, 'pid="5" pindex="0"'), ITEM));
    expect(warnings).toEqual([]);
    expect(meshes[0]!.faces).toEqual([{ first: 0, last: 11, color: [1, 0, 0], name: "red" }]);
  });

  test("the reader ignores the alpha value, and a base with no name gives no face name", () => {
    expect(read(modelOf(BASES + boxObject(1, 'pid="5" pindex="1"'), ITEM)).meshes[0]!.faces).toEqual([{ first: 0, last: 11, color: [128 / 255, 128 / 255, 128 / 255], name: "half" }]);
    expect(read(modelOf(BASES + boxObject(1, 'pid="5" pindex="2"'), ITEM)).meshes[0]!.faces).toEqual([{ first: 0, last: 11, color: [0, 0, 1] }]);
  });

  test("a triangle takes its colour from its pid and p1, and each run of one property is one face group", () => {
    const triangle = (t: number) => (t < 2 ? "" : t < 6 ? ' pid="5" p1="2"' : t < 7 ? ' pid="5" p1="0"' : t < 10 ? ' p1="2"' : "");
    const { meshes, warnings } = read(modelOf(BASES + boxObject(1, 'pid="5" pindex="1"', undefined, undefined, triangle), ITEM));
    expect(warnings).toEqual([]);
    const half: [number, number, number] = [128 / 255, 128 / 255, 128 / 255];
    expect(meshes[0]!.faces).toEqual([
      { first: 0, last: 1, color: half, name: "half" },
      { first: 2, last: 5, color: [0, 0, 1] },
      { first: 6, last: 6, color: [1, 0, 0], name: "red" },
      { first: 7, last: 9, color: [0, 0, 1] },
      { first: 10, last: 11, color: half, name: "half" },
    ]);
  });

  test("two triangles with one index in two basematerials have two colours", () => {
    const green = ' <basematerials id="7">\n  <base name="green" displaycolor="#00FF00"/>\n </basematerials>\n';
    const triangle = (t: number) => (t < 6 ? ' pid="5" p1="0"' : ' pid="7" p1="0"');
    expect(read(modelOf(BASES + green + boxObject(1, "", undefined, undefined, triangle), ITEM)).meshes[0]!.faces).toEqual([
      { first: 0, last: 5, color: [1, 0, 0], name: "red" },
      { first: 6, last: 11, color: [0, 1, 0], name: "green" },
    ]);
  });

  test("a triangle with no property in an object with no property has no colour", () => {
    const triangle = (t: number) => (t === 3 ? ' pid="5" p1="0"' : "");
    expect(read(modelOf(BASES + boxObject(1, "", undefined, undefined, triangle), ITEM)).meshes[0]!.faces).toEqual([
      { first: 0, last: 2, color: null },
      { first: 3, last: 3, color: [1, 0, 0], name: "red" },
      { first: 4, last: 11, color: null },
    ]);
  });

  test("the materials can come after the object that uses them", () => {
    expect(read(modelOf(boxObject(1, 'pid="5" pindex="0"') + BASES, ITEM)).meshes[0]!.faces[0]!.color).toEqual([1, 0, 0]);
  });

  test("each copy of an object has its own face groups with the same values", () => {
    const { meshes } = read(modelOf(BASES + boxObject(1, 'pid="5" pindex="0"'), ITEM + ITEM));
    expect(meshes[1]!.faces).toEqual(meshes[0]!.faces);
    expect(meshes[1]!.faces[0]).not.toBe(meshes[0]!.faces[0]);
  });

  test("a p1 or a pindex that is not less than the count of its basematerials rejects with the line", () => {
    const object = modelOf(BASES + boxObject(1, 'pid="5" pindex="3"'), ITEM);
    const objectLine = lineOf(object, "<object");
    expect(where(object)).toEqual({ code: "E_INPUT", line: objectLine, message: `line ${objectLine}: the object 1 of the 3mf model names the property 3 of the basematerials 5, which has 3` });
    const triangle = modelOf(BASES + boxObject(1, "", undefined, undefined, (t) => (t === 4 || t === 9 ? ' pid="5" p1="7"' : "")), ITEM);
    const triangleLine = lineOf(triangle, 'p1="7"');
    expect(where(triangle)).toEqual({ code: "E_INPUT", line: triangleLine, message: `line ${triangleLine}: a triangle of the object 1 of the 3mf model names the property 7 of the basematerials 5, which has 3` });
    // The error names the object of the triangle, and the line is in that object.
    const second = modelOf(BASES + boxObject(1) + boxObject(2, "", undefined, undefined, (t) => (t === 0 ? ' pid="5" p1="7"' : "")), ITEM);
    const secondLine = lineOf(second, 'p1="7"');
    expect(where(second)).toEqual({ code: "E_INPUT", line: secondLine, message: `line ${secondLine}: a triangle of the object 2 of the 3mf model names the property 7 of the basematerials 5, which has 3` });
    const sameProperty = modelOf(BASES + boxObject(1, 'pid="5" pindex="0"', undefined, undefined, () => ' p1="2"') + boxObject(2, 'pid="5" pindex="0"', undefined, undefined, () => ' p1="3"'), ITEM);
    expect(where(sameProperty).message).toContain("a triangle of the object 2 of the 3mf model names the property 3");
    expect(read(modelOf(BASES + boxObject(1, 'pid="5" pindex="2"'), ITEM)).meshes.length).toBe(1);
  });

  test("a property index that is not a decimal number rejects", () => {
    expect(fault(modelOf(BASES + boxObject(1, 'pid="5" pindex="-1"'), ITEM))).toContain('the attribute pindex of the object of the 3mf model is "-1"');
    expect(fault(modelOf(BASES + boxObject(1, 'pid="x" pindex="1"'), ITEM))).toContain('the attribute pid of the object of the 3mf model is "x"');
    expect(fault(modelOf(BASES + boxObject(1, "", undefined, undefined, () => ' pid="5" p1="a"'), ITEM))).toContain('the attribute p1 of the triangle of the 3mf model is "a"');
    expect(fault(modelOf(BASES + boxObject(1, "", undefined, undefined, () => ' pid="b" p1="1"'), ITEM))).toContain('the attribute pid of the triangle of the 3mf model is "b"');
  });

  test("a pid with no index rejects", () => {
    const xml = modelOf(BASES + boxObject(1, 'pid="5"'), ITEM);
    expect(fault(xml)).toBe(`E_INPUT: line ${lineOf(xml, "<object")}: the object 1 of the 3mf model has a pid and no property index`);
    const triangle = modelOf(BASES + boxObject(1, "", undefined, undefined, (t) => (t === 0 ? ' pid="5"' : "")), ITEM);
    expect(fault(triangle)).toBe(`E_INPUT: line ${lineOf(triangle, "<triangle ")}: a triangle of the object 1 of the 3mf model has a pid and no property index`);
    // The pindex of the object is the index of a triangle with a pid and no p1.
    expect(read(modelOf(BASES + boxObject(1, 'pid="5" pindex="0"', undefined, undefined, () => ' pid="5"'), ITEM)).meshes[0]!.faces[0]!.name).toBe("red");
  });

  test("a displaycolor that is not #RRGGBB or #RRGGBBAA rejects with the line", () => {
    for (const colour of ["red", "#F00", "#FF00000", "FF0000", "#GG0000", "#FF0000FF0", ""]) {
      const xml = modelOf(` <basematerials id="5">\n  <base name="a" displaycolor="${colour}"/>\n </basematerials>\n` + boxObject(1), ITEM);
      expect(where(xml)).toEqual({ code: "E_INPUT", line: 5, message: `line 5: the base of the 3mf model has the displaycolor ${JSON.stringify(colour)}; a colour is #RRGGBB or #RRGGBBAA` });
    }
    expect(fault(modelOf(' <basematerials id="5">\n  <base name="a"/>\n </basematerials>\n' + boxObject(1), ITEM))).toContain("the base of the 3mf model has no attribute displaycolor");
    expect(fault(modelOf(' <basematerials>\n </basematerials>\n' + boxObject(1), ITEM))).toContain("the basematerials of the 3mf model has no attribute id");
  });

  test("a property that is not a base is ignored with one warning", () => {
    const { meshes, warnings } = read(modelOf(BASES + boxObject(1, 'pid="6" pindex="0"', undefined, undefined, (t) => (t === 1 ? ' pid="9" p1="4"' : t === 2 ? ' pid="5" p1="0"' : "")), ITEM));
    expect(warnings).toEqual([THREEMF_PROPERTY_WARNING]);
    expect(meshes[0]!.faces).toEqual([
      { first: 0, last: 1, color: null },
      { first: 2, last: 2, color: [1, 0, 0], name: "red" },
      { first: 3, last: 11, color: null },
    ]);
  });

  test("a triangle with different p1, p2 and p3 keeps the colour of p1, with one warning", () => {
    for (const more of [' p2="1"', ' p3="2"', ' p2="0" p3="1"']) {
      const { meshes, warnings } = read(modelOf(BASES + boxObject(1, "", undefined, undefined, () => ` pid="5" p1="0"${more}`), ITEM));
      expect(warnings).toEqual([THREEMF_PROPERTY_WARNING]);
      expect(meshes[0]!.faces).toEqual([{ first: 0, last: 11, color: [1, 0, 0], name: "red" }]);
    }
    expect(read(modelOf(BASES + boxObject(1, "", undefined, undefined, () => ' pid="5" p1="0" p2="0" p3="0"'), ITEM)).warnings).toEqual([]);
    expect(read(modelOf(BASES + boxObject(1, 'pid="5" pindex="0"', undefined, undefined, () => ' p2="1"'), ITEM)).warnings).toEqual([THREEMF_PROPERTY_WARNING]);
  });

  test("the name of a base keeps its first 256 characters", () => {
    const xml = modelOf(` <basematerials id="5">\n  <base name="${"n".repeat(300)}" displaycolor="#000000"/>\n </basematerials>\n` + boxObject(1, 'pid="5" pindex="0"'), ITEM);
    expect(read(xml).meshes[0]!.faces[0]!.name).toBe("n".repeat(256));
  });
});

describe("the extensions of a 3MF model", () => {
  const warning = (namespace: string) => `the 3mf model has elements or attributes of the namespace ${JSON.stringify(namespace)}; the reader reads the core specification only and ignores them`;

  test("an element of another namespace is ignored with one warning for the namespace", () => {
    const attributes = `unit="millimeter" xmlns:m="${MATERIAL_NAMESPACE}" xmlns:s="urn:slice"`;
    const resources = ` <m:colorgroup id="9">\n  <m:color color="#FF0000"/>\n  <m:color color="#00FF00"/>\n </m:colorgroup>\n <s:slicestack id="8"><s:slice ztop="1"><s:vertices><s:vertex x="0" y="0"/></s:vertices></s:slice></s:slicestack>\n`;
    const { meshes, warnings } = read(modelOf(resources + boxObject(1), ITEM, attributes));
    expect(warnings).toEqual([warning(MATERIAL_NAMESPACE), warning("urn:slice")]);
    expect(trianglesOf(meshes)).toEqual(BOX);
  });

  test("an attribute of another namespace is ignored with one warning for the namespace", () => {
    const attributes = `unit="millimeter" xmlns:p="${PRODUCTION_NAMESPACE}"`;
    const xml = modelOf(boxObject(1, 'p:UUID="1-2-3"'), ' <item objectid="1" p:UUID="4-5-6"/>\n', attributes).replace("<build>", '<build p:UUID="7-8-9">');
    expect(read(xml).warnings).toEqual([warning(PRODUCTION_NAMESPACE)]);
    expect(read(modelOf(boxObject(1), ITEM, 'unit="millimeter" xmlns:q="urn:q" q:note="root"')).warnings).toEqual([warning("urn:q")]);
    const onTriangle = modelOf(boxObject(1, "", undefined, undefined, (t) => (t === 0 ? ' q:k="1"' : "")), ITEM, 'unit="millimeter" xmlns:q="urn:q"');
    expect(read(onTriangle).warnings).toEqual([warning("urn:q")]);
  });

  test("an element with no namespace is ignored with a warning", () => {
    const xml = modelOf(boxObject(1), ITEM).replace("<resources>", '<note xmlns="">text</note>\n<resources>');
    expect(read(xml).warnings).toEqual([warning("")]);
  });

  test("the many elements of an extension do not count against the element limit of the XML reader", () => {
    const attributes = `unit="millimeter" xmlns:m="${MATERIAL_NAMESPACE}"`;
    const colours = ` <m:colorgroup id="9">\n${'  <m:color color="#FF0000"/>\n'.repeat(25000)} </m:colorgroup>\n`;
    expect(read(modelOf(colours + boxObject(1), ITEM, attributes)).warnings).toEqual([warning(MATERIAL_NAMESPACE)]);
  });

  test("a mesh in an element of another namespace is not a mesh of the model", () => {
    const xml = modelOf(boxObject(1) + ` <q:object id="2">\n${boxMesh([1, 1, 1])} </q:object>\n`, ITEM, 'unit="millimeter" xmlns:q="urn:q"');
    expect(where(xml).message).toContain("the mesh element of the 3mf model is not in an object");
  });

  test("the warnings have a fixed order: the XML reader, the namespaces, then the properties", () => {
    const xml = modelOf(boxObject(1, 'pid="6" pindex="0" q:a="1"'), ITEM, 'unit="millimeter" xmlns:q="urn:q"').replace('encoding="UTF-8"', 'encoding="ISO-8859-1"');
    const { warnings } = read(xml);
    expect(warnings.length).toBe(3);
    expect(warnings[0]).toContain("the XML declaration names the encoding ISO-8859-1");
    expect(warnings.slice(1)).toEqual([warning("urn:q"), THREEMF_PROPERTY_WARNING]);
  });
});
