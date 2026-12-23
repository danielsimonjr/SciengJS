// The numeric contract of a CAD document (design section "CAD"): every numeric field of every node type, at 0, a
// negative value, a tiny value, the limits, a huge value, Infinity, NaN, a string and null. A value that breaks the
// contract rejects with E_INPUT and the JSON path, before any solid operation. A value that keeps the contract builds
// to a solid whose output holds only finite numbers, in every reader of the stage. No row gives E_INTERNAL.
import { describe, expect, test } from "bun:test";
import { RenderError } from "../../src/errors.ts";
import { drawCad, drawCadViews, drawMeshes, buildCad, measureCad, loadManifold } from "../../src/mesh/cad-build.ts";
import type { CadMesh } from "../../src/mesh/read.ts";
import { checkCadDocument, MAX_LENGTH, MIN_LENGTH, parseCadDocument } from "../../src/mesh/cad-document.ts";
import type { CadDocument } from "../../src/mesh/cad-document.ts";
import { render } from "../../src/index.ts";
import { rejection, rejectionOf } from "../support/rejections.ts";

const LIMITS = { maxNodes: 10000, maxFacets: 2000000 };
const CUBE = { type: "cube", size: 2 };
const RECT = { type: "rectangle", size: 2 };

/** One value of a field and what the contract says about it: accepted, or E_INPUT with a message that starts with the path. `path` replaces the path of the field. */
type Row = [label: string, value: unknown, verdict: "ok" | "reject", path?: string];

/** One numeric field: how to put a value into a document, the JSON path of the field and its rows. */
interface Field {
  name: string;
  path: string;
  make: (value: unknown) => unknown;
  rows: Row[];
  /** True runs the DFM measure for the accepted rows too. */
  deep?: boolean;
}

const NOT_NUMBERS: Row[] = [
  ["Infinity", Infinity, "reject"],
  ["-Infinity", -Infinity, "reject"],
  ["NaN", NaN, "reject"],
  ["a string", "5", "reject"],
  ["null", null, "reject"],
  ["a list", [1], "reject"],
];

/** A length that must be larger than 0, from MIN_LENGTH to MAX_LENGTH. `fine` is a value that the node accepts. */
const positiveLength = (fine: number): Row[] => [
  ["fine", fine, "ok"],
  ["0", 0, "reject"],
  ["-1", -1, "reject"],
  ["5e-324", 5e-324, "reject"],
  ["1e-12", 1e-12, "reject"],
  ["just below the minimum", MIN_LENGTH / 10, "reject"],
  ["the minimum", MIN_LENGTH, "ok"],
  ["just over the limit", MAX_LENGTH + 1, "reject"],
  ["1e12", 1e12, "reject"],
  ["1e308", 1e308, "reject"],
  ...NOT_NUMBERS,
];

/** A length that is 0 or from MIN_LENGTH to MAX_LENGTH. */
const nonNegativeLength = (fine: number): Row[] => [
  ["fine", fine, "ok"],
  ["0", 0, "ok"],
  ["-1", -1, "reject"],
  ["1e-12", 1e-12, "reject"],
  ["the minimum", MIN_LENGTH, "ok"],
  ["just over the limit", MAX_LENGTH + 1, "reject"],
  ["1e308", 1e308, "reject"],
  ...NOT_NUMBERS,
];

/** A coordinate: any sign, an absolute value of MAX_LENGTH or less, and no minimum. */
const coordinate = (fine: number): Row[] => [
  ["fine", fine, "ok"],
  ["0", 0, "ok"],
  ["negative", -fine, "ok"],
  ["1e-12", 1e-12, "ok"],
  ["1e-300", 1e-300, "ok"],
  ["just over the limit", MAX_LENGTH + 1, "reject"],
  ["just under minus the limit", -(MAX_LENGTH + 1), "reject"],
  ["1e12", 1e12, "reject"],
  ["1e308", 1e308, "reject"],
  ...NOT_NUMBERS,
];

/** An angle in degrees: any finite number. */
const angle: Row[] = [
  ["0", 0, "ok"],
  ["negative", -90, "ok"],
  ["720", 720, "ok"],
  ["1e-12", 1e-12, "ok"],
  ["1e9", 1e9, "ok"],
  ["1e308", 1e308, "ok"],
  ["-1e308", -1e308, "ok"],
  ...NOT_NUMBERS,
];

