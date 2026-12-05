// The length unit of a STEP or IGES file, and the output unit of the glb. Each STEP fixture is a cube written by hand
// (test/support/cad-units.ts) with a side of 10 millimeters in the unit that the test names. Each IGES fixture is the
// corpus cube, 10 units on a side, with the unit of its global section replaced.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderWithRegistry } from "../../src/core.ts";
import { checkFileUnit, IGES_UNIT_FLAGS, IGES_UNIT_NAMES, STEP_SI_PREFIXES } from "../../src/mesh/file-unit.ts";
import { readCad, type CadMesh } from "../../src/mesh/read.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { igesCube, stepCube, type StepUnit } from "../support/cad-units.ts";
import { readGlb } from "../support/glb-reader.ts";
import { rejectionOf } from "../support/rejections.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";

const CORPUS_IGES = readFileSync(fileURLToPath(new URL("../corpus/mesh/cube-10x10mm.igs", import.meta.url)), "latin1");
const encode = (text: string): Uint8Array => new TextEncoder().encode(text);

/** The size of the box of the meshes along each axis, in the unit of the positions. */
function boxOf(positions: Float32Array[]): number[] {
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  for (const list of positions) {
    for (let k = 0; k < list.length; k += 1) {
      low[k % 3] = Math.min(low[k % 3]!, list[k]!);
      high[k % 3] = Math.max(high[k % 3]!, list[k]!);
    }
  }
  return high.map((h, i) => h - low[i]!);
}

const boxOfMeshes = (meshes: CadMesh[]): number[] => boxOf(meshes.map((m) => m.positions));

/** Expects each side to be the wanted size within one part in ten thousand. */
function expectBox(box: number[], wanted: number): void {
  expect(box).toHaveLength(3);
  for (const side of box) expect(Math.abs(side - wanted) / wanted).toBeLessThan(1e-4);
}

// The millimeters in one unit of each STEP length unit.
const STEP_UNITS: [string, StepUnit, number][] = [
  ["a kilometre (SI prefix KILO)", { prefix: "KILO" }, 1e6],
  ["a hectometre (HECTO)", { prefix: "HECTO" }, 1e5],
  ["a decametre (DECA)", { prefix: "DECA" }, 1e4],
  ["a metre (no prefix)", { prefix: null }, 1e3],
  ["a decimetre (DECI)", { prefix: "DECI" }, 1e2],
  ["a centimetre (CENTI)", { prefix: "CENTI" }, 10],
  ["a millimetre (MILLI)", { prefix: "MILLI" }, 1],
  ["a micrometre (MICRO)", { prefix: "MICRO" }, 1e-3],
  ["a nanometre (NANO)", { prefix: "NANO" }, 1e-6],
  ["an inch (CONVERSION_BASED_UNIT 'INCH')", { name: "INCH", millimetres: 25.4 }, 25.4],
  ["an inch written in lower case", { name: "inch", millimetres: 25.4 }, 25.4],
  ["a foot (CONVERSION_BASED_UNIT 'FOOT')", { name: "FOOT", millimetres: 304.8 }, 304.8],
  ["a foot written 'FEET'", { name: "FEET", millimetres: 304.8 }, 304.8],
  ["a yard (a conversion based unit is read by its factor, whatever its name)", { name: "YARD", millimetres: 914.4 }, 914.4],
  ["a furlong, a unit that no table of the engine names", { name: "FURLONG", millimetres: 201168 }, 201168],
  ["an inch whose factor is given in metres", { name: "INCH", millimetres: 25.4, base: "metre" }, 25.4],
  ["a metre written as a conversion based unit, as the corpus file does", { name: "METRE", millimetres: 1000, base: "metre" }, 1000],
  ["an exametre (SI prefix EXA)", { prefix: "EXA" }, 1e21],
];

