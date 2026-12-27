import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { embeddedVersions } from "../../scripts/embedded-versions.mjs";

const ROOT = resolve(import.meta.dir, "..", "..");
const SCRIPT = join(ROOT, "scripts", "mermaid-licenses.mjs");
const FLOORS = JSON.parse(readFileSync(join(ROOT, "test/support/embedded-floors.json"), "utf8"));
const BUNDLE = readFileSync(join(ROOT, FLOORS.asset), "utf8");
const COMMITTED = readFileSync(join(ROOT, "assets/licenses/mermaid-bundle.txt"), "utf8");

/** The entries of a licence file: the heading line without its marks, and the text under it. */
function entriesOf(file) {
  const out = new Map();
  const parts = file.split(/^==== (.*) ====$/m);
  for (let i = 1; i < parts.length; i += 2) out.set(parts[i], parts[i + 1].trim());
  return out;
}

// Cold Node starts on Windows can outlast the default five-second test timeout.
// Leave time to check the output after the existing subprocess deadline.
const scriptTimeout = 60000;
const bundleTestTimeout = scriptTimeout + 5000;

/** Runs the script with its arguments. The output goes to a file of the temporary folder. */
function runScript(args) {
  return spawnSync("node", [SCRIPT, ...args], { cwd: ROOT, encoding: "utf8", timeout: scriptTimeout });
}

let folder;
beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), "sciengjs-licences-"));
});
afterAll(() => {
  rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
});

describe("scripts/mermaid-licenses.mjs", () => {
  test("names the version that the bundle holds for each component, not the installed version", () => {
    const out = join(folder, "bundle-versions.txt");
    const run = runScript([`--out=${out}`]);
    expect(run.stderr).toBe("");
    expect(run.status).toBe(0);
    const headings = [...entriesOf(readFileSync(out, "utf8")).keys()];
    for (const [name, version] of embeddedVersions(FLOORS.components, BUNDLE)) {
      expect(headings.filter((h) => h.startsWith(`${name}@`)).map((h) => h.split(" ")[0])).toEqual([`${name}@${version}`]);
    }
  }, bundleTestTimeout);

  test("writes the same entries as the committed licence file, entry by entry", () => {
    const out = join(folder, "same-entries.txt");
    expect(runScript([`--out=${out}`]).status).toBe(0);
    const written = entriesOf(readFileSync(out, "utf8"));
    const committed = entriesOf(COMMITTED);
    expect([...written.keys()].sort()).toEqual([...committed.keys()].sort());
    for (const [heading, text] of written) expect([heading, text]).toEqual([heading, committed.get(heading)]);
  }, bundleTestTimeout);

  test("stops with exit 1, names the component and writes no file when the bundle holds no version string of it", () => {
    const bundle = join(folder, "bare-bundle.js");
    writeFileSync(bundle, "window.mermaid = {};");
    const floors = join(folder, "bare-floors.json");
    writeFileSync(floors, JSON.stringify({ asset: bundle, components: FLOORS.components }));
    const out = join(folder, "never-written.txt");
    const run = runScript([`--floors=${floors}`, `--out=${out}`]);
    expect(run.status).toBe(1);
    expect(run.stderr).toMatch(/0 version strings for dompurify/);
    expect(existsSync(out)).toBe(false);
  });

  test("stops with exit 1 and names the component when a component is not a dependency of mermaid", () => {
    const bundle = join(folder, "odd-bundle.js");
    writeFileSync(bundle, "Odd Thing 1.2.3");
    const floors = join(folder, "odd-floors.json");
    writeFileSync(floors, JSON.stringify({ asset: bundle, components: [{ name: "not-a-dependency-of-mermaid", pattern: "Odd Thing (\\d+\\.\\d+\\.\\d+)" }] }));
    const out = join(folder, "never-written-too.txt");
    const run = runScript([`--floors=${floors}`, `--out=${out}`]);
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("not-a-dependency-of-mermaid");
    expect(existsSync(out)).toBe(false);
  });
});
