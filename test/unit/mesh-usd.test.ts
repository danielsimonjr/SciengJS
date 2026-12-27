/** Check USD text, the ZIP structure and the orientation of the meshes after a round trip. */
import { describe, expect, test } from "bun:test";
// @ts-expect-error: three ships fflate as plain JavaScript with no types.
import { gzipSync, unzipSync } from "three/examples/jsm/libs/fflate.module.js";
import { renderWithRegistry } from "../../src/core.ts";
import { render as renderUsda } from "../../src/mesh/backend-usda.ts";
import { render as renderUsdz } from "../../src/mesh/backend-usdz.ts";
import * as meshStage from "../../src/mesh/index.ts";
import type { CadMesh } from "../../src/mesh/read.ts";
import { escapeUsdString, floatText, uniqueIdentifier, usdaByteLength, usdIdentifier, usdzByteLength, writeUsda, writeUsdz } from "../../src/mesh/usd.ts";
import { OPTION_TABLE } from "../../src/options.ts";
import { findPair } from "../../src/pairs.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { OUTPUT_FORMATS, type InputType, type OutputFormat } from "../../src/types.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { binaryStl, boxGlb, boxTriangles } from "../support/mesh-files.ts";
import { rejection, rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";

const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

/** A flat plate of two triangles. The first triangle is red and has a name. The second triangle has no face. */
const plate = (change?: (mesh: CadMesh) => void): CadMesh => {
  const mesh: CadMesh = {
    name: "plate",
    positions: new Float32Array([0, 0, 0, 1, 0, 0, 1, 2, 0, 0, 2, 0.5]),
    normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
    indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
    faces: [{ first: 0, last: 0, color: [1, 0, 0], name: "red face" }],
  };
  change?.(mesh);
  return mesh;
};

/** One triangle with no normals and no face, with the given name. */
const triangle = (name: string, change?: (mesh: CadMesh) => void): CadMesh => {
  const mesh: CadMesh = { name, positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), normals: undefined, indices: new Uint32Array([0, 1, 2]), faces: [] };
  change?.(mesh);
  return mesh;
};

/** A set of strings that counts the calls of `has`. */
class CountingSet extends Set<string> {
  lookups = 0;

  override has(value: string): boolean {
    this.lookups++;
    return super.has(value);
  }
}

/** A seeded random number generator (mulberry32), so that each run of a random test reads the same values. */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The identifier function of release 1.3.1, the reference of the identifiers: on a clash, a search of the suffixes from 1. */
function searchFromOne(name: string, used: Set<string>): string {
  const base = usdIdentifier(name);
  let identifier = base;
  for (let n = 1; used.has(identifier); n++) identifier = `${base}_${n}`;
  used.add(identifier);
  return identifier;
}

const material = (id: string, display: string, colour: string): string => `        def Material "${id}" (
            displayName = "${display}"
        )
        {
            token outputs:surface.connect = </model/Looks/${id}/surface.outputs:surface>

            def Shader "surface"
            {
                uniform token info:id = "UsdPreviewSurface"
                color3f inputs:diffuseColor = ${colour}
                token outputs:surface
            }
        }`;

const subset = (id: string, indices: string): string => `            def GeomSubset "${id}" (
                prepend apiSchemas = ["MaterialBindingAPI"]
            )
            {
                uniform token elementType = "face"
                uniform token familyName = "materialBind"
                int[] indices = ${indices}
                rel material:binding = </model/Looks/${id}>
            }`;

const PLATE_USDA = `#usda 1.0
(
    defaultPrim = "model"
    metersPerUnit = 0.001
    upAxis = "Z"
)

def Xform "model"
{
    def Xform "plate" (
        displayName = "plate"
    )
    {
        def Mesh "mesh"
        {
            float3[] extent = [(0, 0, 0), (1, 2, 0.5)]
            int[] faceVertexCounts = [3, 3]
            int[] faceVertexIndices = [0, 1, 2, 0, 2, 3]
            normal3f[] normals = [(0, 0, 1), (0, 0, 1), (0, 0, 1), (0, 0, 1)] (
                interpolation = "vertex"
            )
            point3f[] points = [(0, 0, 0), (1, 0, 0), (1, 2, 0), (0, 2, 0.5)]
            color3f[] primvars:displayColor = [(1, 0, 0), (0.8, 0.8, 0.8)] (
                interpolation = "uniform"
            )
            uniform token subdivisionScheme = "none"
            uniform token subsetFamily:materialBind:familyType = "partition"

${subset("red_face", "[0]")}

${subset("default", "[1]")}
        }
    }

    def Scope "Looks"
    {
${material("red_face", "red face", "(1, 0, 0)")}

${material("default", "default", "(0.8, 0.8, 0.8)")}
    }
}
`;

