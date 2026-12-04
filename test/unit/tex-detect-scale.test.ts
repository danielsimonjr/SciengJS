import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, test } from "bun:test";
import { render } from "../../src/index.ts";
import { detectBundles, sanitize, seeker } from "../../src/tex/detect.ts";
import { splitPreamble } from "../../src/tex/preamble.ts";

/**
 * The scan reads the source in time linear in its size. Each row repeats an opener that has no close. A quadratic scan
 * costs 64 times more for 8 times the text; the bound is 24, so load on the machine does not make the test flaky.
 */
const rows: Record<string, string> = {
  "\\usepackage{": "\\usepackage{",
  "\\usepackage[": "\\usepackage[",
  "\\RequirePackage[": "\\RequirePackage[",
  "\\usetikzlibrary{": "\\usetikzlibrary{",
  "\\usepgflibrary[": "\\usepgflibrary[",
  "\\documentclass[": "\\documentclass[",
  "\\PassOptionsToPackage{": "\\PassOptionsToPackage{",
  "\\PassOptionsToPackage{a}{": "\\PassOptionsToPackage{a}{",
  "\\begin{verbatim}": "\\begin{verbatim}",
  "\\verb| on one line": "\\verb|",
  "\\usetikzlibrary{calc} (a line number for each)": "\\usetikzlibrary{calc}\n",
  "\\begin  (blanks after)": "\\begin    ",
};

function cost(text: string): number {
  const t0 = performance.now();
  try {
    detectBundles(text);
  } catch {
    // A rejection is a result too; the time is what counts.
  }
  splitPreamble(sanitize(text));
  return performance.now() - t0;
}

describe("the package scan is linear in the size of the source", () => {
  for (const [label, unit] of Object.entries(rows)) {
    test(`${label} repeated: 8 times the text costs less than 24 times the time`, () => {
      cost(unit.repeat(500));
      const small = Math.max(cost(unit.repeat(4000)), 2);
      const large = cost(unit.repeat(32000));
      expect(large / small).toBeLessThan(24);
    });
  }

  test("a 2 MiB source of unclosed package lines scans in under 3 s", () => {
    const text = "\\usepackage{".repeat(Math.ceil((2 << 20) / 12));
    expect(cost(text)).toBeLessThan(3000);
  });

  test("the results of the scan do not change for a closed line after many unclosed ones", () => {
    const d = detectBundles(`${"\\usepackage[".repeat(1000)}\n\\usepackage{amsmath}\n\\usetikzlibrary{calc}\\begin{verbatim}`);
    expect(d.packages).toEqual(["amsmath"]);
    expect(d.libraries).toEqual(["calc"]);
  });
});

describe("the forward search and the command lines of the scan", () => {
  test("the search gives the first character at or after each position, in any order of the positions", () => {
    const text = "ab]cd]ef";
    const find = seeker(text, "]");
    expect([find(4), find(0), find(3), find(6), find(2), find(5)]).toEqual([5, 2, 5, -1, 2, 5]);
    const none = seeker("abc", "]");
    expect([none(1), none(0), none(2)]).toEqual([-1, -1, -1]);
  });

  test("a line that fails after a closed option list does not hide a line inside that list", () => {
    expect(detectBundles("\\usepackage[ \\usepackage{amsmath} ] x").packages).toEqual(["amsmath"]);
  });

  test("an option list before the arguments of \\PassOptionsToPackage is not read", () => {
    expect(detectBundles("\\PassOptionsToPackage[x]{svgnames}{xcolor}").colorTables).toEqual([]);
    expect(detectBundles("\\PassOptionsToPackage {svgnames} {xcolor}").colorTables).toEqual(["svgnames"]);
  });

  test("an unclosed verbatim environment does not stop the blanking of another environment", () => {
    const d = detectBundles("\\begin{verbatim}\n\\begin{lstlisting}\\usepackage{xy}\\end{lstlisting}\n\\usepackage{amsmath}");
    expect(d.packages).toEqual(["amsmath"]);
  });

  test("the line of each library error counts the line breaks before it", () => {
    let line = 0;
    try {
      detectBundles("\\usetikzlibrary{calc}\n\n\\usetikzlibrary{calc}\n\\usetikzlibrary{notalibrary}");
    } catch (e) {
      line = (e as { line?: number }).line ?? -1;
    }
    expect(line).toBe(4);
  });
});

const work = mkdtempSync(path.join(tmpdir(), "scieng-detect-scale-"));
afterAll(() => rmSync(work, { recursive: true, force: true }));

describe("a render does not block the thread of the caller", () => {
  test("a large source of unclosed lines leaves the event loop of the caller free", async () => {
    let last = performance.now();
    let worst = 0;
    const timer = setInterval(() => {
      const now = performance.now();
      worst = Math.max(worst, now - last);
      last = now;
    }, 20);
    try {
      await render(
        { type: "tikz", format: "svg", source: "\\usepackage{".repeat(64000) },
        { cacheDir: work, allowNetwork: "none", timeoutMs: 20000 },
      ).catch(() => undefined);
    } finally {
      clearInterval(timer);
    }
    expect(worst).toBeLessThan(1000);
  }, 60000);
});
