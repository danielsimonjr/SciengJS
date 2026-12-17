/**
 * The corpus of the USD readers (test/corpus/usda and test/corpus/usdz): each good file gives the approved summary
 * through the public render path, and each bad file rejects with the approved code, message, line and column.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { BAD_USDA, BAD_USDZ, GOOD_USDA, GOOD_USDZ } from "../support/usd-corpus.ts";
import { renderUsd, usdSummary } from "../support/usd-summary.ts";
import { rejectionOf } from "../support/rejections.ts";

const CORPUS = fileURLToPath(new URL("../corpus/usda/", import.meta.url));
const text = (path: string): string => readFileSync(CORPUS + path, "utf8");
const json = (path: string): Record<string, Record<string, unknown>> => JSON.parse(text(path));

describe("the usda corpus", () => {
  const expected = json("expected.json");
  const bad = json("bad/expected.json");

  test("the files in git are the files of the table, and each file has an approved entry", () => {
    const good = readdirSync(CORPUS).filter((name) => name.endsWith(".usda")).sort();
    expect(good).toEqual(Object.keys(GOOD_USDA).sort());
    expect(Object.keys(expected).sort()).toEqual(good);
    for (const name of good) expect(text(name)).toBe(GOOD_USDA[name]!);
    const badNames = readdirSync(`${CORPUS}bad`).filter((name) => name.endsWith(".usda")).sort();
    expect(badNames).toEqual(Object.keys(BAD_USDA).sort());
    expect(Object.keys(bad).sort()).toEqual(badNames);
    for (const name of badNames) {
      const file = BAD_USDA[name]!;
      expect(text(`bad/${name}`)).toBe(file.text);
      expect(bad[name]).toEqual(JSON.parse(JSON.stringify({ code: file.code, message: file.message, line: file.line, column: file.column })));
    }
  });

  test("the bad files hold one file or more for each error code, and each fault of the text has a line and a column", () => {
    expect([...new Set(Object.values(BAD_USDA).map((file) => file.code))].sort()).toEqual(["E_INPUT", "E_LIMIT", "E_UNSUPPORTED"]);
    const noPosition = Object.entries(BAD_USDA).filter(([, file]) => file.line === undefined || file.column === undefined).map(([name]) => name);
    expect(noPosition).toEqual(["no-triangles.usda"]);
  });

  for (const name of Object.keys(expected)) {
    test(`${name}: the outputs have the approved counts, bounds and warnings`, async () => {
      expect(await usdSummary("usda", text(name))).toEqual(expected[name] as never);
    }, 60000);
  }

  for (const name of Object.keys(bad)) {
    test(`bad/${name}: the render rejects with the approved code, message and position`, async () => {
      const err = await rejectionOf(renderUsd("usda", text(`bad/${name}`), "glb"));
      expect(err.code).toBe(bad[name]!.code as never);
      expect(err.message).toContain(bad[name]!.message as string);
      expect([err.line, err.column]).toEqual([bad[name]!.line as number | undefined, bad[name]!.column as number | undefined]);
    }, 60000);
  }
});

describe("the usdz corpus", () => {
  const FOLDER = fileURLToPath(new URL("../corpus/usdz/", import.meta.url));
  const file = (path: string): Uint8Array => new Uint8Array(readFileSync(FOLDER + path));
  const table = (path: string): Record<string, Record<string, unknown>> => JSON.parse(readFileSync(FOLDER + path, "utf8"));
  const expected = table("expected.json");
  const bad = table("bad/expected.json");
  const same = (a: Uint8Array, b: Uint8Array): boolean => Buffer.from(a).equals(Buffer.from(b));

  test("the files in git are the files of the table, and each file has an approved entry", () => {
    const good = readdirSync(FOLDER).filter((name) => name.endsWith(".usdz")).sort();
    expect(good).toEqual(Object.keys(GOOD_USDZ).sort());
    expect(Object.keys(expected).sort()).toEqual(good);
    for (const name of good) expect(`${name}: ${same(file(name), GOOD_USDZ[name]!)}`).toBe(`${name}: true`);
    const badNames = readdirSync(`${FOLDER}bad`).filter((name) => name.endsWith(".usdz")).sort();
    expect(badNames).toEqual(Object.keys(BAD_USDZ).sort());
    expect(Object.keys(bad).sort()).toEqual(badNames);
    for (const name of badNames) {
      const entry = BAD_USDZ[name]!;
      expect(`${name}: ${same(file(`bad/${name}`), entry.bytes)}`).toBe(`${name}: true`);
      expect(bad[name]).toEqual(JSON.parse(JSON.stringify({ code: entry.code, message: entry.message, line: entry.line, column: entry.column })));
    }
  });

  test("the bad packages hold one file or more for each error code, and no bad package is larger than 4096 bytes", () => {
    expect([...new Set(Object.values(BAD_USDZ).map((entry) => entry.code))].sort()).toEqual(["E_INPUT", "E_LIMIT", "E_UNSUPPORTED"]);
    for (const [name, entry] of Object.entries(BAD_USDZ)) expect(`${name}: ${entry.bytes.length <= 4096}`).toBe(`${name}: true`);
  });

  for (const name of Object.keys(expected)) {
    test(`${name}: the outputs have the approved counts, bounds and warnings`, async () => {
      expect(await usdSummary("usdz", file(name))).toEqual(expected[name] as never);
    }, 60000);
  }

  for (const name of Object.keys(bad)) {
    test(`bad/${name}: the render rejects with the approved code, message and position`, async () => {
      const err = await rejectionOf(renderUsd("usdz", file(`bad/${name}`), "glb"));
      expect(err.code).toBe(bad[name]!.code as never);
      expect(err.message).toContain(bad[name]!.message as string);
      expect([err.line, err.column]).toEqual([bad[name]!.line as number | undefined, bad[name]!.column as number | undefined]);
    }, 60000);
  }
});
