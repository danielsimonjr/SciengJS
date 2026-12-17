/** The parser of the USD text reader (design sections "USD text grammar" and "USD stage data and prims"). */
import { describe, expect, test } from "bun:test";
import { MAX_NESTING } from "../../src/nesting.ts";
import { parseUsda, type UsdaPrim } from "../../src/mesh/usda-parse.ts";
import { rejection } from "../support/rejections.ts";

const HEAD = "#usda 1.0\n";
const parse = (body: string, maxFacets = 1000, maxTokens?: number) => parseUsda(HEAD + body, maxFacets, maxTokens);
/** The first root prim of a body. */
const root = (body: string): UsdaPrim => parse(body).prims[0]!;
/** The error of a body: the code, the message, the line and the column. */
function fault(body: string, maxFacets = 1000, maxTokens?: number): [string, string, number | undefined, number | undefined] {
  const err = rejection(() => parse(body, maxFacets, maxTokens));
  return [err.code, err.message, err.line, err.column];
}
/** A Mesh prim with the given body lines. */
const mesh = (lines: string): string => `def Mesh "m"\n{\n${lines}\n}`;

describe("the stage data", () => {
  test("a file with no stage data has the defaults of USD", () => {
    expect(parse("")).toEqual({ metersPerUnit: 0.01, upAxis: "Y", prims: [], assets: 0, skippedTypes: [] });
  });

  test("metersPerUnit and upAxis are read, and each other key is skipped", () => {
    const layer = parse(`(\n  "a comment"\n  defaultPrim = "model"\n  doc = """two\nlines"""\n  metersPerUnit = 0.0254; upAxis = "Z"\n  customLayerData = { dictionary a = { bool b = 1 } string "k k" = "v" }\n  prepend x = [1, (2, 3)]\n  timeCodesPerSecond = 24\n)`);
    expect(layer).toMatchObject({ metersPerUnit: 0.0254, upAxis: "Z", prims: [] });
  });

  test("a bad metersPerUnit or upAxis rejects with E_INPUT at the value", () => {
    expect(fault("(\n  metersPerUnit = 0\n)")).toEqual(["E_INPUT", "line 3: metersPerUnit is 0; the value must be a finite number larger than 0", 3, 19]);
    expect(fault("( metersPerUnit = -1 )")[1]).toBe("line 2: metersPerUnit is -1; the value must be a finite number larger than 0");
    expect(fault("( metersPerUnit = 1e999 )")[1]).toBe('line 2: the usda file has "1e999" where a finite number must be');
    expect(fault("( metersPerUnit = inf )")[1]).toBe('line 2: the usda file has "inf" where a finite number must be');
    expect(fault('( metersPerUnit = "1" )')[1]).toBe("line 2: the usda file has a string where a finite number must be");
    expect(fault('( upAxis = "X" )')).toEqual(["E_INPUT", 'line 2: upAxis is "X"; the value must be "Y" or "Z"', 2, 12]);
    expect(fault("( upAxis = Z )")[1]).toBe('line 2: the usda file has "Z" where a string must be');
  });

  test("a sublayer rejects with E_UNSUPPORTED at the key, with or without a list word", () => {
    expect(fault("(\n    subLayers = [\n        @./other.usda@\n    ]\n)")).toEqual(["E_UNSUPPORTED", "line 3: the usda file has a sublayer; the reader reads one file and opens no other file", 3, 5]);
    expect(fault("( prepend subLayers = [@a.usd@] )")[0]).toBe("E_UNSUPPORTED");
  });

  test("the stage data has a strict form", () => {
    expect(fault("( upAxis \"Z\" )")[1]).toBe('line 2: the usda file has a string where "=" must be');
    // A string with a bracket as its text is a comment, not a bracket.
    expect(parse('( ")" upAxis = "Z" )').upAxis).toBe("Z");
    expect(fault("( = 1 )")[1]).toBe('line 2: the usda file has "=" where a key or ")" must be');
    expect(fault("( upAxis = )")[1]).toBe('line 2: the usda file has ")" where a string must be');
    expect(fault("( doc = )")[1]).toBe('line 2: the usda file has ")" where a value must be');
    expect(fault("( doc = \"x\"")).toEqual(["E_INPUT", 'line 2: the usda file ends where a key or ")" must be', 2, 12]);
    expect(fault("( doc = [1, (2 ] )")[1]).toBe('line 2: the usda file has "]" where ")" must be');
    expect(fault("( doc = { a = [ } )")[1]).toBe('line 2: the usda file has "}" where "]" must be');
    expect(fault("( doc = [1")[1]).toBe('line 2: the usda file ends where "]" must be');
    expect(fault("( doc =")[1]).toBe("line 2: the usda file ends where a value must be");
  });

  test("the stage data comes before the prims only", () => {
    expect(fault('def "a" {}\n( upAxis = "Z" )')[1]).toBe('line 3: the usda file has "(" where "def", "over" or "class" must be');
  });
});

