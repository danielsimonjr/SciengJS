// What the walks of the check and the build pass between a node, its first child and its later children. The documents
// are small: the tests of test/unit/cad-deep-nesting.test.ts hold the deep documents.
import { describe, expect, test } from "bun:test";
import { buildCad } from "../../src/mesh/cad-build.ts";
import { checkCadDocument } from "../../src/mesh/cad-document.ts";
import { rejection } from "../support/rejections.ts";

const LIMITS = { maxNodes: 10000, maxFacets: 2_000_000 };
const RED: [number, number, number] = [0.8, 0.2, 0.2];
const BLUE: [number, number, number] = [0.2, 0.2, 0.8];
const cube = (size: number | number[], extra: Record<string, unknown> = {}) => ({ type: "cube", size, ...extra });
const check = (model: unknown) => checkCadDocument({ version: 1, model }, LIMITS);

describe("the check passes values down to each child of a boolean node", () => {
  test("the scale factors above a union shrink its second child as they shrink its first child", () => {
    const tiny = { type: "scale", factor: 0.0001 };
    // The first child is large enough after the scale; the second child is not.
    const model = { ...tiny, child: { ...tiny, child: { type: "union", children: [cube(10000), cube(1)] } } };
    const error = rejection(() => check(model));
    expect(error.code).toBe("E_INPUT");
    expect(error.message).toContain("model.child.child.children[1] is scaled to");
  });

  test("the error of a later child names the index of that child", () => {
    const error = rejection(() => check({ type: "union", children: [cube(1), cube(1), cube(-1)] }));
    expect(error.message).toBe("model.children[2].size must be greater than 0");
  });
});

describe("the check passes values up from each child of a boolean node", () => {
  test("a chain of translations above and below a union adds each offset once", () => {
    // 4e5 + 4e5 + the diagonal of the cube is under 1e6. An offset counted twice goes over.
    const model = { type: "translate", offset: [400000, 0, 0], child: { type: "union", children: [{ type: "translate", offset: [400000, 0, 0], child: cube(1) }] } };
    expect(check(model).nodes).toBe(4);
  });

  test("two translations above a union and two below it give the sum of the four offsets", () => {
    const below = { type: "translate", offset: [300000, 0, 0], child: { type: "translate", offset: [300000, 0, 0], child: cube(1) } };
    const model = { type: "translate", offset: [300000, 0, 0], child: { type: "translate", offset: [200000, 0, 0], child: { type: "union", children: [below] } } };
    const error = rejection(() => check(model));
    expect(error.code).toBe("E_INPUT");
    expect(error.message).toMatch(/^model reaches /);
  });
});

describe("the build passes the colour and the name to each child of a node", () => {
  const built = async (model: unknown) => (await buildCad(check(model).document, LIMITS.maxFacets)).mesh.faces;
  const count = (values: unknown[], wanted: unknown): number => values.filter((v) => v === wanted).length;

  test("a named and coloured union gives its name and colour to each of its children", async () => {
    const model = {
      type: "union",
      children: [
        { type: "union", name: "A", color: RED, children: [cube(1), { type: "translate", offset: [10, 0, 0], child: cube(1) }, { type: "translate", offset: [20, 0, 0], child: cube(1) }] },
        { type: "translate", offset: [0, 10, 0], child: cube(1, { name: "C", color: BLUE }) },
      ],
    };
    const faces = await built(model);
    expect(count(faces.map((f) => f.name), "A")).toBe(3);
    expect(count(faces.map((f) => f.name), "C")).toBe(1);
    expect(count(faces.map((f) => f.name), undefined)).toBe(0);
    expect(faces.filter((f) => f.color !== null && f.color[0] === RED[0]).length).toBe(3);
    expect(faces.filter((f) => f.color !== null && f.color[2] === BLUE[2]).length).toBe(1);
  });

  test("a transform gives the name and the colour of its own node to its child", async () => {
    const model = { type: "union", children: [{ type: "translate", offset: [0, 0, 0], name: "T", color: RED, child: cube(1) }, { type: "translate", offset: [5, 0, 0], child: cube(1, { name: "U" }) }] };
    const faces = await built(model);
    expect(faces.map((f) => f.name).sort()).toEqual(["T", "U"]);
    expect(faces.map((f) => f.color?.[0] ?? null).sort()).toEqual([0.8, null]);
  });

  test("the children of a difference are built in document order: the cut keeps the name of the cutter", async () => {
    const model = { type: "union", children: [{ type: "difference", children: [cube(10, { name: "stock" }), { type: "translate", offset: [2, 2, -1], child: cube([3, 3, 12], { name: "cutter" }) }] }] };
    const names = (await built(model)).map((f) => f.name);
    expect(names).toContain("stock");
    expect(names).toContain("cutter");
  });
});