describe("the length unit of a STEP file gives the size in millimeters", () => {
  test.each(STEP_UNITS)("a cube of 10 mm written in %s reads as 10 mm", async (_label, unit, millimetres) => {
    expectBox(boxOfMeshes(await readCad("step", encode(stepCube(10 / millimetres, unit)))), 10);
  });

  test.each(STEP_UNITS)("the check itself accepts a cube written in %s", (_label, unit, millimetres) => {
    expect(() => checkFileUnit("step", encode(stepCube(10 / millimetres, unit)))).not.toThrow();
  });

  test("the table holds each SI prefix that the check accepts", () => {
    const prefixes = STEP_UNITS.flatMap(([, unit]) => ("prefix" in unit && unit.prefix !== null ? [unit.prefix] : []));
    expect(prefixes.sort()).toEqual([...STEP_SI_PREFIXES].sort());
  });

  test("a cube of 10 centimeters is 100 mm, a cube of 10 inches is 254 mm and a cube of 10 feet is 3048 mm", async () => {
    expectBox(boxOfMeshes(await readCad("step", encode(stepCube(10, { prefix: "CENTI" })))), 100);
    expectBox(boxOfMeshes(await readCad("step", encode(stepCube(10, { name: "INCH", millimetres: 25.4 })))), 254);
    expectBox(boxOfMeshes(await readCad("step", encode(stepCube(10, { name: "FOOT", millimetres: 304.8 })))), 3048);
  });
});

describe("a STEP length unit that the reader does not convert rejects with E_UNSUPPORTED and names the unit", () => {
  const cases: [string, StepUnit, string][] = [
    ["an SI prefix PICO", { prefix: "PICO" }, "PICO"],
    ["an SI prefix MEGA", { prefix: "MEGA" }, "MEGA"],
    ["an SI prefix ATTO", { prefix: "ATTO" }, "ATTO"],
    ["a length unit that is neither an SI unit nor a conversion based unit", { entity: "( LENGTH_UNIT() NAMED_UNIT(*) )" }, "LENGTH_UNIT"],
  ];
  test.each(cases)("%s", async (_label, unit, named) => {
    const error = await rejectionOf(readCad("step", encode(stepCube(10, unit))));
    expect(error.code).toBe("E_UNSUPPORTED");
    expect(error.message).toContain(named);
    expect(error.message).toContain("step");
  });
});

// The millimeters in one unit of each IGES units flag (parameter 14), and of each unit name of the flag 3.
const IGES_BY_FLAG: [number, string, number][] = [
  [1, "an inch", 25.4],
  [2, "a millimeter", 1],
  [4, "a foot", 304.8],
  [5, "a mile", 1609344],
  [6, "a meter", 1000],
  [7, "a kilometer", 1e6],
  [8, "a mil (a thousandth of an inch)", 0.0254],
  [9, "a micron", 1e-3],
  [10, "a centimeter", 10],
  [11, "a microinch", 2.54e-5],
];
const IGES_BY_NAME: [string, number][] = [
  ["IN", 25.4], ["INCH", 25.4], ["MM", 1], ["FT", 304.8], ["MI", 1609344], ["M", 1000], ["KM", 1e6], ["MIL", 0.0254], ["UM", 1e-3], ["CM", 10], ["UIN", 2.54e-5],
];

describe("the units flag and the unit name of an IGES file give the size in millimeters", () => {
  test.each(IGES_BY_FLAG)("flag %i (%s): the cube of 10 units is 10 times the unit in millimeters", async (flag, _label, millimetres) => {
    expectBox(boxOfMeshes(await readCad("iges", encode(igesCube(CORPUS_IGES, flag)))), 10 * millimetres);
  });

  test.each(IGES_BY_NAME)("flag 3 with the unit name %s: the cube of 10 units is 10 times the unit", async (name, millimetres) => {
    expectBox(boxOfMeshes(await readCad("iges", encode(igesCube(CORPUS_IGES, 3, name)))), 10 * millimetres);
  });

  test("parameters 1 and 2 written as 1H, and 1H; give the same size as empty parameters", async () => {
    expectBox(boxOfMeshes(await readCad("iges", encode(igesCube(CORPUS_IGES, 10, undefined, true)))), 100);
    expectBox(boxOfMeshes(await readCad("iges", encode(igesCube(CORPUS_IGES, 3, "FT", true)))), 3048);
    const error = await rejectionOf(readCad("iges", encode(igesCube(CORPUS_IGES, 0, undefined, true))));
    expect(error.code).toBe("E_UNSUPPORTED");
  });

  test("a unit name with a delimiter inside its text is read as one name", async () => {
    const error = await rejectionOf(readCad("iges", encode(igesCube(CORPUS_IGES, 3, "A,B"))));
    expect(error.code).toBe("E_UNSUPPORTED");
    expect(error.message).toContain("A,B");
  });

  test("an empty parameter 14 is the flag 1 (inches)", async () => {
    expectBox(boxOfMeshes(await readCad("iges", encode(igesCube(CORPUS_IGES, "", undefined)))), 254);
  });

  test("the tables hold each flag and each name that the check accepts", () => {
    expect(IGES_BY_FLAG.map(([flag]) => flag).sort((a, b) => a - b)).toEqual([...IGES_UNIT_FLAGS]);
    expect(IGES_BY_NAME.map(([name]) => name).sort()).toEqual([...IGES_UNIT_NAMES].sort());
  });
});

