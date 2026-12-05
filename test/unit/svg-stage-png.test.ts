import { afterAll, describe, expect, test } from "bun:test";
import { RenderError } from "../../src/errors.ts";
import { readCappedScale, renderSvgStageToPng } from "../../src/graph/backend-png.ts";
import { render as renderSysmlPng } from "../../src/sysml/backend-png.ts";
import { render as renderTikzPng } from "../../src/tex/backend-png.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { makeAssetsFolder, makeScratch, realFiles, removeScratch } from "../support/assets-fixture.ts";
import { decodePng } from "../support/png-decode.ts";
import { rejection, rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";

const scratch = makeScratch("scieng-svg-stage-png-");
afterAll(() => removeScratch(scratch));
const ASSETS = makeAssetsFolder(scratch, "assets", realFiles());

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"><rect width="20" height="10" fill="#000"/></svg>';
const BOLD_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><text x="1" y="12" font-weight="bold">A</text></svg>';
const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const requestOf = (options: Record<string, unknown>, type: WorkerJob["request"]["type"] = "sysml", source = "x"): WorkerJob["request"] =>
  ({ type, format: "png", source, options, settings: testSettings({ assetsUrl: ASSETS }) }) as WorkerJob["request"];

/** The value of a call, or the error that it threw: a wrong throw then fails an assertion and not the test run. */
const settle = <T>(fn: () => T): T | unknown => {
  try {
    return fn();
  } catch (err) {
    return err;
  }
};

/** A draw step that records what it gets and gives the given SVG and warnings. */
function drawing(svg = SVG, warnings: string[] = []): { calls: Record<string, unknown>[]; draw: (options: Record<string, unknown>) => Promise<{ svg: string; warnings: string[] }> } {
  const calls: Record<string, unknown>[] = [];
  return {
    calls,
    draw: async (options) => {
      calls.push(options);
      return { svg, warnings };
    },
  };
}

describe("renderSvgStageToPng: one SVG stage, then the raster stage", () => {
  test("gives a PNG of the drawn SVG, 20 by 10 pixels at the default scale", async () => {
    const step = drawing();
    const out = await renderSvgStageToPng(requestOf({}), step.draw);
    expect(Array.from(out.bytes.subarray(0, 8))).toEqual(SIGNATURE);
    const png = decodePng(out.bytes);
    expect([png.width, png.height]).toEqual([20, 10]);
  });

  test("the option scale multiplies the pixel size", async () => {
    const png = decodePng((await renderSvgStageToPng(requestOf({ scale: 3 }), drawing().draw)).bytes);
    expect([png.width, png.height]).toEqual([60, 30]);
  });

  test("the draw step gets every option except scale", async () => {
    const step = drawing();
    await renderSvgStageToPng(requestOf({ lenient: true, view: "bdd", scale: 2 }), step.draw);
    expect(step.calls).toEqual([{ lenient: true, view: "bdd" }]);
  });

  test("the draw step gets the options when no scale is set", async () => {
    const step = drawing();
    await renderSvgStageToPng(requestOf({ lenient: true }), step.draw);
    expect(step.calls).toEqual([{ lenient: true }]);
  });

  test("the warnings of the draw step come first, then the warnings of the raster stage", async () => {
    const out = await renderSvgStageToPng(requestOf({}), drawing(BOLD_SVG, ["from the draw step"]).draw);
    const warnings = out.warnings ?? [];
    expect(warnings[0]).toBe("from the draw step");
    expect(warnings).toHaveLength(2);
    expect(warnings[1]).toContain("bold");
  });

  test("a clean draw and a clean raster give no warning", async () => {
    expect((await renderSvgStageToPng(requestOf({}), drawing().draw)).warnings).toEqual([]);
  });

  test("a scale over 8 rejects with E_INPUT before the draw step runs", async () => {
    const step = drawing();
    const err = await rejectionOf(renderSvgStageToPng(requestOf({ scale: 9 }), step.draw));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toBe("option scale must not be more than 8");
    expect(step.calls).toEqual([]);
  });

  test("a scale of exactly 8 is accepted", async () => {
    const out = await renderSvgStageToPng(requestOf({ scale: 8 }), drawing().draw).catch((err: unknown) => err);
    expect(out).not.toBeInstanceOf(Error);
    expect(decodePng((out as { bytes: Uint8Array }).bytes).width).toBe(160);
  });

  test.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY, "2"])("a scale of %p rejects with E_INPUT before the draw step runs", async (scale) => {
    const step = drawing();
    const err = await rejectionOf(renderSvgStageToPng(requestOf({ scale }), step.draw));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toBe("option scale must be a finite number greater than 0");
    expect(step.calls).toEqual([]);
  });

  test("an error of the draw step passes through unchanged, and no raster stage runs", async () => {
    const failure = new RenderError("E_INPUT", "the draw step failed");
    const err = await rejectionOf(
      renderSvgStageToPng(requestOf({}), async () => {
        throw failure;
      }),
    );
    expect(err).toBe(failure);
  });
});

describe("readCappedScale: the scale of a PNG that a backend takes up to 8", () => {
  test("an absent scale gives 1, and a scale from 0.5 up to 8 passes through", () => {
    expect(settle(() => readCappedScale({}))).toBe(1);
    expect(settle(() => readCappedScale({ scale: 0.5 }))).toBe(0.5);
    expect(settle(() => readCappedScale({ scale: 8 }))).toBe(8);
  });

  test("a scale over 8 rejects with the limit in the message", () => {
    const err = rejection(() => readCappedScale({ scale: 8.0001 }));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toBe("option scale must not be more than 8");
  });

  test("a scale that is not a finite number above 0 rejects with the reading message", () => {
    for (const scale of [0, -2, Number.NaN, "3", null]) {
      expect(rejection(() => readCappedScale({ scale })).message).toBe("option scale must be a finite number greater than 0");
    }
  });
});

describe("the two backends that call it keep their behavior", () => {
  const SYSML = "part def Car { part wheel : Wheel [4]; } part def Wheel;";

  test("sysml to png draws the model and the option scale multiplies the pixel size", async () => {
    const first = await renderSysmlPng(requestOf({}, "sysml", SYSML)).catch((err: unknown) => err);
    const second = await renderSysmlPng(requestOf({ scale: 2 }, "sysml", SYSML)).catch((err: unknown) => err);
    expect(first).not.toBeInstanceOf(Error);
    expect(second).not.toBeInstanceOf(Error);
    const one = decodePng((first as { bytes: Uint8Array }).bytes);
    const two = decodePng((second as { bytes: Uint8Array }).bytes);
    expect(two.width).toBe(one.width * 2);
    expect(two.height).toBe(one.height * 2);
  });

  test("sysml to png and tikz to png reject a scale over 8 with E_INPUT, before the stage runs", async () => {
    for (const render of [renderSysmlPng, renderTikzPng]) {
      const err = await rejectionOf(render(requestOf({ scale: 9 }, "sysml", "not a model at all {")));
      expect(err.code).toBe("E_INPUT");
      expect(err.message).toBe("option scale must not be more than 8");
    }
  });

  test("sysml to png and tikz to png reject a scale that is not a number above 0", async () => {
    for (const render of [renderSysmlPng, renderTikzPng]) {
      const err = await rejectionOf(render(requestOf({ scale: 0 }, "sysml", "not a model at all {")));
      expect(err.message).toBe("option scale must be a finite number greater than 0");
    }
  });
});
