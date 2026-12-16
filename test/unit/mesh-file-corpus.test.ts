/**
 * The corpus of the mesh file readers (test/corpus/stl and test/corpus/glb): each good file gives the approved summary
 * through the public render path, and each bad file rejects with the approved code and message.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderWithRegistry } from "../../src/core.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { BAD_FILES, GOOD_FILES, stlSummary } from "../support/mesh-file-corpus.ts";
import { dxfPolylines, glbSummary } from "../support/mesh-summary.ts";
import { rejectionOf } from "../support/rejections.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";

const CORPUS = fileURLToPath(new URL("../corpus/", import.meta.url));
const file = (path: string): Uint8Array => new Uint8Array(readFileSync(CORPUS + path));
const json = (path: string): Record<string, Record<string, unknown>> => JSON.parse(readFileSync(CORPUS + path, "utf8"));

for (const type of ["stl", "glb"] as const) {
  const expected = json(`${type}/expected.json`);
  const bad = json(`${type}/bad/expected.json`);
  const render = async (source: Uint8Array, format: "glb" | "stl" | "dxf") =>
    (await renderWithRegistry({ type, source, format }, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS)).bytes;

  describe(`the ${type} corpus`, () => {
    test("the files in git are the files of the table, and each file has an approved entry", () => {
      const good = readdirSync(`${CORPUS}${type}`).filter((name) => name.endsWith(`.${type}`)).sort();
      expect(good).toEqual(Object.keys(GOOD_FILES[type]).sort());
      expect(Object.keys(expected).sort()).toEqual(good);
      for (const name of good) expect(Buffer.from(file(`${type}/${name}`)).equals(Buffer.from(GOOD_FILES[type][name]!))).toBe(true);
      const badNames = readdirSync(`${CORPUS}${type}/bad`).filter((name) => name.endsWith(`.${type}`)).sort();
      expect(badNames).toEqual(Object.keys(BAD_FILES[type]).sort());
      expect(Object.keys(bad).sort()).toEqual(badNames);
      for (const name of badNames) {
        expect(Buffer.from(file(`${type}/bad/${name}`)).equals(Buffer.from(BAD_FILES[type][name]!.bytes))).toBe(true);
        expect(bad[name]).toEqual({ code: BAD_FILES[type][name]!.code, message: BAD_FILES[type][name]!.message });
      }
    });

    for (const name of Object.keys(expected)) {
      test(`${name}: the outputs have the approved counts and bounds`, async () => {
        const source = file(`${type}/${name}`);
        const summary = type === "stl" ? { glb: glbSummary(await render(source, "glb")) } : { stl: stlSummary(await render(source, "stl")) };
        expect({ ...summary, dxfPolylines: dxfPolylines(await render(source, "dxf")) }).toEqual(expected[name] as never);
      }, 60000);
    }

    for (const name of Object.keys(bad)) {
      test(`bad/${name}: the render rejects with the approved code and message`, async () => {
        const err = await rejectionOf(render(file(`${type}/bad/${name}`), type === "stl" ? "glb" : "stl"));
        expect(err.code).toBe(bad[name]!.code as never);
        expect(err.message).toContain(bad[name]!.message as string);
      }, 60000);
    }
  });
}