const TRIANGLE_USDA = `#usda 1.0
(
    defaultPrim = "model"
    metersPerUnit = 0.0254
    upAxis = "Z"
)

def Xform "model"
{
    def Xform "t" (
        displayName = "t"
    )
    {
        def Mesh "mesh" (
            prepend apiSchemas = ["MaterialBindingAPI"]
        )
        {
            float3[] extent = [(0, 0, 0), (1, 1, 0)]
            int[] faceVertexCounts = [3]
            int[] faceVertexIndices = [0, 1, 2]
            rel material:binding = </model/Looks/default>
            point3f[] points = [(0, 0, 0), (1, 0, 0), (0, 1, 0)]
            color3f[] primvars:displayColor = [(0.8, 0.8, 0.8)] (
                interpolation = "constant"
            )
            uniform token subdivisionScheme = "none"
        }
    }

    def Scope "Looks"
    {
${material("default", "default", "(0.8, 0.8, 0.8)")}
    }
}
`;

describe("the usda writer", () => {
  test("a mesh with two groups gives the stage data, the mesh, the subsets and the materials", () => {
    expect(text(writeUsda([plate()]))).toBe(PLATE_USDA);
  });

  test("a mesh with one group and no normals binds its material on the mesh and has no normals", () => {
    expect(text(writeUsda([triangle("t")], { metersPerUnit: 0.0254 }))).toBe(TRIANGLE_USDA);
  });

  test("the extent is the least and the largest value of each axis", () => {
    const out = text(writeUsda([triangle("t", (m) => m.positions.set([5, -2, 7, -1, 4, 3, 2, 0, -9]))]));
    expect(out).toContain("float3[] extent = [(-1, -2, -9), (5, 4, 7)]");
  });

  test("two solids with one colour share one material, and each solid is one Xform", () => {
    const red = (name: string) => triangle(name, (m) => (m.faces = [{ first: 0, last: 0, color: [1, 0, 0] }]));
    const out = text(writeUsda([red("left"), red("right"), triangle("plain")]));
    expect(out.match(/def Xform "(\w+)"/g)).toEqual(['def Xform "model"', 'def Xform "left"', 'def Xform "right"', 'def Xform "plain"']);
    expect(out.match(/def Material "(\w+)"/g)).toEqual(['def Material "face_1_0_0"', 'def Material "default"']);
    expect(out).toContain('displayName = "face 1,0,0"');
    expect(out.match(/rel material:binding = <\/model\/Looks\/face_1_0_0>/g)?.length).toBe(2);
    expect(out.match(/color3f\[\] primvars:displayColor = \[\(1, 0, 0\)\] \(\n {16}interpolation = "constant"/g)?.length).toBe(2);
  });

  test("two groups with one colour and two names are two materials", () => {
    const out = text(
      writeUsda([
        plate((m) => {
          m.faces = [
            { first: 0, last: 0, color: [0, 0.5, 1], name: "a" },
            { first: 1, last: 1, color: [0, 0.5, 1], name: "b" },
          ];
        }),
      ]),
    );
    expect(out.match(/def (Material|GeomSubset) "(\w+)"/g)).toEqual(['def GeomSubset "a"', 'def GeomSubset "b"', 'def Material "a"', 'def Material "b"']);
    expect(out).toContain("[(0, 0.5, 1), (0, 0.5, 1)]");
  });

  test("a colour outside the range 0 to 1 is clamped", () => {
    const out = text(writeUsda([triangle("t", (m) => (m.faces = [{ first: 0, last: 0, color: [-0.5, 1.5, 0.25], name: "n" }]))]));
    expect(out).toContain("color3f inputs:diffuseColor = (0, 1, 0.25)");
    expect(out).toContain("primvars:displayColor = [(0, 1, 0.25)]");
  });

  test("a colour channel has six significant digits", () => {
    const out = text(writeUsda([triangle("t", (m) => (m.faces = [{ first: 0, last: 0, color: [0.123456789, 1 / 3, 0.5], name: "n" }]))]));
    expect(out).toContain("color3f inputs:diffuseColor = (0.123457, 0.333333, 0.5)");
  });

  test("a metersPerUnit that is not a finite number larger than 0 rejects with E_INPUT", () => {
    for (const value of [NaN, 0, -1, Infinity]) {
      const err = rejection(() => writeUsda([triangle("t")], { metersPerUnit: value }));
      expect(err).toMatchObject({ code: "E_INPUT", message: `the usda output cannot hold metersPerUnit = ${value}: the value must be a finite number larger than 0` });
    }
    expect(text(writeUsda([triangle("t")], { metersPerUnit: 1e-9 }))).toContain("    metersPerUnit = 1e-9\n");
  });

  test("a mesh with no triangle is not written, and meshes with no triangle reject with E_INPUT", () => {
    const empty = triangle("empty", (m) => (m.indices = new Uint32Array(0)));
    const out = text(writeUsda([empty, triangle("t")]));
    expect(out).not.toContain("empty");
    expect(rejection(() => writeUsda([empty]))).toMatchObject({ code: "E_INPUT", message: "the meshes hold no triangles" });
    expect(rejection(() => writeUsdz([]))).toMatchObject({ code: "E_INPUT", message: "the meshes hold no triangles" });
  });

  test("normals with another count than the points are not written", () => {
    const out = text(writeUsda([triangle("t", (m) => (m.normals = new Float32Array([0, 0, 1])))]));
    expect(out).not.toContain("normals");
  });

  test("the same meshes give the same bytes", () => {
    expect(Buffer.from(writeUsda([plate()])).equals(Buffer.from(writeUsda([plate()])))).toBe(true);
    expect(Buffer.from(writeUsdz([plate()])).equals(Buffer.from(writeUsdz([plate()])))).toBe(true);
  });
});

describe("the numbers of the usda output", () => {
  test("a number is the shortest text that gives the same single-precision number", () => {
    expect(floatText(Math.fround(0.1))).toBe("0.1");
    expect(floatText(Math.fround(1 / 3))).toBe("0.33333334");
    expect(floatText(Math.fround(16777216))).toBe("16777216");
    expect(floatText(Math.fround(1e-7))).toBe("1e-7");
    expect(floatText(Math.fround(1e21))).toBe("1e+21");
    expect(floatText(Math.fround(-2.5))).toBe("-2.5");
    expect(floatText(-0)).toBe("0");
    expect(floatText(Math.fround(1.0000001))).toBe("1.0000001");
    expect(floatText(Math.fround(123456.7))).toBe("123456.7");
  });

  test("each text reads back as the same single-precision number", () => {
    let seed = 12345;
    for (let n = 0; n < 2000; n++) {
      seed = (seed * 1103515245 + 12345) >>> 0;
      const value = Math.fround((seed / 0xffffffff - 0.5) * 10 ** ((n % 60) - 30));
      const out = floatText(value);
      expect(Math.fround(Number(out))).toBe(value);
      expect(out.length).toBeLessThanOrEqual(22);
      expect(out).toMatch(/^-?\d+(\.\d+)?(e[-+]\d+)?$/);
    }
  });

  test("a position that is not finite rejects with E_INPUT before a byte is written", () => {
    for (const value of [NaN, Infinity, -Infinity]) {
      const err = rejection(() => writeUsda([triangle("part", (m) => (m.positions[8] = value))]));
      expect(err.code).toBe("E_INPUT");
      expect(err.message).toBe(`the usda output cannot hold mesh "part" positions[8] = ${value}: each value must be a finite single-precision number`);
    }
  });

  test("a normal or a colour that is not finite rejects, and the message names the format", () => {
    const normal = rejection(() => writeUsdz([plate((m) => (m.normals![4] = NaN))]));
    expect(normal.message).toBe('the usdz output cannot hold mesh "plate" normals[4] = NaN: each value must be a finite single-precision number');
    const colour = rejection(() => writeUsda([plate((m) => (m.faces[0]!.color = [0, Infinity, 0]))]));
    expect(colour).toMatchObject({ code: "E_INPUT", message: 'the usda output cannot hold mesh "plate" colour[1] = Infinity: each value must be a finite number' });
  });

  test("a vertex index outside the mesh rejects with E_INPUT", () => {
    const err = rejection(() => writeUsda([triangle("part", (m) => (m.indices[2] = 3))]));
    expect(err).toMatchObject({ code: "E_INPUT", message: 'the usda output cannot hold mesh "part" indices[2] = 3: the mesh has 3 vertices' });
    expect(text(writeUsda([triangle("part", (m) => (m.indices[2] = 2))]))).toContain("faceVertexIndices = [0, 1, 2]");
  });

  test("a count of indexes that is not a multiple of 3 rejects with E_INPUT", () => {
    for (const count of [4, 5]) {
      const err = rejection(() => writeUsda([triangle("part", (m) => (m.indices = new Uint32Array(count)))]));
      expect(err).toMatchObject({ code: "E_INPUT", message: `the usda output cannot hold mesh "part": ${count} indices are not a list of triangles` });
    }
    expect(text(writeUsda([triangle("part", (m) => (m.indices = new Uint32Array(6)))]))).toContain("faceVertexCounts = [3, 3]");
  });
});

describe("the names of the usda output", () => {
  test("an identifier holds letters, digits and the underscore only", () => {
    expect(usdIdentifier("Bracket_7")).toBe("Bracket_7");
    expect(usdIdentifier("a b-c.d/e")).toBe("a_b_c_d_e");
    expect(usdIdentifier("caf\u00e9 \u{1F600}")).toBe("caf____");
    expect(usdIdentifier("9lives")).toBe("_9lives");
    expect(usdIdentifier("007")).toBe("_007");
    expect(usdIdentifier("")).toBe("_");
    expect(usdIdentifier("</model>")).toBe("__model_");
  });

  test("an identifier keeps the first 64 characters", () => {
    expect(usdIdentifier("a".repeat(64))).toBe("a".repeat(64));
    expect(usdIdentifier("a".repeat(65) + "b")).toBe("a".repeat(64));
    expect(usdIdentifier("7" + "a".repeat(80))).toBe("_7" + "a".repeat(62));
  });

  test("a clash gets the lowest free number as a suffix", () => {
    const used = new Set<string>(["Looks"]);
    const suffixes = new Map<string, number>();
    expect(["a b", "a_b", "a.b", "a_b_1", "Looks", "c"].map((name) => uniqueIdentifier(name, used, suffixes))).toEqual(["a_b", "a_b_1", "a_b_2", "a_b_1_1", "Looks_1", "c"]);
    expect([...used]).toEqual(["Looks", "a_b", "a_b_1", "a_b_2", "a_b_1_1", "Looks_1", "c"]);
  });

  test("the identifiers of 10,000 meshes of one name cost one lookup each (issue 294)", () => {
    const used = new CountingSet();
    const suffixes = new Map<string, number>();
    const names = Array.from({ length: 10000 }, () => uniqueIdentifier("part", used, suffixes));
    expect(names.slice(0, 3)).toEqual(["part", "part_1", "part_2"]);
    expect(names[9999]).toBe("part_9999");
    expect(used.lookups).toBeLessThanOrEqual(names.length);
  }, 60000);

  test("names that give one identifier share one next number, so each name costs one lookup", () => {
    const used = new CountingSet();
    const suffixes = new Map<string, number>();
    const spellings = ["part 1", "part-1", "part.1"];
    const names = Array.from({ length: 3000 }, (_, n) => uniqueIdentifier(spellings[n % 3]!, used, suffixes));
    expect(names.slice(0, 4)).toEqual(["part_1", "part_1_1", "part_1_2", "part_1_3"]);
    expect(used.lookups).toBeLessThanOrEqual(names.length);
  });

  test("literal names with a suffix keep the lookups linear and stay free of a clash", () => {
    const used = new CountingSet();
    const suffixes = new Map<string, number>();
    const literal = Array.from({ length: 5000 }, (_, n) => uniqueIdentifier(`part_${n + 1}`, used, suffixes));
    const plain = Array.from({ length: 5000 }, () => uniqueIdentifier("part", used, suffixes));
    expect(literal[4999]).toBe("part_5000");
    expect(plain.slice(0, 3)).toEqual(["part", "part_5001", "part_5002"]);
    expect(new Set([...literal, ...plain]).size).toBe(10000);
    expect(used.lookups).toBeLessThanOrEqual(2 * 10000);
  }, 60000);

  test("the identifiers are those of the search from 1 for random names with many clashes", () => {
    const random = seededRandom(294);
    const bases = ["a", "a_1", "a_2", "a_1_1", "a b", "a.b", "a_", "a_01", "Looks", "Looks_1", "", "_", "1", "_1", "x".repeat(64), "x".repeat(64) + "_1", "x".repeat(62) + "_1"];
    for (let round = 0; round < 200; round++) {
      const names = Array.from({ length: 1 + Math.floor(random() * 120) }, () => {
        const base = bases[Math.floor(random() * bases.length)]!;
        return random() < 0.4 ? `${base}_${1 + Math.floor(random() * 6)}` : base;
      });
      const start = random() < 0.5 ? ["Looks"] : [];
      const oldUsed = new Set<string>(start);
      const newUsed = new Set<string>(start);
      const suffixes = new Map<string, number>();
      const expected = names.map((name) => searchFromOne(name, oldUsed));
      expect(names.map((name) => uniqueIdentifier(name, newUsed, suffixes))).toEqual(expected);
      expect([...newUsed]).toEqual([...oldUsed]);
    }
  });

  test("a solid and a material with one name each keep the name: each parent has its own suffixes", () => {
    const out = text(writeUsda([plate((m) => (m.name = "red face")), triangle("red face")]));
    expect(out.match(/def (Xform|Material) "(\w+)"/g)).toEqual(['def Xform "model"', 'def Xform "red_face"', 'def Xform "red_face_1"', 'def Material "red_face"', 'def Material "default"']);
  });

  test("two solids with names that give one identifier are two prims, and each keeps its first name", () => {
    const out = text(writeUsda([triangle("part 1"), triangle("part-1"), triangle("Looks"), triangle("")]));
    expect(out.match(/def Xform "(\w+)" \(\n {8}displayName = "([^"]*)"/g)).toEqual([
      'def Xform "part_1" (\n        displayName = "part 1"',
      'def Xform "part_1_1" (\n        displayName = "part-1"',
      'def Xform "Looks_1" (\n        displayName = "Looks"',
      'def Xform "_" (\n        displayName = ""',
    ]);
    expect(out.match(/def Scope "Looks"/g)?.length).toBe(1);
  });

  test("two face names that give one identifier are two materials", () => {
    const out = text(
      writeUsda([
        plate((m) => {
          m.faces = [
            { first: 0, last: 0, color: null, name: "top face" },
            { first: 1, last: 1, color: null, name: "top-face" },
          ];
        }),
      ]),
    );
    expect(out.match(/def (Material|GeomSubset) "(\w+)"/g)).toEqual(['def GeomSubset "top_face"', 'def GeomSubset "top_face_1"', 'def Material "top_face"', 'def Material "top_face_1"']);
    expect(out).toContain("rel material:binding = </model/Looks/top_face_1>");
    expect(out).toContain("token outputs:surface.connect = </model/Looks/top_face_1/surface.outputs:surface>");
  });

  test("a USD string escapes the backslash, the quote and each control character", () => {
    expect(escapeUsdString("plain \u00e9 text")).toBe("plain \u00e9 text");
    expect(escapeUsdString('a"b\\c')).toBe('a\\"b\\\\c');
    expect(escapeUsdString("a\nb\rc\td")).toBe("a\\nb\\rc\\td");
    expect(escapeUsdString("\u0000\u0001\u001f\u007f")).toBe("\\x00\\x01\\x1f\\x7f");
    expect(escapeUsdString(" ~")).toBe(" ~");
  });

  test("a face name that needs an escape is a USD string in the material", () => {
    const out = text(writeUsda([triangle("t", (m) => (m.faces = [{ first: 0, last: 0, color: null, name: 'q"\\\n' }]))]));
    expect(out).toContain('        def Material "q___" (\n            displayName = "q\\"\\\\\\n"\n        )');
  });

  test("a name that needs an escape stays on one line of the output", () => {
    const out = text(writeUsda([triangle('a"\n)\n{ def Xform "x" {}\\')]));
    expect(out).toContain('    def Xform "a______def_Xform__x_____" (\n        displayName = "a\\"\\n)\\n{ def Xform \\"x\\" {}\\\\"\n    )');
    expect(out.split("\n").length).toBe(TRIANGLE_USDA.split("\n").length);
  });
});