/** A count of segments: a whole number from 3 to 1024. */
const segments: Row[] = [
  ["fine", 16, "ok"],
  ["2", 2, "reject"],
  ["3", 3, "ok"],
  ["1025", 1025, "reject"],
  ["a fraction", 3.5, "reject"],
  ["0", 0, "reject"],
  ["-1", -1, "reject"],
  ["1e308", 1e308, "reject"],
  ...NOT_NUMBERS,
];

/** A whole number from 0 to 1024. */
const divisions: Row[] = [
  ["fine", 2, "ok"],
  ["0", 0, "ok"],
  ["1024", 1024, "ok"],
  ["1025", 1025, "reject"],
  ["-1", -1, "reject"],
  ["a fraction", 0.5, "reject"],
  ["1e308", 1e308, "reject"],
  ...NOT_NUMBERS,
];

/** A tetrahedron whose points the caller changes. */
const tetrahedron = (change: (points: unknown[][]) => void): unknown => {
  const points: unknown[][] = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]];
  change(points);
  return { type: "polyhedron", points, faces: [[0, 2, 1], [0, 1, 3], [1, 2, 3], [0, 3, 2]] };
};

const FIELDS: Field[] = [
  { name: "cube.size", path: "model.size", make: (v) => ({ type: "cube", size: v }), rows: positiveLength(5e5 / 2) },
  { name: "cube.size[1]", path: "model.size[1]", make: (v) => ({ type: "cube", size: [2, v, 2] }), rows: positiveLength(5e5) },
  { name: "cylinder.height", path: "model.height", make: (v) => ({ type: "cylinder", height: v, radius: 1 }), rows: positiveLength(5e5) },
  { name: "cylinder.radius", path: "model.radius", make: (v) => ({ type: "cylinder", height: 2, radius: v }), rows: positiveLength(5e5) },
  { name: "cylinder.radius1", path: "model.radius1", make: (v) => ({ type: "cylinder", height: 2, radius1: v, radius2: 1 }), rows: nonNegativeLength(5e5) },
  { name: "cylinder.radius2", path: "model.radius2", make: (v) => ({ type: "cylinder", height: 2, radius1: 1, radius2: v }), rows: nonNegativeLength(5e5) },
  { name: "cylinder.segments", path: "model.segments", make: (v) => ({ type: "cylinder", height: 2, radius: 1, segments: v }), rows: segments },
  { name: "sphere.radius", path: "model.radius", make: (v) => ({ type: "sphere", radius: v }), rows: [...positiveLength(5e5), ["the limit", MAX_LENGTH, "ok"]] },
  { name: "sphere.segments", path: "model.segments", make: (v) => ({ type: "sphere", radius: 1, segments: v }), rows: segments },
  { name: "polyhedron.points[3][2]", path: "model.points[3][2]", make: (v) => tetrahedron((p) => { p[3]![2] = v; }), rows: [["fine", 1, "ok"], ["just over the limit", MAX_LENGTH + 1, "reject"], ["1e308", 1e308, "reject"], ...NOT_NUMBERS] },
  { name: "polyhedron.points[0][0]", path: "model.points[0][0]", make: (v) => tetrahedron((p) => { p[0]![0] = v; }), rows: [["just over the limit", MAX_LENGTH + 1, "reject"], ["-1e12", -1e12, "reject"], ["NaN", NaN, "reject"], ["Infinity", Infinity, "reject"]] },
  { name: "rectangle.size", path: "model.child.size", make: (v) => ({ type: "extrude", height: 2, child: { type: "rectangle", size: v } }), rows: positiveLength(5e5 / 2) },
  { name: "rectangle.size[0]", path: "model.child.size[0]", make: (v) => ({ type: "extrude", height: 2, child: { type: "rectangle", size: [v, 2] } }), rows: positiveLength(5e5) },
  { name: "circle.radius", path: "model.child.radius", make: (v) => ({ type: "extrude", height: 2, child: { type: "circle", radius: v } }), rows: positiveLength(5e5) },
  { name: "circle.segments", path: "model.child.segments", make: (v) => ({ type: "extrude", height: 2, child: { type: "circle", radius: 1, segments: v } }), rows: segments },
  { name: "polygon.points[0][0]", path: "model.child.points[0][0]", make: (v) => ({ type: "extrude", height: 2, child: { type: "polygon", points: [[v, 0], [2, 0], [0, 2]] } }), rows: [["fine", -1, "ok"], ["just over the limit", MAX_LENGTH + 1, "reject"], ["1e308", 1e308, "reject"], ["NaN", NaN, "reject"], ["Infinity", Infinity, "reject"], ["a string", "1", "reject"], ["null", null, "reject"]] },
  { name: "extrude.height", path: "model.height", make: (v) => ({ type: "extrude", height: v, child: RECT }), rows: positiveLength(5e5) },
  { name: "extrude.twist", path: "model.twist", make: (v) => ({ type: "extrude", height: 2, twist: v, child: RECT }), rows: angle },
  { name: "extrude.twist with divisions", path: "model.twist", make: (v) => ({ type: "extrude", height: 2, twist: v, divisions: 8, child: RECT }), rows: angle },
  { name: "extrude.scale", path: "model.scale", make: (v) => ({ type: "extrude", height: 2, scale: v, child: RECT }), rows: [...nonNegativeLength(2), ["a scale that moves the top out of reach", 5e5, "reject", "model"]] },
  { name: "extrude.scale[1]", path: "model.scale[1]", make: (v) => ({ type: "extrude", height: 2, scale: [1, v], child: RECT }), rows: nonNegativeLength(2) },
  { name: "extrude.divisions", path: "model.divisions", make: (v) => ({ type: "extrude", height: 2, divisions: v, child: RECT }), rows: divisions },
  { name: "revolve.degrees", path: "model.degrees", make: (v) => ({ type: "revolve", degrees: v, child: { type: "polygon", points: [[1, 0], [2, 0], [2, 1], [1, 1]] } }), rows: [["fine", 90, "ok"], ["360", 360, "ok"], ["361", 361, "reject"], ["0", 0, "reject"], ["-1", -1, "reject"], ["1e308", 1e308, "reject"], ...NOT_NUMBERS] },
  { name: "revolve.segments", path: "model.segments", make: (v) => ({ type: "revolve", segments: v, child: { type: "polygon", points: [[1, 0], [2, 0], [2, 1], [1, 1]] } }), rows: segments },
  { name: "translate.offset[0]", path: "model.offset[0]", make: (v) => ({ type: "translate", offset: [v, 0, 0], child: CUBE }), rows: coordinate(5e5) },
  { name: "translate.offset[2]", path: "model.offset[2]", make: (v) => ({ type: "translate", offset: [0, 0, v], child: CUBE }), rows: coordinate(5e5) },
  { name: "rotate.angles[0]", path: "model.angles[0]", make: (v) => ({ type: "rotate", angles: [v, 0, 0], child: CUBE }), rows: angle },
  { name: "rotate.angles[1]", path: "model.angles[1]", make: (v) => ({ type: "rotate", angles: [0, v, 0], child: CUBE }), rows: angle },
  { name: "rotate.angles[2]", path: "model.angles[2]", make: (v) => ({ type: "rotate", angles: [0, 0, v], child: CUBE }), rows: angle },
  {
    name: "scale.factor",
    path: "model.factor",
    make: (v) => ({ type: "scale", factor: v, child: CUBE }),
    rows: [
      ["fine", 3, "ok"],
      ["0", 0, "reject"],
      ["-1", -1, "reject"],
      ["1e-12", 1e-12, "reject", "model.child"],
      ["the smallest factor of a cube of 2", MIN_LENGTH / 2, "ok"],
      ["1e12", 1e12, "reject", "model"],
      ["1e308", 1e308, "reject", "model"],
      ...NOT_NUMBERS,
    ],
  },
  {
    name: "scale.factor[2]",
    path: "model.factor[2]",
    make: (v) => ({ type: "scale", factor: [1, 1, v], child: CUBE }),
    rows: [["fine", 3, "ok"], ["0", 0, "reject"], ["-1", -1, "reject"], ["1e-12", 1e-12, "reject", "model.child"], ["1e12", 1e12, "reject", "model"], ...NOT_NUMBERS],
  },
  {
    name: "mirror.normal[0]",
    path: "model.normal",
    make: (v) => ({ type: "mirror", normal: [v, 0, 0], child: CUBE }),
    rows: [
      ["1", 1, "ok"],
      ["-1", -1, "ok"],
      ["0", 0, "reject"],
      ["the shortest normal", 1e-100, "ok"],
      ["the longest normal", 1e100, "ok"],
      ["1e-101", 1e-101, "reject"],
      ["1e-200", 1e-200, "reject"],
      ["5e-324", 5e-324, "reject"],
      ["1e101", 1e101, "reject"],
      ["1e200", 1e200, "reject"],
      ["1e308", 1e308, "reject"],
      ["Infinity", Infinity, "reject", "model.normal[0]"],
      ["NaN", NaN, "reject", "model.normal[0]"],
      ["a string", "1", "reject", "model.normal[0]"],
      ["null", null, "reject", "model.normal[0]"],
    ],
  },
  {
    name: "mirror.normal (the length of three parts)",
    path: "model.normal",
    make: (v) => ({ type: "mirror", normal: [v, v, v], child: CUBE }),
    rows: [["three small parts", 7e-101, "ok"], ["three tiny parts", 5e-101, "reject"], ["three large parts", 7e99, "reject"], ["three fine large parts", 5e99, "ok"]],
  },
  {
    name: "color[0]",
    path: "model.color[0]",
    make: (v) => ({ type: "cube", size: 2, color: [v, 0, 0] }),
    rows: [["0", 0, "ok"], ["1", 1, "ok"], ["0.5", 0.5, "ok"], ["-0.1", -0.1, "reject"], ["1.1", 1.1, "reject"], ["1e308", 1e308, "reject"], ...NOT_NUMBERS],
  },
];

