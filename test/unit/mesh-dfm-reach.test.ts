/**
 * `cad` to `md`: the vertex test of the wall check. A thin region of a section that holds one vertex of the section is
 * the corner of a solid, not a wall. The opening by min/200 pulls the tip of a sharp corner back from its vertex by
 * min/200 divided by the sine of half the apex angle, so the test of the vertex needs a reach of at least that distance.
 * The reach is min/8. A prism with an apex of 5 degrees pulls its tip back by min/8.7, and one of 4 degrees by min/7.
 * So the sharpest corner that the test holds is about 4.6 degrees. A sharper corner counts as a thin wall (a known limit). A smaller reach loses the vertex of a sharper corner and counts the whole corner as a thin
 * wall: the count of the sections with a thin region jumps from a few to more than 30 of 96.
 *
 * Each prism is a triangle 40 mm long with its apex at the origin, 6 mm high. The thin tip is the part that is narrower
 * than the minimum wall (0.8 mm), and the sections that cut it are the sections with a thin region. The test compares
 * counts of sections and reads no clock.
 */
import { describe, expect, test } from "bun:test";
import { render as renderDfm } from "../../src/mesh/backend-dfm.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { testSettings } from "../support/settings.ts";

/** A safety net for a loaded machine. */
const TIMEOUT_MS = 120000;

/** A triangle prism with the given apex angle in degrees. */
const wedge = (apexDegrees: number) => {
  const half = 40 * Math.tan((apexDegrees / 2) * (Math.PI / 180));
  return { type: "extrude", height: 6, child: { type: "polygon", points: [[0, 0], [40, -half], [40, half]] } };
};

const request = (model: unknown): WorkerJob["request"] =>
  ({ type: "cad", format: "md", source: JSON.stringify({ version: 1, segments: 64, model }), options: {}, settings: testSettings() }) as WorkerJob["request"];

/** The verdict of the wall check and the number of sections (of 96) with a thin region. */
async function wallCheck(apexDegrees: number): Promise<[string, number]> {
  const md = new TextDecoder().decode((await renderDfm(request(wedge(apexDegrees)))).bytes);
  const row = md.split("\n").find((line) => line.startsWith("| Minimum wall |"))!.split("|").map((cell) => cell.trim());
  return [row[2]!, Number(/^(\d+) of 96 sections/.exec(row[3]!)![1])];
}

describe("the vertex test of the wall check holds the tip of a sharp corner", () => {
  // The thin tip is min / (2 tan(apex / 2)) long: 0.7 mm at 60 degrees and 9.2 mm at 5 degrees. The count grows with it.
  test.each([
    [60, 1],
    [30, 1],
    [15, 2],
    [10, 4],
    [8, 5],
    [6, 6],
    [5, 7],
  ] as const)("a wedge of %j degrees has a thin tip in %j sections", async (apex, sections) => {
    expect(await wallCheck(apex)).toEqual(["fail", sections]);
  }, TIMEOUT_MS);

  test("no wedge of 5 degrees or more has a thin region in more than 10 sections", async () => {
    for (const apex of [60, 45, 30, 20, 15, 12, 10, 8, 7, 6, 5]) {
      const [, sections] = await wallCheck(apex);
      expect([apex, sections <= 10]).toEqual([apex, true]);
    }
  }, TIMEOUT_MS);
});

// A tab joins the block at x = 8. The two corners at x = 12 are one tab width apart.
// A reach of min/8, min/6 and min/4 gave the same counts for these five widths.
test.each([[0.15, 43], [0.3, 43], [0.5, 43], [0.7, 43], [0.9, 0]] as const)(
  "two close corners on a %j mm tab give %j thin sections", async (width, count) => {
    const lo = 4 - width / 2;
    const hi = 4 + width / 2;
    const points = [[0, 0], [8, 0], [8, lo], [12, lo], [12, hi], [8, hi], [8, 8], [0, 8]];
    const model = { type: "extrude", height: 6, child: { type: "polygon", points } };
    const md = new TextDecoder().decode((await renderDfm(request(model))).bytes);
    expect(md).toContain(`| Minimum wall | ${count ? "fail" : "pass"} | ${count} of 96 sections`);
  }, TIMEOUT_MS,
);
