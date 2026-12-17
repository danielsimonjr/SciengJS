/**
 * The corpus of the OBJ reader and of the 3MF reader (test/corpus/obj and test/corpus/3mf): each good file gives the
 * approved summary through the public render path, and each bad file rejects with the approved code and message.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { BAD_MESH_FILES, GOOD_MESH_FILES } from "../support/obj-3mf-corpus.ts";
import { meshFileSummary, renderMeshFile } from "../support/obj-3mf-summary.ts";
import { rejectionOf } from "../support/rejections.ts";

const CORPUS = fileURLToPath(new URL("../corpus/", import.meta.url));
const file = (path: string): Uint8Array => new Uint8Array(readFileSync(CORPUS + path));
const json = (path: string): Record<string, Record<string, unknown>> => JSON.parse(readFileSync(CORPUS + path, "utf8"));

for (const type of ["obj", "3mf"] as const) {
  const expected = json(`${type}/expected.json`);
  const bad = json(`${type}/bad/expected.json`);

  describe(`the ${type} corpus`, () => {
    test("the files in git are the files of the table, and each file has an approved entry", () => {
      const good = readdirSync(`${CORPUS}${type}`).filter((name) => name.endsWith(`.${type}`)).sort();
      expect(good).toEqual(Object.keys(GOOD_MESH_FILES[type]).sort());
      expect(Object.keys(expected).sort()).toEqual(good);
      for (const name of good) expect(Buffer.from(file(`${type}/${name}`)).equals(Buffer.from(GOOD_MESH_FILES[type][name]!))).toBe(true);
      const badNames = readdirSync(`${CORPUS}${type}/bad`).filter((name) => name.endsWith(`.${type}`)).sort();
      expect(badNames).toEqual(Object.keys(BAD_MESH_FILES[type]).sort());
      expect(Object.keys(bad).sort()).toEqual(badNames);
      for (const name of badNames) {
        expect(Buffer.from(file(`${type}/bad/${name}`)).equals(Buffer.from(BAD_MESH_FILES[type][name]!.bytes))).toBe(true);
        expect(bad[name]).toEqual({ code: BAD_MESH_FILES[type][name]!.code, message: BAD_MESH_FILES[type][name]!.message });
      }
    });

    for (const name of Object.keys(expected)) {
      test(`${name}: the outputs have the approved counts, bounds and warnings`, async () => {
        expect(JSON.parse(JSON.stringify(await meshFileSummary(type, file(`${type}/${name}`))))).toEqual(expected[name] as never);
      }, 60000);
    }

    for (const name of Object.keys(bad)) {
      test(`bad/${name}: the render rejects with the approved code and message`, async () => {
        const err = await rejectionOf(renderMeshFile(type, file(`${type}/bad/${name}`), "glb"));
        expect(err.code).toBe(bad[name]!.code as never);
        expect(err.message).toContain(bad[name]!.message as string);
      }, 60000);
    }
  });
}