/** The document of a field with one value. */
const documentOf = (field: Field, value: unknown): unknown => ({ version: 1, model: field.make(value) });

/** True when every number of the array is finite. */
const allFinite = (values: ArrayLike<number>): boolean => {
  for (let i = 0; i < values.length; i++) if (!Number.isFinite(values[i]!)) return false;
  return true;
};

/**
 * Runs the readers of the stage on an accepted document: the glb, stl and 3mf mesh, the dxf outline, the pdf views
 * and, when deep is true, the md measures. Each reader must return, with finite numbers only.
 */
async function readAll(document: CadDocument, deep: boolean): Promise<void> {
  const built = await buildCad(document, LIMITS.maxFacets);
  expect(allFinite(built.mesh.positions)).toBe(true);
  expect(allFinite(built.mesh.normals ?? [])).toBe(true);
  expect(Number.isFinite(built.volume)).toBe(true);
  const drawn = await drawCad(document, LIMITS.maxFacets);
  for (const contour of drawn.contours) expect(allFinite(contour.flat())).toBe(true);
  const views = await drawCadViews(document, LIMITS.maxFacets);
  expect(allFinite(views.min) && allFinite(views.max)).toBe(true);
  for (const view of [views.top, views.front, views.right]) for (const contour of view) expect(allFinite(contour.flat())).toBe(true);
  if (deep) {
    const measures = await measureCad(document, LIMITS.maxFacets, 0.8, 0.5);
    expect(allFinite(measures.positions) && Number.isFinite(measures.volume) && Number.isFinite(measures.area)).toBe(true);
  }
}

