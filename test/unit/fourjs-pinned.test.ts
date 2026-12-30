import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FOURJS_CDN_BASE, FOURJS_MODULES, FOURJS_VERSION } from "../../src/browser/pinned.ts";
import { VIEWER_SCRIPT } from "../../src/mesh/viewer-script.ts";

const ROOT = join(import.meta.dir, "..", "..");
const NAME = "@danielsimonjr/fourjs-math";
const INSTALLED = join(ROOT, "node_modules", NAME);

test("only the standalone fourJS Math package supplies the viewer", () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  expect(pkg.devDependencies[NAME]).toBe(FOURJS_VERSION);
  expect(pkg.devDependencies.three).toBeUndefined();
  expect(pkg.dependencies[NAME]).toBeUndefined();
  expect(FOURJS_CDN_BASE).toBe(`https://cdn.jsdelivr.net/npm/${NAME}@${FOURJS_VERSION}/`);
});

test("every module reachable from the viewer is pinned and no unused module ships", () => {
  const scanner = new Bun.Transpiler({ loader: "js" });
  const imports = scanner.scan(VIEWER_SCRIPT.replace("@@CONTROLS@@", "true")).imports;
  const paths = new Set(imports.map(({ path }) => path.replace(/^fourjs\//, "dist/")));
  for (const path of paths) {
    expect(path).toMatch(/^dist\/[a-z0-9-]+\.js$/);
    for (const entry of scanner.scan(readFileSync(join(INSTALLED, path), "utf8")).imports) {
      expect(entry.path).toMatch(/^\.\/[a-z0-9-]+\.js$/);
      paths.add("dist/" + entry.path.slice(2));
    }
  }
  expect(FOURJS_MODULES.map((m) => m.path).sort()).toEqual([...paths].sort());
});

test("the URL, SHA-256 and SRI of each module match the installed package", () => {
  const names = new Set<string>();
  for (const m of FOURJS_MODULES) {
    expect(m.url).toBe(FOURJS_CDN_BASE + m.path);
    expect(m.mime).toBe("text/javascript");
    expect(m.file).toMatch(/^fourjs\.[a-z0-9-]+\.js$/);
    names.add(m.file);
    const hash = createHash("sha256").update(readFileSync(join(INSTALLED, m.path)));
    expect(hash.copy().digest("hex")).toBe(m.sha256);
    expect(m.sri).toBe(`sha256-${hash.digest("base64")}`);
  }
  expect(names.size).toBe(FOURJS_MODULES.length);
});

test("the viewer ships the fourJS licence and the notices name it", () => {
  const path = "assets/licenses/MIT-fourjs.txt";
  expect(readFileSync(join(ROOT, path), "utf8")).toBe(readFileSync(join(INSTALLED, "LICENSE"), "utf8"));
  const notices = readFileSync(join(ROOT, "THIRD_PARTY_NOTICES.md"), "utf8");
  expect(notices).toContain(path);
  expect(notices).toContain("`" + NAME + "` " + FOURJS_VERSION);
});
