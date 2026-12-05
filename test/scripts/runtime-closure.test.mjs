// The walk of the runtime closure that the test of THIRD_PARTY_NOTICES.md uses. The fixtures are packages in a folder.
import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runtimeClosure } from "../support/runtime-closure.mjs";

const made = [];
afterEach(() => {
  for (const folder of made.splice(0)) rmSync(folder, { recursive: true, force: true });
});

/** A folder with `node_modules` that holds the packages. Each test deletes its own folder. */
function installed(packages) {
  const root = mkdtempSync(join(tmpdir(), "closure-"));
  made.push(root);
  for (const [name, manifest] of Object.entries(packages)) {
    const folder = join(root, "node_modules", name);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "package.json"), JSON.stringify({ name, version: "1.0.0", license: "MIT", ...manifest }));
  }
  return root;
}
const names = (closure) => closure.map((p) => p.name).sort();

describe("runtimeClosure", () => {
  test("it lists each package with its name, version and licence, and follows dependencies", () => {
    const root = installed({ a: { version: "2.1.0", license: "Apache-2.0", dependencies: { b: "^1" } }, b: {} });
    expect(runtimeClosure(root, { a: "^2" })).toEqual([
      { name: "a", version: "2.1.0", licence: "Apache-2.0" },
      { name: "b", version: "1.0.0", licence: "MIT" },
    ]);
  });

  test("an optional dependency that the platform did not install is skipped", () => {
    const root = installed({ a: { optionalDependencies: { "native-other-os": "1.0.0" } } });
    expect(names(runtimeClosure(root, { a: "^1" }))).toEqual(["a"]);
  });

  test("an optional dependency that the platform installed is part of the closure, with its own dependencies", () => {
    const root = installed({
      a: { optionalDependencies: { "native-this-os": "1.0.0", "native-other-os": "1.0.0" } },
      "native-this-os": { dependencies: { lib: "1.0.0" } },
      lib: {},
    });
    expect(names(runtimeClosure(root, { a: "^1" }))).toEqual(["a", "lib", "native-this-os"]);
  });

  test("a dependency that is not installed is an error that names the package and the place", () => {
    const root = installed({ a: { dependencies: { missing: "^1" } } });
    expect(() => runtimeClosure(root, { a: "^1" })).toThrow(`cannot resolve missing from ${join(root, "node_modules", "a")}`);
  });

  test("a package that the manifest lists as a dependency and as an optional dependency is optional", () => {
    const root = installed({ a: { dependencies: { both: "^1" }, optionalDependencies: { both: "^1" } } });
    expect(names(runtimeClosure(root, { a: "^1" }))).toEqual(["a"]);
  });

  test("a package that two packages need appears once, and a cycle ends", () => {
    const root = installed({
      a: { dependencies: { b: "1.0.0", c: "1.0.0" } },
      b: { dependencies: { c: "1.0.0" } },
      c: { dependencies: { a: "1.0.0" } },
    });
    expect(names(runtimeClosure(root, { a: "^1" }))).toEqual(["a", "b", "c"]);
  });

  test("two versions of one package, one nested under another package, both appear", () => {
    const root = installed({ a: { dependencies: { c: "2.0.0" } }, b: { dependencies: { c: "1.0.0" } }, c: { version: "1.0.0" } });
    const nested = join(root, "node_modules", "a", "node_modules", "c");
    mkdirSync(nested, { recursive: true });
    writeFileSync(join(nested, "package.json"), JSON.stringify({ name: "c", version: "2.0.0", license: "ISC" }));
    const versions = runtimeClosure(root, { a: "^1", b: "^1" }).filter((p) => p.name === "c").map((p) => `${p.version} ${p.licence}`);
    expect(versions.sort()).toEqual(["1.0.0 MIT", "2.0.0 ISC"]);
  });

  test("the root list itself is not optional: a missing package of the root is an error", () => {
    const root = installed({});
    expect(() => runtimeClosure(root, { absent: "^1" })).toThrow(/cannot resolve absent from /);
  });
});