describe("the size bound of the usda output", () => {
  test("the bound comes from the counts and the name lengths", () => {
    // Fixed 4096. Mesh: 1024, the name 5 * 4, 4 vertices * 150, 2 triangles * 100. Two groups * 1536, and the face name 8 * 4.
    expect(usdaByteLength([plate()])).toBe(4096 + 1024 + 20 + 600 + 200 + 2 * 1536 + 32);
    expect(usdaByteLength([])).toBe(4096);
    expect(usdzByteLength([plate()])).toBe(usdaByteLength([plate()]) + 256);
  });

  test("a face name counts one time for each group of a colour and a name", () => {
    const base = usdaByteLength([plate((m) => (m.faces = []))]);
    const faces = (list: CadMesh["faces"]) => usdaByteLength([plate((m) => (m.faces = list))]) - base;
    expect(faces([{ first: 0, last: 0, color: null, name: "abc" }])).toBe(1536 + 12);
    expect(faces([{ first: 0, last: 0, color: null, name: "abc" }, { first: 1, last: 1, color: null, name: "abc" }])).toBe(1536 + 12);
    expect(faces([{ first: 0, last: 0, color: null, name: "abc" }, { first: 1, last: 1, color: [1, 0, 0], name: "abc" }])).toBe(2 * (1536 + 12));
    expect(faces([{ first: 0, last: 0, color: [1, 0, 0] }, { first: 1, last: 1, color: [1, 0, 0] }])).toBe(1536);
    expect(faces([{ first: 0, last: 0, color: null, name: "abc" }, { first: 1, last: 1, color: null, name: "abd" }])).toBe(2 * (1536 + 12));
  });

  test("the bound is an upper bound of the written size", () => {
    // The longest texts: 22 characters for a position, and 13 characters for a colour channel.
    const worst = Math.fround(-1.23456789e20);
    expect(floatText(worst).length).toBe(22);
    const dim = 0.00000123456;
    const cases: CadMesh[][] = [
      [plate()],
      [triangle("t")],
      [triangle("\u0001".repeat(300)), triangle("\u20ac".repeat(300)), triangle("\u{1F600}".repeat(300))],
      [plate((m) => { m.positions.fill(worst); m.normals!.fill(worst); m.faces = [{ first: 0, last: 0, color: [dim, dim, dim], name: "\u0001".repeat(256) }, { first: 1, last: 1, color: [0.123456789, 0.123456789, 0.123456789], name: "_".repeat(256) }]; })],
      [triangle("t", (m) => { m.positions = new Float32Array(3 * 70000).fill(worst); m.indices = new Uint32Array(3 * 5000).fill(69999); })],
      [triangle("t", (m) => { m.positions = new Float32Array(9 * 5000).fill(worst); m.normals = new Float32Array(9 * 5000).fill(worst); m.indices = new Uint32Array(3 * 5000).fill(14999); m.faces = Array.from({ length: 2500 }, (_, n) => ({ first: 2 * n, last: 2 * n, color: [dim, dim, dim] as [number, number, number] })); })],
      Array.from({ length: 40 }, (_, n) => triangle("x".repeat(80), (m) => (m.faces = [{ first: 0, last: 0, color: [n / 40, 0, 0], name: "y".repeat(80) + n }]))),
    ];
    for (const meshes of cases) {
      expect(writeUsda(meshes).byteLength).toBeLessThanOrEqual(usdaByteLength(meshes));
      expect(writeUsdz(meshes).byteLength).toBeLessThanOrEqual(usdzByteLength(meshes));
    }
  });
});

