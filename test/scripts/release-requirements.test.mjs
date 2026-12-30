// Tests that the data of the release guard (scripts/release-requirements.json) agrees with the repository:
// the package files, the build outputs, the manifest, the engine default URL and the CI workflow.
import { describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { entryFilesOf, loadRequirements } from "../../scripts/release-guard.mjs";

const ROOT = join(import.meta.dir, "..", "..");
const read = (file) => readFileSync(join(ROOT, file), "utf8");
const requirements = loadRequirements(join(ROOT, "scripts", "release-requirements.json"));
const pkg = JSON.parse(read("package.json"));
const required = new Set(requirements.requiredFiles);

const trackedAssets = execFileSync("git", ["ls-files", "assets"], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);
// Old build products can stay ignored on upgrade. Only an explicit npm exclusion retires one from the inventory.
const ignoredAssets = read(".gitignore").split("\n").map((line) => line.trim())
  .filter((line) => line.startsWith("assets/") && !pkg.files.includes("!" + line));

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
  test("it holds the data files that the build copies from src/ into dist/, and it forbids the configuration files of src/", () => {
    const forbidden = requirements.forbidden.map((entry) => new RegExp(entry.pattern));
    const data = walk("src").filter((file) => !file.endsWith(".ts")).map((file) => `dist/${file.slice(4)}`);
    expect(data.length).toBeGreaterThan(1);
    expect(data.filter((file) => !required.has(file) && !forbidden.some((pattern) => pattern.test(file)))).toEqual([]);
    expect(data.filter((file) => file.endsWith(".code-docs.json") && required.has(file))).toEqual([]);
  });
  test("it names the pin file of the release sources, the file exists, and the package does not ship it", () => {
    expect(requirements.sourcePins).toBe("src/tex/release-sources.json");
    expect(requirements.sourcePins).not.toBe(requirements.bundlePins);
    expect(() => read(requirements.sourcePins)).not.toThrow();
    const shipped = `dist/${requirements.sourcePins.slice("src/".length)}`;
    expect(required.has(shipped)).toBe(false);
    expect(requirements.forbidden.some((entry) => new RegExp(entry.pattern).test(shipped))).toBe(true);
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
  test("the release URL is written once, in src/config.ts, and the requirements hold no URL", () => {
    const holders = [];
    for (const folder of ["src", "scripts", "tools", ".github"]) {
      for (const entry of readdirSync(join(ROOT, folder), { recursive: true, withFileTypes: true })) {
        if (!entry.isFile() || !/\.(ts|mjs|js|json|ya?ml)$/.test(entry.name)) continue;
        const file = join(entry.parentPath ?? entry.path, entry.name);
        if (readFileSync(file, "utf8").includes("releases/download")) holders.push(relative(ROOT, file).split(sep).join("/"));
      }
    }
    expect(holders).toEqual(["src/config.ts"]);
    expect(JSON.stringify(requirements)).not.toContain("https://");
    expect(requirements.bundleUrl).toBeUndefined();
  });
  test("the guard reads the URL from the function that the engine uses for its default", async () => {
    const config = read("src/config.ts");
    expect(config).toContain(`export function ${requirements.bundleUrlExport}(engineVersion: string): string`);
    expect(config).toContain(`texBundleUrl: ${requirements.bundleUrlExport}(engineVersion)`);
    expect(requirements.bundleUrlModule).toBe(`${requirements.outputFolder}/config.js`);
    const module = await import("../../src/config.ts");
    expect(module[requirements.bundleUrlExport]("1.2.3")).toMatch(/^https:\/\/.+\/v1\.2\.3\/$/);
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