describe("the numeric contract: each numeric field of each node type", () => {
  for (const field of FIELDS) {
    test(
      field.name,
      async () => {
        for (const [label, value, verdict, path] of field.rows) {
          const where = `${field.name} = ${label}`;
          const document = documentOf(field, value);
          if (verdict === "reject") {
            const error = rejection(() => checkCadDocument(document, LIMITS));
            expect(`${where}: ${error.code}`).toBe(`${where}: E_INPUT`);
            expect(`${where}: ${error.message.startsWith((path ?? field.path) + " ")}: ${error.message}`).toBe(`${where}: true: ${error.message}`);
          } else {
            const checked = checkCadDocument(document, LIMITS);
            try {
              await readAll(checked.document, field.deep === true || label === "the limit");
            } catch (error) {
              throw new Error(`${where} was accepted but a reader failed: ${error instanceof Error ? error.message : String(error)}`);
            }
          }
        }
      },
      120000,
    );
  }
});

/** A chain of `depth` nodes made by `wrap`, around a cube of side 1. */
const chain = (depth: number, wrap: (child: unknown) => unknown): unknown => {
  let node: unknown = { type: "cube", size: 1 };
  for (let i = 0; i < depth; i++) node = wrap(node);
  return { version: 1, model: node };
};

describe("the numeric contract: values that are in range one by one and out of range together", () => {
  test("three nested scales of 1000 reach 1.7e6 and reject at the scale that crosses the limit", () => {
    const error = rejection(() => checkCadDocument(chain(3, (child) => ({ type: "scale", factor: 1000, child })), LIMITS));
    expect(error.code).toBe("E_INPUT");
    expect(error.message).toMatch(/^model\.child reaches 1\.7\d*e\+6 mm from the origin; the limit is 1000000 mm$/);
  });

  test("two nested scales of 500 stay under the limit", () => {
    expect(() => checkCadDocument(chain(2, (child) => ({ type: "scale", factor: 500, child })), LIMITS)).not.toThrow();
  });

  test("a chain of translations adds its offsets", () => {
    const error = rejection(() => checkCadDocument(chain(3, (child) => ({ type: "translate", offset: [4e5, 0, 0], child })), LIMITS));
    expect(error.message).toMatch(/^model reaches 1\.2\d*e\+6 mm from the origin; the limit is 1000000 mm$/);
    expect(() => checkCadDocument(chain(2, (child) => ({ type: "translate", offset: [4e5, 0, 0], child })), LIMITS)).not.toThrow();
  });

  test("an offset in each axis counts as its length", () => {
    const error = rejection(() => checkCadDocument(chain(1, (child) => ({ type: "translate", offset: [6e5, 6e5, 6e5], child })), LIMITS));
    expect(error.message).toMatch(/^model reaches 1\.0\d*e\+6 mm/);
  });

  test("a rotation does not change the reach, and any finite angle is accepted", () => {
    expect(() => checkCadDocument(chain(5, (child) => ({ type: "rotate", angles: [1e9, 1e300, 45], child })), LIMITS)).not.toThrow();
  });

  test("an extrude scale multiplies the reach of the profile", () => {
    const model = { type: "extrude", height: 1, scale: 1e4, child: { type: "rectangle", size: 1000 } };
    expect(rejection(() => checkCadDocument({ version: 1, model }, LIMITS)).message).toMatch(/^model reaches 1\.4\d*e\+7 mm/);
    const small = { ...model, scale: 1e2 };
    expect(() => checkCadDocument({ version: 1, model: small }, LIMITS)).not.toThrow();
  });

  test("the reach of a revolve is the reach of its profile", () => {
    const model = { type: "revolve", child: { type: "polygon", points: [[0, 0], [9e5, 0], [9e5, 9e5]] } };
    expect(rejection(() => checkCadDocument({ version: 1, model }, LIMITS)).message).toMatch(/^model reaches 1\.2\d*e\+6 mm/);
  });

  test("the reach of a cylinder includes its height", () => {
    const model = { type: "cylinder", height: 9e5, radius: 9e5 };
    expect(rejection(() => checkCadDocument({ version: 1, model }, LIMITS)).message).toMatch(/^model reaches 1\.2\d*e\+6 mm/);
  });

  test("the reach of an operation is the largest reach of its children", () => {
    const far = { type: "translate", offset: [9e5, 0, 0], child: { type: "cube", size: 1e5 } };
    const model = { type: "union", children: [CUBE, far] };
    expect(rejection(() => checkCadDocument({ version: 1, model }, LIMITS)).message).toMatch(/^model\.children\[1\] reaches /);
  });

  test("a chain of small scales rejects at the primitive that the scales shrink below the minimum", () => {
    const error = rejection(() => checkCadDocument(chain(3, (child) => ({ type: "scale", factor: 1e-3, child })), LIMITS));
    expect(error.message).toMatch(/^model\.child\.child\.child is scaled to \S+ mm; the minimum is 0\.000001 mm$/);
    expect(() => checkCadDocument(chain(1, (child) => ({ type: "scale", factor: 1e-3, child })), LIMITS)).not.toThrow();
  });

  test("a small scale of one axis counts too", () => {
    const model = { type: "scale", factor: [1, 1, 1e-9], child: { type: "cube", size: 1 } };
    expect(rejection(() => checkCadDocument({ version: 1, model }, LIMITS)).message).toMatch(/^model\.child is scaled to /);
  });

  test("a document with many scales still builds to finite output", async () => {
    const document = chain(4, (child) => ({ type: "scale", factor: 20, child })) as { model: unknown };
    const checked = checkCadDocument(document, LIMITS);
    await readAll(checked.document, false);
  });
});

