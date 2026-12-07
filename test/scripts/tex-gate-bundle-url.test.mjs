// Tests that a TeX gate gives the folder of the bundles to the engine. A render with no `texBundleUrl` takes the release URL
// of the engine version. A release pull request raises the version before that release exists, so such a render fails with a 404.
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const FOLDERS = ["test/integration", "test/node"];
// A file that reads the variable of the bundle folder. The pattern needs `process.env`, so a file of this folder does not match it.
const READS_FOLDER = /process\.env(?:\.SCIENG_TEX_BUNDLE_DIR|\[BUNDLE_DIR_VAR\])/;
// A file that gives the folder to the engine: through `texConfig`, or with the key `texBundleUrl`.
const GIVES_FOLDER = /\btexConfig\(|\btexBundleUrl\b/;

/** The files of the gate folders that read the variable of the bundle folder, with their text. */
function gatedFiles() {
  const found = [];
  for (const folder of FOLDERS) {
    for (const name of readdirSync(join(ROOT, folder)).filter((file) => /\.(?:ts|mjs)$/.test(file))) {
      const file = `${folder}/${name}`;
      const text = readFileSync(join(ROOT, file), "utf8");
      if (READS_FOLDER.test(text)) found.push({ file, text });
    }
  }
  return found;
}

describe("a TeX gate that reads the bundle folder", () => {
  const gated = gatedFiles();

  test("the scan finds the gate files", () => {
    const names = gated.map((entry) => entry.file);
    expect(names).toContain("test/integration/tikz-render.test.ts");
    expect(names).toContain("test/node/tex-render-time.mjs");
  });

  test("gives that folder to the engine, so it never downloads the bundles of an engine version", () => {
    expect(gated.filter((entry) => !GIVES_FOLDER.test(entry.text)).map((entry) => entry.file)).toEqual([]);
  });
});