describe("the prims", () => {
  test("the reader reads def prims of the types Xform, Mesh and Scope and with no type, with their children", () => {
    const layer = parse(`def Xform "a" (\n  kind = "component"\n)\n{\n  def Mesh "b" {}\n  def Scope "c" { def "d" {} }\n}\ndef "e" {}`);
    const brief = (prims: UsdaPrim[]): unknown => prims.map((p) => [p.type, p.name, brief(p.children)]);
    expect(brief(layer.prims)).toEqual([["Xform", "a", [["Mesh", "b", []], ["Scope", "c", [["", "d", []]]]]], ["", "e", []]]);
    expect(layer.prims[0]).toMatchObject({ line: 2, column: 1, displayName: undefined, invisible: false, opOrder: undefined, mesh: undefined });
    expect(layer.prims[0]!.children[0]).toMatchObject({ line: 6, column: 3 });
    expect(layer.prims[0]!.children[0]!.mesh).toEqual({ points: undefined, counts: undefined, indices: undefined, colours: undefined, interpolation: "constant", colourIndexed: false, leftHanded: false, subdivided: true });
    expect(layer.prims[0]!.children[1]!.mesh).toBeUndefined();
  });

  test("an over prim, a class prim and an inactive prim are skipped with their children", () => {
    const layer = parse(`over Xform "a" { def Mesh "b" {} }\nclass Mesh "_c" {}\ndef Xform "d" ( active = false ) { def Mesh "e" {} }\ndef Xform "f" ( active = 0 ) {}\ndef Xform "g" ( active = true ) {}\ndef "h" ( active = 1 ) {}`);
    expect(layer.prims.map((p) => p.name)).toEqual(["g", "h"]);
    expect(layer.skippedTypes).toEqual([]);
    expect(fault('def "a" ( active = 2 ) {}')).toEqual(["E_INPUT", 'line 2: the usda file has "2" where true, false, 1 or 0 must be', 2, 20]);
    expect(fault('def "a" ( active = 1.0 ) {}')[0]).toBe("E_INPUT");
    expect(fault('def "a" ( active = yes ) {}')[0]).toBe("E_INPUT");
    expect(fault('def "a" ( active = "true" ) {}')[0]).toBe("E_INPUT");
  });

  test("a def prim of another type is skipped with its children, and each type that is not a material type is named once", () => {
    expect(parse('def Shader "top" {}\ndef NodeGraph "graph" {}\ndef GeomSubset "part" {}\ndef Material "m" {}').skippedTypes).toEqual([]);
    const layer = parse(`def Material "m" { def Shader "s" { asset inputs:file = @tex.png@ } def NodeGraph "n" {} }\ndef Mesh "x" { def GeomSubset "g" {} }\ndef Camera "c" { def Mesh "hidden" {} def Sphere "inner" {} }\ndef Sphere "s" {}\ndef Camera "c2" {}\nover Cube "o" {}\ndef Cone "off" ( active = false ) {}`);
    expect(layer.prims.map((p) => p.name)).toEqual(["x"]);
    expect(layer.prims[0]!.children).toEqual([]);
    expect(layer.skippedTypes).toEqual(["Camera", "Sphere"]);
    expect(layer.assets).toBe(1);
  });

  test("displayName is a string of the prim data, with its escapes", () => {
    expect(root('def Xform "a" (\n  displayName = "two\\nlines \\"q\\""\n  prepend apiSchemas = ["MaterialBindingAPI"]\n) {}').displayName).toBe('two\nlines "q"');
    expect(root('def Xform "a\\x41" {}').name).toBe("aA");
    expect(fault('def "a" ( displayName = 5 ) {}')[1]).toBe('line 2: the usda file has "5" where a string must be');
  });

  test("each composition arc rejects with E_UNSUPPORTED at its key, also in a prim that the reader skips", () => {
    for (const [data, arc] of [
      ["references = @./part.usda@</root>", "a reference"],
      ["prepend references = [@a.usda@, </b>]", "a reference"],
      ["payload = @./big.usdc@", "a payload"],
      ["append payload = None", "a payload"],
      ["inherits = </_class>", "an inherit arc"],
      ["specializes = </base>", "a specialize arc"],
      ['variantSets = "size"', "a variant set"],
      ['variants = { string size = "big" }', "a variant set"],
    ] as const) {
      const message = `line 3: the usda file has ${arc}; the reader reads one file with no composition`;
      expect(fault(`def Xform "a" (\n  ${data}\n) {}`)).toEqual(["E_UNSUPPORTED", message, 3, data.startsWith("prepend") || data.startsWith("append") ? data.indexOf(" ") + 4 : 3]);
      expect(fault(`over Material "a" (\n  ${data}\n) {}`)[1]).toBe(message);
      expect(fault(`def Camera "c" { def "a" (\n  ${data}\n) {} }`)[1]).toBe(message);
    }
  });

  test("a variantSet statement rejects with E_UNSUPPORTED, also in a prim that the reader skips", () => {
    const body = '{\n  variantSet "size" = {\n    "big" { }\n  }\n}';
    expect(fault(`def Xform "a" ${body}`)).toEqual(["E_UNSUPPORTED", "line 3: the usda file has a variant set; the reader reads one file with no composition", 3, 3]);
    expect(fault(`class "a" ${body}`)[0]).toBe("E_UNSUPPORTED");
  });

  test("a prim has a strict form", () => {
    expect(fault("def Xform a {}")[1]).toBe('line 2: the usda file has "a" where the name of a prim must be');
    expect(fault("def Xform {}")[1]).toBe('line 2: the usda file has "{" where the name of a prim must be');
    expect(fault("def")).toEqual(["E_INPUT", "line 2: the usda file ends where the name of a prim must be", 2, 4]);
    expect(fault('def Xform "a"')[1]).toBe('line 2: the usda file ends where "{" must be');
    expect(fault('def Xform "a" [')[1]).toBe('line 2: the usda file has "[" where "{" must be');
    expect(fault('def Xform "a" {')[1]).toBe('line 2: the usda file ends where a property, a prim or "}" must be');
    expect(fault('def Xform "a" { 5 }')[1]).toBe('line 2: the usda file has "5" where a property, a prim or "}" must be');
    expect(fault('def Xform "a" { "s" }')[1]).toBe('line 2: the usda file has a string where a property, a prim or "}" must be');
    expect(fault('def Xform "a" {} }')[1]).toBe('line 2: the usda file has "}" where "def", "over" or "class" must be');
    expect(fault('Xform "a" {}')[1]).toBe('line 2: the usda file has "Xform" where "def", "over" or "class" must be');
    expect(fault("@a@")[1]).toBe('line 2: the usda file has an asset path where "def", "over" or "class" must be');
    expect(fault("</a>")[1]).toBe('line 2: the usda file has a scene path where "def", "over" or "class" must be');
  });

  test("the reorder statements and the semicolons are read and ignored", () => {
    const layer = parse('reorder rootPrims = ["b", "a"]\ndef Xform "a" {\n  reorder nameChildren = ["y", "x"];\n  reorder properties = ["p"]\n  def "x" {};\n}; def "b" {}');
    expect(layer.prims.map((p) => [p.name, p.children.length])).toEqual([["a", 1], ["b", 0]]);
    expect(fault('reorder rootPrims ["a"]')[1]).toBe('line 2: the usda file has "[" where "=" must be');
    expect(fault('reorder other = ["a"]')[1]).toBe('line 2: the usda file has "reorder" where "def", "over" or "class" must be');
  });
});

