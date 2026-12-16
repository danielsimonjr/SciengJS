// Each package that a module of src/ imports is a declared dependency of the package. An import that resolves only
// through the dependency of another package fails with a strict installer, which gives a package only its own
// dependencies.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const SRC = join(ROOT, "src");

/** A static import, a re-export or a dynamic import with a text specifier, at the start of a statement. */
const IMPORT = /(?:^|[\n;])\s*(?:import|export)\s[^'"`;]*?from\s*["']([^"']+)["']|(?:^|[\n;])\s*import\s*["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']\s*\)/g;

/** The package name of a specifier, or null for a relative path and a `node:` module. */
export function packageOf(specifier: string): string | null {
  if (specifier.startsWith(".") || specifier.startsWith("/") || specifier.startsWith("node:")) return null;
  const parts = specifier.split("/");
  return specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0]!;
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return entry.name.endsWith(".ts") && !entry.name.endsWith(".d.ts") ? [path] : [];
  });
}

/** The text of the viewer page. Its imports are in a template string and run in the browser, through an import map. */
const PAGE_SOURCES = [join(SRC, "mesh", "viewer-script.ts")];

function importedPackages(): Map<string, string> {
  const found = new Map<string, string>();
  for (const file of sourceFiles(SRC)) {
    if (PAGE_SOURCES.includes(file)) continue;
    const text = readFileSync(file, "utf8");
    for (const match of text.matchAll(IMPORT)) {
      const name = packageOf(match[1] ?? match[2] ?? match[3]!);
      if (name !== null && !found.has(name)) found.set(name, file.slice(ROOT.length));
    }
  }
  return found;
}

describe("the imports of src/", () => {
  test("packageOf reads a plain name, a scoped name and a deep path", () => {
    expect(packageOf("three")).toBe("three");
    expect(packageOf("three/examples/jsm/x.js")).toBe("three");
    expect(packageOf("@mathjax/src/js/mathjax.js")).toBe("@mathjax/src");
    expect(packageOf("./a.ts")).toBeNull();
    expect(packageOf("../a.ts")).toBeNull();
    expect(packageOf("node:fs")).toBeNull();
  });

  test("the scan finds the known packages", () => {
    const found = importedPackages();
    expect(found.has("@mathjax/src")).toBe(true);
    expect(found.size).toBeGreaterThan(3);
  });

  test("each imported package is in the dependencies of package.json", () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { dependencies: Record<string, string> };
    const missing = [...importedPackages()].filter(([name]) => !(name in pkg.dependencies)).map(([name, file]) => `${name} (${file})`);
    expect(missing).toEqual([]);
  });
});
