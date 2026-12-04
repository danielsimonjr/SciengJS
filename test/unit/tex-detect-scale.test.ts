import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, test } from "bun:test";
import { render } from "../../src/index.ts";
import { detectBundles, sanitize, seeker } from "../../src/tex/detect.ts";
import { splitPreamble } from "../../src/tex/preamble.ts";
import { count, countRead, indexFrom, ScanLimitError, scanWork } from "../../src/tex/scan-work.ts";

/**
 * The scan reads the source in work linear in its size. The scan counts the characters that it reads, and each row
 * checks the count, not the time, so the result does not depend on the load of the machine. Each row repeats an opener
 * that has no close. A quadratic scan reads 64 times more for 8 times the text; a linear scan reads 8 times more.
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

/** The most characters that the scan may read for one character of the source. The rows read 3.8 to 8.2 now. */
const MOST_READS_PER_CHARACTER = 16;

/**
 * The characters that the scan reads for a source, as the counter of the scan gives them. A rejection is a result too.
 * The scan ends early when it reads more than the bound: then the result is infinite, so a scan that is too slow fails
 * an assertion at once and does not run to its end.
 */
function readsOf(text: string): number {
  scanWork.characters = 0;
  scanWork.limit = MOST_READS_PER_CHARACTER * text.length;
  try {
    try {
      detectBundles(text);
    } catch (error) {
      // A rejection is a result too; the work is what counts.
      if (error instanceof ScanLimitError) throw error;
    }
    splitPreamble(sanitize(text));
    return scanWork.characters;
  } catch (error) {
    if (error instanceof ScanLimitError) return Number.POSITIVE_INFINITY;
    throw error;
  } finally {
    scanWork.limit = Number.POSITIVE_INFINITY;
  }
}

describe("the package scan is linear in the size of the source", () => {
  for (const [label, unit] of Object.entries(rows)) {
    test(`${label} repeated: 8 times the text costs less than 12 times the work`, () => {
      const small = readsOf(unit.repeat(4000));
      const large = readsOf(unit.repeat(32000));
      expect(small).toBeGreaterThan(0);
      expect(small).toBeLessThan(MOST_READS_PER_CHARACTER * unit.length * 4000);
      expect(large).toBeLessThan(MOST_READS_PER_CHARACTER * unit.length * 32000);
      expect(large / small).toBeLessThan(12);
    });
  }

  test("the work of the scan does not depend on the time: two scans of one source read the same characters", () => {
    const text = "\\usepackage{".repeat(5000);
    expect(readsOf(text)).toBe(readsOf(text));
  });

  test("a 2 MiB source of unclosed package lines reads less than 16 characters for each character of the source", () => {
    const text = "\\usepackage{".repeat(Math.ceil((2 << 20) / 12));
    expect(readsOf(text)).toBeLessThan(MOST_READS_PER_CHARACTER * text.length);
  });

  test("a 2 MiB source of unclosed package lines scans in under 20 s", () => {
    // The one guard in time. The scan takes well under a second here, so the bound holds on a loaded runner.
    const text = "\\usepackage{".repeat(Math.ceil((2 << 20) / 12));
    const started = performance.now();
    readsOf(text);
    expect(performance.now() - started).toBeLessThan(20000);
  });

  test("the results of the scan do not change for a closed line after many unclosed ones", () => {
    const d = detectBundles(`${"\\usepackage[".repeat(1000)}\n\\usepackage{amsmath}\n\\usetikzlibrary{calc}\\begin{verbatim}`);
    expect(d.packages).toEqual(["amsmath"]);
    expect(d.libraries).toEqual(["calc"]);
  });
});

describe("the counter of the scan", () => {
  const fresh = (limit = Number.POSITIVE_INFINITY): void => {
    scanWork.characters = 0;
    scanWork.limit = limit;
  };

  test("the count adds up, and a range with no characters adds nothing", () => {
    fresh();
    count(3);
    countRead(2, 7);
    countRead(7, 7);
    countRead(9, 4);
    expect(scanWork.characters).toBe(8);
  });

  test("a search counts the characters up to and with the needle, or the whole text when it finds none", () => {
    fresh();
    expect(indexFrom("abcabc", "c", 0)).toBe(2);
    expect(scanWork.characters).toBe(3);
    expect(indexFrom("abcabc", "bc", 3)).toBe(4);
    expect(scanWork.characters).toBe(3 + 3);
    expect(indexFrom("abc", "z", 1)).toBe(-1);
    expect(scanWork.characters).toBe(6 + 2);
    expect(indexFrom("abc", "z", 9)).toBe(-1);
    expect(scanWork.characters).toBe(8);
  });

  test("a count over the limit throws, and a count at the limit does not", () => {
    fresh(5);
    count(5);
    expect(() => count(1)).toThrow(ScanLimitError);
    fresh();
  });

  test("the scan counts what it reads: one search of a text with no match reads the whole text once", () => {
    fresh();
    const find = seeker("a".repeat(1000), "]");
    expect(find(0)).toBe(-1);
    expect(find(500)).toBe(-1);
    expect(find(999)).toBe(-1);
    expect(scanWork.characters).toBeLessThanOrEqual(2000);
    expect(scanWork.characters).toBeGreaterThanOrEqual(1000);
  });
});

describe("the counter sees each search of the scan", () => {
  test("a search that starts after the last answer counts the characters up to its answer", () => {
    scanWork.characters = 0;
    scanWork.limit = Number.POSITIVE_INFINITY;
    const find = seeker("ab]cd]ef", "]");
    expect(find(0)).toBe(2);
    expect(scanWork.characters).toBe(3);
    expect(find(3)).toBe(5);
    expect(scanWork.characters).toBe(6);
  });

  test("an environment with no end counts the search to the end of the text", () => {
    scanWork.characters = 0;
    scanWork.limit = Number.POSITIVE_INFINITY;
    const source = "\\begin{verbatim}" + "x".repeat(5000);
    sanitize(source);
    // The text is counted once, the loop counts each character once, and the search for the end counts the text again.
    expect(scanWork.characters).toBeGreaterThan(2 * source.length);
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
