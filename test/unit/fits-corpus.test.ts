/**
 * The corpus of the FITS stage (test/corpus/fits): each good file gives the approved units and the approved image
 * through the public render path, and each bad file rejects with the approved code and message, in a render and in a check.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { checkWithDeps, renderWithRegistry } from "../../src/core.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { BAD_FITS, GOOD_FITS, pngSummary, unitSummary } from "../support/fits-corpus.ts";
import { rejectionOf } from "../support/rejections.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";

const CORPUS = fileURLToPath(new URL("../corpus/fits/", import.meta.url));
const file = (path: string): Uint8Array => new Uint8Array(readFileSync(CORPUS + path));
const json = (path: string): Record<string, Record<string, unknown>> => JSON.parse(readFileSync(CORPUS + path, "utf8"));
const expected = json("expected.json");
const bad = json("bad/expected.json");
const render = (source: Uint8Array, format: "json" | "png", options: Record<string, unknown> = {}) =>
  renderWithRegistry({ type: "fits", source, format, options }, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);

describe("the fits corpus", () => {
  test("the files in git are the files of the table, and each file has an approved entry", () => {
    const good = readdirSync(CORPUS).filter((name) => name.endsWith(".fits")).sort();
    expect(good).toEqual(Object.keys(GOOD_FITS).sort());
    expect(Object.keys(expected).sort()).toEqual(good);
    for (const name of good) expect(Buffer.from(file(name)).equals(Buffer.from(GOOD_FITS[name]!.bytes))).toBe(true);
    const badFiles = readdirSync(`${CORPUS}bad`).filter((name) => name.endsWith(".fits")).sort();
    expect(badFiles).toEqual(Object.keys(BAD_FITS).sort());
    expect(Object.keys(bad).sort()).toEqual(badFiles);
    for (const name of badFiles) expect(Buffer.from(file(`bad/${name}`)).equals(Buffer.from(BAD_FITS[name]!.bytes))).toBe(true);
  });

  for (const name of Object.keys(GOOD_FITS)) {
    test(`${name} gives the approved units and the approved image`, async () => {
      const entry = expected[name] as { units: string[]; jsonWarnings: string[]; options: Record<string, unknown>; png: Record<string, unknown> };
      const out = await render(file(name), "json");
      expect(out.mime).toBe("application/json");
      expect(out.backend).toBe("fits/structure");
      expect(unitSummary(out.bytes)).toEqual(entry.units);
      expect(out.warnings).toEqual(entry.jsonWarnings);
      expect(entry.options).toEqual(GOOD_FITS[name]!.options ?? {});
      if (typeof entry.png.code === "string") {
        const err = await rejectionOf(render(file(name), "png", entry.options));
        expect({ code: err.code as string, message: err.message }).toEqual(entry.png as { code: string; message: string });
      } else {
        const png = await render(file(name), "png", entry.options);
        expect(png.mime).toBe("image/png");
        expect(png.backend).toBe("fits/png");
        expect({ ...pngSummary(png.bytes), warnings: png.warnings }).toEqual(entry.png as never);
      }
      const checked = await checkWithDeps({ type: "fits", source: file(name) }, {}, ISOLATED_CONFIG_DEPS);
      expect(checked.diagnostics).toEqual(entry.jsonWarnings.map((message) => ({ code: "W_STAGE", severity: "warning", message })));
    });
  }

  for (const name of Object.keys(BAD_FITS)) {
    test(`bad/${name} rejects in each output and in the check`, async () => {
      const entry = bad[name] as { code: string; message: string };
      expect(entry).toEqual({ code: BAD_FITS[name]!.code, message: BAD_FITS[name]!.message });
      for (const format of ["json", "png"] as const) {
        const err = await rejectionOf(render(file(`bad/${name}`), format));
        expect({ code: err.code as string, message: err.message }).toEqual(entry);
        expect(err.line).toBeUndefined();
      }
      const checked = await checkWithDeps({ type: "fits", source: file(`bad/${name}`) }, {}, ISOLATED_CONFIG_DEPS);
      expect(checked.diagnostics as unknown[]).toEqual([{ code: entry.code, severity: "error", message: entry.message }]);
    });
  }
});