const cadRequest = (doc: unknown, format: string, settings = testSettings(), options: Record<string, unknown> = {}): WorkerJob["request"] =>
  ({ type: "cad", format, source: JSON.stringify(doc), options, settings }) as WorkerJob["request"];
const fileRequest = (type: string, format: string, options: Record<string, unknown> = {}, settings = testSettings()): WorkerJob["request"] =>
  ({ type, format, source: new Uint8Array([1]), options, settings }) as unknown as WorkerJob["request"];
const fake = (...meshes: CadMesh[]) => ({ readCad: async () => meshes });

const COLOURED = {
  version: 1,
  model: {
    type: "union",
    name: "bracket",
    children: [
      { type: "cube", size: [4, 2, 1], color: [0.6, 0.6, 0.6], name: "base" },
      { type: "translate", offset: [5, 0, 0], child: { type: "cube", size: 1 } },
    ],
  },
};

describe("the usda backend", () => {
  test("a cube of a CAD document has 24 points with normals and 12 triangles, in millimetres with Z up", async () => {
    const out = text((await renderUsda(cadRequest({ version: 1, model: { type: "cube", size: [1, 2, 3] } }, "usda"))).bytes);
    expect(out.startsWith('#usda 1.0\n(\n    defaultPrim = "model"\n    metersPerUnit = 0.001\n    upAxis = "Z"\n)\n\ndef Xform "model"\n{\n    def Xform "model" (\n')).toBe(true);
    expect(out).toContain("float3[] extent = [(0, 0, 0), (1, 2, 3)]");
    expect(out).toContain(`int[] faceVertexCounts = [${Array(12).fill("3").join(", ")}]\n`);
    const list = (name: string): string => out.match(new RegExp(`${name} = \\[(.*)\\]`))![1]!;
    expect(list("faceVertexIndices").split(", ").length).toBe(36);
    expect(list("point3f\\[\\] points").split("), (").length).toBe(24);
    expect(list("normal3f\\[\\] normals").split("), (").length).toBe(24);
    expect(out).toContain('interpolation = "vertex"');
  });

  test("a CAD document keeps its colours and its names", async () => {
    const out = text((await renderUsda(cadRequest(COLOURED, "usda"))).bytes);
    expect(out).toContain('def Xform "bracket" (\n        displayName = "bracket"');
    expect(out.match(/def (Material|GeomSubset) "(\w+)"/g)).toEqual(['def GeomSubset "base"', 'def GeomSubset "default"', 'def Material "base"', 'def Material "default"']);
    expect(out).toContain("color3f inputs:diffuseColor = (0.6, 0.6, 0.6)");
  });

  test("a STEP or IGES render writes the unit of the option linearUnit", async () => {
    const units = { millimeter: "0.001", centimeter: "0.01", meter: "1", inch: "0.0254", foot: "0.3048" };
    for (const type of ["step", "iges"]) {
      for (const [unit, value] of Object.entries(units)) {
        const out = text((await renderUsda(fileRequest(type, "usda", { linearUnit: unit }), fake(triangle("t")))).bytes);
        expect(out).toContain(`    metersPerUnit = ${value}\n`);
      }
      expect(text((await renderUsda(fileRequest(type, "usda"), fake(triangle("t")))).bytes)).toContain("    metersPerUnit = 0.001\n");
    }
    const zipped = unzipSync((await renderUsdz(fileRequest("step", "usdz", { linearUnit: "inch" }), fake(triangle("t")))).bytes) as Record<string, Uint8Array>;
    expect(text(zipped["model.usda"]!)).toBe(TRIANGLE_USDA);
  });

  test("the low-level writer rejects an invalid up axis from JavaScript", () => {
    // @ts-expect-error A JavaScript caller can supply an unknown axis.
    const err = rejection(() => writeUsdz([plate()], { upAxis: "X" }));
    expect(err).toMatchObject({ code: "E_INPUT", message: "usdz upAxis must be Y or Z" });
  });

  test("a Y-up package turns the root once and preserves local geometry and units", async () => {
    const mesh = plate();
    const pack = async (options: Record<string, unknown>) =>
      (await renderUsdz(fileRequest("step", "usdz", options), fake(mesh))).bytes;
    const bytes = await pack({ upAxis: "Y" });
    const layer = text(unzipSync(bytes)["model.usda"]);
    expect(layer).toContain('upAxis = "Y"');
    expect(layer).toContain('float xformOp:rotateX = -90');
    expect(layer).toContain('uniform token[] xformOpOrder = ["xformOp:rotateX"]');
    const back = meshStage.readUsdz(bytes, 2).meshes[0]!;
    expect(back.positions).toEqual(mesh.positions);
    expect(back.indices).toEqual(mesh.indices);
    expect(await pack({ upAxis: "Z" })).toEqual(await pack({}));
    const inch = await pack({ upAxis: "Y", linearUnit: "inch" });
    expect(text(unzipSync(inch)["model.usda"])).toContain("metersPerUnit = 0.0254");
    expect(await rejectionOf(pack({ upAxis: "X" }))).toMatchObject({ code: "E_INPUT" });
    const invalid = renderUsda(fileRequest("step", "usda", { upAxis: "Y" }), fake(mesh));
    expect(await rejectionOf(invalid)).toMatchObject({ code: "E_INPUT" });
  });

  test("an unknown option or an unknown unit rejects with E_INPUT", async () => {
    expect(await rejectionOf(renderUsda(fileRequest("step", "usda", { linearUnit: "mile" }), fake(triangle("t"))))).toMatchObject({ code: "E_INPUT" });
    expect(await rejectionOf(renderUsda(fileRequest("step", "usda", { z: 1 }), fake(triangle("t"))))).toMatchObject({ code: "E_INPUT" });
    expect(await rejectionOf(renderUsdz(fileRequest("brep", "usdz", { linearUnit: "inch" }), fake(triangle("t"))))).toMatchObject({ code: "E_INPUT" });
    expect(await rejectionOf(renderUsda(cadRequest(COLOURED, "usda", testSettings(), { linearUnit: "inch" })))).toMatchObject({ code: "E_INPUT", message: "cad takes no option linearUnit" });
  });

  test("an output over maxMemoryMb rejects with E_LIMIT before the writer starts", async () => {
    const bound = usdaByteLength([triangle("t")]);
    const bad = triangle("t", (m) => (m.positions[0] = NaN));
    const at = (bytes: number) => testSettings({ maxMemoryMb: bytes / 1048576 });
    // A render at the limit passes. The result of a rejection is its code, so that a wrong limit fails an assertion.
    const outcome = (run: Promise<{ bytes: Uint8Array }>): Promise<string> => run.then((r) => (r.bytes.byteLength > 0 ? "bytes" : "empty"), (e: { code: string }) => e.code);
    expect(await outcome(renderUsda(fileRequest("step", "usda", {}, at(bound)), fake(triangle("t"))))).toBe("bytes");
    const usda = await rejectionOf(renderUsda(fileRequest("step", "usda", {}, at(bound - 1)), fake(triangle("t"))));
    expect(usda).toMatchObject({ code: "E_LIMIT", message: `the usda output needs ${bound} bytes; the limit is ${bound - 1} bytes` });
    expect(await outcome(renderUsdz(fileRequest("step", "usdz", {}, at(bound + 256)), fake(triangle("t"))))).toBe("bytes");
    expect(await rejectionOf(renderUsdz(fileRequest("step", "usdz"), fake(bad)))).toMatchObject({ code: "E_INPUT", message: 'the usdz output cannot hold mesh "t" positions[0] = NaN: each value must be a finite single-precision number' });
    const usdz = await rejectionOf(renderUsdz(fileRequest("step", "usdz", {}, at(bound + 255)), fake(triangle("t"))));
    expect(usdz).toMatchObject({ code: "E_LIMIT", message: `the usdz output needs ${bound + 256} bytes; the limit is ${bound + 255} bytes` });
    // The limit comes before the writer: a mesh that the writer rejects gives E_LIMIT, not E_INPUT.
    expect(await rejectionOf(renderUsda(fileRequest("step", "usda", {}, at(bound - 1)), fake(bad)))).toMatchObject({ code: "E_LIMIT" });
    expect(await rejectionOf(renderUsda(fileRequest("step", "usda"), fake(bad)))).toMatchObject({ code: "E_INPUT" });
  });

  test("a long name counts in the bound, so it gives E_LIMIT", async () => {
    const settings = testSettings({ maxMemoryMb: 0.02 });
    expect(await rejectionOf(renderUsda(fileRequest("step", "usda", {}, settings), fake(triangle("\u0001".repeat(20000)))))).toMatchObject({ code: "E_LIMIT" });
  });
});