describe("the properties", () => {
  test("a property that the reader does not need is skipped, with each form of the grammar", () => {
    const prim = root(`def Xform "a"\n{\n  custom string userProperties:blender:object_name = "Cube"\n  uniform token[] other = ["a", "b"]\n  rel material:binding = </root/Looks/m>\n  prepend rel proxyPrim = [</a>, </b>]\n  token outputs:surface\n  token outputs:surface.connect = </root/m/s.outputs:surface>\n  float inputs:x.timeSamples = { 0: 1, 24: (2, 3) }\n  asset inputs:file = @./tex.png@ (\n    colorSpace = "sRGB"\n    customData = { int a = 1 }\n  )\n  varying float w = -inf; config int c = 1\n  double d = nan\n  delete rel gone\n  normal3f[] normals = [(0, 0, 1), (0, 0, 1)] (\n    interpolation = "faceVarying"\n  )\n  token purpose = "guide"\n  dictionary dd = { }\n  add rel r2 = None\n}`);
    expect(prim).toMatchObject({ name: "a", invisible: false, opOrder: undefined });
    expect(prim.ops.size).toBe(0);
    expect(parse('def Shader "s" { asset a = @x@\n asset[] b = [@y@, @@@z@@@] }').assets).toBe(3);
  });

  test("a property has a strict form", () => {
    expect(fault('def "a" { custom = 1 }')[1]).toBe('line 2: the usda file has "=" where a type must be');
    expect(fault('def "a" { float }')[1]).toBe('line 2: the usda file has "}" where the name of a property must be');
    expect(fault('def "a" { float[ x = 1 }')[1]).toBe('line 2: the usda file has "x" where "]" must be');
    expect(fault('def "a" { float[] = 1 }')[1]).toBe('line 2: the usda file has "=" where the name of a property must be');
    expect(fault('def "a" { rel = </a> }')[1]).toBe('line 2: the usda file has "=" where the name of a property must be');
    expect(fault('def "a" { float x = }')[1]).toBe('line 2: the usda file has "}" where a value must be');
    expect(fault('def "a" { float x = , }')[1]).toBe('line 2: the usda file has "," where a value must be');
    expect(fault('def "a" { float x ( a = 1 }')[1]).toBe('line 2: the usda file has "}" where a key or ")" must be');
    expect(fault('def "a" { float x = 1 2 }')[1]).toBe('line 2: the usda file has "2" where a property, a prim or "}" must be');
    expect(fault('def "a" { rel[] x }')[1]).toBe('line 2: the usda file has "[" where the name of a property must be');
    expect(parse('def "a" { reorder rel x = [</b>, </c>] }').prims.length).toBe(1);
  });

  test("inf and nan with a sign are not words of the grammar", () => {
    expect(fault('def "a" { -inf x = 1 }')[1]).toBe('line 2: the usda file has "-inf" where a property, a prim or "}" must be');
    expect(fault('def "a" { +nan x = 1 }')[1]).toBe('line 2: the usda file has "+nan" where a property, a prim or "}" must be');
    expect(fault('def "a" { custom -inf x = 1 }')[1]).toBe('line 2: the usda file has "-inf" where a type must be');
    expect(fault('def "a" { float +inf = 1 }')[1]).toBe('line 2: the usda file has "+inf" where the name of a property must be');
    expect(fault("( -nan = 1 )")[1]).toBe('line 2: the usda file has "-nan" where a key or ")" must be');
    expect(fault("( +inf = 1 )")[1]).toBe('line 2: the usda file has "+inf" where a key or ")" must be');
    expect(fault('def -inf "a" {}')[1]).toBe('line 2: the usda file has "-inf" where the name of a prim must be');
    expect(fault('def +inf "a" {}')[1]).toBe('line 2: the usda file has "+inf" where the name of a prim must be');
    // A list word before a key needs a word after it.
    expect(fault("( prepend -inf = 1 )")[1]).toBe('line 2: the usda file has "-inf" where "=" must be');
  });

  test("visibility is read on an Xform, a Mesh and a Scope, and not on a prim with no type", () => {
    for (const type of ["Xform", "Mesh", "Scope"]) {
      expect(root(`def ${type} "a" { token visibility = "invisible" }`).invisible).toBe(true);
      expect(root(`def ${type} "a" { token visibility = "inherited" }`).invisible).toBe(false);
      expect(root(`def ${type} "a" { token visibility = None }`).invisible).toBe(false);
      expect(root(`def ${type} "a" { token visibility }`).invisible).toBe(false);
      expect(fault(`def ${type} "a" {\n token visibility = "hidden" }`)).toEqual(["E_INPUT", 'line 3: visibility is "hidden"; the value must be "inherited" or "invisible"', 3, 21]);
      expect(fault(`def ${type} "a" { token visibility = "invisible"\n token visibility = "inherited" }`)).toEqual(["E_INPUT", "line 3: the prim has the attribute visibility two times", 3, 8]);
      expect(fault(`def ${type} "a" { token visibility.timeSamples = { 0: "invisible" } }`)).toEqual(["E_UNSUPPORTED", "line 2: the attribute visibility has time samples; the reader reads no animation", 2, type.length + 18]);
    }
    expect(root('def "a" { token visibility = "hidden" }').invisible).toBe(false);
    expect(root('def "a" { token visibility.timeSamples = { 0: "invisible" } }').invisible).toBe(false);
    expect(root('def Xform "a" { token visibility.connect = </b.visibility> }').invisible).toBe(false);
  });

  test("the mesh attributes are read on a Mesh only", () => {
    const prim = root('def Xform "a" { point3f[] points = "not points"\n int[] faceVertexCounts = [1]\n uniform token orientation = "x"\n int[] holeIndices = [1]\n point3f[] points.timeSamples = { 0: [] } }');
    expect(prim.mesh).toBeUndefined();
    expect(prim.ops.size).toBe(0);
    const own = root('def Mesh "m" { double3 xformOp:translate = (1, 2, 3)\n float xformOp:constructor = 5 }');
    expect(own.ops.get("xformOp:translate")!.values).toEqual([1, 2, 3]);
    expect(own.ops.get("xformOp:constructor")!.values).toBeUndefined();
    expect(own.mesh!.colourIndexed).toBe(false);
    expect(root('def Scope "a" { float3 xformOp:translate = "skipped"\n token[] xformOpOrder = 5 }').ops.size).toBe(0);
  });
});

