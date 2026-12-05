// Invariant I4 (b): mhchem pays a cost that grows with the square of the length of a \ce or \pu argument. The math stage
// caps the sum of the argument lengths of one source at maxChemChars and rejects a longer sum with E_LIMIT before
// MathJax runs. The sum, not each argument, has the cap, so many arguments at the cap cannot add up to a long render.
import { describe, expect, test } from "bun:test";
import { render } from "../../src/index.ts";
import { loadConfig } from "../../src/config.ts";
import { checkTexNesting, chemArgumentChars } from "../../src/math/tex.ts";
import { rejection } from "../support/rejections.ts";

const CE = String.raw`\ce`;
const PU = String.raw`\pu`;
const DEFAULT_CAP = 1000;

/** A \ce argument of exactly `n` characters, braces included, in the most costly shape that was measured. */
function worstArgument(n: number): string {
  const inner = n - 3;
  const body = "A" + "->[".repeat(Math.floor(inner / 3)) + "x".repeat(inner % 3);
  return `${CE}{${body}}`;
}

describe("the argument count", () => {
  test("counts each \\ce and \\pu argument with its braces", () => {
    expect(chemArgumentChars(`${CE}{H2O}`)).toBe(5);
    expect(chemArgumentChars(`${PU}{1 kg}`)).toBe(6);
    expect(chemArgumentChars(`${CE}{A{B}C} + ${CE}{}`)).toBe(9);
    expect(chemArgumentChars(`${CE} {A}`)).toBe(3);
    expect(chemArgumentChars(`${CE}{A\\}B}`)).toBe(6);
    expect(chemArgumentChars(`${CE} X`)).toBe(1);
    expect(chemArgumentChars(`${CE}{${CE} X}`)).toBe(7);
    expect(chemArgumentChars(`${CE}X`)).toBe(0);
    expect(chemArgumentChars(String.raw`\cent{A} \pump{B} x^{2}`)).toBe(0);
    expect(chemArgumentChars(worstArgument(DEFAULT_CAP))).toBe(DEFAULT_CAP);
  });

  test("an argument that does not close counts up to the end of the source", () => {
    expect(chemArgumentChars(`${CE}{ABC`)).toBe(4);
  });

  test("the nesting check rejects a sum over the cap with E_LIMIT that names the bound", () => {
    expect(() => checkTexNesting(worstArgument(10), 10)).not.toThrow();
    const err = rejection(() => checkTexNesting(worstArgument(11), 10));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toContain("10");
    expect(err.message).toContain("maxChemChars");
  });
});

describe("maxChemChars in the configuration", () => {
  const isolated = (env: Record<string, string>) => ({ env, platform: "linux" as const, homedir: "/srv/u", readFile: async (): Promise<string> => { throw Object.assign(new Error("ENOENT"), { code: "ENOENT" }); } });
  test("has one default, an environment name and the range check of the other number keys", async () => {
    expect((await loadConfig({}, isolated({}))).maxChemChars).toBe(DEFAULT_CAP);
    expect((await loadConfig({}, isolated({ SCIENG_MAX_CHEM_CHARS: "50" }))).maxChemChars).toBe(50);
    await expect(loadConfig({ maxChemChars: 0 }, isolated({}))).rejects.toMatchObject({ code: "E_CONFIG" });
  });
});

describe("the public render at the bound", () => {
  test("accepts the worst source at the default cap and rejects one character more", async () => {
    const at = await render({ type: "math", format: "svg", source: worstArgument(DEFAULT_CAP) });
    expect(new TextDecoder().decode(at.bytes)).toContain("<svg");
    const over = render({ type: "math", format: "svg", source: worstArgument(DEFAULT_CAP + 1) });
    await expect(over).rejects.toMatchObject({ code: "E_LIMIT" });
    await expect(over).rejects.toThrow(String(DEFAULT_CAP));
  }, 60000);

  test("caps the sum of many arguments, not each one", async () => {
    const many = (count: number): string => `${CE}{}`.repeat(count);
    const at = await render({ type: "math", format: "svg", source: many(DEFAULT_CAP / 2) });
    expect(at.bytes.length).toBeGreaterThan(0);
    await expect(render({ type: "math", format: "svg", source: many(DEFAULT_CAP / 2 + 1) })).rejects.toMatchObject({ code: "E_LIMIT" });
  }, 60000);

  test("follows a configured cap", async () => {
    const source = `${PU}{1 kg} + ${CE}{H2O}`;
    await expect(render({ type: "math", format: "svg", source }, { maxChemChars: 10 })).rejects.toMatchObject({ code: "E_LIMIT" });
    const ok = await render({ type: "math", format: "svg", source }, { maxChemChars: 11 });
    expect(ok.bytes.length).toBeGreaterThan(0);
  }, 60000);

  test("no macro route reaches mhchem around the count", async () => {
    for (const source of [String.raw`\def\x{\ce}\x{H2O}`, String.raw`\newcommand{\x}{\ce}\x{H2O}`, String.raw`\let\x\ce\x{H2O}`]) {
      await expect(render({ type: "math", format: "svg", source })).rejects.toMatchObject({ code: "E_INPUT" });
    }
  }, 60000);
});