describe("the numeric contract through render", () => {
  const doc = (model: unknown): string => JSON.stringify({ version: 1, model });
  const outputs = ["glb", "stl", "3mf", "usda", "usdz", "dxf", "md", "html"] as const;

  for (const format of outputs) {
    test(`a cube of 1e12 rejects with E_INPUT and its path, to ${format}`, async () => {
      const error = await rejectionOf(render({ type: "cad", source: doc({ type: "cube", size: 1e12 }), format }));
      expect(error.code).toBe("E_INPUT");
      expect(error.message).toBe(`model.size must not be more than ${MAX_LENGTH}`);
    });
  }

  test("a number that a double cannot hold in the JSON text rejects at its path", async () => {
    const source = '{"version":1,"model":{"type":"sphere","radius":1e999}}';
    const error = await rejectionOf(render({ type: "cad", source, format: "stl" }));
    expect(error.code).toBe("E_INPUT");
    expect(error.message).toBe("model.radius must be a finite number");
  });

  test("a scale that takes a cube beyond float32 rejects, so no glb holds null", async () => {
    const model = { type: "scale", factor: 1e30, child: { type: "cube", size: 1e30 } };
    for (const format of ["glb", "stl"] as const) {
      const error = await rejectionOf(render({ type: "cad", source: doc(model), format }));
      expect(error.code).toBe("E_INPUT");
    }
  });

  test("a translation of 1e300 rejects at its path", async () => {
    const model = { type: "translate", offset: [1e300, 0, 0], child: { type: "cube", size: 1 } };
    const error = await rejectionOf(render({ type: "cad", source: doc(model), format: "glb" }));
    expect(error.message).toBe(`model.offset[0] must not be more than ${MAX_LENGTH} in absolute value`);
  });

  test("a mirror normal of 1e-200 rejects at its path, not as an empty model", async () => {
    const model = { type: "mirror", normal: [1e-200, 0, 0], child: { type: "cube", size: 1 } };
    const error = await rejectionOf(render({ type: "cad", source: doc(model), format: "stl" }));
    expect(error.code).toBe("E_INPUT");
    expect(error.message).toBe("model.normal must have a length from 1e-100 to 1e+100");
  });

  test("a model of the largest size that the contract allows renders to dxf and md", async () => {
    const source = doc({ type: "translate", offset: [4e5, 0, 0], child: { type: "sphere", radius: 5e5, segments: 8 } });
    for (const format of ["dxf", "md"] as const) {
      const out = await render({ type: "cad", source, format });
      expect(out.bytes.byteLength).toBeGreaterThan(0);
    }
  }, 60000);

  test("parseCadDocument gives the same error for the text of a document", () => {
    const error = rejection(() => parseCadDocument(doc({ type: "cube", size: 1e12 }), LIMITS));
    expect(error.message).toBe(`model.size must not be more than ${MAX_LENGTH}`);
  });
});

