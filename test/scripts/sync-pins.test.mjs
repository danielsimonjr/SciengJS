// The command that writes the notices version lines and the pins from the lockfile (scripts/sync-pins.mjs).
import { afterEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { lockfileVersions, stripTrailingCommas } from "../../scripts/sync-pins.mjs";

const repo = resolve(import.meta.dir, "..", "..");
const SCRIPT = join(repo, "scripts", "sync-pins.mjs");
const LIMIT_MS = 60000;

const LOCK = `{
  "lockfileVersion": 1,
  "workspaces": { "": { "name": "fixture" } },
  "packages": {
    "alpha": ["alpha@2.0.0", "", {}, "sha512-aaa"],
    "alpha/inner": ["inner@9.9.9", "", {}, "sha512-iii"],
    "@scope/beta": ["@scope/beta@3.1.0", "", {}, "sha512-bbb"],
    "gamma": ["gamma@4.0.0", "", {}, "sha512-ggg"],
  }
}
`;
const NOTICES = [
  "| a | `alpha` 1.0.0 (the alpha build) | MIT |",
  "| b | `@scope/beta` 3.0.0 (the beta build) | MIT |",
  "| c | `gamma` 3.9.9 (not in the config) | MIT |",
  "The licence applies to `alpha` 1.0.0. Other text stays.",
  "",
].join("\n");
const README = "The page draws the figure with Alpha 1.0.0, the pinned build.\n";
const PINNED = [
  'export const ALPHA_VERSION = "1.0.0";',
  'export const ALPHA_SHA256 = "00";',
  'export const ALPHA_SRI = "sha256-AA";',
  'export const OTHER = "keep";',
  "export const MODS = [",
  '  { path: "a.js", sha256: "00", sri: "sha256-AA" },',
  '  { path: "dist/b.js", sha256: "00", sri: "sha256-AA" },',
  "];",
  "",
].join("\n");
const A_BYTES = "alpha bytes";
const B_BYTES = "second module bytes";
const CONFIG = {
  lockfile: "bun.lock",
  assetRoot: "node_modules",
  notices: [{ file: "NOTICES.md", packages: ["alpha", "@scope/beta"] }],
  texts: [{ file: "README.md", package: "alpha", pattern: "Alpha (\\d+\\.\\d+\\.\\d+), the pinned build" }],
  constants: [
    { file: "pinned.ts", name: "ALPHA_VERSION", package: "alpha", kind: "version" },
    { file: "pinned.ts", name: "ALPHA_SHA256", package: "alpha", kind: "sha256", asset: "dist/main.js" },
    { file: "pinned.ts", name: "ALPHA_SRI", package: "alpha", kind: "sri", asset: "dist/main.js" },
  ],
  lines: [{ file: "pinned.ts", package: "alpha", match: "\\bpath: \"([^\"]+)\"" }],
};

const sha = (text) => createHash("sha256").update(text).digest("hex");
const sri = (text) => `sha256-${createHash("sha256").update(text).digest("base64")}`;

const made = { files: [], folders: [] };
afterEach(() => {
  for (const file of made.files.splice(0)) unlinkSync(file);
  for (const folder of made.folders.splice(0).sort((a, b) => b.length - a.length)) rmdirSync(folder);
});

/** Writes the files of a fixture into a new folder. Each test deletes its own files and folders. */
function fixture(over = {}) {
  const root = mkdtempSync(join(tmpdir(), "sync-pins-"));
  made.folders.push(root);
  const files = {
    "bun.lock": LOCK,
    "NOTICES.md": NOTICES,
    "README.md": README,
    "pinned.ts": PINNED,
    "config.json": JSON.stringify(CONFIG),
    "node_modules/alpha/package.json": JSON.stringify({ name: "alpha", version: "2.0.0" }),
    "node_modules/alpha/dist/main.js": A_BYTES,
    "node_modules/alpha/a.js": A_BYTES,
    "node_modules/alpha/dist/b.js": B_BYTES,
    ...over,
  };
  for (const [name, text] of Object.entries(files)) {
    if (text === null) continue;
    const path = join(root, name);
    for (let dir = dirname(path); dir !== root; dir = dirname(dir)) if (!made.folders.includes(dir)) made.folders.push(dir);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
    made.files.push(path);
  }
  return root;
}

const read = (root, name) => readFileSync(join(root, name), "utf8");

function run(root, args = [], env = {}) {
  const r = spawnSync(process.execPath, [SCRIPT, `--root=${root}`, `--config=${join(root, "config.json")}`, ...args], {
    encoding: "utf8",
    timeout: LIMIT_MS,
    env: { ...process.env, ...env },
  });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

describe("the lockfile reader", () => {
  test("it removes a comma before a closing bracket and keeps a comma inside a string", () => {
    expect(stripTrailingCommas('{"a": [1, 2,], "b": "x, ]", }')).toBe('{"a": [1, 2], "b": "x, ]" }');
    // A quote after a backslash does not end the string.
    expect(stripTrailingCommas(String.raw`{"a": "x\", ]", }`)).toBe(String.raw`{"a": "x\", ]" }`);
  });

  test("it reads the top-level packages, scoped names included, and skips a nested package", () => {
    const read = () => [...lockfileVersions(LOCK)];
    expect(read).not.toThrow();
    expect(read()).toEqual([["alpha", "2.0.0"], ["@scope/beta", "3.1.0"], ["gamma", "4.0.0"]]);
  });

  test("it refuses a lockfile that is not JSON, one with no packages table, and an entry whose name differs from its key", () => {
    expect(() => lockfileVersions("{ not json")).toThrow(/not valid JSON/);
    expect(() => lockfileVersions('{"lockfileVersion": 1}')).toThrow(/no packages table/);
    expect(() => lockfileVersions('{"packages": {"alpha": ["beta@1.0.0", ""]}}')).toThrow(/alpha has no name@version/);
  });
});

describe("a run that writes", () => {
  test("it moves the version of each configured package on each line of the notices, and nothing else", () => {
    const root = fixture();
    const r = run(root);
    expect(r.code).toBe(0);
    expect(read(root, "NOTICES.md")).toBe(
      [
        "| a | `alpha` 2.0.0 (the alpha build) | MIT |",
        "| b | `@scope/beta` 3.1.0 (the beta build) | MIT |",
        "| c | `gamma` 3.9.9 (not in the config) | MIT |",
        "The licence applies to `alpha` 2.0.0. Other text stays.",
        "",
      ].join("\n"),
    );
    expect(r.out).toContain("NOTICES.md: alpha in the notices: 1.0.0 -> 2.0.0");
    // Three notices lines, one text, three constants, and the SHA-256 and the SRI value of two module lines.
    expect(r.out).toContain("sync-pins: 11 place(s) written");
  });

  test("it moves the version in a text pattern", () => {
    const root = fixture();
    run(root);
    expect(read(root, "README.md")).toBe("The page draws the figure with Alpha 2.0.0, the pinned build.\n");
  });

  test("it writes the version, the SHA-256 and the SRI value of a constant from the installed file", () => {
    const root = fixture();
    run(root);
    const text = read(root, "pinned.ts");
    expect(text).toContain('export const ALPHA_VERSION = "2.0.0";');
    expect(text).toContain(`export const ALPHA_SHA256 = "${sha(A_BYTES)}";`);
    expect(text).toContain(`export const ALPHA_SRI = "${sri(A_BYTES)}";`);
    expect(text).toContain('export const OTHER = "keep";');
  });

  test("it writes the hashes of each module line from the file that the line names", () => {
    const root = fixture();
    run(root);
    const text = read(root, "pinned.ts");
    expect(text).toContain(`{ path: "a.js", sha256: "${sha(A_BYTES)}", sri: "${sri(A_BYTES)}" },`);
    expect(text).toContain(`{ path: "dist/b.js", sha256: "${sha(B_BYTES)}", sri: "${sri(B_BYTES)}" },`);
  });

  test("a second run changes nothing and says so", () => {
    const root = fixture();
    run(root);
    const before = ["NOTICES.md", "README.md", "pinned.ts"].map((name) => read(root, name));
    const again = run(root);
    expect(again.code).toBe(0);
    expect(again.out).toContain("every pin matches the lockfile");
    expect(["NOTICES.md", "README.md", "pinned.ts"].map((name) => read(root, name))).toEqual(before);
  });

  test("a line break of CRLF in a file with module lines stays", () => {
    const root = fixture({ "pinned.ts": PINNED.replace(/\n/g, "\r\n") });
    run(root);
    const text = read(root, "pinned.ts");
    expect(text.split("\r\n").length).toBe(PINNED.split("\n").length);
    expect(text).toContain(`sha256: "${sha(A_BYTES)}"`);
  });
});

describe("--check", () => {
  test("it exits 1, writes nothing and names the stale places and the command", () => {
    const root = fixture();
    const r = run(root, ["--check"]);
    expect(r.code).toBe(1);
    expect(r.out).toContain("stale   NOTICES.md: alpha in the notices: 1.0.0 -> 2.0.0");
    expect(r.out).toContain("run bun run pins:sync");
    expect(read(root, "NOTICES.md")).toBe(NOTICES);
    expect(read(root, "pinned.ts")).toBe(PINNED);
  });

  test("it exits 0 after a run that writes", () => {
    const root = fixture();
    run(root);
    expect(run(root, ["--check"]).code).toBe(0);
  });
});

describe("a pin that the command cannot move is an error that writes nothing", () => {
  const cases = [
    ["a configured package that the lockfile does not have", { "config.json": JSON.stringify({ ...CONFIG, notices: [{ file: "NOTICES.md", packages: ["missing"] }] }) }, /the lockfile has no package missing|no place for/],
    ["a notices file with no line for a configured package", { "NOTICES.md": "no versions here\n" }, /no place for alpha in the notices/],
    ["a text pattern that matches nothing", { "README.md": "nothing\n" }, /no place for alpha in the text/],
    ["a constant that the file does not declare", { "pinned.ts": "export const OTHER = 1;\n" }, /no place for ALPHA_VERSION/],
    ["a module line with no sri field", { "pinned.ts": PINNED.replace(', sri: "sha256-AA" },\n  { path: "dist', " },\n  { path: \"dist") }, /has no sri field/],
    ["an installed package.json that is not JSON", { "node_modules/alpha/package.json": "{ nope" }, /package.json of the installed alpha is not valid JSON/],
    ["a text pattern that is not a regular expression", { "config.json": JSON.stringify({ ...CONFIG, texts: [{ file: "README.md", package: "alpha", pattern: "Alpha (" }] }) }, /pattern of alpha in the text is not a regular expression/],
    ["a module pattern that is not a regular expression", { "config.json": JSON.stringify({ ...CONFIG, lines: [{ file: "pinned.ts", package: "alpha", match: "(" }] }) }, /pattern of the modules of alpha is not a regular expression/],
    ["a module pattern that matches no line", { "config.json": JSON.stringify({ ...CONFIG, lines: [{ file: "pinned.ts", package: "alpha", match: "zzz(.)" }] }) }, /no line for the modules of alpha/],
    ["a file of the modules that is not installed", { "node_modules/alpha/a.js": null }, /cannot read/],
    ["an installed package that is not the version of the lockfile", { "node_modules/alpha/package.json": JSON.stringify({ name: "alpha", version: "1.5.0" }) }, /installed alpha is 1\.5\.0 and the lockfile says 2\.0\.0; run bun install first/],
    ["a lockfile that is not JSON", { "bun.lock": "{ not json" }, /not valid JSON/],
    ["a config that is not JSON", { "config.json": "{ nope" }, /config .* is not valid JSON/],
    ["a config with no lockfile key", { "config.json": JSON.stringify({ ...CONFIG, lockfile: undefined }) }, /`lockfile` must name a file/],
    ["a constant of an unknown kind", { "config.json": JSON.stringify({ ...CONFIG, constants: [{ file: "pinned.ts", name: "ALPHA_VERSION", package: "alpha", kind: "md5" }] }) }, /kind md5/],
  ];
  test.each(cases)("%s", (_name, over, message) => {
    const root = fixture(over);
    const r = run(root);
    expect(r.code).toBe(2);
    expect(r.err).toMatch(message);
    expect(r.err).toContain("sync-pins:");
    for (const name of ["NOTICES.md", "README.md", "pinned.ts"]) expect(read(root, name)).toBe(over[name] ?? { "NOTICES.md": NOTICES, "README.md": README, "pinned.ts": PINNED }[name]);
  });

  test("a config file that does not exist fails and does not fall back to a built-in config", () => {
    const root = fixture();
    const r = spawnSync(process.execPath, [SCRIPT, `--root=${root}`, `--config=${join(root, "absent.json")}`], { encoding: "utf8", timeout: LIMIT_MS });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("cannot read the config");
  });

  test("the variable SYNC_PINS_CONFIG names the config when no option does", () => {
    const root = fixture();
    const r = spawnSync(process.execPath, [SCRIPT, `--root=${root}`, "--check"], { encoding: "utf8", timeout: LIMIT_MS, env: { ...process.env, SYNC_PINS_CONFIG: join(root, "config.json") } });
    expect(r.status).toBe(1);
    expect(r.stdout).toContain("stale");
  });
});

describe("this repository", () => {
  test("each pin matches the lockfile: a bump of a pinned package runs `bun run pins:sync`", () => {
    const r = spawnSync(process.execPath, [SCRIPT, "--check"], { encoding: "utf8", timeout: LIMIT_MS });
    expect(r.stdout + r.stderr).toContain("every pin matches the lockfile");
    expect(r.status).toBe(0);
  }, LIMIT_MS);

  test("the script `pins:sync` runs the command, and the contributor document names it in its Dependabot section", () => {
    const pkg = JSON.parse(readFileSync(join(repo, "package.json"), "utf8"));
    expect(pkg.scripts["pins:sync"]).toBe("node scripts/sync-pins.mjs");
    const doc = readFileSync(join(repo, "CONTRIBUTING.md"), "utf8").replace(/\r\n/g, "\n");
    const section = doc.split(/^## /m).find((part) => part.startsWith("Dependabot"));
    expect(section).toBeDefined();
    expect(section).toContain("bun run pins:sync");
  });
});
