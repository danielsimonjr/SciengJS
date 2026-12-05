// Tests of the release sources: the files that a release carries beside the TeX bundles, so that a generated file
// and its source are in one distribution. The build config names them, the TeX build writes them, and the pin list
// `src/tex/release-sources.json` holds their name, size and sha256.
import { afterAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { packReleaseSources } from "../../tools/tex/bundles.mjs";

const ROOT = join(import.meta.dir, "..", "..");
const CHECK = join(ROOT, "tools", "tex", "check-bundles.mjs");
const read = (file) => JSON.parse(readFileSync(join(ROOT, file), "utf8"));
const config = read("tools/tex/config.json");
const pins = read("src/tex/release-sources.json");
const bundlePins = read("src/tex/bundles.json");
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

const work = mkdtempSync(join(tmpdir(), "scieng-release-sources-"));
afterAll(() => rmSync(work, { recursive: true, force: true }));
let counter = 0;
const folder = () => {
  counter += 1;
  const dir = join(work, `case-${counter}`);
  mkdirSync(dir, { recursive: true });
  return dir;
};

describe("the pins of the release sources", () => {
  test("the pin file is a list of entries with a name, a file, a sha256 and a size", () => {
    expect(Array.isArray(pins)).toBe(true);
    expect(pins.length).toBeGreaterThan(0);
    for (const pin of pins) {
      expect(Object.keys(pin).sort()).toEqual(["bytes", "file", "name", "sha256"]);
      expect(/^[0-9a-f]{64}$/.test(pin.sha256)).toBe(true);
      expect(Number.isInteger(pin.bytes) && pin.bytes > 0).toBe(true);
      expect(/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(pin.file)).toBe(true);
    }
  });

  test("the release carries xcolor.dtx, the source of the xcolor name tables", () => {
    expect(pins.map((pin) => pin.file)).toEqual(["xcolor.dtx"]);
  });

  test("no source has the name or the file of a bundle", () => {
    const taken = new Set(bundlePins.flatMap((pin) => [pin.name, pin.file]));
    expect(pins.filter((pin) => taken.has(pin.name) || taken.has(pin.file))).toEqual([]);
    expect(pins.filter((pin) => pin.file.endsWith(".sctb"))).toEqual([]);
  });

  test("the build config names the same sources, each from an archive that the build downloads", () => {
    const sources = config.releaseSources;
    expect(sources.map(({ name, file }) => ({ name, file }))).toEqual(pins.map(({ name, file }) => ({ name, file })));
    const archives = new Set(config.bundlePackages.files.map((entry) => entry.name));
    for (const source of sources) {
      expect([source.file, archives.has(source.archive)]).toEqual([source.file, true]);
      expect([source.file, /^source\/[A-Za-z0-9._/-]+$/.test(source.path) && !source.path.includes("..")]).toEqual([source.file, true]);
    }
  });

  test("the archive of xcolor.dtx is not the archive of the name tables (xcolor.tar.xz has no .dtx), and it has its own pin", () => {
    const [xcolor] = config.releaseSources;
    expect(xcolor.archive).toBe("xcolor.source");
    const tables = config.packages.files.find((entry) => entry.name === "xcolor");
    expect(tables).toBeDefined();
    const source = config.bundlePackages.files.find((entry) => entry.name === "xcolor.source");
    expect(/^[0-9a-f]{64}$/.test(source.sha256)).toBe(true);
    expect(source.sha256).not.toBe(tables.sha256);
  });
});

describe("packReleaseSources", () => {
  const entry = { name: "xcolor", file: "xcolor.dtx", archive: "xcolor.source", path: "source/latex/xcolor/xcolor.dtx" };
  const place = (srcDir, relative, bytes) => {
    const target = join(srcDir, "texmf-bundles", ...relative.split("/"));
    mkdirSync(join(target, ".."), { recursive: true });
    writeFileSync(target, bytes);
  };

  test("copies the file with the same bytes and lists its name, file, sha256 and size", () => {
    const srcDir = folder();
    const outDir = folder();
    // Line ends, a lone CR and a byte that is not UTF-8: a copy through text would change them.
    const bytes = Buffer.from([0x25, 0x0d, 0x0a, 0x61, 0x0d, 0xff, 0xfe, 0x0a]);
    place(srcDir, entry.path, bytes);
    const list = packReleaseSources(srcDir, [entry], outDir);
    expect(list).toEqual([{ name: "xcolor", file: "xcolor.dtx", sha256: sha256(bytes), bytes: bytes.length }]);
    expect(readFileSync(join(outDir, "xcolor.dtx")).equals(bytes)).toBe(true);
    expect(readdirSync(outDir)).toEqual(["xcolor.dtx"]);
  });

  test("a source that the archive does not hold fails and names the path", () => {
    const srcDir = folder();
    expect(() => packReleaseSources(srcDir, [entry], folder())).toThrow(entry.path);
  });

  test("two sources with one file name fail", () => {
    const srcDir = folder();
    place(srcDir, entry.path, Buffer.from("a"));
    place(srcDir, "source/latex/other/other.dtx", Buffer.from("b"));
    const other = { ...entry, name: "other", path: "source/latex/other/other.dtx" };
    expect(() => packReleaseSources(srcDir, [entry, other], folder())).toThrow("xcolor.dtx");
  });
});

describe("check-bundles.mjs with the release sources", () => {
  const bundle = [{ name: "core", file: "core.sctb", sha256: "a".repeat(64), bytes: 10 }];
  const source = [{ name: "xcolor", file: "xcolor.dtx", sha256: "b".repeat(64), bytes: 20 }];
  const write = (dir, name, value) => {
    const file = join(dir, name);
    writeFileSync(file, JSON.stringify(value));
    return file;
  };
  const run = (builtSources, pinnedSources, extra = true) => {
    const dir = folder();
    const args = [CHECK, write(dir, "built.json", bundle), write(dir, "pinned.json", bundle)];
    if (extra) args.push(write(dir, "built-sources.json", builtSources), write(dir, "pinned-sources.json", pinnedSources));
    const result = spawnSync(process.execPath, args, { encoding: "utf8" });
    return { code: result.status, text: `${result.stdout}${result.stderr}` };
  };

  test("the same lists pass, and the output names the sources", () => {
    const result = run(source, source);
    expect(result.code).toBe(0);
    expect(result.text).toContain("xcolor.dtx");
  });

  test("a run with the bundle lists only still works", () => {
    expect(run(source, source, false).code).toBe(0);
  });

  test("a source with another sha256 fails and names the file and the key", () => {
    const result = run([{ ...source[0], sha256: "c".repeat(64) }], source);
    expect(result.code).toBe(1);
    expect(result.text).toContain("xcolor");
    expect(result.text).toContain("sha256");
  });

  test("a source with another size fails", () => {
    const result = run([{ ...source[0], bytes: 21 }], source);
    expect(result.code).toBe(1);
    expect(result.text).toContain("bytes");
  });

  test("a pinned source that the build did not write fails", () => {
    const result = run([], source);
    expect(result.code).toBe(1);
    expect(result.text).toContain("not built");
  });

  test("a source that the build wrote and that no pin names fails", () => {
    const result = run(source, []);
    expect(result.code).toBe(1);
    expect(result.text).toContain("not pinned");
  });
});
