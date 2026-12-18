// Tests of scripts/release-guard.mjs. The checks run on fixtures and on fake input and output, so no test needs a
// build, the registry or the release URL. One test serves files from a loopback address.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import {
  checkBuild,
  checkBundles,
  checkChangelog,
  checkPackList,
  checkTarball,
  checkVersionNotPublished,
  defaultFetchAsset,
  entryFilesOf,
  loadRequirements,
  readBundleUrl,
  readTarEntries,
  registryViewArgs,
  runGuard,
} from "../../scripts/release-guard.mjs";

const ROOT = join(import.meta.dir, "..", "..");
const SCRIPT = join(ROOT, "scripts", "release-guard.mjs");
const SPY = join(ROOT, "test", "support", "network-spy.mjs");
const requirements = loadRequirements(join(ROOT, "scripts", "release-requirements.json"));
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

const PKG = {
  name: "@scope/pkg",
  version: "2.0.0",
  main: "./dist/index.js",
  types: "./dist/index.d.ts",
  bin: { tool: "./dist/cli.js" },
  exports: {
    ".": { types: "./dist/index.d.ts", default: "./dist/index.js" },
    "./sub": { types: "./dist/sub/index.d.ts", default: "./dist/sub/index.js" },
    "./package.json": "./package.json",
  },
};

/** A pack list that holds every required file and each entry point of PKG. */
function goodList() {
  return [...requirements.requiredFiles, "dist/index.js", "dist/index.d.ts", "dist/cli.js", "dist/sub/index.js", "dist/sub/index.d.ts"];
}
const everySourceExists = () => true;

describe("entryFilesOf", () => {
  test("lists main, types, bin and every export target once, as packed paths", () => {
    expect(entryFilesOf(PKG)).toEqual(["dist/cli.js", "dist/index.d.ts", "dist/index.js", "dist/sub/index.d.ts", "dist/sub/index.js", "package.json"]);
  });
  test("a bin written as a string counts", () => {
    expect(entryFilesOf({ bin: "./bin/run.js" })).toEqual(["bin/run.js"]);
  });
});

