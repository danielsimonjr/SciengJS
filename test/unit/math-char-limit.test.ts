// Invariant I4 (c): MathJax pays a cost that grows with the square of the operator count of one row. For each operator,
// it counts the children of the row to set the operator form. A source of 10240 characters of `a+a+...` took about 2 s,
// and 51200 characters took 26 to 45 s. The math stage caps the length of one source at maxMathChars and rejects a longer
// source with E_LIMIT before MathJax loads, so the reject reads no character of the source.
import { describe, expect, test } from "bun:test";
import { render } from "../../src/index.ts";
import { loadConfig } from "../../src/config.ts";
import { render as svgBackend } from "../../src/math/backend-svg.ts";
import { render as pngBackend } from "../../src/math/backend-png.ts";
import { render as pdfBackend } from "../../src/math/backend-pdf.ts";
import { scanWork } from "../../src/scan-work.ts";
import { testSettings } from "../support/settings.ts";

const DEFAULT_CAP = 8000;

/** A cheap math source of exactly `n` characters: one letter, then blanks. */
function cheap(n: number): string {
  return "a" + " ".repeat(n - 1);
}

describe("maxMathChars in the configuration", () => {
  const isolated = (env: Record<string, string>) => ({ env, platform: "linux" as const, homedir: "/srv/u", readFile: async (): Promise<string> => { throw Object.assign(new Error("ENOENT"), { code: "ENOENT" }); } });
  test("has one default, an environment name and the range check of the other number keys", async () => {
    expect((await loadConfig({}, isolated({}))).maxMathChars).toBe(DEFAULT_CAP);
    expect((await loadConfig({}, isolated({ SCIENG_MAX_MATH_CHARS: "50" }))).maxMathChars).toBe(50);
    await expect(loadConfig({ maxMathChars: 0 }, isolated({}))).rejects.toMatchObject({ code: "E_CONFIG" });
  });
});

describe("the public render at the bound", () => {
  test("accepts a source at the default cap and rejects one character more with E_LIMIT that names the key, the bound and the size", async () => {
    const at = await render({ type: "math", format: "svg", source: cheap(DEFAULT_CAP) });
    expect(new TextDecoder().decode(at.bytes)).toContain("<svg");
    const over = render({ type: "math", format: "svg", source: cheap(DEFAULT_CAP + 1) });
    await expect(over).rejects.toMatchObject({ code: "E_LIMIT" });
    await expect(over).rejects.toThrow("maxMathChars");
    await expect(over).rejects.toThrow(`${DEFAULT_CAP + 1} characters`);
    await expect(over).rejects.toThrow(`the limit is ${DEFAULT_CAP}`);
  }, 60000);

  test("follows a configured cap", async () => {
    await expect(render({ type: "math", format: "svg", source: "x+y" }, { maxMathChars: 2 })).rejects.toMatchObject({ code: "E_LIMIT" });
    const ok = render({ type: "math", format: "svg", source: "x+y" }, { maxMathChars: 3 });
    await expect(ok).resolves.toHaveProperty("bytes");
  }, 60000);
});

describe("the reject comes before MathJax", () => {
  for (const [name, backend] of [["svg", svgBackend], ["png", pngBackend], ["pdf", pdfBackend]] as const) {
    test(`the math to ${name} backend rejects an over-cap source and reads no character of it`, async () => {
      // A source of 1 MB: a scan of it, or a MathJax parse of it, would read far more than zero characters.
      const source = "a+".repeat(500000);
      const request = { type: "math", format: name, source, options: {}, settings: testSettings({ maxMathChars: 10 }) };
      scanWork.characters = 0;
      scanWork.limit = 0;
      try {
        await expect(backend(request as never)).rejects.toMatchObject({ code: "E_LIMIT" });
      } finally {
        scanWork.limit = Number.POSITIVE_INFINITY;
      }
      expect(scanWork.characters).toBe(0);
    });
  }

  test("a source at the cap reaches the scan of the TeX pass", async () => {
    const request = { type: "math", format: "svg", source: "x+y", options: {}, settings: testSettings({ maxMathChars: 3 }) };
    scanWork.characters = 0;
    const out = await svgBackend(request as never);
    expect(out.bytes.length).toBeGreaterThan(0);
    expect(scanWork.characters).toBe(3);
  });
});
