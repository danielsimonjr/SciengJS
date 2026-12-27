import { expect, test } from "bun:test";
import { modelicaToGraph, readModelicaOptions } from "../../../src/modelica/structure.ts";
import type { ModelicaModel } from "../../../src/modelica/parse.ts";
import { structures } from "./structures.ts";
import { buildCopies, copyLimits, structuresCaps, structuresNotes, structuresSize } from "./structures-size.ts";

test("each structure generator describes its growth and reads back through the native parser", async () => {
  expect(Object.keys(structuresSize).sort()).toEqual(Object.keys(structures).sort());
  for (const [type, generate] of Object.entries(structuresSize)) {
    expect(structuresNotes[type], type).toBeTruthy();
    const target = Math.min(12000, structuresCaps[type]?.bytes ?? Infinity);
    const source = await generate(target);
    expect(source.length, type).toBeLessThanOrEqual(target);
    expect(source.length, type).toBeGreaterThan(target / 2);
    expect((await generate(target / 2)).length, type).toBeLessThan(source.length);
    expect(await structures[type](source), type).toBeDefined();
  }
}, 20000);

for (const [type, copies] of Object.entries(copyLimits)) {
  test(type + " reaches its stage limit with one more complete copy", async () => {
    const check = async (bytes: Uint8Array) => {
      const model = await structures[type](bytes);
      // The Modelica limit belongs to the default view after the parse.
      if (type === "modelica") modelicaToGraph(model as ModelicaModel, readModelicaOptions({}));
    };
    const source = await structuresSize[type](1024 * 1024);
    expect(source.length).toBe(structuresCaps[type].bytes);
    await check(source);
    await expect(check(buildCopies(type, copies + 1))).rejects.toMatchObject({ code: "E_LIMIT" });
  });
}
