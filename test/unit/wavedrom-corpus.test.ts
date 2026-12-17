import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderWavedromSvg } from "../../src/wavedrom/render.ts";
import { xmlErrors } from "../support/xml-wellformed.ts";

const DIR = fileURLToPath(new URL("../corpus/wavedrom/", import.meta.url));
const SOURCES = readdirSync(DIR).filter((file) => file.endsWith(".json")).sort();

describe("wavedrom corpus", () => {
  test("the corpus has a source for each part of the subset", () => {
    expect(SOURCES).toEqual([
      "bus-colors.json",
      "edges.json",
      "escape.json",
      "gaps.json",
      "groups.json",
      "head-foot.json",
      "hscale.json",
      "period-phase.json",
      "spi-read.json",
      "wave-characters.json",
    ]);
  });

  test("the corpus uses each wave character of the subset", () => {
    const used = new Set<string>();
    const collect = (rows: unknown[]): void => {
      for (const row of rows) {
        if (Array.isArray(row)) collect(row.slice(1));
        else for (const char of String((row as { wave?: string }).wave ?? "")) used.add(char);
      }
    };
    for (const file of SOURCES) collect((JSON.parse(readFileSync(join(DIR, file), "utf8")) as { signal: unknown[] }).signal);
    expect([...used].sort().join("")).toBe([..."01xz.=23456789pnPNhlud|"].sort().join(""));
  });

  test("the corpus uses each edge shape and each key of the head, the foot and the config", () => {
    const sources = SOURCES.map((file) => JSON.parse(readFileSync(join(DIR, file), "utf8")) as Record<string, unknown>);
    const shapes = new Set<string>();
    const keys = new Set<string>();
    for (const source of sources) {
      for (const edge of (source.edge ?? []) as string[]) shapes.add((edge.split(" ")[0] as string).slice(1, -1));
      for (const key of ["head", "foot", "config"]) for (const name of Object.keys((source[key] ?? {}) as object)) keys.add(`${key}.${name}`);
    }
    expect([...shapes].sort()).toEqual(["-", "-|-", "-|>", "-~>", "<->", "<-|->", "<-~", "<~-", "<~>", "|-", "~-", "~>"]);
    expect([...keys].sort()).toEqual(["config.hscale", "foot.every", "foot.text", "foot.tick", "foot.tock", "head.every", "head.text", "head.tick", "head.tock"]);
  });

  for (const file of SOURCES) {
    test(`${file}: output is byte-exact with its expected svg and is well formed`, () => {
      const expected = readFileSync(join(DIR, file.replace(/\.json$/, ".expected.svg")), "utf8");
      const svg = renderWavedromSvg(readFileSync(join(DIR, file), "utf8")).svg;
      expect(svg).toBe(expected);
      expect(xmlErrors(svg)).toEqual([]);
    });
  }

  test("gaps.json gives the warning of its top-level key, and the other sources give none", () => {
    for (const file of SOURCES) {
      const warnings = renderWavedromSvg(readFileSync(join(DIR, file), "utf8")).warnings;
      expect(warnings).toEqual(file === "gaps.json" ? ["the diagram ignores the top-level key reg"] : []);
    }
  });
});

describe("wavedrom corpus: bad sources", () => {
  const dir = join(DIR, "bad");
  const expected = JSON.parse(readFileSync(join(dir, "expected.json"), "utf8")) as Record<string, { code: string; message: string }>;

  test("each bad source has an expected error", () => {
    expect(Object.keys(expected).sort()).toEqual(readdirSync(dir).filter((file) => file.endsWith(".json") && file !== "expected.json").sort());
  });

  for (const [file, want] of Object.entries(expected)) {
    test(`${file} rejects with ${want.code}`, () => {
      let caught: { code?: string; message?: string } = {};
      try {
        renderWavedromSvg(readFileSync(join(dir, file), "utf8"));
      } catch (error) {
        caught = error as { code?: string; message?: string };
      }
      expect(caught.code).toBe(want.code);
      // The detail of the JSON parser differs between the runtimes, so a JSON error is compared by its start.
      const message = caught.message ?? "";
      expect(want.message.endsWith(": ") ? message.slice(0, want.message.length) : message).toBe(want.message);
    });
  }
});
