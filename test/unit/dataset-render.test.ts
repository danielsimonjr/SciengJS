import { expect, test } from "bun:test";
import { inflateSync } from "node:zlib";
import { renderDataset } from "../../src/dataset/render.ts";
import { testSettings } from "../support/settings.ts";

const grid = { name: "grid", dimensions: ["t", "x"], shape: [2, 3], units: "K", longName: "Heat", value: (i: number) => [1, 2, 3, 4, NaN, 6][i]! };
const axis = { name: "x", dimensions: ["x"], shape: [3], units: "m", value: (i: number) => 10 + i };
const run = (format: "png" | "svg", options = {}, variables = [axis, grid]) =>
  renderDataset({ type: "fits", source: new Uint8Array(), format, options, settings: testSettings() }, variables, []);

test("the plot uses the coordinate, axis titles and selected row", async () => {
  await expect(run("svg", { slice: 1 })).resolves.toMatchObject({ warnings: ["the plot omits 1 missing point(s)"] });
  const out = await run("svg", { slice: 1 });
  const text = new TextDecoder().decode(out.bytes);
  expect(text).toContain("Heat (K)");
  expect(text).toContain("x (m)");
  expect(out.warnings).toContain("the plot omits 1 missing point(s)");
});

test("an RGB image has the first row at the top and black missing values", async () => {
  const out = await run("png");
  const png = out.bytes;
  expect([...png.subarray(16, 26)]).toEqual([0, 0, 0, 3, 0, 0, 0, 2, 8, 2]);
  const pixels = inflateSync(png.subarray(41, -16));
  expect([...pixels.subarray(0, 4)]).toEqual([0, 0, 0, 255]);
  expect([...pixels.subarray(-6)]).toEqual([0, 0, 0, 255, 0, 0]);
});

test("invalid options, slice, coordinate and dimensions reject", async () => {
  for (const options of [{ slice: -1 }, { slice: 2 }, { x: "grid" }, { x: "absent" }, { variable: "no" }, { other: true }]) {
    await expect(run("svg", options)).rejects.toMatchObject({ code: "E_INPUT" });
  }
  await expect(run("png", { x: "x" })).rejects.toMatchObject({ code: "E_INPUT" });
  await expect(run("svg", {}, [{ ...grid, shape: [100001] }])).rejects.toMatchObject({ code: "E_LIMIT" });
});

test("a constant plane distinguishes a finite value from a missing pixel", async () => {
  const plane = { ...grid, shape: [1, 2], value: (index: number) => index === 0 ? 20 : NaN };
  const out = await run("png", {}, [plane]);
  expect([...inflateSync(out.bytes.subarray(41, -16))]).toEqual([0, 0, 255, 0, 0, 0, 0]);
  await expect(run("png", { slice: 1 }, [plane])).rejects.toThrow("slice must be");
});
