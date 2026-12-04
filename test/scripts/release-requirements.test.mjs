// Tests that the data of the release guard (scripts/release-requirements.json) agrees with the repository:
// the package files, the build outputs, the manifest, the engine default URL and the CI workflow.
import { describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { entryFilesOf, loadRequirements } from "../../scripts/release-guard.mjs";

const ROOT = join(import.meta.dir, "..", "..");
const read = (file) => readFileSync(join(ROOT, file), "utf8");
const requirements = loadRequirements(join(ROOT, "scripts", "release-requirements.json"));
const pkg = JSON.parse(read("package.json"));
const required = new Set(requirements.requiredFiles);

const trackedAssets = execFileSync("git", ["ls-files", "assets"], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);
const ignoredAssets = read(".gitignore").split("\n").map((line) => line.trim()).filter((line) => line.startsWith("assets/"));

function walk(folder) {
  const found = [];
  for (const entry of readdirSync(join(ROOT, folder), { withFileTypes: true })) {
    if (entry.isDirectory()) found.push(...walk(`${folder}/${entry.name}`));
    else found.push(`${folder}/${entry.name}`);
  }
  return found;
}

describe("the requirements list agrees with the repository", () => {
  test("it holds every tracked file of assets/", () => {
    expect(trackedAssets.filter((file) => !required.has(file))).toEqual([]);
  });
  test("it holds every build output of assets/ that .gitignore names", () => {
    expect(ignoredAssets.length).toBeGreaterThan(5);
    expect(ignoredAssets.filter((file) => !required.has(file))).toEqual([]);
  });
  test("it names no file of assets/ that neither git tracks nor the build writes", () => {
    const known = new Set([...trackedAssets, ...ignoredAssets]);
    expect([...required].filter((file) => file.startsWith("assets/") && !known.has(file))).toEqual([]);
  });
  test("it holds the data files that the build copies from src/ into dist/", () => {
    const data = walk("src").filter((file) => !file.endsWith(".ts")).map((file) => `dist/${file.slice(4)}`);
    expect(data.length).toBeGreaterThan(1);
    expect(data.filter((file) => !required.has(file))).toEqual([]);
  });
  test("it holds the notice, the licence and the readme that the package ships", () => {
    for (const file of ["LICENSE", "README.md", "THIRD_PARTY_NOTICES.md", "package.json"]) expect(required.has(file)).toBe(true);
  });
  test("no required file matches a forbidden pattern", () => {
    const patterns = requirements.forbidden.map((entry) => new RegExp(entry.pattern));
    expect([...required].filter((file) => patterns.some((regex) => regex.test(file)))).toEqual([]);
  });
});

describe("the manifest, the build and the engine agree with the guard", () => {
  test("every entry point of the manifest is a package.json or a file under the output folder", () => {
    const entries = entryFilesOf(pkg);
    expect(entries.length).toBeGreaterThan(20);
    expect(entries.filter((file) => file !== "package.json" && !file.startsWith(`${requirements.outputFolder}/`))).toEqual([]);
  });
  test("the source and output folders equal the TypeScript build settings", () => {
    const build = JSON.parse(read("tsconfig.build.json")).compilerOptions;
    expect(build.rootDir).toBe(requirements.sourceFolder);
    expect(build.outDir).toBe(requirements.outputFolder);
  });
  test("the build emits no source map, because the package ships no source", () => {
    const build = JSON.parse(read("tsconfig.build.json")).compilerOptions;
    expect(build.sourceMap).toBe(false);
    expect(build.inlineSources).toBeFalsy();
    expect(build.declarationMap).toBeFalsy();
    expect(pkg.files).not.toContain("src");
  });
  test("the release URL equals the default of the engine", () => {
    const base = /const RELEASE_URL_BASE = "([^"]+)"/.exec(read("src/config.ts"))?.[1];
    expect(base).toBeDefined();
    expect(requirements.bundleUrl).toBe(`${base}/v{version}/`);
  });
  test("the guard files and the pin lists that it names exist", () => {
    for (const file of [requirements.changelog, requirements.bundlePins, requirements.procedure, ...requirements.buildInputs]) {
      expect(() => readFileSync(join(ROOT, file))).not.toThrow();
    }
  });
});

describe("the scripts and the CI workflow call the guard", () => {
  test("prepublishOnly and check:release run the guard with no skip flag", () => {
    expect(pkg.scripts.prepublishOnly).toBe("node scripts/release-guard.mjs");
    expect(pkg.scripts["check:release"]).toBe("node scripts/release-guard.mjs");
  });
  test("check:published takes the tarball path after --after-publish", () => {
    expect(pkg.scripts["check:published"]).toBe("node scripts/release-guard.mjs --after-publish");
  });
  test("the smoke job checks the built package with the guard on every change", () => {
    const ci = read(".github/workflows/ci.yml");
    expect(ci).toMatch(/node scripts\/release-guard\.mjs --build-only/);
  });
  test("the test job runs the suite inside the temporary folder check", () => {
    const ci = read(".github/workflows/ci.yml");
    expect(ci).toMatch(/node scripts\/check-temp-leaks\.mjs -- bun test/);
  });
});
