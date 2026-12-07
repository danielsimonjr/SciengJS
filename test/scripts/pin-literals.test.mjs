// A bump of a pinned package must need one command: `bun run pins:sync`. These tests find a version of a pinned
// package that the command does not write. Such a version goes stale at the next bump.
import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmdirSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { lockfileVersions, plan } from "../../scripts/sync-pins.mjs";

const repo = resolve(import.meta.dir, "..", "..");
const config = JSON.parse(readFileSync(join(repo, "scripts", "sync-pins.config.json"), "utf8"));
const versions = lockfileVersions(readFileSync(join(repo, config.lockfile), "utf8"));

/** The packages whose version the pins of the browser stage hold. */
const PINNED = [...new Set(config.constants.map((c) => c.package))];
/** The files that `pins:sync` writes. */
const MANAGED = new Set([...config.notices, ...config.texts, ...config.constants, ...config.lines].map((entry) => entry.file));
/** A file that names a pinned version on purpose, with the reason. */
const ALLOWED = new Map([["test/support/audit-accepted.json", "the reason of an accepted advisory names the version that the advisory covers"]]);
/** The folders that hold the text of the engine, its tests and its documents. */
const SCANNED = ["src", "test", "scripts", "docs"];
const TEXT_FILE = /\.(?:ts|mjs|json|md|yml)$/;

const made = { files: [], folders: [] };
afterEach(() => {
  for (const file of made.files.splice(0)) unlinkSync(file);
  for (const folder of made.folders.splice(0).sort((a, b) => b.length - a.length)) rmdirSync(folder);
});

/** The regular expression of one version as a whole word: 1.2.3 does not match inside 11.2.34. */
const wholeVersion = (version) => new RegExp(`(?<![\\w.])${version.replace(/\./g, "\\.")}(?![\\w.])`);

/** Writes one file of a fixture. Each test deletes its own files and folders. */
function put(root, name, text) {
  const path = join(root, name);
  for (let dir = dirname(path); dir !== root; dir = dirname(dir)) if (!made.folders.includes(dir)) made.folders.push(dir);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  // Two constants can name one asset file, so the list holds each path once.
  if (!made.files.includes(path)) made.files.push(path);
}

/** Builds a copy of the managed files, a lockfile that bumps every package of the config and the installed files. */
function bumpedFixture() {
  const root = mkdtempSync(join(tmpdir(), "pin-literals-"));
  made.folders.push(root);
  const names = [...new Set([...config.notices.flatMap((n) => n.packages), ...config.texts.map((t) => t.package), ...config.constants.map((c) => c.package), ...config.lines.map((l) => l.package)])];
  const bumped = new Map(names.map((name, index) => [name, `99.${index}.0`]));
  const packages = Object.fromEntries([...bumped].map(([name, version]) => [name, [`${name}@${version}`, "", {}, "sha512-x"]]));
  put(root, config.lockfile, JSON.stringify({ lockfileVersion: 1, workspaces: { "": { name: "fixture" } }, packages }));
  for (const [name, version] of bumped) put(root, `${config.assetRoot}/${name}/package.json`, JSON.stringify({ name, version }));
  for (const c of config.constants) if (c.asset !== undefined) put(root, `${config.assetRoot}/${c.package}/${c.asset}`, "bytes");
  for (const file of MANAGED) {
    const text = readFileSync(join(repo, file), "utf8");
    put(root, file, text);
    for (const l of config.lines.filter((line) => line.file === file)) {
      for (const line of text.split("\n")) {
        const m = new RegExp(l.match).exec(line);
        if (m !== null) put(root, `${config.assetRoot}/${l.package}/${m[1]}`, "bytes");
      }
    }
  }
  return root;
}

describe("the versions of the pinned packages", () => {
  test("a bump of each package leaves no old version in a file that pins:sync writes", () => {
    expect(PINNED.length).toBeGreaterThan(0);
    const root = bumpedFixture();
    const { files } = plan(root, config);
    const stale = [];
    for (const [file, entry] of files) {
      for (const name of PINNED) {
        const old = versions.get(name);
        const hit = entry.current.split("\n").findIndex((line) => wholeVersion(old).test(line));
        if (hit >= 0) stale.push(`${file}:${hit + 1} still names ${name} ${old}`);
      }
    }
    expect(stale).toEqual([]);
  }, 60000);

  test("no other file of the engine, its tests, its scripts or its documents names a pinned version", () => {
    const found = [];
    let scanned = 0;
    for (const folder of SCANNED) {
      for (const name of readdirSync(join(repo, folder), { recursive: true, encoding: "utf8" })) {
        const relative = `${folder}/${name.split(sep).join("/")}`;
        if (!TEXT_FILE.test(relative) || relative.includes("node_modules") || MANAGED.has(relative) || ALLOWED.has(relative)) continue;
        if (!statSync(join(repo, relative)).isFile()) continue;
        scanned += 1;
        const lines = readFileSync(join(repo, relative), "utf8").split("\n");
        for (const pkg of PINNED) {
          const old = versions.get(pkg);
          const at = lines.findIndex((line) => wholeVersion(old).test(line));
          if (at >= 0) found.push(`${relative}:${at + 1} names ${pkg} ${old}`);
        }
      }
    }
    expect(scanned).toBeGreaterThan(100);
    expect(found).toEqual([]);
  }, 60000);

  test("each file that may name a pinned version on purpose gives its reason", () => {
    for (const [file, reason] of ALLOWED) {
      expect(statSync(join(repo, file)).isFile()).toBe(true);
      expect(reason.length).toBeGreaterThan(20);
    }
  });
});
