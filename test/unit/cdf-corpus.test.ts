/**
 * The corpus of the CDF stage (test/corpus/cdf): each good file gives the approved structure and the approved figure
 * through the public render path, and each bad file rejects with the approved code and message, in a render and in a
 * check. The project writer made these files. The tests in cdf-nasa.test.ts use files of the NASA library.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { checkWithDeps, renderWithRegistry } from "../../src/core.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { BAD_CDF, GOOD_CDF, figureSummary, structureSummary, svgLabels } from "../support/cdf-corpus.ts";
import { buildCdf, packedBlocks } from "../support/cdf-files.ts";
import { rejectionOf } from "../support/rejections.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";

const CORPUS = fileURLToPath(new URL("../corpus/cdf/", import.meta.url));
const file = (path: string): Uint8Array => new Uint8Array(readFileSync(CORPUS + path));
const json = (path: string): Record<string, Record<string, unknown>> => JSON.parse(readFileSync(CORPUS + path, "utf8"));
const expected = json("expected.json");
const bad = json("bad/expected.json");
const render = (source: Uint8Array, format: "json" | "svg", options: Record<string, unknown> = {}) =>
  renderWithRegistry({ type: "cdf", source, format, options }, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);

/**
 * The bytes of a good file as the table gives them. A file with compressed records takes each compressed block from
 * the file in git, after a check that the block holds the data of the table. The compressed bytes depend on the zlib
 * of the runtime, so a second compression does not give them again on each runtime.
 */
function tableBytes(name: string): Uint8Array {
  const { bytes, spec } = GOOD_CDF[name]!;
  if (spec === undefined) return bytes;
  const blocks = packedBlocks(file(name));
  const built = buildCdf({
    ...spec,
    pack: (raw) => {
      const block = blocks.shift()!;
      expect(Buffer.from(gunzipSync(block)).equals(Buffer.from(raw))).toBe(true);
      return block;
    },
  });
  expect(blocks).toEqual([]);
  return built.bytes;
}

describe("the cdf corpus", () => {
  test("the files in git are the files of the table, and each file has an approved entry", () => {
    const good = readdirSync(CORPUS).filter((name) => name.endsWith(".cdf")).sort();
    expect(good).toEqual(Object.keys(GOOD_CDF).sort());
    expect(Object.keys(expected).sort()).toEqual(good);
    for (const name of good) expect(Buffer.from(file(name)).equals(Buffer.from(tableBytes(name)))).toBe(true);
    const badFiles = readdirSync(`${CORPUS}bad`).filter((name) => name.endsWith(".cdf")).sort();
    expect(badFiles).toEqual(Object.keys(BAD_CDF).sort());
    expect(Object.keys(bad).sort()).toEqual(badFiles);
    for (const name of badFiles) expect(Buffer.from(file(`bad/${name}`)).equals(Buffer.from(BAD_CDF[name]!.bytes))).toBe(true);
  });

  for (const name of Object.keys(GOOD_CDF)) {
    test(`${name} gives the approved structure and the approved figure`, async () => {
      const entry = expected[name] as { structure: string[]; jsonWarnings: string[]; options: Record<string, unknown>; svg: Record<string, unknown> };
      const out = await render(file(name), "json");
      expect(out.mime).toBe("application/json");
      expect(out.backend).toBe("cdf/structure");
      expect(structureSummary(out.bytes)).toEqual(entry.structure);
      expect(out.warnings).toEqual(entry.jsonWarnings);
      expect(entry.options).toEqual({ ...GOOD_CDF[name]!.options });
      if (typeof entry.svg.code === "string") {
        const err = await rejectionOf(render(file(name), "svg", entry.options));
        expect({ code: err.code as string, message: err.message }).toEqual(entry.svg as { code: string; message: string });
      } else {
        const svg = await render(file(name), "svg", entry.options);
        expect(svg.mime).toBe("image/svg+xml");
        expect(svg.backend).toBe("plot/svg");
        expect({ ...figureSummary(file(name), entry.options), labels: svgLabels(new TextDecoder().decode(svg.bytes)), warnings: svg.warnings }).toEqual(entry.svg as never);
      }
      const checked = await checkWithDeps({ type: "cdf", source: file(name) }, {}, ISOLATED_CONFIG_DEPS);
      expect(checked.diagnostics).toEqual(entry.jsonWarnings.map((message) => ({ code: "W_STAGE", severity: "warning", message })));
    });
  }

  for (const name of Object.keys(BAD_CDF)) {
    test(`bad/${name} rejects in each output and in the check`, async () => {
      const entry = bad[name] as { code: string; message: string };
      expect(entry).toEqual({ code: BAD_CDF[name]!.code, message: BAD_CDF[name]!.message });
      for (const format of ["json", "svg"] as const) {
        const err = await rejectionOf(render(file(`bad/${name}`), format));
        expect({ code: err.code as string, message: err.message }).toEqual(entry);
        expect(err.line).toBeUndefined();
        if (entry.code === "E_LIMIT") expect(err.limit).toBe("unregistered");
      }
      const checked = await checkWithDeps({ type: "cdf", source: file(`bad/${name}`) }, {}, ISOLATED_CONFIG_DEPS);
      const limit = entry.code === "E_LIMIT" ? { limit: "unregistered" } : {};
      expect(checked.diagnostics as unknown[]).toEqual([{ ...entry, ...limit, severity: "error" }]);
    });
  }
});