describe("the limit itself", () => {
  test("a top or a bottom radius of exactly MAX_LENGTH passes the check of the document", () => {
    for (const [radius1, radius2] of [[MAX_LENGTH, 0], [0, MAX_LENGTH]]) {
      const model = { type: "cylinder", height: MIN_LENGTH, center: true, radius1, radius2 };
      expect(() => checkCadDocument({ version: 1, model }, LIMITS)).not.toThrow();
    }
  });
});

describe("a cone with its apex at the bottom", () => {
  const cone = (radius1: number, radius2: number, center: boolean): CadDocument =>
    checkCadDocument({ version: 1, model: { type: "cylinder", height: 3, radius1, radius2, segments: 64, center } }, LIMITS).document;

  test("has the volume and the box of the cone with its apex at the top, turned over", async () => {
    const up = await buildCad(cone(2, 0, false), LIMITS.maxFacets);
    const down = await buildCad(cone(0, 2, false), LIMITS.maxFacets);
    expect(down.volume).toBeCloseTo(up.volume, 9);
    expect(down.volume).toBeGreaterThan(0);
    const zs = (mesh: { positions: Float32Array }) => Array.from({ length: mesh.positions.length / 3 }, (_, i) => mesh.positions[i * 3 + 2]!);
    expect([Math.min(...zs(down.mesh)), Math.max(...zs(down.mesh))]).toEqual([0, 3]);
    const apex = down.mesh.positions.findIndex((_, i) => i % 3 === 2 && down.mesh.positions[i] === 0);
    expect(apex).toBeGreaterThanOrEqual(0);
  });

  test("a centred cone spans the same range about z = 0", async () => {
    const down = await buildCad(cone(0, 2, true), LIMITS.maxFacets);
    const zs = Array.from({ length: down.mesh.positions.length / 3 }, (_, i) => down.mesh.positions[i * 3 + 2]!);
    expect([Math.min(...zs), Math.max(...zs)]).toEqual([-1.5, 1.5]);
    const bottomRadius = Math.max(...Array.from({ length: down.mesh.positions.length / 3 }, (_, i) => (down.mesh.positions[i * 3 + 2]! > 1.4 ? Math.hypot(down.mesh.positions[i * 3]!, down.mesh.positions[i * 3 + 1]!) : 0)));
    expect(bottomRadius).toBeCloseTo(2, 5);
  });
});

