/**
 * The round holes of a cad solid that are axis-aligned, found from its triangle mesh, and their callouts in the
 * drawing. A hole has a diameter (two decimals), a position, and a depth or a through flag.
 */
import { describe, expect, test } from "bun:test";
import { drawCadViews } from "../../src/mesh/cad-build.ts";
import { parseCadDocument } from "../../src/mesh/cad-document.ts";
import { writeCadDrawingSvg } from "../../src/mesh/drawing.ts";

const MAX_FACETS = 2000000;
const views = (model: unknown) =>
  drawCadViews(parseCadDocument(JSON.stringify({ version: 1, segments: 48, model }), { maxNodes: 1000, maxFacets: MAX_FACETS }).document, MAX_FACETS);
const svgOf = async (model: unknown): Promise<string> => writeCadDrawingSvg(await views(model), { title: "part" });
const callouts = (svg: string): string[] => {
  const group = /<g id="hole-callouts">([\s\S]*?)\n<\/g>/.exec(svg);
  return group ? [...group[1]!.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]!) : [];
};

const block = { type: "cube", size: [40, 20, 6] };
const along = (offset: number[], child: unknown) => ({ type: "translate", offset, child });
const drill = (radius: number, height: number) => ({ type: "cylinder", radius, height });
const without = (...cuts: unknown[]) => ({ type: "difference", children: [block, ...cuts] });

describe("round hole detection", () => {
  test("a through hole along Z: diameter, centre and the through flag", async () => {
    const { holes } = await views(without(along([10, 8, -1], drill(2, 8))));
    expect(holes).toHaveLength(1);
    expect(holes[0]).toMatchObject({ axis: 2, diameter: 4, through: true });
    expect(holes[0]!.centre[0]).toBeCloseTo(10, 2);
    expect(holes[0]!.centre[1]).toBeCloseTo(8, 2);
  });

  test("a blind hole from the top face has a depth and is not through", async () => {
    const { holes } = await views(without(along([20, 10, 3], drill(1.5, 5))));
    expect(holes).toHaveLength(1);
    expect(holes[0]).toMatchObject({ axis: 2, diameter: 3, through: false });
    expect(holes[0]!.depth).toBeCloseTo(3, 2);
  });

  test("a hole along Y is axis 1, and a hole along X is axis 0", async () => {
    const alongY = along([10, 21, 3], { type: "rotate", angles: [90, 0, 0], child: drill(1, 22) });
    const alongX = along([-1, 10, 3], { type: "rotate", angles: [0, 90, 0], child: drill(1.25, 42) });
    expect((await views(without(alongY))).holes).toMatchObject([{ axis: 1, diameter: 2, through: true }]);
    expect((await views(without(alongX))).holes).toMatchObject([{ axis: 0, diameter: 2.5, through: true }]);
  });

  test("a pin, a square pocket and a hole turned off the axes are not holes", async () => {
    const pin = { type: "union", children: [block, along([10, 10, 6], drill(2, 4))] };
    const pocket = without(along([10, 5, 3], { type: "cube", size: [6, 6, 6] }));
    const turned = without({ type: "rotate", angles: [20, 30, 0], child: along([20, 10, -5], drill(1.5, 16)) });
    expect((await views(pin)).holes).toEqual([]);
    expect((await views(pocket)).holes).toEqual([]);
    expect((await views(turned)).holes).toEqual([]);
  });
});

describe("hole callouts in the drawing", () => {
  test("a through hole gets one callout with the diameter and THRU", async () => {
    expect(callouts(await svgOf(without(along([10, 8, -1], drill(2, 8)))))).toEqual(["Ø4 THRU"]);
  });

  test("a blind hole gets the diameter and the depth", async () => {
    expect(callouts(await svgOf(without(along([20, 10, 3], drill(1.5, 5)))))).toEqual(["Ø3 x 3"]);
  });

  test("equal holes share one callout with their count", async () => {
    const svg = await svgOf(without(along([8, 5, -1], drill(2, 8)), along([30, 5, -1], drill(2, 8)), along([20, 14, 3], drill(1, 5))));
    expect(callouts(svg).sort()).toEqual(["2X Ø4 THRU", "Ø2 x 3"]);
  });

  test("a model with no hole has no callout group", async () => {
    expect(await svgOf(block)).not.toContain("hole-callouts");
  });

  test("the diameter has at most two decimals and no trailing zero", async () => {
    expect(callouts(await svgOf(without(along([10, 8, -1], drill(1.25, 8)))))).toEqual(["Ø2.5 THRU"]);
    expect(callouts(await svgOf(without(along([10, 8, -1], drill(1.255, 8)))))).toEqual(["Ø2.51 THRU"]);
  });

  test("a hole along Z has its callout in the top view, along Y in the front view, and along X in the right view", async () => {
    const alongZ = along([10, 8, -1], drill(2, 8));
    // The holes do not cross each other: a crossing hole splits the ring of the other hole.
    const alongY = along([30, 21, 4.5], { type: "rotate", angles: [90, 0, 0], child: drill(1, 22) });
    const alongX = along([-1, 10, 1.5], { type: "rotate", angles: [0, 90, 0], child: drill(1.25, 42) });
    const svg = await svgOf(without(alongZ, alongY, alongX));
    expect(callouts(svg).sort()).toEqual(["Ø2 THRU", "Ø2.5 THRU", "Ø4 THRU"]);
    const label = (text: string): [number, number] => {
      const found = new RegExp(`<text x="([-0-9.]+)" y="([-0-9.]+)"[^>]*>${text}</text>`).exec(svg);
      expect(found).not.toBeNull();
      return [Number(found![1]), Number(found![2])];
    };
    const [top, front, right] = [label("Ø4 THRU"), label("Ø2 THRU"), label("Ø2.5 THRU")];
    // The top view is above the front view, and the right view is to the right of the front view.
    expect(top[1]).toBeLessThan(front[1]);
    expect(right[0]).toBeGreaterThan(front[0]);
    expect(right[1]).toBeGreaterThan(top[1]);
  });

  test("the leader goes 6 mm to the right and 6 mm up on the sheet", async () => {
    const svg = await svgOf(without(along([10, 8, -1], drill(2, 8))));
    const group = /<g id="hole-callouts">([\s\S]*?)\n<\/g>/.exec(svg)![1]!;
    const path = /<path d="M ([-0-9.]+) ([-0-9.]+) L ([-0-9.]+) ([-0-9.]+)"\/>/.exec(group)!;
    const [x1, y1, x2, y2] = path.slice(1).map(Number) as [number, number, number, number];
    expect(x2 - x1).toBeCloseTo(6, 3);
    expect(y1 - y2).toBeCloseTo(6, 3);
  });
});