describe("an IGES unit that the reader does not convert rejects with E_UNSUPPORTED and names the unit", () => {
  const cases: [string, string | number, string | undefined, string][] = [
    ["a units flag of 0", 0, undefined, "flag 0"],
    ["a units flag of 12", 12, undefined, "flag 12"],
    ["a units flag that is not a number", "x", undefined, 'flag "x"'],
    ["the flag 3 with the name YARD", 3, "YARD", "YARD"],
    ["the flag 3 with a name in lower case, which the reader reads as millimeters", 3, "cm", '"cm"'],
    ["the flag 3 with no name", 3, undefined, "no unit name"],
  ];
  test.each(cases)("%s", async (_label, flag, name, named) => {
    const error = await rejectionOf(readCad("iges", encode(igesCube(CORPUS_IGES, flag, name))));
    expect(error.code).toBe("E_UNSUPPORTED");
    expect(error.message).toContain(named);
    expect(error.message).toContain("iges");
  });
});

describe("a file with no unit that the check knows is left to the reader", () => {
  test("a STEP file with no unit context and an IGES file with no global section pass the check", () => {
    expect(() => checkFileUnit("step", encode("ISO-10303-21;\nHEADER;\nENDSEC;\nDATA;\nENDSEC;\nEND-ISO-10303-21;\n"))).not.toThrow();
    expect(() => checkFileUnit("iges", encode("not an IGES file\n"))).not.toThrow();
    expect(() => checkFileUnit("iges", encode(""))).not.toThrow();
  });

  test("an unsupported unit in a context that no GLOBAL_UNIT_ASSIGNED_CONTEXT names is not read", () => {
    const text = stepCube(1, { prefix: "MILLI" }).replace("ENDSEC;\nEND-ISO", "#999=( LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.PICO.,.METRE.) );\nENDSEC;\nEND-ISO");
    expect(() => checkFileUnit("step", encode(text))).not.toThrow();
  });
});

describe("the glb output unit", () => {
  const cube = encode(stepCube(10, { prefix: "MILLI" }));
  const render = (type: "step" | "iges", source: Uint8Array, options?: Record<string, unknown>) =>
    renderWithRegistry({ type, source, format: "glb", options }, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
  const sizeOf = async (type: "step" | "iges", source: Uint8Array, linearUnit?: string): Promise<number[]> =>
    boxOf(readGlb((await render(type, source, linearUnit === undefined ? undefined : { linearUnit })).bytes).primitives.map((p) => p.positions));

  test.each([
    ["millimeter", 10],
    ["centimeter", 1],
    ["meter", 0.01],
    ["inch", 10 / 25.4],
    ["foot", 10 / 304.8],
  ] as const)("a STEP cube of 10 mm with linearUnit %s is %d long", async (unit, wanted) => {
    expectBox(await sizeOf("step", cube, unit), wanted);
  });

  test("an IGES cube of 10 mm with linearUnit inch is 10 / 25.4 long, and without the option it is 10 mm", async () => {
    const iges = encode(CORPUS_IGES);
    expectBox(await sizeOf("iges", iges, "inch"), 10 / 25.4);
    expectBox(await sizeOf("iges", iges), 10);
  });

  test("a cube in inches comes out in millimeters by default and in inches with linearUnit inch", async () => {
    const inches = encode(stepCube(10, { name: "INCH", millimetres: 25.4 }));
    expectBox(await sizeOf("step", inches), 254);
    expectBox(await sizeOf("step", inches, "inch"), 10);
  });

  test("an unknown output unit rejects with E_INPUT and lists the units", async () => {
    const error = await rejectionOf(render("step", cube, { linearUnit: "furlong" }));
    expect(error.code).toBe("E_INPUT");
    expect(error.message).toBe("option linearUnit must be millimeter, centimeter, meter, inch or foot");
  });

  test("a unit of the file that the reader does not convert reaches the caller as E_UNSUPPORTED", async () => {
    const error = await rejectionOf(render("step", encode(stepCube(10, { prefix: "PICO" }))));
    expect(error.code).toBe("E_UNSUPPORTED");
    expect(error.message).toContain("PICO");
  });
});
