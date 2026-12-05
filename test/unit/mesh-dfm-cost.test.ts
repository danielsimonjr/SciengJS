/**
 * `cad` to `md`: the cost of the wall check and the gap check grows in step with the vertices of the sections. The test
 * counts the steps that the checks count through `src/scan-work.ts`, at two sizes of one family that are 8 times apart,
 * and does not read a clock. A step that grows with the square of the size gives a ratio near 64 for the 8 times larger
 * size; a linear step gives a ratio near 8. The sections that the checks cut do not depend on the size at all.
 */
import { afterEach, describe, expect, test } from "bun:test";
import { render as renderDfm } from "../../src/mesh/backend-dfm.ts";
import { scanWork } from "../../src/scan-work.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { testSettings } from "../support/settings.ts";

/** The most sections that the checks cut: 96 sections, and the two sections near each one for each check. */
const MOST_SECTIONS = 5 * 96;

/** The ratio that a linear step may reach for 8 times the size. A step that grows with the square gives about 64. */
const LINEAR_RATIO = 16;

/**
 * The ratio for the row of fins. The neighbor tests still read the vertices of the whole opened section for each piece, so
 * the steps grow a little faster than the fins: 11.7 for 8 times the fins. The tests of all pairs of pieces give 14.3.
 */
const FIN_RATIO = 13;

/** A safety net for a loaded machine. The test counts steps and does not read a clock. */
const TIMEOUT_MS = 120000;

interface Work {
  steps: number;
  sections: number;
  md: string;
}

/** Renders the model and reads the counts of the scan work. */
async function work(model: unknown, segments: number): Promise<Work> {
  scanWork.steps = 0;
  scanWork.sections = 0;
  const request = { type: "cad", format: "md", source: JSON.stringify({ version: 1, segments, model }), options: {}, settings: testSettings() } as WorkerJob["request"];
  const md = new TextDecoder().decode((await renderDfm(request)).bytes);
  return { steps: scanWork.steps, sections: scanWork.sections, md };
}

const cube = (size: number[], offset: number[]) => ({ type: "translate", offset, child: { type: "cube", size } });
const cylinder = (radius: number, height: number, offset = [0, 0, 0]) => ({ type: "translate", offset, child: { type: "cylinder", radius, height } });

/** A tube with a 0.5 mm wall: one thin ring in each section across its axis. The ring holds twice the segments in vertices. */
const tube = { type: "difference", children: [cylinder(10, 3), cylinder(9.5, 10, [0, 0, -3])] };

/** A plate with a row of fins, each 0.3 mm thick: one thin piece for each fin in each section. */
const comb = (fins: number) => ({
  type: "union",
  children: [cube([2 * fins + 2, 4, 3], [0, 0, 0]), ...Array.from({ length: fins }, (_, i) => cube([0.3, 1, 2], [2 + 2 * i, 1, 3]))],
});

/** A sphere with a bore: no flat face, no thin wall. */
const sphereWithBore = { type: "difference", children: [{ type: "sphere", radius: 10 }, { type: "cylinder", radius: 3, height: 40, center: true }] };

afterEach(() => {
  scanWork.steps = 0;
  scanWork.sections = 0;
});

describe("cad to md: the steps of the section checks are linear in the size of the part", () => {
  test("a thin tube: the steps grow less than 16 times for 8 times the segments", async () => {
    const small = await work(tube, 16);
    const large = await work(tube, 128);
    expect(small.md).toContain("| Minimum wall | fail |");
    expect(large.md).toContain("| Minimum wall | fail |");
    expect(large.steps / small.steps).toBeLessThan(LINEAR_RATIO);
  }, TIMEOUT_MS);

  test("a row of thin fins: the steps grow less than 13 times for 8 times the fins", async () => {
    const small = await work(comb(16), 32);
    const large = await work(comb(128), 32);
    expect(small.md).toContain("| Minimum wall | fail |");
    expect(large.md).toContain("| Minimum wall | fail |");
    expect(large.steps / small.steps).toBeLessThan(FIN_RATIO);
  }, TIMEOUT_MS);

  test("a sphere with a bore: the steps grow less than 16 times for 8 times the segments", async () => {
    const small = await work(sphereWithBore, 16);
    const large = await work(sphereWithBore, 128);
    expect(large.steps / small.steps).toBeLessThan(LINEAR_RATIO);
  }, TIMEOUT_MS);

  test("the number of sections is at most 5 times 96, at each size", async () => {
    for (const [model, segments] of [[tube, 16], [tube, 128], [comb(16), 32], [comb(128), 32], [sphereWithBore, 128]] as const) {
      const { sections } = await work(model, segments);
      expect(sections).toBeGreaterThanOrEqual(96);
      expect(sections).toBeLessThanOrEqual(MOST_SECTIONS);
    }
  }, TIMEOUT_MS);
});
