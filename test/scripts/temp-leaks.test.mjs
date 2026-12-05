// Tests of scripts/check-temp-leaks.mjs: a run that leaves a new project folder in the temporary folder fails.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { listEntries, loadPrefixes, newEntries } from "../../scripts/check-temp-leaks.mjs";

const SCRIPT = join(import.meta.dir, "..", "..", "scripts", "check-temp-leaks.mjs");
const CONFIG = join(import.meta.dir, "..", "..", "scripts", "temp-leaks.json");

let root;
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "sciengjs-leak-root-"));
  mkdirSync(join(root, "sciengjs-before"));
});
afterAll(() => {
  rmSync(root, { recursive: true, force: true, maxRetries: 5 });
});

/** Runs the checker around a Node one-liner. The one-liner reads the watched folder from LEAK_ROOT. */
function check(script, extra = []) {
  const result = spawnSync(process.execPath, [SCRIPT, "--root", root, ...extra, "--", process.execPath, "-e", script], {
    encoding: "utf8",
    env: { ...process.env, LEAK_ROOT: root },
    timeout: 30000,
  });
  return { status: result.status, text: `${result.stdout}${result.stderr}` };
}
const make = (name) => `require("fs").mkdirSync(require("path").join(process.env.LEAK_ROOT, ${JSON.stringify(name)}))`;
const makeAndRemove = (name) => `${make(name)}; require("fs").rmdirSync(require("path").join(process.env.LEAK_ROOT, ${JSON.stringify(name)}))`;

describe("check-temp-leaks", () => {
  test("a run that removes its folder passes", () => {
    expect(check(makeAndRemove("sciengjs-clean")).status).toBe(0);
  });
  test("a run that leaves a sciengjs folder fails and names it", () => {
    const result = check(make("sciengjs-leak-a"));
    expect(result.status).toBe(1);
    expect(result.text).toContain("sciengjs-leak-a");
    rmSync(join(root, "sciengjs-leak-a"), { recursive: true });
  });
  test("a run that leaves a scieng- folder fails", () => {
    const result = check(make("scieng-tikz-cache-x"));
    expect(result.status).toBe(1);
    expect(result.text).toContain("scieng-tikz-cache-x");
    rmSync(join(root, "scieng-tikz-cache-x"), { recursive: true });
  });
  test("a folder that existed before the run is not a leak", () => {
    expect(check("0").status).toBe(0);
  });
  test("a new folder with another prefix is not watched", () => {
    expect(check(make("other-folder")).status).toBe(0);
    rmSync(join(root, "other-folder"), { recursive: true });
  });
  test("a failed command keeps its exit code, and a leak is still named", () => {
    const result = check(`${make("sciengjs-leak-b")}; process.exit(3)`);
    expect(result.status).toBe(3);
    expect(result.text).toContain("sciengjs-leak-b");
    rmSync(join(root, "sciengjs-leak-b"), { recursive: true });
  });
  test("a clean run prints the leak verdict", () => {
    const result = check("0");
    expect(result.status).toBe(0);
    expect(result.text).toContain("LEAKS PASS  the run left no new entry");
  });
  test("a failed command with no leak still prints the leak verdict and keeps its exit code", () => {
    const result = check("process.exit(4)");
    expect(result.status).toBe(4);
    expect(result.text).toContain("LEAKS PASS  the run left no new entry");
  });
  test("a command that fails with code 1 and a leak exits 1 and prints the FAIL verdict", () => {
    const result = check(`${make("sciengjs-leak-c")}; process.exit(1)`);
    expect(result.status).toBe(1);
    expect(result.text).toContain("LEAKS FAIL");
    expect(result.text).toContain("sciengjs-leak-c");
    rmSync(join(root, "sciengjs-leak-c"), { recursive: true });
  });
  test("a command that cannot start still prints the leak verdict", () => {
    const result = spawnSync(process.execPath, [SCRIPT, "--root", root, "--", "sciengjs-no-such-command"], { encoding: "utf8", timeout: 30000 });
    expect(result.status).toBe(1);
    expect(`${result.stdout}${result.stderr}`).toContain("LEAKS PASS");
  });
  test("a watched folder that the run removes gives a FAIL verdict, not a crash", () => {
    const own = mkdtempSync(join(tmpdir(), "sciengjs-leak-gone-"));
    const result = spawnSync(process.execPath, [SCRIPT, "--root", own, "--", process.execPath, "-e", `require("fs").rmdirSync(${JSON.stringify(own)})`], {
      encoding: "utf8",
      timeout: 30000,
    });
    expect(result.status).toBe(1);
    expect(`${result.stdout}${result.stderr}`).toContain("LEAKS FAIL  cannot list");
  });
  test("no command gives the usage and exit code 2", () => {
    const result = spawnSync(process.execPath, [SCRIPT, "--root", root], { encoding: "utf8", timeout: 30000 });
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("usage");
  });
  test("an unreadable prefix file fails loudly with its path", () => {
    const result = check("0", ["--config", join(root, "none.json")]);
    expect(result.status).toBe(1);
    expect(result.text).toContain("none.json");
  });
});

describe("the helpers", () => {
  test("the shipped prefix file holds the prefixes of the engine folders", () => {
    expect(loadPrefixes(CONFIG)).toEqual(expect.arrayContaining(["sciengjs-", "scieng-"]));
  });
  test("each temporary folder that src makes has a prefix that the checker watches", () => {
    const watched = loadPrefixes(CONFIG);
    const found = [];
    const srcRoot = join(import.meta.dir, "..", "..", "src");
    for (const entry of readdirSync(srcRoot, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith(".ts")) continue;
      const text = readFileSync(join(entry.parentPath ?? entry.path, entry.name), "utf8");
      if (!text.includes("mkdtempSync(")) continue;
      for (const match of text.matchAll(/const [A-Z_]*PREFIX = "([^"]+)"/g)) found.push(match[1]);
    }
    expect(found.length).toBeGreaterThanOrEqual(2);
    expect(found.filter((prefix) => !watched.some((w) => prefix.startsWith(w)))).toEqual([]);
    expect(found).toContain("sciengjs-job-");
  });
  test("a prefix file with no list fails", () => {
    writeFileSync(join(root, "bad.json"), "{}");
    expect(() => loadPrefixes(join(root, "bad.json"))).toThrow(/prefixes/);
  });
  test("listEntries and newEntries", () => {
    expect(listEntries(root, ["sciengjs-"])).toContain("sciengjs-before");
    expect(newEntries(["a"], ["a", "b"])).toEqual(["b"]);
  });
});