describe("the usdz package", () => {
  const bytes = writeUsdz([plate()]);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  test("a second ZIP reader finds one entry, the usda text", () => {
    const files = unzipSync(bytes) as Record<string, Uint8Array>;
    expect(Object.keys(files)).toEqual(["model.usda"]);
    expect(text(files["model.usda"]!)).toBe(PLATE_USDA);
  });

  test("the first entry is stored, with no encryption, and its data starts at byte 64", () => {
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    expect(view.getUint16(6, true)).toBe(0);
    expect(view.getUint16(8, true)).toBe(0);
    expect([view.getUint16(10, true), view.getUint16(12, true)]).toEqual([0, 0x21]);
    expect(view.getUint16(26, true)).toBe(10);
    expect(text(bytes.subarray(30, 40))).toBe("model.usda");
    // The extra field fills bytes 40 to 63: the header ID 0x1986, the length 20, and 20 zero bytes.
    expect(view.getUint16(28, true)).toBe(24);
    expect(view.getUint16(40, true)).toBe(0x1986);
    expect(view.getUint16(42, true)).toBe(20);
    expect([...bytes.subarray(44, 64)]).toEqual(Array(20).fill(0));
    const size = new TextEncoder().encode(PLATE_USDA).byteLength;
    expect([view.getUint32(18, true), view.getUint32(22, true)]).toEqual([size, size]);
    expect(text(bytes.subarray(64, 64 + size))).toBe(PLATE_USDA);
  });

  test("the central header gives the same entry, and the CRC-32 is that of the data", () => {
    const size = new TextEncoder().encode(PLATE_USDA).byteLength;
    const central = 64 + size;
    const eocd = bytes.byteLength - 22;
    expect(view.getUint32(eocd, true)).toBe(0x06054b50);
    expect([view.getUint16(eocd + 8, true), view.getUint16(eocd + 10, true)]).toEqual([1, 1]);
    expect(view.getUint32(eocd + 16, true)).toBe(central);
    expect(view.getUint32(eocd + 12, true)).toBe(eocd - central);
    expect(eocd - central).toBe(46 + 10);
    expect(view.getUint32(central, true)).toBe(0x02014b50);
    expect([view.getUint16(central + 8, true), view.getUint16(central + 10, true)]).toEqual([0, 0]);
    expect([view.getUint32(central + 20, true), view.getUint32(central + 24, true)]).toEqual([size, size]);
    expect([view.getUint16(central + 28, true), view.getUint16(central + 30, true), view.getUint16(central + 32, true)]).toEqual([10, 0, 0]);
    expect(view.getUint32(central + 42, true)).toBe(0);
    // An independent CRC-32: the trailer of a gzip member holds the CRC-32 of the data.
    const gz = gzipSync(new TextEncoder().encode(PLATE_USDA)) as Uint8Array;
    const expected = new DataView(gz.buffer, gz.byteOffset, gz.byteLength).getUint32(gz.byteLength - 8, true);
    expect(view.getUint32(central + 16, true)).toBe(expected);
    expect(view.getUint32(14, true)).toBe(expected);
  });

  test("the options of the usda writer go into the package", () => {
    const files = unzipSync(writeUsdz([triangle("t")], { metersPerUnit: 0.0254 })) as Record<string, Uint8Array>;
    expect(text(files["model.usda"]!)).toBe(TRIANGLE_USDA);
  });
});