describe("the requirements file", () => {
  test("loads, and a missing file fails loudly with its path", () => {
    expect(requirements.requiredFiles.length).toBeGreaterThan(10);
    expect(() => loadRequirements(join(ROOT, "scripts", "no-such-file.json"))).toThrow(/no-such-file\.json/);
  });
  test("a file with a missing key fails loudly with the key", () => {
    const dir = mkdtempSync(join(tmpdir(), "sciengjs-reqs-"));
    try {
      writeFileSync(join(dir, "r.json"), JSON.stringify({ requiredFiles: [] }));
      expect(() => loadRequirements(join(dir, "r.json"))).toThrow(/forbidden/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("checkPackList", () => {
  const args = (packed, extra = {}) => ({ packed, pkg: PKG, requirements, sourceExists: everySourceExists, ...extra });

  test("a complete list has no problem", () => {
    expect(checkPackList(args(goodList()))).toEqual([]);
  });

  test("an unbuilt tree (12 entries, no dist) names each missing entry point and asset", () => {
    const problems = checkPackList(args(["LICENSE", "README.md", "THIRD_PARTY_NOTICES.md", "package.json"]));
    const missing = problems.filter((p) => p.code === "missing").map((p) => p.path);
    expect(missing).toContain("dist/index.js");
    expect(missing).toContain("dist/sub/index.d.ts");
    expect(missing).toContain("assets/mermaid.min.js");
    expect(missing).toContain("assets/index_bg.wasm");
    expect(missing).toContain("dist/tex/bundles.json");
    expect(missing).toContain("dist/tex/libraries.json");
    expect(missing).toContain("assets/licenses/MPL-2.0.txt");
  });

  test.each([
    ["src/a.ts", "development folder"],
    ["test/unit/a.test.ts", "development folder"],
    ["dist/a.test.js", "test file"],
    ["dist/a.js.map", "source map"],
    ["tsconfig.tsbuildinfo", "build cache"],
    ["scieng-tex-core.sctb", "TeX bundle"],
    [".npmrc", "secret file"],
    ["todo.md", "development document"],
    ["scratch.log", "scratch"],
  ])("a forbidden file %s is named with its reason", (path, reason) => {
    const problems = checkPackList(args([...goodList(), path]));
    const hit = problems.find((p) => p.code === "forbidden" && p.path === path);
    expect(hit).toBeDefined();
    expect(hit.message).toContain(reason);
  });

  test("a build file with no source is an orphan", () => {
    const problems = checkPackList(args([...goodList(), "dist/gone.js", "dist/gone.d.ts"], { sourceExists: (p) => p !== "src/gone.ts" }));
    expect(problems.filter((p) => p.code === "orphan").map((p) => p.path)).toEqual(["dist/gone.js", "dist/gone.d.ts"]);
  });

  test("a data file under dist needs the same file under src", () => {
    const seen = [];
    checkPackList(args(goodList(), { sourceExists: (p) => (seen.push(p), true) }));
    expect(seen).toContain("src/tex/bundles.json");
    expect(seen).toContain("src/index.ts");
  });
});

describe("checkBuild", () => {
  const sources = [
    { path: "src/index.ts", mtimeMs: 1000 },
    { path: "src/a/b.ts", mtimeMs: 1000 },
    { path: "package.json", mtimeMs: 900 },
  ];
  const outputs = new Map([
    ["dist/index.js", 5000],
    ["dist/a/b.js", 5000],
  ]);
  const options = (over = {}) => ({ sources, outputs, requirements, ...over });

  test("a build newer than every source passes", () => {
    expect(checkBuild(options())).toEqual([]);
  });
  test("a missing output file names the source and the output", () => {
    const problems = checkBuild(options({ outputs: new Map([["dist/index.js", 5000]]) }));
    expect(problems).toHaveLength(1);
    expect(problems[0].code).toBe("build-missing");
    expect(problems[0].message).toContain("src/a/b.ts");
    expect(problems[0].message).toContain("dist/a/b.js");
  });
  test("an output older than its source is stale, and the message names both", () => {
    const problems = checkBuild(options({ sources: [{ path: "src/index.ts", mtimeMs: 9000 }, sources[1], sources[2]] }));
    expect(problems.map((p) => p.code)).toEqual(["build-stale"]);
    expect(problems[0].message).toContain("src/index.ts");
  });
  test("a difference inside the timestamp tolerance passes", () => {
    const tolerance = requirements.mtimeToleranceMs;
    expect(checkBuild(options({ sources: [{ path: "src/index.ts", mtimeMs: 5000 + tolerance }, sources[1]] }))).toEqual([]);
    expect(checkBuild(options({ sources: [{ path: "src/index.ts", mtimeMs: 5001 + tolerance }, sources[1]] }))).toHaveLength(1);
  });
  test("a build input newer than the oldest output is stale", () => {
    const problems = checkBuild(options({ sources: [...sources, { path: "tsconfig.build.json", mtimeMs: 8000 }] }));
    expect(problems.map((p) => p.code)).toEqual(["build-stale"]);
    expect(problems[0].message).toContain("tsconfig.build.json");
  });
  test("no output at all gives one problem that tells to run the build", () => {
    const problems = checkBuild(options({ outputs: new Map() }));
    expect(problems.some((p) => /bun run build/.test(p.message))).toBe(true);
  });
});

describe("checkChangelog", () => {
  const log = (body) => `# Changelog\n\nIntro line.\n\n${body}`;
  test("the top released heading equals the version and Unreleased is empty", () => {
    expect(checkChangelog(log("## [Unreleased]\n\n## [2.0.0] - 2026-12-05\n\n### Fixed\n\n- A fix.\n\n## [1.9.0] - 2026-11-01\n\n- Old.\n"), "2.0.0")).toEqual([]);
  });
  test("a changelog with no Unreleased heading passes", () => {
    expect(checkChangelog(log("## [2.0.0] - 2026-12-05\n\n- A fix.\n"), "2.0.0")).toEqual([]);
  });
  test("a top heading for another version fails and names both versions", () => {
    const problems = checkChangelog(log("## [Unreleased]\n\n## [1.9.0] - 2026-11-01\n\n- Old.\n"), "2.0.0");
    expect(problems.map((p) => p.code)).toEqual(["changelog-version"]);
    expect(problems[0].message).toContain("1.9.0");
    expect(problems[0].message).toContain("2.0.0");
  });
  test("content under Unreleased would be lost and fails with the line count", () => {
    const problems = checkChangelog(log("## [Unreleased]\n\n### Added\n\n- An item.\n\n## [2.0.0] - 2026-12-05\n\n- A fix.\n"), "2.0.0");
    expect(problems.map((p) => p.code)).toEqual(["changelog-unreleased"]);
    expect(problems[0].message).toMatch(/2 line/);
  });
  test("a released heading with no date fails", () => {
    expect(checkChangelog(log("## [2.0.0]\n\n- A fix.\n"), "2.0.0").map((p) => p.code)).toEqual(["changelog-date"]);
  });
  test("an empty released section fails", () => {
    expect(checkChangelog(log("## [2.0.0] - 2026-12-05\n\n## [1.9.0] - 2026-11-01\n\n- Old.\n"), "2.0.0").map((p) => p.code)).toEqual(["changelog-empty"]);
  });
  test("a changelog with no released heading fails", () => {
    expect(checkChangelog(log("## [Unreleased]\n\n- Item.\n"), "2.0.0").map((p) => p.code)).toContain("changelog-version");
  });
});

describe("checkVersionNotPublished", () => {
  const lookupOf = (result) => () => result;
  const run = (result, version = "2.0.0") => checkVersionNotPublished({ name: "@scope/pkg", version, lookup: lookupOf(result) });

  test("a version that the registry lacks passes", () => {
    expect(run({ status: 0, stdout: JSON.stringify(["1.0.0", "1.9.0"]), stderr: "" })).toEqual([]);
  });
  test("a version that the registry holds fails", () => {
    const problems = run({ status: 0, stdout: JSON.stringify(["1.0.0", "2.0.0"]), stderr: "" });
    expect(problems.map((p) => p.code)).toEqual(["registry-published"]);
  });
  test("npm answers a single version as a string", () => {
    expect(run({ status: 0, stdout: JSON.stringify("2.0.0"), stderr: "" }).map((p) => p.code)).toEqual(["registry-published"]);
    expect(run({ status: 0, stdout: JSON.stringify("1.0.0"), stderr: "" })).toEqual([]);
  });
  test("E404 means the package was never published", () => {
    expect(run({ status: 1, stdout: "", stderr: "npm error code E404\nnpm error 404 Not Found" })).toEqual([]);
  });
  test("a network failure fails closed with a clear message", () => {
    const problems = run({ status: 1, stdout: "", stderr: "npm error code ENOTFOUND\nnpm error network request failed" });
    expect(problems.map((p) => p.code)).toEqual(["registry-unreadable"]);
    expect(problems[0].message).toMatch(/fails closed|failing closed/);
    expect(problems[0].message).toContain("ENOTFOUND");
  });
  test("an answer that is not JSON fails closed", () => {
    expect(run({ status: 0, stdout: "<html>", stderr: "" }).map((p) => p.code)).toEqual(["registry-unreadable"]);
  });
  test("a lookup that throws fails closed", () => {
    const problems = checkVersionNotPublished({ name: "@scope/pkg", version: "2.0.0", lookup: () => { throw new Error("spawn failed"); } });
    expect(problems.map((p) => p.code)).toEqual(["registry-unreadable"]);
  });
  test("a name or a version that is not a plain value fails before any lookup", () => {
    let called = false;
    const lookup = () => ((called = true), { status: 0, stdout: "[]", stderr: "" });
    expect(checkVersionNotPublished({ name: "x; rm", version: "2.0.0", lookup }).map((p) => p.code)).toEqual(["registry-input"]);
    expect(checkVersionNotPublished({ name: "pkg", version: "2.0.0 && x", lookup }).map((p) => p.code)).toEqual(["registry-input"]);
    expect(called).toBe(false);
  });
});

describe("checkBundles", () => {
  const files = { "a.sctb": Buffer.from("alpha"), "b.sctb": Buffer.from("bravo bravo") };
  const pins = Object.entries(files).map(([file, bytes]) => ({ name: file, file, sha256: sha256(bytes), bytes: bytes.length }));
  const fakeFetch = (served) => async (url) => {
    const name = url.split("/").pop();
    const bytes = served[name];
    if (bytes === undefined) return { status: 404, bytes: 0, sha256: "" };
    return { status: 200, bytes: bytes.length, sha256: sha256(bytes) };
  };
  const run = (over = {}) => checkBundles({ pins, baseUrl: "https://example.test/v/2.0.0/", fetchAsset: fakeFetch(files), ...over });

  test("every bundle at the right size and sha256 passes", async () => {
    expect(await run()).toEqual([]);
  });
  test("a missing asset fails and names the file and the URL", async () => {
    const problems = await run({ fetchAsset: fakeFetch({ "a.sctb": files["a.sctb"] }) });
    expect(problems).toHaveLength(1);
    expect(problems[0].code).toBe("bundle-missing");
    expect(problems[0].message).toContain("b.sctb");
    expect(problems[0].message).toContain("https://example.test/v/2.0.0/b.sctb");
  });
  test("a wrong size fails and names both sizes", async () => {
    const problems = await run({ fetchAsset: fakeFetch({ ...files, "a.sctb": Buffer.from("alphaX") }) });
    expect(problems.map((p) => p.code)).toEqual(["bundle-size"]);
    expect(problems[0].message).toContain("a.sctb");
    expect(problems[0].message).toContain("6");
    expect(problems[0].message).toContain("5");
  });
  test("a wrong sha256 at the right size fails", async () => {
    const problems = await run({ fetchAsset: fakeFetch({ ...files, "a.sctb": Buffer.from("ALPHA") }) });
    expect(problems.map((p) => p.code)).toEqual(["bundle-sha256"]);
  });
  test("a read error fails for that file only", async () => {
    const fetchAsset = async (url) => {
      if (url.endsWith("a.sctb")) throw new Error("socket hang up");
      return fakeFetch(files)(url);
    };
    const problems = await run({ fetchAsset });
    expect(problems.map((p) => p.code)).toEqual(["bundle-unreadable"]);
    expect(problems[0].message).toContain("socket hang up");
  });
  test("the base URL takes the version", async () => {
    const seen = [];
    await checkBundles({ pins, baseUrl: "https://example.test/v{version}/", version: "2.0.0", fetchAsset: async (url) => (seen.push(url), fakeFetch(files)(url)) });
    expect(seen).toEqual(["https://example.test/v2.0.0/a.sctb", "https://example.test/v2.0.0/b.sctb"]);
  });
  test("a pin list of release sources gives its own codes and names the source, not a bundle", async () => {
    const dtx = Buffer.from("source");
    const sourcePins = [{ name: "xcolor", file: "xcolor.dtx", sha256: sha256(dtx), bytes: dtx.length }];
    const base = { pins: sourcePins, baseUrl: "https://example.test/v/2.0.0/", kind: "source" };
    expect(await checkBundles({ ...base, fetchAsset: fakeFetch({ "xcolor.dtx": dtx }) })).toEqual([]);
    const missing = await checkBundles({ ...base, fetchAsset: fakeFetch({}) });
    expect(missing.map((p) => p.code)).toEqual(["source-missing"]);
    expect(missing[0].message).toContain("release source");
    expect(missing[0].message).not.toContain("TeX bundle");
    expect((await checkBundles({ ...base, fetchAsset: fakeFetch({ "xcolor.dtx": Buffer.from("sourcX") }) })).map((p) => p.code)).toEqual(["source-sha256"]);
    expect((await checkBundles({ ...base, fetchAsset: fakeFetch({ "xcolor.dtx": Buffer.from("sources") }) })).map((p) => p.code)).toEqual(["source-size"]);
    expect((await checkBundles({ ...base, pins: [] , fetchAsset: fakeFetch({}) }))[0].code).toBe("source-pins");
  });
  test("a pin list that is not a list, or holds a bad entry, fails", async () => {
    expect((await run({ pins: {} }))[0].code).toBe("bundle-pins");
    expect((await run({ pins: [{ file: "../x", sha256: "00", bytes: 1 }] }))[0].code).toBe("bundle-pins");
    expect((await run({ pins: [] }))[0].code).toBe("bundle-pins");
  });
});

describe("defaultFetchAsset against a loopback server", () => {
  const big = Buffer.alloc(200000, 7);
  let server;
  let base;
  beforeAll(async () => {
    server = createServer((request, response) => {
      if (request.url === "/ok.bin") response.end(Buffer.from("hello"));
      else if (request.url === "/moved.bin") {
        response.writeHead(302, { location: "/ok.bin" });
        response.end();
      } else if (request.url === "/big.bin") response.end(big);
      else {
        response.writeHead(404);
        response.end("no");
      }
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${server.address().port}`;
  });
  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  test("returns the status, the size and the sha256 of the body", async () => {
    expect(await defaultFetchAsset(`${base}/ok.bin`, { maxBytes: 1000, timeoutMs: 5000 })).toEqual({ status: 200, bytes: 5, sha256: sha256(Buffer.from("hello")) });
  });
  test("follows a redirect", async () => {
    expect((await defaultFetchAsset(`${base}/moved.bin`, { maxBytes: 1000, timeoutMs: 5000 })).sha256).toBe(sha256(Buffer.from("hello")));
  });
  test("reports a 404", async () => {
    expect((await defaultFetchAsset(`${base}/none.bin`, { maxBytes: 1000, timeoutMs: 5000 })).status).toBe(404);
  });
  test("stops reading a body that is larger than the pinned size", async () => {
    const result = await defaultFetchAsset(`${base}/big.bin`, { maxBytes: 1000, timeoutMs: 5000 });
    expect(result.status).toBe(200);
    expect(result.truncated).toBe(true);
    expect(result.bytes).toBeGreaterThan(1000);
  });
});

/** Writes a minimal tar archive. A path over 100 characters goes in a pax header. */
function makeTar(entries) {
  const blocks = [];
  const header = (name, size, type) => {
    const block = Buffer.alloc(512);
    block.write(name.slice(0, 100), 0, "utf8");
    block.write("0000644\0", 100);
    block.write("0000000\0", 108);
    block.write("0000000\0", 116);
    block.write(`${size.toString(8).padStart(11, "0")}\0`, 124);
    block.write("00000000000\0", 136);
    block.write("        ", 148);
    block.write(type, 156);
    block.write("ustar\0" + "00", 257);
    let sum = 0;
    for (const byte of block) sum += byte;
    block.write(`${sum.toString(8).padStart(6, "0")}\0 `, 148);
    return block;
  };
  const body = (data) => [data, Buffer.alloc((512 - (data.length % 512)) % 512)];
  for (const [path, data] of entries) {
    if (path.length > 100) {
      const record = ` path=${path}\n`;
      const length = String(record.length + String(record.length).length);
      const text = Buffer.from(`${length}${record}`);
      blocks.push(header("PaxHeader", text.length, "x"), ...body(text));
    }
    blocks.push(header(path, data.length, "0"), ...body(data));
  }
  blocks.push(Buffer.alloc(1024));
  return gzipSync(Buffer.concat(blocks));
}

describe("readTarEntries", () => {
  test("lists the files of a tarball without the package/ prefix, with sizes and bytes", () => {
    const entries = readTarEntries(makeTar([["package/package.json", Buffer.from('{"a":1}')], ["package/dist/index.js", Buffer.from("x")]]));
    expect(entries.map((e) => [e.path, e.size])).toEqual([["package.json", 7], ["dist/index.js", 1]]);
    expect(entries[0].data.toString()).toBe('{"a":1}');
  });
  test("reads a long path from a pax header", () => {
    const long = `package/dist/${"deep/".repeat(30)}file.js`;
    expect(readTarEntries(makeTar([[long, Buffer.from("x")]]))[0].path).toBe(long.slice("package/".length));
  });
  test("a buffer that is not a gzip tarball throws", () => {
    expect(() => readTarEntries(Buffer.from("not a tarball"))).toThrow();
  });
});

describe("checkTarball", () => {
  const pins = Buffer.from('[{"file":"a.sctb"}]');
  const tarOf = (version = "2.0.0", bundle = pins, extra = []) =>
    readTarEntries(makeTar([["package/package.json", Buffer.from(JSON.stringify({ name: PKG.name, version }))], ["package/dist/tex/bundles.json", bundle], ...extra]));
  const run = (tarEntries, over = {}) => checkTarball({ tarEntries, packed: ["package.json", "dist/tex/bundles.json"], pkg: PKG, sourcePins: pins, shippedPinsPath: requirements.shippedBundlePins, ...over });

  test("a tarball that equals the dry-run list, the version and the pins passes", () => {
    expect(run(tarOf())).toEqual([]);
  });
  test("a file that the dry run lacks, and a file that the tarball lacks, fail", () => {
    const extra = run(tarOf("2.0.0", pins, [["package/dist/extra.js", Buffer.from("x")]]));
    expect(extra.map((p) => [p.code, p.path])).toEqual([["tarball-extra", "dist/extra.js"]]);
    const lacking = run(tarOf(), { packed: ["package.json", "dist/tex/bundles.json", "dist/index.js"] });
    expect(lacking.map((p) => [p.code, p.path])).toEqual([["tarball-lacks", "dist/index.js"]]);
  });
  test("another version in the tarball fails", () => {
    expect(run(tarOf("1.0.0")).map((p) => p.code)).toEqual(["tarball-version"]);
  });
  test("a pin list that tsc wrote with another layout is the same list", () => {
    const reformatted = Buffer.from(JSON.stringify(JSON.parse(pins.toString()), null, 4));
    expect(run(tarOf("2.0.0", reformatted))).toEqual([]);
  });
  test("a pin list that differs from src/tex/bundles.json fails", () => {
    expect(run(tarOf("2.0.0", Buffer.from("[]"))).map((p) => p.code)).toEqual(["tarball-pins"]);
  });
  test("a tarball with no package.json fails", () => {
    const entries = readTarEntries(makeTar([["package/dist/x.js", Buffer.from("x")]]));
    expect(run(entries).map((p) => p.code)).toContain("tarball-manifest");
  });
});

/** Fake input and output for runGuard: every check passes until a test breaks one. */
function fakeIo(over = {}) {
  const calls = [];
  const bundle = Buffer.from("bundle bytes");
  const pins = JSON.stringify([{ name: "core", file: "core.sctb", sha256: sha256(bundle), bytes: bundle.length }]);
  const dtx = Buffer.from("source of the name tables");
  const sourcePins = JSON.stringify([{ name: "xcolor", file: "xcolor.dtx", sha256: sha256(dtx), bytes: dtx.length }]);
  const io = {
    calls,
    readText: (path) => {
      if (path === "package.json") return JSON.stringify({ name: "@scope/pkg", version: "2.0.0", main: "./dist/index.js", types: "./dist/index.d.ts" });
      if (path === "CHANGELOG.md") return "# Changelog\n\n## [Unreleased]\n\n## [2.0.0] - 2026-12-05\n\n- Fix.\n";
      if (path === "src/tex/bundles.json" || path === "dist/tex/bundles.json") return pins;
      if (path === requirements.sourcePins) return sourcePins;
      throw new Error(`unexpected read ${path}`);
    },
    listFiles: (folder) => (folder === "src" ? [{ path: "src/index.ts", mtimeMs: 1 }] : [{ path: "dist/index.js", mtimeMs: 9 }]),
    mtime: () => 1,
    sourceExists: () => true,
    packDryRun: () => ["package.json", "dist/index.js", "dist/index.d.ts", ...requirements.requiredFiles],
    git: (args) => (calls.push(["git", ...args]), args[0] === "status" ? "" : args[0] === "cat-file" ? "tag\n" : "abc123\n"),
    npmView: () => (calls.push(["npmView"]), { status: 0, stdout: '["1.0.0"]', stderr: "" }),
    npmViewLatest: () => (calls.push(["npmViewLatest"]), { status: 0, stdout: "2.0.0\n", stderr: "" }),
    fetchAsset: async (url) => {
      calls.push(["fetch", url]);
      const body = url.endsWith("/xcolor.dtx") ? dtx : bundle;
      return { status: 200, bytes: body.length, sha256: sha256(body) };
    },
    bundleUrl: async (version) => (calls.push(["bundleUrl", version]), `https://example.test/rel/v${version}/`),
    ...over,
  };
  return io;
}
const guard = (io, argv = []) => runGuard({ root: "/fixture", argv, io, requirements });

describe("runGuard", () => {
  test("every check passes: ok, and the output names each check", async () => {
    const io = fakeIo();
    const { ok, lines } = await guard(io);
    expect(ok).toBe(true);
    const text = lines.join("\n");
    for (const word of ["git", "build", "pack", "changelog", "registry", "bundles", "sources"]) expect(text).toContain(word);
    expect(io.calls.some((c) => c[0] === "fetch")).toBe(true);
  });

  test("a pin list that tsc wrote with another layout passes", async () => {
    const base = fakeIo();
    const io = fakeIo({ readText: (path) => (path === "dist/tex/bundles.json" ? JSON.stringify(JSON.parse(base.readText(path)), null, 4) : base.readText(path)) });
    expect((await guard(io)).ok).toBe(true);
  });

  test("a list of many problems of one check shows the first lines and the count", async () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ path: `src/f${i}.ts`, mtimeMs: 1 }));
    const { lines } = await guard(fakeIo({ listFiles: (folder) => (folder === "src" ? many : []) }), ["--build-only"]);
    const build = lines.filter((line) => line.startsWith("FAIL  build"));
    expect(build.length).toBeLessThan(20);
    expect(build.at(-1)).toMatch(/and \d+ more problems/);
  });

  test("a local problem is reported and the network is not asked", async () => {
    const io = fakeIo({ packDryRun: () => ["package.json"] });
    const { ok, lines } = await guard(io);
    expect(ok).toBe(false);
    expect(lines.join("\n")).toContain("dist/index.js");
    expect(lines.join("\n")).toMatch(/network checks did not run/);
    expect(io.calls.some((c) => c[0] === "npmView" || c[0] === "fetch")).toBe(false);
  });

  test("a registry that holds the version fails and the bundle check still runs", async () => {
    const io = fakeIo({ npmView: () => ({ status: 0, stdout: '["2.0.0"]', stderr: "" }) });
    const { ok, lines } = await guard(io);
    expect(ok).toBe(false);
    expect(lines.join("\n")).toContain("already on the registry");
    expect(io.calls.some((c) => c[0] === "fetch")).toBe(true);
  });

  test("the bundles are read at the URL that the engine gives for the version, not at a URL of the guard", async () => {
    const io = fakeIo();
    await guard(io);
    expect(io.calls.filter((c) => c[0] === "bundleUrl")).toEqual([["bundleUrl", "2.0.0"]]);
    expect(io.calls.filter((c) => c[0] === "fetch")).toEqual([
      ["fetch", "https://example.test/rel/v2.0.0/core.sctb"],
      ["fetch", "https://example.test/rel/v2.0.0/xcolor.dtx"],
    ]);
  });

  test("the release source is read at the release URL like a bundle, and the output names the check", async () => {
    const io = fakeIo();
    const { ok, lines } = await guard(io);
    expect(ok).toBe(true);
    expect(io.calls.filter((c) => c[0] === "fetch").map((c) => c[1])).toContain("https://example.test/rel/v2.0.0/xcolor.dtx");
    expect(lines.join("\n")).toMatch(/sources.*1 release sources? (is|are) at the release URL/);
  });

  test("a release source that is missing at the release URL fails and names the file", async () => {
    const io = fakeIo({
      fetchAsset: async (url) => (url.endsWith("/xcolor.dtx") ? { status: 404, bytes: 0, sha256: "" } : { status: 200, bytes: 12, sha256: sha256(Buffer.from("bundle bytes")) }),
    });
    const { ok, lines } = await guard(io);
    expect(ok).toBe(false);
    const text = lines.join("\n");
    expect(text).toContain("xcolor.dtx");
    expect(text).toContain("upload it to the release");
  });

  test("a release source with a wrong sha256 fails, and the bundles still pass", async () => {
    const io = fakeIo({ fetchAsset: async (url) => (url.endsWith("/xcolor.dtx") ? { status: 200, bytes: 25, sha256: "0".repeat(64) } : { status: 200, bytes: 12, sha256: sha256(Buffer.from("bundle bytes")) }) });
    const { ok, lines } = await guard(io);
    expect(ok).toBe(false);
    const text = lines.join("\n");
    expect(text).toContain("xcolor.dtx");
    expect(text).toMatch(/bundles.*1 TeX bundles are at the release URL/);
  });

  test("a pin file of the release sources that cannot be read fails with its path", async () => {
    const io = fakeIo({
      readText: (path) => {
        if (path === requirements.sourcePins) throw new Error("ENOENT");
        return fakeIo().readText(path);
      },
    });
    const { ok, lines } = await guard(io);
    expect(ok).toBe(false);
    expect(lines.join("\n")).toContain(requirements.sourcePins);
  });

  test("a URL that the engine cannot give fails the guard and fetches nothing", async () => {
    const io = fakeIo({ bundleUrl: async () => { throw new Error("dist/config.js does not exist; run the build first"); } });
    const { ok, lines } = await guard(io);
    expect(ok).toBe(false);
    expect(lines.join("\n")).toContain("dist/config.js");
    expect(io.calls.some((c) => c[0] === "fetch")).toBe(false);
  });

  test("the option --bundle-url replaces the URL of the engine", async () => {
    const io = fakeIo();
    await guard(io, ["--bundle-url", "https://mirror.test/v{version}/"]);
    expect(io.calls.some((c) => c[0] === "bundleUrl")).toBe(false);
    expect(io.calls.filter((c) => c[0] === "fetch")).toEqual([
      ["fetch", "https://mirror.test/v2.0.0/core.sctb"],
      ["fetch", "https://mirror.test/v2.0.0/xcolor.dtx"],
    ]);
  });

  test("a missing release asset fails and names the file", async () => {
    const io = fakeIo({ fetchAsset: async () => ({ status: 404, bytes: 0, sha256: "" }) });
    const { ok, lines } = await guard(io);
    expect(ok).toBe(false);
    expect(lines.join("\n")).toContain("core.sctb");
  });

  test("the tag must point at HEAD and the tree must be clean", async () => {
    const wrongTag = fakeIo({ git: (args) => (args[0] === "status" ? "" : args[0] === "cat-file" ? "tag\n" : args.join(" ").includes("HEAD") ? "head111\n" : "tag222\n") });
    expect((await guard(wrongTag)).lines.join("\n")).toMatch(/tag v2\.0\.0.*HEAD|HEAD.*tag v2\.0\.0/s);
    const dirty = fakeIo({ git: (args) => (args[0] === "status" ? " M src/index.ts\n" : "abc\n") });
    expect((await guard(dirty)).lines.join("\n")).toContain("src/index.ts");
  });

  test("a lightweight tag fails, and the message tells how to make an annotated tag", async () => {
    const io = fakeIo({ git: (args) => (args[0] === "status" ? "" : args[0] === "cat-file" ? "commit\n" : "abc123\n") });
    const { ok, lines } = await guard(io);
    expect(ok).toBe(false);
    expect(lines.join("\n")).toMatch(/v2\.0\.0 is a lightweight tag.*git tag -a/s);
  });

  test("the guard asks git for the kind of the tag of this version, and for nothing else about it", async () => {
    const io = fakeIo();
    await guard(io);
    expect(io.calls.filter((c) => c[0] === "git" && c[1] === "cat-file")).toEqual([["git", "cat-file", "-t", "v2.0.0"]]);
  });

  test("a tag that does not exist is reported once, as missing, and git is not asked for its kind", async () => {
    const io = fakeIo({ git: (args) => { if (args.join(" ").includes("v2.0.0")) throw new Error("unknown revision"); return args[0] === "status" ? "" : "abc\n"; } });
    const { lines } = await guard(io);
    expect(lines.filter((line) => line.includes("does not exist"))).toHaveLength(1);
    expect(lines.join("\n")).not.toContain("lightweight");
  });

  test("a missing tag fails", async () => {
    const io = fakeIo({ git: (args) => { if (args.join(" ").includes("v2.0.0")) throw new Error("unknown revision"); return args[0] === "status" ? "" : "abc\n"; } });
    const { ok, lines } = await guard(io);
    expect(ok).toBe(false);
    expect(lines.join("\n")).toContain("v2.0.0");
  });

  test("--build-only runs the pack and build checks and nothing else", async () => {
    const io = fakeIo({ git: () => { throw new Error("git must not run"); }, readText: (path) => { if (path === "package.json") return JSON.stringify({ name: "@scope/pkg", version: "2.0.0", main: "./dist/index.js" }); if (path === "dist/tex/bundles.json" || path === "src/tex/bundles.json") return "[]"; throw new Error(`unexpected read ${path}`); } });
    const { ok } = await guard(io, ["--build-only"]);
    expect(ok).toBe(true);
    expect(io.calls).toEqual([]);
  });

  test("a stale build fails with the stale file", async () => {
    const io = fakeIo({ listFiles: (folder) => (folder === "src" ? [{ path: "src/index.ts", mtimeMs: 99999 }] : [{ path: "dist/index.js", mtimeMs: 9 }]) });
    const { ok, lines } = await guard(io);
    expect(ok).toBe(false);
    expect(lines.join("\n")).toContain("src/index.ts");
  });

  test("a wrong argument fails with the usage", async () => {
    const { ok, lines } = await guard(fakeIo(), ["--nonsense"]);
    expect(ok).toBe(false);
    expect(lines.join("\n")).toMatch(/usage/i);
  });

  test("the failure footer names the release procedure", async () => {
    const { lines } = await guard(fakeIo({ packDryRun: () => [] }));
    expect(lines.join("\n")).toContain(requirements.procedure);
  });
});

describe("runGuard with a tarball", () => {
  const manifest = Buffer.from(JSON.stringify({ name: "@scope/pkg", version: "2.0.0" }));
  const pinsText = Buffer.from(fakeIo().readText("src/tex/bundles.json"));
  const tarFor = (extra = []) => makeTar([["package/package.json", manifest], ["package/dist/tex/bundles.json", pinsText], ...extra]);
  const withTar = (tar) => fakeIo({ readBinary: () => tar, packDryRun: () => ["package.json", "dist/tex/bundles.json", "dist/index.js", "dist/index.d.ts", ...requirements.requiredFiles] });

  test("a tarball that differs from the tree fails and names the file", async () => {
    const { ok, lines } = await guard(withTar(tarFor()), ["pkg.tgz"]);
    expect(ok).toBe(false);
    expect(lines.join("\n")).toContain("dist/index.js");
  });
  test("the output gives the shasum of the tarball for the registry check", async () => {
    const files = ["package.json", "dist/tex/bundles.json", "dist/index.js", "dist/index.d.ts", "LICENSE"];
    const entries = files.map((f) => [`package/${f}`, f === "package.json" ? manifest : f === "dist/tex/bundles.json" ? pinsText : Buffer.from("x")]);
    const tar = makeTar(entries);
    const io = fakeIo({ readBinary: () => tar, packDryRun: () => files, listFiles: fakeIo().listFiles });
    const small = { ...requirements, requiredFiles: ["LICENSE"] };
    const { ok, lines } = await runGuard({ root: "/fixture", argv: ["pkg.tgz"], io, requirements: small });
    expect(lines.join("\n")).toContain(createHash("sha1").update(tar).digest("hex"));
    expect(ok).toBe(true);
  });
});

describe("runGuard --after-publish", () => {
  const tar = makeTar([["package/package.json", Buffer.from("{}")]]);
  const shasum = createHash("sha1").update(tar).digest("hex");
  const integrity = `sha512-${createHash("sha512").update(tar).digest("base64")}`;
  const registry = (dist, status = 0) => fakeIo({ readBinary: () => tar, npmViewDist: () => ({ status, stdout: JSON.stringify(dist), stderr: status ? "npm error code ENOTFOUND" : "" }) });

  test("the registry shasum and integrity equal the local tarball", async () => {
    const { ok, lines } = await guard(registry({ shasum, integrity }), ["--after-publish", "pkg.tgz"]);
    expect(ok).toBe(true);
    expect(lines.join("\n")).toContain(shasum);
  });
  test("another shasum fails and names both", async () => {
    const { ok, lines } = await guard(registry({ shasum: "0".repeat(40), integrity }), ["--after-publish", "pkg.tgz"]);
    expect(ok).toBe(false);
    expect(lines.join("\n")).toContain(shasum);
    expect(lines.join("\n")).toContain("0".repeat(40));
  });
  test("another integrity value fails", async () => {
    expect((await guard(registry({ shasum, integrity: "sha512-AAAA" }), ["--after-publish", "pkg.tgz"])).ok).toBe(false);
  });
  test("a registry that cannot be read fails closed", async () => {
    const { ok, lines } = await guard(registry({}, 1), ["--after-publish", "pkg.tgz"]);
    expect(ok).toBe(false);
    expect(lines.join("\n")).toContain("ENOTFOUND");
  });
  test("the latest tag of the registry must name the released version", async () => {
    const io = fakeIo({ readBinary: () => tar, npmViewDist: () => ({ status: 0, stdout: JSON.stringify({ shasum, integrity }), stderr: "" }), npmViewLatest: () => ({ status: 0, stdout: "1.0.8\n", stderr: "" }) });
    const { ok, lines } = await guard(io, ["--after-publish", "pkg.tgz"]);
    expect(ok).toBe(false);
    expect(lines.join("\n")).toMatch(/latest.*1\.0\.8.*2\.0\.0/s);
  });
  test("a latest tag that cannot be read fails closed, and the release stays open", async () => {
    const io = fakeIo({ readBinary: () => tar, npmViewDist: () => ({ status: 0, stdout: JSON.stringify({ shasum, integrity }), stderr: "" }), npmViewLatest: () => ({ status: 1, stdout: "", stderr: "npm error code E503" }) });
    const { ok, lines } = await guard(io, ["--after-publish", "pkg.tgz"]);
    expect(ok).toBe(false);
    expect(lines.join("\n")).toMatch(/E503.*fails closed|fails closed.*E503/s);
  });
  test("a good registry names the version as latest in the report", async () => {
    const { lines } = await guard(registry({ shasum, integrity }), ["--after-publish", "pkg.tgz"]);
    expect(lines.join("\n")).toContain("latest is 2.0.0");
  });
  test("the option needs a tarball", async () => {
    expect((await guard(registry({ shasum, integrity }), ["--after-publish"])).ok).toBe(false);
  });
});

describe("the command line", () => {
  let fixture;
  beforeAll(() => {
    fixture = mkdtempSync(join(tmpdir(), "sciengjs-release-guard-"));
    mkdirSync(join(fixture, "src"));
    mkdirSync(join(fixture, "scripts"));
    writeFileSync(join(fixture, "src", "index.ts"), "export const a = 1;\n");
    writeFileSync(join(fixture, "package.json"), JSON.stringify({ name: "fixture-pkg", version: "0.0.1", main: "./dist/index.js", files: ["dist"] }));
    writeFileSync(join(fixture, "README.md"), "x\n");
    writeFileSync(join(fixture, "LICENSE"), "x\n");
  });
  afterAll(() => {
    rmSync(fixture, { recursive: true, force: true, maxRetries: 5 });
  });

  test("an unbuilt checkout exits 1 and names the missing entry point, with no registry call", () => {
    const result = spawnSync(process.execPath, [SCRIPT, "--build-only", "--root", fixture, "--requirements", join(ROOT, "scripts", "release-requirements.json")], {
      encoding: "utf8",
      env: { ...process.env, npm_config_cache: join(fixture, "npm-cache"), npm_config_loglevel: "error" },
      timeout: 60000,
    });
    expect(result.status).toBe(1);
    expect(`${result.stdout}${result.stderr}`).toContain("dist/index.js");
    expect(`${result.stdout}${result.stderr}`).toContain("bun run build");
  }, 90000);

  test("an unreadable requirements file exits 1 and names the path", () => {
    const result = spawnSync(process.execPath, [SCRIPT, "--root", fixture, "--requirements", join(fixture, "none.json")], { encoding: "utf8", timeout: 30000 });
    expect(result.status).toBe(1);
    expect(`${result.stdout}${result.stderr}`).toContain("none.json");
  });
});

describe("readBundleUrl", () => {
  let dir;
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "sciengjs-bundle-url-"));
    mkdirSync(join(dir, "dist"));
    writeFileSync(
      join(dir, "dist", "config.js"),
      [
        "export const defaultTexBundleUrl = (version) => 'https://example.test/r/v' + version + '/';",
        "export const notAFunction = 3;",
        "export const plain = () => 'http://example.test/';",
        "",
      ].join("\n"),
    );
  });
  afterAll(() => {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  });
  const reqs = (over = {}) => ({ bundleUrlModule: "dist/config.js", bundleUrlExport: "defaultTexBundleUrl", ...over });

  test("returns what the function of the built module gives for the version", async () => {
    expect(await readBundleUrl({ root: dir, requirements: reqs(), version: "3.1.4" })).toBe("https://example.test/r/v3.1.4/");
  });
  test("a module that is not built fails and says to build", async () => {
    await expect(readBundleUrl({ root: dir, requirements: reqs({ bundleUrlModule: "dist/none.js" }), version: "1.0.0" })).rejects.toThrow(/dist\/none\.js does not exist; run the build first/);
  });
  test("an export that is not a function fails and names the export", async () => {
    await expect(readBundleUrl({ root: dir, requirements: reqs({ bundleUrlExport: "notAFunction" }), version: "1.0.0" })).rejects.toThrow(/exports no function notAFunction/);
    await expect(readBundleUrl({ root: dir, requirements: reqs({ bundleUrlExport: "missing" }), version: "1.0.0" })).rejects.toThrow(/exports no function missing/);
  });
  test("a URL that is not https fails", async () => {
    await expect(readBundleUrl({ root: dir, requirements: reqs({ bundleUrlExport: "plain" }), version: "1.0.0" })).rejects.toThrow(/not an https URL/);
  });
});

describe("--build-only makes no network call", () => {
  let fixture;
  let requirementsFile;
  /** Runs a script with node under the network spy. Returns the result and the lines that the spy wrote. */
  const run = (script, args, spyScript) => {
    const log = join(fixture, `spy-${Math.random().toString(36).slice(2)}.log`);
    const result = spawnSync("node", [script, ...args], {
      encoding: "utf8",
      cwd: fixture,
      env: {
        ...process.env,
        NODE_OPTIONS: `--import=${pathToFileURL(SPY).href}`,
        SCIENG_SPY_LOG: log,
        SCIENG_SPY_SCRIPT: spyScript,
        npm_config_cache: join(fixture, "npm-cache"),
        npm_config_loglevel: "error",
      },
      timeout: 110000,
    });
    const lines = existsSync(log) ? readFileSync(log, "utf8").split("\n").filter(Boolean) : [];
    return { result, lines };
  };

  beforeAll(() => {
    fixture = mkdtempSync(join(tmpdir(), "sciengjs-release-guard-net-"));
    for (const folder of ["src", "src/tex", "dist", "scripts"]) mkdirSync(join(fixture, folder));
    writeFileSync(join(fixture, "package.json"), JSON.stringify({ name: "fixture-pkg", version: "0.0.1", main: "./dist/index.js", types: "./dist/index.d.ts", files: ["dist"] }));
    writeFileSync(join(fixture, "README.md"), "x\n");
    writeFileSync(join(fixture, "LICENSE"), "x\n");
    writeFileSync(join(fixture, "src", "index.ts"), "export const a = 1;\n");
    writeFileSync(join(fixture, "src", "tex", "bundles.json"), "[]");
    writeFileSync(join(fixture, "dist", "index.js"), "export const a = 1;\n");
    writeFileSync(join(fixture, "dist", "index.d.ts"), "export declare const a = 1;\n");
    const later = new Date(Date.now() + 10000);
    utimesSync(join(fixture, "dist", "index.js"), later, later);
    utimesSync(join(fixture, "dist", "index.d.ts"), later, later);
    requirementsFile = join(fixture, "requirements.json");
    writeFileSync(
      requirementsFile,
      JSON.stringify({ ...requirements, buildInputs: ["package.json"], requiredFiles: ["LICENSE", "README.md", "package.json", "dist/index.js", "dist/index.d.ts"], forbidden: [] }),
    );
    writeFileSync(
      join(fixture, "scripts", "probe-network.mjs"),
      [
        'import net from "node:net";',
        'import { execFileSync } from "node:child_process";',
        'try { net.connect(1, "127.0.0.1"); } catch {}',
        'try { await fetch("http://127.0.0.1:1/"); } catch {}',
        'try { execFileSync(process.execPath, ["-e", ""]); } catch {}',
        "",
      ].join("\n"),
    );
  });
  afterAll(() => {
    rmSync(fixture, { recursive: true, force: true, maxRetries: 5 });
  });

  test("the spy sees a socket, a fetch and a child process, so an empty log means something", () => {
    const { lines } = run(join(fixture, "scripts", "probe-network.mjs"), [], "probe-network.mjs");
    const kinds = lines.map((line) => line.split(" ")[1]);
    expect(kinds).toContain("connect");
    expect(kinds).toContain("fetch");
    expect(kinds).toContain("spawn");
  }, 120000);

  test("a built tree passes, and the only child process is the dry run of npm pack", () => {
    const { result, lines } = run(SCRIPT, ["--build-only", "--root", fixture, "--requirements", requirementsFile], "release-guard.mjs");
    expect(`${result.stdout}${result.stderr}`).toContain("ok    pack:");
    expect(result.status).toBe(0);
    const network = lines.filter((line) => /^\d+ (connect|lookup|fetch)$/.test(line));
    expect(network).toEqual([]);
    const spawned = lines.filter((line) => /^\d+ spawn /.test(line)).map((line) => line.replace(/^\d+ spawn /, ""));
    expect(spawned.length).toBeGreaterThan(0);
    for (const command of spawned) expect(command).toMatch(/^npm pack --dry-run /);
  }, 120000);
});

describe("the reads of the registry", () => {
  // npm can serve its cached copy of the registry entry for some minutes. A read just after a publish must not see
  // the copy from before the publish, so every read asks the registry again.
  test("each read asks the registry again and prints errors only", () => {
    const reads = [
      registryViewArgs("@danielsimonjr/sciengjs", "versions", true),
      registryViewArgs("@danielsimonjr/sciengjs@1.3.2", "dist", true),
      registryViewArgs("@danielsimonjr/sciengjs", "dist-tags.latest", false),
    ];
    for (const args of reads) {
      expect(args.slice(0, 1)).toEqual(["view"]);
      expect(args).toContain("--prefer-online");
      expect(args).toContain("--loglevel=error");
    }
    expect(reads[0]).toEqual(["view", "@danielsimonjr/sciengjs", "versions", "--json", "--prefer-online", "--loglevel=error"]);
    expect(reads[2]).not.toContain("--json");
  });
});