describe("the solid operations and the contract of an imported mesh", () => {
  test("a failure of the solid engine in a reader is E_INPUT, not E_INTERNAL", async () => {
    // The engine reports a failure as a bare number or as a ManifoldError. No document gives one on demand, so the
    // test makes the projection of the engine throw each of them.
    const m = await loadManifold();
    const probe = m.Manifold.cube([1, 1, 1], false);
    const prototype = Object.getPrototypeOf(probe) as { project: () => unknown };
    probe.delete();
    const project = prototype.project;
    const box = { version: 1, model: { type: "cube", size: 1 } } as unknown as CadDocument;
    const failures: [unknown, string][] = [
      [12, "the solid engine stopped with code 12"],
      [new m.ManifoldError("InvalidConstruction"), "Manifold constructed with invalid parameters"],
    ];
    try {
      for (const [failure, reason] of failures) {
        prototype.project = () => { throw failure; };
        for (const reader of [() => drawCad(box, LIMITS.maxFacets), () => drawCadViews(box, LIMITS.maxFacets)]) {
          const error = await rejectionOf(reader());
          expect(error.code).toBe("E_INPUT");
          expect(error.message).toBe(`the solid operations failed: ${reason}`);
        }
      }
    } finally {
      prototype.project = project;
    }
  });

  test("an error of a reader that is not a WASM failure is not turned into E_INPUT", async () => {
    const document = checkCadDocument({ version: 1, model: CUBE }, LIMITS).document;
    let caught: unknown;
    try {
      await drawCad(document, LIMITS.maxFacets, Symbol("high") as unknown as number);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeDefined();
    expect(caught instanceof RenderError).toBe(false);
  });

  /** A closed tetrahedron as an imported mesh, with one coordinate changed. */
  const mesh = (name: string, coordinateValue: number): CadMesh => ({
    name,
    positions: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, coordinateValue]),
    normals: undefined,
    indices: Uint32Array.from([0, 2, 1, 0, 1, 3, 1, 2, 3, 0, 3, 2]),
    faces: [],
  });

  test("a tetrahedron within the limit draws", async () => {
    const drawn = await drawMeshes([mesh("part", 1)], LIMITS.maxFacets);
    expect(drawn.contours.length).toBeGreaterThan(0);
  });

  for (const [label, value] of [["1e12", 1e12], ["a coordinate just over the limit", MAX_LENGTH + 1000], ["Infinity", Infinity], ["NaN", NaN], ["-1e12", -1e12]] as const) {
    test(`a coordinate of ${label} rejects with E_INPUT and names the mesh, before the build`, async () => {
      const error = await rejectionOf(drawMeshes([mesh("part", 1), mesh("far", value)], LIMITS.maxFacets));
      expect(error.code).toBe("E_INPUT");
      expect(error.message).toContain('mesh "far" has the coordinate');
      expect(error.message).toContain("at position 11");
    });
  }

  test("an unnamed mesh is named by its index", async () => {
    const error = await rejectionOf(drawMeshes([mesh("", 1e12)], LIMITS.maxFacets));
    expect(error.message).toContain("mesh 0 has the coordinate");
  });

  test("the limit itself is accepted by the check", async () => {
    // A tetrahedron of the largest allowed size builds, so the check is at the limit and not below it.
    const drawn = await drawMeshes([mesh("part", MAX_LENGTH)], LIMITS.maxFacets);
    expect(drawn.contours.length).toBeGreaterThan(0);
  }, 60000);
});