describe("the pairs of the USD outputs", () => {
  const TYPES = ["cad", "step", "iges", "brep", "stl", "glb"] as const;

  test("the two formats are output formats, and each of the six mesh input types has both", () => {
    expect(OUTPUT_FORMATS).toContain("usda");
    expect(OUTPUT_FORMATS).toContain("usdz");
    for (const type of TYPES) {
      for (const format of ["usda", "usdz"] as const) {
        expect(findPair(type, format)).toMatchObject({ type, format, stage: "mesh" });
        expect(DEFAULT_REGISTRY[`${type}:${format}`]?.moduleUrl).toContain(`/mesh/backend-${format}.`);
        const options = Object.keys(OPTION_TABLE[`${type}:${format}`]!);
        const expected = type === "step" || type === "iges" ? ["linearUnit"] : [];
        if (format === "usdz") expected.push("upAxis");
        expect(options).toEqual(expected);
      }
    }
    expect(DEFAULT_REGISTRY["cad:usda"]!.backend).toBe("mesh/manifold+usda");
    expect(DEFAULT_REGISTRY["step:usdz"]!.backend).toBe("mesh/occt+usdz");
    expect(DEFAULT_REGISTRY["stl:usda"]!.backend).toBe("mesh/stl+usda");
    expect(DEFAULT_REGISTRY["glb:usdz"]!.backend).toBe("mesh/gltf+usdz");
    expect(findPair("dot", "usda")).toBeUndefined();
  });

  test("the mesh subpath exports the two writers", () => {
    expect(meshStage.writeUsda).toBe(writeUsda);
    expect(meshStage.writeUsdz).toBe(writeUsdz);
  });

  const render = (type: InputType, source: string | Uint8Array, format: OutputFormat, options?: Record<string, unknown>) =>
    renderWithRegistry({ type, source, format, options }, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);

  test("the public render gives the two formats for a CAD document, an STL file and a glTF binary file", async () => {
    const sources: [InputType, string | Uint8Array][] = [
      ["cad", JSON.stringify(COLOURED)],
      ["stl", binaryStl(boxTriangles([10, 20, 30]))],
      ["glb", boxGlb()],
    ];
    for (const [type, source] of sources) {
      const usda = await render(type, source, "usda");
      expect(usda.mime).toBe("model/vnd.usda");
      expect(text(usda.bytes).startsWith("#usda 1.0\n")).toBe(true);
      const usdz = await render(type, source, "usdz");
      expect(usdz.mime).toBe("model/vnd.usdz+zip");
      const files = unzipSync(usdz.bytes) as Record<string, Uint8Array>;
      expect(Buffer.from(files["model.usda"]!).equals(Buffer.from(usda.bytes))).toBe(true);
    }
    const stl = text((await render("stl", binaryStl(boxTriangles([10, 20, 30])), "usda")).bytes);
    expect(stl).toContain("float3[] extent = [(0, 0, 0), (10, 20, 30)]");
    expect(stl).not.toContain("normals");
    expect(await rejectionOf(render("stl", binaryStl(boxTriangles([1, 1, 1])), "usda", { linearUnit: "inch" }))).toMatchObject({ code: "E_INPUT" });
  });
});
