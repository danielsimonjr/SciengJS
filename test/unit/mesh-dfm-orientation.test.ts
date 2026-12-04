/**
 * `cad` to `md`: the verdicts of the wall check and the gap check do not depend on the position of the part. For a
 * fixed part, each rigid rotation and each translation gives the same wall verdict and the same gap verdict. The
 * matrix holds parts that pass and parts with a real thin wall, a real narrow gap and a real thin fin, so that a
 * change that passes every part fails this test. The overhang check depends on the build direction by design. For
 * the overhang check, a face exactly at the limit angle passes at each exact angle, and a face one tenth of a degree
 * past the limit fails.
 */
import { describe, expect, test } from "bun:test";
import { render as renderDfm } from "../../src/mesh/backend-dfm.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { testSettings } from "../support/settings.ts";

const request = (model: unknown, options: Record<string, unknown> = {}, segments = 32): WorkerJob["request"] =>
  ({ type: "cad", format: "md", source: JSON.stringify({ version: 1, segments, model }), options, settings: testSettings() }) as WorkerJob["request"];

const text = async (req: WorkerJob["request"]): Promise<string> => new TextDecoder().decode((await renderDfm(req)).bytes);

/** The result cell (pass or fail) of a check row. */
const verdict = (md: string, name: string): string => {
  const line = md.split("\n").find((l) => l.startsWith(`| ${name} |`));
  expect(line).toBeDefined();
  return line!.split("|")[2]!.trim();
};

const cube = (size: number | number[], offset = [0, 0, 0]) => ({ type: "translate", offset, child: { type: "cube", size } });
const cylinder = (radius: number, height: number, offset = [0, 0, 0]) => ({ type: "translate", offset, child: { type: "cylinder", radius, height } });

/** The parts of the matrix, each with its wall verdict and its gap verdict. */
const PARTS = [
  {
    name: "10 mm cube with a 3 mm hole",
    model: { type: "difference", children: [cube(10), cylinder(1.5, 12, [5, 5, -1])] },
    wall: "pass",
    gap: "pass",
  },
  {
    name: "cup with a 2 mm rim, a 2 mm floor and a 2 mm slot",
    model: { type: "difference", children: [cylinder(5, 10), cylinder(3, 20, [0, 0, 2]), cube([8, 2, 20], [0, -1, 4])] },
    wall: "pass",
    gap: "pass",
  },
  {
    name: "cylinder with a 6 mm pocket",
    model: { type: "difference", children: [cylinder(5, 10), cylinder(3, 20, [0, 0, 2])] },
    wall: "pass",
    gap: "pass",
  },
  {
    name: "L-bracket 2 mm thick",
    model: { type: "union", children: [cube([20, 10, 2]), cube([2, 10, 15])] },
    wall: "pass",
    gap: "pass",
  },
  {
    name: "box cup with 0.5 mm walls",
    model: { type: "difference", children: [cube([20, 10, 10]), cube([19, 9, 20], [0.5, 0.5, 0.5])] },
    wall: "fail",
    gap: "pass",
  },
  {
    name: "plate with a 0.3 mm slot",
    model: { type: "difference", children: [cube([20, 10, 2]), cube([0.3, 4, 4], [9.85, -1, -1])] },
    wall: "pass",
    gap: "fail",
  },
  {
    name: "block with a 0.3 mm fin",
    model: { type: "union", children: [cube([20, 10, 5]), cube([0.3, 10, 5], [18, 0, 5])] },
    wall: "fail",
    gap: "pass",
  },
];

/** The positions of the matrix: axis-aligned, turned about one axis, turned about three axes, exact 90s, and moved. */
const POSES = [
  { angles: [0, 0, 0], offset: [0, 0, 0] },
  { angles: [0, 0, 30], offset: [0, 0, 0] },
  { angles: [0, 0, 45], offset: [0, 0, 0] },
  { angles: [10, 0, 0], offset: [0, 0, 0] },
  { angles: [20, 30, 40], offset: [0, 0, 0] },
  { angles: [90, 0, 90], offset: [0, 0, 0] },
  { angles: [0, 0, 0], offset: [123.4, -56.7, 8.9] },
  { angles: [20, 30, 40], offset: [-41.3, 77.7, 260.5] },
];