describe("the mesh attributes", () => {
  test("points, faceVertexCounts and faceVertexIndices are read with their positions", () => {
    const prim = root(mesh("  point3f[] points = [(0, 0, 0), (1.5, -2, 3e1), (.5, 5., +7)]\n  int[] faceVertexCounts = [3, 4]\n  int[] faceVertexIndices = [0, 1, 2, 0, 2, 1, 0]"));
    expect(prim.mesh!.points).toEqual({ values: [0, 0, 0, 1.5, -2, 30, 0.5, 5, 7], line: 4, column: 13 });
    expect(prim.mesh!.counts).toEqual({ values: [3, 4], line: 5, column: 9 });
    expect(prim.mesh!.indices).toEqual({ values: [0, 1, 2, 0, 2, 1, 0], line: 6, column: 9 });
  });

  test("an empty array and the value None", () => {
    const prim = root(mesh("point3f[] points = []\nint[] faceVertexCounts = None\nint[] faceVertexIndices"));
    expect(prim.mesh!.points!.values).toEqual([]);
    expect(prim.mesh!.counts).toBeUndefined();
    expect(prim.mesh!.indices).toBeUndefined();
  });

  test("the arrays have a strict form", () => {
    const points = (value: string): string => fault(mesh(`point3f[] points = ${value}`))[1];
    expect(points("(0, 0, 0)")).toBe('line 4: the usda file has "(" where "[" must be');
    expect(points("[(0, 0, 0),]")).toBe('line 4: the usda file has "]" where "(" must be');
    expect(points("[(0, 0, 0) (1, 1, 1)]")).toBe('line 4: the usda file has "(" where "," or "]" must be');
    expect(points("[(0, 0)]")).toBe('line 4: the usda file has ")" where "," must be');
    expect(points("[(0, 0, 0, 0)]")).toBe('line 4: the usda file has "," where ")" must be');
    expect(points("[(0, 0, nan)]")).toBe('line 4: the usda file has "nan" where a finite number must be');
    expect(points("[(0, -inf, 0)]")).toBe('line 4: the usda file has "-inf" where a finite number must be');
    expect(points("[(0, 1e400, 0)]")).toBe('line 4: the usda file has "1e400" where a finite number must be');
    expect(points("[0, 0, 0]")).toBe('line 4: the usda file has "0" where "(" must be');
    expect(points("[(0, 0, 0)")).toBe('line 5: the usda file has "}" where "," or "]" must be');
    expect(points("[(0, 0, 0))")).toBe('line 4: the usda file has ")" where "," or "]" must be');
    expect(points("[[0, 0, 0]]")).toBe('line 4: the usda file has "[" where "(" must be');
    const counts = (value: string): string => fault(mesh(`int[] faceVertexCounts = ${value}`))[1];
    expect(counts("[3, 3.0]")).toBe('line 4: the usda file has "3.0" where an integer must be');
    expect(counts("[3e0]")).toBe('line 4: the usda file has "3e0" where an integer must be');
    expect(counts("[3,]")).toBe('line 4: the usda file has "]" where an integer must be');
    expect(counts('["3"]')).toBe("line 4: the usda file has a string where an integer must be");
    expect(counts("[9007199254740993]")).toBe('line 4: the usda file has "9007199254740993" where an integer must be');
    expect(counts("3")).toBe('line 4: the usda file has "3" where "[" must be');
  });

  test("a count less than 3 and an index less than 0 reject at the value", () => {
    expect(fault(mesh("int[] faceVertexCounts = [3, 2]"))).toEqual(["E_INPUT", "line 4: a face has 2 points; a face has 3 points or more", 4, 30]);
    expect(fault(mesh("int[] faceVertexCounts = [0]"))[1]).toBe("line 4: a face has 0 points; a face has 3 points or more");
    expect(fault(mesh("int[] faceVertexCounts = [-4]"))[1]).toBe("line 4: a face has -4 points; a face has 3 points or more");
    expect(fault(mesh("int[] faceVertexIndices = [0, -1]"))).toEqual(["E_INPUT", "line 4: the index -1 is less than 0", 4, 31]);
    expect(root(mesh("int[] faceVertexIndices = [0, -0]")).mesh!.indices!.values.map((v) => Object.is(v, 0))).toEqual([true, true]);
  });

  test("an attribute that the reader needs, given two times, rejects", () => {
    for (const line of ["point3f[] points = []", "int[] faceVertexCounts = []", "int[] faceVertexIndices = []", 'uniform token orientation = "leftHanded"', 'uniform token subdivisionScheme = "none"', "color3f[] primvars:displayColor = []", "int[] primvars:displayColor:indices = []", "int[] holeIndices = []"]) {
      const name = line.slice(0, line.indexOf(" =")).split(" ").pop()!;
      expect(fault(mesh(`${line}\n${line}`))[1]).toBe(`line 5: the prim has the attribute ${name} two times`);
      expect(fault(mesh(`${line.slice(0, line.indexOf(" ="))} = None\n${line}`))[1]).toBe(`line 5: the prim has the attribute ${name} two times`);
    }
    expect(parse(`${mesh("point3f[] points = []")}\n${mesh("point3f[] points = []")}`).prims.length).toBe(2);
  });

  test("time samples of an attribute that the reader needs reject with E_UNSUPPORTED", () => {
    for (const name of ["points", "faceVertexCounts", "faceVertexIndices", "holeIndices", "orientation", "subdivisionScheme", "primvars:displayColor", "primvars:displayColor:indices", "visibility", "xformOpOrder", "xformOp:translate", "xformOp:orient"]) {
      expect(fault(mesh(`float ${name}.timeSamples = { 0: 1 }`))).toEqual(["E_UNSUPPORTED", `line 4: the attribute ${name} has time samples; the reader reads no animation`, 4, 7]);
    }
    expect(parse(mesh("float primvars:st.timeSamples = { 0: 1 }\nfloat points.connect = </a.b>")).prims.length).toBe(1);
  });

  test("orientation, subdivisionScheme and holeIndices", () => {
    expect(root(mesh('uniform token orientation = "leftHanded"')).mesh!.leftHanded).toBe(true);
    expect(root(mesh('uniform token orientation = "rightHanded"')).mesh!.leftHanded).toBe(false);
    expect(fault(mesh('uniform token orientation = "left"'))).toEqual(["E_INPUT", 'line 4: orientation is "left"; the value must be "rightHanded" or "leftHanded"', 4, 29]);
    expect(root(mesh('uniform token subdivisionScheme = "none"')).mesh!.subdivided).toBe(false);
    expect(root(mesh('uniform token subdivisionScheme = "loop"')).mesh!.subdivided).toBe(true);
    expect(root(mesh("uniform token subdivisionScheme = None")).mesh!.subdivided).toBe(true);
    expect(fault(mesh("uniform token subdivisionScheme = none"))[1]).toBe('line 4: the usda file has "none" where a string must be');
    expect(root(mesh("int[] holeIndices = []")).mesh).toBeDefined();
    expect(fault(mesh("int[] holeIndices = [1]"))).toEqual(["E_UNSUPPORTED", "line 4: the mesh has holeIndices; the reader reads no hole of a face", 4, 7]);
    expect(fault(mesh("int[] holeIndices = 1"))[1]).toBe('line 4: the usda file has "1" where "[" must be');
  });

  test("the display colour, its interpolation and its indices", () => {
    const one = root(mesh("color3f[] primvars:displayColor = [(1, 0.5, 0)]")).mesh!;
    expect(one.colours).toEqual({ values: [1, 0.5, 0], line: 4, column: 11 });
    expect(one.interpolation).toBe("constant");
    expect(one.colourIndexed).toBe(false);
    const two = root(mesh('color3f[] primvars:displayColor = [(1, 0, 0), (0, 1, 0)] (\n  customData = { int a = 1 }\n  interpolation = "uniform"\n)\nint[] primvars:displayColor:indices = [0, 1]')).mesh!;
    expect(two.interpolation).toBe("uniform");
    expect(two.colourIndexed).toBe(true);
    expect(root(mesh("int[] primvars:displayColor:indices = None")).mesh!.colourIndexed).toBe(false);
    expect(fault(mesh("color3f[] primvars:displayColor = [(1, 0, 0)] ( interpolation = uniform )"))[1]).toBe('line 4: the usda file has "uniform" where a string must be');
    expect(fault(mesh("color3f[] primvars:displayColor = [(1, 0)]"))[1]).toBe('line 4: the usda file has ")" where "," must be');
    // The interpolation of another attribute is not the interpolation of the colour.
    expect(root(mesh('normal3f[] normals = [] ( interpolation = "vertex" )')).mesh!.interpolation).toBe("constant");
    expect(root(mesh('point3f[] points = [] ( interpolation = "vertex" )')).mesh!.interpolation).toBe("constant");
    // The colour of a prim that the reader skips, and the colour of a prim that is not a Mesh, are not read.
    expect(parse('over Mesh "o" { color3f[] primvars:displayColor = [(1, 0)] ( interpolation = "vertex" ) }').prims).toEqual([]);
    expect(root('def Xform "x" { color3f[] primvars:displayColor = [(1, 0)] ( interpolation = "vertex" ) }').mesh).toBeUndefined();
    expect(root(mesh('color3f[] primvars:displayColor.connect = </a.b> ( interpolation = "vertex" )')).mesh!.interpolation).toBe("constant");
    expect(root(mesh('color3f[] primvars:displayColor = [] ( elementSize = 1\n interpolation = "vertex" )')).mesh!.interpolation).toBe("vertex");
  });
});

