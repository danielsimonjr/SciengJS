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
import { partAxes } from "../../src/mesh/part-frame.ts";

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

/** The number of sections with a found region in a check row. */
const count = (md: string, name: string): number => Number(/(\d+) of 96/.exec(md.split("\n").find((l) => l.startsWith(`| ${name} |`))!)![1]);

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
    // The fill of the 0.3 mm slot holds four convex vertices of the section, touches the wide space and is shorter than
    // 2 x minGap. By the corner rule of the design, it is the corner of a solid and does not count. The 0.4 mm rim fails
    // the wall check.
    name: "cup with a 0.4 mm rim, a 0.4 mm floor and a 0.3 mm slot in the rim",
    model: { type: "difference", children: [cylinder(5, 10), cylinder(4.6, 20, [0, 0, 0.4]), cube([8, 0.3, 20], [0, -0.15, 4])] },
    wall: "fail",
    gap: "pass",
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
      const counts: string[] = [];
      for (const pose of POSES) {
        const md = await text(request(posed(part.model, pose)));
        seen.push(`${pose.angles.join(",")} + ${pose.offset.join(",")}: wall ${verdict(md, "Minimum wall")}, gap ${verdict(md, "Minimum gap")}`);
        counts.push(`${pose.angles.join(",")} + ${pose.offset.join(",")}: ${count(md, "Minimum wall")} / ${count(md, "Minimum gap")}`);
      }
      const expected = POSES.map((pose) => `${pose.angles.join(",")} + ${pose.offset.join(",")}: wall ${part.wall}, gap ${part.gap}`);
      expect(seen).toEqual(expected);
      // The section counts match too: in the part frame, each position cuts the same sections.
      const unturned = counts[0]!.split(": ")[1];
      expect(counts).toEqual(POSES.map((pose) => `${pose.angles.join(",")} + ${pose.offset.join(",")}: ${unturned}`));
    }, 120000);
  }

  /** Curved parts with a real defect: they must fail in each turned position too. */
  const CURVED_FAILS = [
    {
      name: "round cup with a 0.5 mm rim",
      model: { type: "difference", children: [cylinder(5, 10), cylinder(4.5, 20, [0, 0, 2])] },
      check: "Minimum wall",
    },
    {
      name: "round cup with a 0.3 mm slot through the 2 mm rim",
      model: { type: "difference", children: [cylinder(5, 10), cylinder(3, 20, [0, 0, 2]), cube([8, 0.3, 20], [0, -0.15, 4])] },
      check: "Minimum gap",
    },
    {
      name: "block with a tab 0.4 mm thick, 3 mm long and 3 mm tall",
      model: { type: "union", children: [cube([20, 10, 5]), cube([3, 0.4, 3], [20, 4.8, 1])] },
      check: "Minimum wall",
    },
  ];
  for (const part of CURVED_FAILS) {
    test(`${part.name} fails the ${part.check.toLowerCase()} check in each position`, async () => {
      const seen: string[] = [];
      for (const angles of [[0, 0, 0], [10, 0, 0], [0, 0, 45], [20, 30, 40]]) {
        seen.push(`${angles.join(",")}: ${verdict(await text(request({ type: "rotate", angles, child: part.model })), part.check)}`);
      }
      expect(seen).toEqual(["0,0,0: fail", "10,0,0: fail", "0,0,45: fail", "20,30,40: fail"]);
    }, 60000);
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

  test.each([[[45, 0, 0]], [[0, 45, 0]], [[-45, 0, 0]], [[0, -45, 0]], [[45, 0, 90]], [[0, 45, 33]]])(
    "a cube turned by %j passes at an overhang of 45 degrees",
    async (angles) => {
      expect(verdict(await text(request(turned(angles!))), "Overhang")).toBe("pass");
    },
  );

  // A turn of 90 - limit degrees about X puts the side face exactly at the limit; the bottom face is steeper.
  test.each([10, 20, 30, 40, 50, 60, 70, 80])("a face at the exact limit passes at a limit of %d degrees", async (limit) => {
    const md = await text(request(turned([90 - limit, 0, 0]), { overhang: Math.max(limit, 90 - limit) }));
    expect(verdict(md, "Overhang")).toBe("pass");
  });

  test.each([0, 1])("a face 0.1 degree past the limit fails, and 0.1 degree inside the limit passes, about axis %d", async (axis) => {
    const at = (angle: number) => { const a = [0, 0, 0]; a[axis] = angle; return turned(a); };
    expect(verdict(await text(request(at(45.1))), "Overhang")).toBe("fail");
    expect(verdict(await text(request(at(44.9))), "Overhang")).toBe("fail");
    expect(verdict(await text(request(at(45.1), { overhang: 45.2 })), "Overhang")).toBe("pass");
    expect(verdict(await text(request(at(45.1), { overhang: 45.0 })), "Overhang")).toBe("fail");
  });
});

describe("the part frame", () => {
  /** One triangle with the given normal direction and area, built from two perpendicular legs. */
  const triangle = (u: number[], v: number[], scale: number): number[] => [0, 0, 0, ...u.map((c) => c * scale), ...v.map((c) => c * scale)];
  const s = Math.SQRT1_2;
  const mesh = (triangles: number[][]) => ({
    positions: Float32Array.from(triangles.flat()),
    triangles: Uint32Array.from(triangles.flatMap((_, t) => [3 * t, 3 * t + 1, 3 * t + 2])),
  });

  test("a normal line holds the area of both opposite faces, and the frame is right-handed", () => {
    // Normal +b and -b, b = (s, s, 0), each of area 2; normal a = (0, 0.6, 0.8) of area 3, not perpendicular to b;
    // normal c = (-s, s, 0), perpendicular to b, of area 1. Only the merged line of b is larger than a.
    const b = [s, s, 0];
    const m = mesh([
      triangle([0, 0, 1], [s, -s, 0], 2),
      triangle([s, -s, 0], [0, 0, 1], 2),
      triangle([1, 0, 0], [0, 0.8, -0.6], Math.sqrt(6)),
      triangle([0, 0, 1], [s, s, 0], Math.SQRT2),
    ]);
    const axes = partAxes(m);
    expect(axes.some((axis) => Math.abs(axis[0]! * b[0]! + axis[1]! * b[1]!) > 0.999)).toBe(true);
    const [x, y, z] = axes;
    const det = x[0]! * (y[1]! * z[2]! - y[2]! * z[1]!) - x[1]! * (y[0]! * z[2]! - y[2]! * z[0]!) + x[2]! * (y[0]! * z[1]! - y[1]! * z[0]!);
    expect(det).toBeCloseTo(1, 9);
  });

  test("a moved part lists the thin sections at its model positions", async () => {
    const fin = { type: "union", children: [cube([20, 10, 5]), cube([0.3, 10, 5], [18, 0, 5])] };
    const zOf = (md: string) => [...md.matchAll(/^- Z = ([\d.]+) mm/gm)].map((m) => Number(m[1]));
    const here = zOf(await text(request(fin)));
    const moved = zOf(await text(request({ type: "translate", offset: [0, 0, 100], child: fin })));
    expect(here.length).toBeGreaterThan(0);
    expect(moved.map((z) => Math.round((z - 100) * 1000))).toEqual(here.map((z) => Math.round(z * 1000)));
  });
});