const posed = (model: unknown, { angles, offset }: { angles: number[]; offset: number[] }) => ({
  type: "translate",
  offset,
  child: { type: "rotate", angles, child: model },
});

describe("cad to md: the wall and gap verdicts do not depend on the position of the part", () => {
  for (const part of PARTS) {
    test(`${part.name}: wall ${part.wall}, gap ${part.gap} in ${POSES.length} positions`, async () => {
      const seen: string[] = [];
      for (const pose of POSES) {
        const md = await text(request(posed(part.model, pose)));
        seen.push(`${pose.angles.join(",")} + ${pose.offset.join(",")}: wall ${verdict(md, "Minimum wall")}, gap ${verdict(md, "Minimum gap")}`);
      }
      const expected = POSES.map((pose) => `${pose.angles.join(",")} + ${pose.offset.join(",")}: wall ${part.wall}, gap ${part.gap}`);
      expect(seen).toEqual(expected);
    }, 120000);
  }

  test("the cup with the slot passes at 30 and 45 degrees with 96 segments", async () => {
    const model = PARTS[1]!.model;
    for (const angles of [[0, 0, 30], [0, 0, 45]]) {
      expect(verdict(await text(request({ type: "rotate", angles, child: model }, {}, 96)), "Minimum wall")).toBe("pass");
    }
  }, 60000);
});

describe("cad to md: a solid thinner than the wall limit fails the wall check", () => {
  test("a cube smaller than the minimum wall fails at each size, and a cube equal to it passes", async () => {
    for (const size of [0.001, 0.01, 0.1, 0.19, 0.3, 0.79]) {
      expect([size, verdict(await text(request({ type: "cube", size })), "Minimum wall")]).toEqual([size, "fail"]);
    }
    expect(verdict(await text(request({ type: "cube", size: 0.8 })), "Minimum wall")).toBe("pass");
  }, 60000);

  test("a 10 mm cube fails at each minimum wall larger than 10 mm", async () => {
    for (const minWall of [11, 20, 40, 100]) {
      expect([minWall, verdict(await text(request({ type: "cube", size: 10 }, { minWall })), "Minimum wall")]).toEqual([minWall, "fail"]);
    }
  }, 60000);
});

describe("cad to md: a face at the overhang angle", () => {
  const block = { type: "translate", offset: [0, 0, 30], child: { type: "cube", size: 10, center: true } };
  const turned = (angles: number[]) => ({ type: "rotate", angles, child: block });

  test("a cube turned 45 degrees about each axis passes at an overhang of 45 degrees", async () => {
    for (const angles of [[45, 0, 0], [0, 45, 0], [-45, 0, 0], [0, -45, 0], [45, 0, 90], [0, 45, 33]]) {
      expect([angles, verdict(await text(request(turned(angles))), "Overhang")]).toEqual([angles, "pass"]);
    }
  });

  test("a face at the exact limit passes at each limit angle", async () => {
    for (const limit of [10, 20, 30, 40, 50, 60, 70, 80]) {
      // A turn of 90 - limit degrees about X puts the side face exactly at the limit; the bottom face is steeper.
      const md = await text(request(turned([90 - limit, 0, 0]), { overhang: Math.max(limit, 90 - limit) }));
      expect([limit, verdict(md, "Overhang")]).toEqual([limit, "pass"]);
    }
  });

  test("a face 0.1 degree past the limit fails, and 0.1 degree inside the limit passes", async () => {
    for (const axis of [0, 1]) {
      const at = (angle: number) => { const a = [0, 0, 0]; a[axis] = angle; return turned(a); };
      expect(verdict(await text(request(at(45.1))), "Overhang")).toBe("fail");
      expect(verdict(await text(request(at(44.9))), "Overhang")).toBe("fail");
      expect(verdict(await text(request(at(45.1), { overhang: 45.2 })), "Overhang")).toBe("pass");
      expect(verdict(await text(request(at(45.1), { overhang: 45.0 })), "Overhang")).toBe("fail");
    }
  });
});