describe("the transform ops", () => {
  const xform = (lines: string): string => `def Xform "a"\n{\n${lines}\n}`;

  test("xformOpOrder is an array of strings", () => {
    expect(root(xform('uniform token[] xformOpOrder = ["xformOp:translate", "xformOp:scale:pivot"]')).opOrder).toEqual({ names: ["xformOp:translate", "xformOp:scale:pivot"], line: 4, column: 17 });
    expect(root(xform("uniform token[] xformOpOrder = []")).opOrder!.names).toEqual([]);
    expect(root(xform("uniform token[] xformOpOrder = None")).opOrder).toBeUndefined();
    expect(fault(xform("uniform token[] xformOpOrder = [xformOp:translate]"))[1]).toBe('line 4: the usda file has "xformOp:translate" where a string must be');
    expect(fault(xform('uniform token[] xformOpOrder = ["a" "b"]'))[1]).toBe('line 4: the usda file has a string where "," or "]" must be');
  });

  test("an order with more than 64 names rejects with E_LIMIT", () => {
    const names = (n: number): string => Array.from({ length: n }, (_, i) => `"xformOp:translate:t${i}"`).join(", ");
    expect(root(xform(`uniform token[] xformOpOrder = [${names(64)}]`)).opOrder!.names.length).toBe(64);
    const err = fault(xform(`uniform token[] xformOpOrder = [${names(65)}]`));
    expect([err[0], err[1], err[2]]).toEqual(["E_LIMIT", "line 4: xformOpOrder has more than 64 names", 4]);
  });

  test("each op type has its value form", () => {
    const prim = root(xform("double3 xformOp:translate = (1, 2, 3)\nfloat3 xformOp:scale:pivot = (2, 2, 2)\nfloat xformOp:rotateX = 90\ndouble xformOp:rotateY = -45.5\nfloat xformOp:rotateZ = 1e1\nfloat3 xformOp:rotateXYZ = (10, 20, 30)\nfloat3 xformOp:rotateZYX = (1, 2, 3)\nmatrix4d xformOp:transform = ( (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 1, 0), (4, 5, 6, 1) )\nquatf xformOp:orient = (1, 0, 0, 0)\nfloat xformOp:custom:x = 5\nfloat3 xformOp:translate:gone = None"));
    expect([...prim.ops.keys()]).toEqual(["xformOp:translate", "xformOp:scale:pivot", "xformOp:rotateX", "xformOp:rotateY", "xformOp:rotateZ", "xformOp:rotateXYZ", "xformOp:rotateZYX", "xformOp:transform", "xformOp:orient", "xformOp:custom:x"]);
    expect(prim.ops.get("xformOp:translate")).toEqual({ values: [1, 2, 3], line: 4, column: 9 });
    expect(prim.ops.get("xformOp:scale:pivot")!.values).toEqual([2, 2, 2]);
    expect(prim.ops.get("xformOp:rotateX")!.values).toEqual([90]);
    expect(prim.ops.get("xformOp:rotateY")!.values).toEqual([-45.5]);
    expect(prim.ops.get("xformOp:rotateZ")!.values).toEqual([10]);
    expect(prim.ops.get("xformOp:rotateXYZ")!.values).toEqual([10, 20, 30]);
    expect(prim.ops.get("xformOp:transform")!.values).toEqual([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 4, 5, 6, 1]);
    expect(prim.ops.get("xformOp:orient")).toEqual({ values: undefined, line: 12, column: 7 });
    expect(prim.ops.get("xformOp:custom:x")!.values).toBeUndefined();
  });

  test("a bad op value rejects with E_INPUT", () => {
    const op = (line: string): string => fault(xform(line))[1];
    expect(op("double3 xformOp:translate = (1, 2)")).toBe('line 4: the usda file has ")" where "," must be');
    expect(op("double3 xformOp:translate = [1, 2, 3]")).toBe('line 4: the usda file has "[" where "(" must be');
    expect(op("double3 xformOp:scale = (1, 2, inf)")).toBe('line 4: the usda file has "inf" where a finite number must be');
    expect(op("float xformOp:rotateX = (90)")).toBe('line 4: the usda file has "(" where a finite number must be');
    expect(op("float3 xformOp:rotateXYZ = 90")).toBe('line 4: the usda file has "90" where "(" must be');
    expect(op("matrix4d xformOp:transform = ( (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 1, 0) )")).toBe('line 4: the usda file has ")" where "," must be');
    expect(op("matrix4d xformOp:transform = ( (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1), (0, 0, 0, 1) )")).toBe('line 4: the usda file has "," where ")" must be');
    expect(op("matrix4d xformOp:transform = ( (1, 0, 0), (0, 1, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1) )")).toBe('line 4: the usda file has ")" where "," must be');
    expect(op("double3 xformOp:translate = (1, 2, 3)\ndouble3 xformOp:translate = (1, 2, 3)")).toBe("line 5: the prim has the attribute xformOp:translate two times");
  });

  test("a transform matrix whose last column is not 0, 0, 0 and 1 rejects", () => {
    const matrix = (rows: string): string => xform(`matrix4d xformOp:transform = ( ${rows} )`);
    const message = "line 4: the matrix of xformOp:transform is not an affine transform; its last column must be 0, 0, 0 and 1";
    expect(fault(matrix("(1, 0, 0, 0.5), (0, 1, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1)"))).toEqual(["E_INPUT", message, 4, 10]);
    expect(fault(matrix("(1, 0, 0, 0), (0, 1, 0, 1), (0, 0, 1, 0), (0, 0, 0, 1)"))[1]).toBe(message);
    expect(fault(matrix("(1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 1, -1), (0, 0, 0, 1)"))[1]).toBe(message);
    expect(fault(matrix("(1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 1, 0), (0, 0, 0, 2)"))[1]).toBe(message);
    expect(fault(matrix("(1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 1, 0), (0, 0, 0, 0)"))[1]).toBe(message);
  });
});

