/**
 * `cad` to `md`: a corpus of curved parts with a known thinnest wall, each cut in four positions. The wall check gives
 * `fail` for a wall thinner than 0.8 mm and `pass` for a thicker wall. One part gives a false result: a conical shell
 * with a wall of 1.56 mm fails in the sections that cut the shell near its side, where a plane that nearly touches the
 * surface cuts a thin sliver. The design lists this limit: a part with no flat face has no frame, and the checks
 * read the sections only. The test records the 4 false results of 52 verdicts, so that a change in the count shows. The
 * second group has two equal-area groups of side faces that are not perpendicular, and the frame of such a part does
 * not change the verdicts.
 */
import { describe, expect, test } from "bun:test";
import { render as renderDfm } from "../../src/mesh/backend-dfm.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { testSettings } from "../support/settings.ts";

/** A safety net for a loaded machine. The tests compare verdicts and read no clock. */
const TIMEOUT_MS = 120000;

const request = (model: unknown, segments = 24): WorkerJob["request"] =>
  ({ type: "cad", format: "md", source: JSON.stringify({ version: 1, segments, model }), options: {}, settings: testSettings() }) as WorkerJob["request"];

/** The verdict of the wall check and the verdict of the gap check. */
async function verdicts(model: unknown, angles: number[]): Promise<[string, string]> {
  const md = new TextDecoder().decode((await renderDfm(request({ type: "rotate", angles, child: model }))).bytes);
  const cell = (name: string): string => md.split("\n").find((line) => line.startsWith(`| ${name} |`))!.split("|")[2]!.trim();
  return [cell("Minimum wall"), cell("Minimum gap")];
}

const cylinder = (radius: number, height: number, offset = [0, 0, 0]) => ({ type: "translate", offset, child: { type: "cylinder", radius, height } });
const sphere = (radius: number) => ({ type: "sphere", radius });
const difference = (...children: unknown[]) => ({ type: "difference", children });
const revolve = (points: number[][]) => ({ type: "revolve", child: { type: "polygon", points } });
const flatSphere = (radius: number) => ({ type: "scale", factor: [1, 1, 0.5], child: sphere(radius) });

/** The corpus: the name, the model, and the wall verdict that the true thinnest wall gives. */
const CORPUS: [string, unknown, "pass" | "fail"][] = [
  ["a tube with a 0.5 mm wall", difference(cylinder(10, 6), cylinder(9.5, 10, [0, 0, -2])), "fail"],
  ["a tube with a 1.5 mm wall", difference(cylinder(10, 6), cylinder(8.5, 10, [0, 0, -2])), "pass"],
  ["a tube with a 0.4 mm wall and a 5 mm radius", difference(cylinder(5, 20), cylinder(4.6, 30, [0, 0, -5])), "fail"],
  ["a sphere shell with a 0.5 mm wall", difference(sphere(10), sphere(9.5)), "fail"],
  ["a sphere shell with a 2 mm wall", difference(sphere(10), sphere(8)), "pass"],
  ["an ellipsoid shell with a 0.25 mm wall at the poles", difference(flatSphere(10), flatSphere(9.5)), "fail"],
  ["a sphere with a bore of 3 mm radius", difference(sphere(10), cylinder(3, 40, [0, 0, -20])), "pass"],
  ["a round cup with a 0.5 mm wall", difference(cylinder(10, 10), cylinder(9.5, 10, [0, 0, 3])), "fail"],
  ["a round cup with a 2 mm wall", difference(cylinder(10, 10), cylinder(8, 10, [0, 0, 3])), "pass"],
  ["a conical shell with a horizontal wall of 0.5 mm", revolve([[9.5, 0], [10, 0], [1, 10], [0.5, 10]]), "fail"],
  ["a torus with a tube of 4 mm diameter", revolve([[10, 0], [11.3, 0.6], [12, 2], [11.3, 3.4], [10, 4], [8.7, 3.4], [8, 2], [8.7, 0.6]]), "pass"],
  ["a torus with a tube of 0.6 mm diameter", revolve([[9.7, 0.3], [9.8, 0], [10, 0], [10.2, 0], [10.3, 0.3], [10.2, 0.6], [10, 0.6], [9.8, 0.6]]), "fail"],
  ["a conical shell with a horizontal wall of 2 mm", revolve([[8, 0], [10, 0], [2, 10], [0, 10]]), "pass"],
];

/** The corpus parts whose verdict is not the verdict of the true wall: the limit that the design lists. */
const FALSE_RESULTS = new Set(["a conical shell with a horizontal wall of 2 mm"]);

const POSITIONS = [[0, 0, 0], [20, 30, 40], [0, 0, 45], [90, 0, 0]];

describe("cad to md: curved parts with a known wall", () => {
  test.each(CORPUS)("%s", async (name, model, expected) => {
    const seen = [];
    for (const angles of POSITIONS) seen.push((await verdicts(model, angles))[0]);
    const wanted = FALSE_RESULTS.has(name) ? (expected === "pass" ? "fail" : "pass") : expected;
    expect(seen).toEqual(POSITIONS.map(() => wanted));
  }, TIMEOUT_MS);

  test("the corpus holds 13 parts, 52 verdicts and 4 false results", () => {
    expect(CORPUS).toHaveLength(13);
    expect(CORPUS.length * POSITIONS.length).toBe(52);
    expect(CORPUS.filter(([name]) => FALSE_RESULTS.has(name)).length * POSITIONS.length).toBe(4);
  });
});

describe("cad to md: two groups of side faces with equal area that are not perpendicular", () => {
  // A prism on a rhombus with a side of 20 mm and angles of 60 and 120 degrees. The two pairs of side faces have equal area.
  const side = 20;
  const rhombus = [[0, 0], [side, 0], [1.5 * side, side * Math.sin(Math.PI / 3)], [0.5 * side, side * Math.sin(Math.PI / 3)]];
  const prism = { type: "extrude", height: 6, child: { type: "polygon", points: rhombus } };
  const slot = (angle: number, at: number[]) => ({ type: "translate", offset: at, child: { type: "rotate", angles: [0, 0, angle], child: { type: "cube", size: [12, 0.3, 4] } } });
  const PARTS: [string, unknown, [string, string]][] = [
    ["a plain prism", prism, ["pass", "pass"]],
    ["a prism with a slot of 0.3 mm along one pair of sides", difference(prism, slot(0, [3, 5, -1])), ["pass", "fail"]],
    ["a prism with a slot of 0.3 mm along the other pair of sides", difference(prism, slot(60, [14, 2, -1])), ["pass", "fail"]],
  ];
  const TURNS = [[0, 0, 0], [0, 0, 17], [0, 0, 60], [0, 0, 120], [20, 30, 40], [137, 251, 79]];

  test.each(PARTS)("%s gives the same verdicts in each position", async (_name, model, expected) => {
    const seen = [];
    for (const angles of TURNS) seen.push(await verdicts(model, angles));
    expect(seen).toEqual(TURNS.map(() => expected));
  }, TIMEOUT_MS);
});