describe("the limits of the parser", () => {
  test("the prims and the brackets nest together to MAX_NESTING levels", () => {
    const prims = (n: number): string => 'def "a" {\n'.repeat(n) + "}".repeat(n);
    expect(parse(prims(MAX_NESTING)).prims.length).toBe(1);
    const err = rejection(() => parse(prims(MAX_NESTING + 1)));
    expect([err.code, err.message, err.line, err.column]).toEqual(["E_LIMIT", `the usda file nests deeper than ${MAX_NESTING} levels`, MAX_NESTING + 2, 1]);
    const value = (n: number): string => `def "a" { int x = ${"[".repeat(n)}${"]".repeat(n)} }`;
    expect(parse(value(MAX_NESTING - 1)).prims.length).toBe(1);
    expect(rejection(() => parse(value(MAX_NESTING))).code).toBe("E_LIMIT");
    const data = (n: number): string => `( a = ${"(".repeat(n)}${")".repeat(n)} )`;
    expect(parse(data(MAX_NESTING - 1)).prims.length).toBe(0);
    expect(rejection(() => parse(data(MAX_NESTING))).message).toBe(`the usda file nests deeper than ${MAX_NESTING} levels`);
    // The depth goes back after each bracket and each prim.
    expect(parse(`( a = [${"[] ".repeat(MAX_NESTING + 5)}] )\n` + 'def "a" { def "b" ( c = (1) ) { int x = [(1)] } }\n'.repeat(MAX_NESTING + 5)).prims.length).toBe(MAX_NESTING + 5);
  });

  test("the token limit reaches the parser", () => {
    expect(parse('def "a" {}', 1000, 4).prims.length).toBe(1);
    expect(fault('def "a" {}', 1000, 3)).toEqual(["E_LIMIT", "line 2: the usda file has more than 3 tokens", 2, 10]);
  });

  test("the points, the indexes, the counts and the colours of all meshes have a bound from the facet limit", () => {
    const tuples = (n: number): string => Array.from({ length: n }, () => "(0, 0, 0)").join(", ");
    const ints = (n: number, value: number): string => new Array(n).fill(String(value)).join(", ");
    const two = (line: (n: number) => string, a: number, b: number): string => `def Mesh "a" { ${line(a)} }\ndef Mesh "b" {\n${line(b)} }`;
    const points = (n: number): string => `point3f[] points = [${tuples(n)}]`;
    expect(parse(two(points, 3, 3), 2).prims.length).toBe(2);
    expect(fault(two(points, 3, 4), 2)).toEqual(["E_LIMIT", "line 4: the usda file has more than 6 points; the limit is three times the facet limit of 2", 4, 54]);
    const indices = (n: number): string => `int[] faceVertexIndices = [${ints(n, 0)}]`;
    expect(parse(two(indices, 4, 2), 2).prims.length).toBe(2);
    expect(fault(two(indices, 6, 1), 2)).toEqual(["E_LIMIT", "line 4: the usda file has more than 6 indexes; the limit is three times the facet limit of 2", 4, 28]);
    const counts = (n: number): string => `int[] faceVertexCounts = [${ints(n, 3)}]`;
    expect(parse(two(counts, 1, 1), 2).prims.length).toBe(2);
    expect(fault(two(counts, 1, 2), 2)).toEqual(["E_LIMIT", "line 4: the usda file has more than 2 faces; the limit is the facet limit of 2", 4, 30]);
    const colours = (n: number): string => `color3f[] primvars:displayColor = [${tuples(n)}]`;
    expect(parse(two(colours, 2, 4), 2).prims.length).toBe(2);
    expect(fault(two(colours, 6, 1), 2)).toEqual(["E_LIMIT", "line 4: the usda file has more than 6 colours; the limit is three times the facet limit of 2", 4, 36]);
    // A skipped prim does not use the bound.
    expect(parse(`over Mesh "a" { ${points(50)} }\ndef Camera "c" { ${points(50)}\n def Mesh "m" { ${points(50)} } }\ndef Xform "x" { ${points(50)} }\n${mesh(points(6))}`, 2).prims.length).toBe(2);
  });
});
