#!/usr/bin/env node
// Refuses a release that is not safe. It runs before `npm publish`, as the script `check:release` and as the
// lifecycle script `prepublishOnly`. The steps of the release are in the file that the requirements name
// (key "procedure" in scripts/release-requirements.json).
//
// Local checks run first. When one fails, the network checks do not run.
//   git       the tracked files are unchanged and the tag v<version> points at HEAD.
//   build     each file of src/ has a build file that is not older than its source.
//   pack      `npm pack --dry-run --json` lists every required file and no forbidden file. A build file with no
//             source is an orphan. The shipped list of TeX bundles equals src/tex/bundles.json.
//   changelog the top released heading of CHANGELOG.md names the version, and Unreleased holds no entry.
//   tarball   (with a tarball path) the tarball holds the same files as the dry run, the same version and the
//             same list of TeX bundles.
// Network checks:
//   registry  the version is not on the registry. A failed lookup fails the guard.
//   bundles   each TeX bundle of the list is at the release URL of the version, with the pinned size and sha256.
//   sources   each release source (a file that the release carries beside the bundles, such as xcolor.dtx) is at the
//             same release URL, with the pinned size and sha256.
//
// Usage: node scripts/release-guard.mjs [<tarball>] [--build-only] [--bundle-url <url>] [--root <dir>] [--requirements <file>]
//        node scripts/release-guard.mjs --after-publish <tarball>
//   <tarball>       A tarball from `npm pack`. The output gives its shasum.
//   --build-only    Run the build and pack checks only. CI uses it on every change.
//   --bundle-url    Replace the release URL that the built engine holds (dist/config.js). {version} stands for the version.
//   --after-publish Compare the tarball with the registry entry of the published version.
//   --root          The package folder. Default: the parent folder of this script.
//   --requirements  The requirements file. Default: release-requirements.json next to this script.
// Exit 0 when every check passes, 1 otherwise.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";

const USAGE = "usage: node scripts/release-guard.mjs [<tarball>] [--build-only] [--bundle-url <url>] [--root <dir>] [--requirements <file>] | --after-publish <tarball>";
const PACKAGE_NAME = /^(?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*$/;
const VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const BUNDLE_FILE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const MAX_LINES_PER_CHECK = 12;
const REQUIRED_KEYS = [
  "procedure",
  "sourceFolder",
  "outputFolder",
  "buildInputs",
  "mtimeToleranceMs",
  "changelog",
  "bundlePins",
  "sourcePins",
  "shippedBundlePins",
  "bundleUrlModule",
  "bundleUrlExport",
  "fetchTimeoutMs",
  "registryTimeoutMs",
  "requiredFiles",
  "forbidden",
];

const posix = (value) => value.split(path.sep).join("/");
const trimDot = (value) => value.replace(/^\.\//, "");
const firstLine = (text) => String(text).trim().split("\n")[0].slice(0, 200);
const problem = (code, message, extra = {}) => ({ code, message, ...extra });

/** True when two texts hold the same JSON value. tsc writes a JSON file with its own layout, so the text can differ. */
function sameJson(a, b) {
  try {
    return JSON.stringify(JSON.parse(String(a))) === JSON.stringify(JSON.parse(String(b)));
  } catch {
    return String(a) === String(b);
  }
}

/**
 * Reads the requirements file. A missing file, a file that is not JSON and a file with a missing key throw an
 * Error that names the file. The guard never falls back to built-in values.
 *
 * @param {string} file
 */
export function loadRequirements(file) {
  let data;
  try {
    data = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new Error(`cannot read the requirements file ${file}: ${error.message}`);
  }
  const missing = REQUIRED_KEYS.filter((key) => data?.[key] === undefined);
  if (missing.length > 0) throw new Error(`the requirements file ${file} lacks the keys: ${missing.join(", ")}`);
  for (const entry of data.forbidden) {
    try {
      new RegExp(entry.pattern);
    } catch (error) {
      throw new Error(`the requirements file ${file} holds a forbidden pattern that is not a regular expression: ${entry.pattern}`);
    }
  }
  return data;
}

/**
 * The files that the manifest names as entry points: `main`, `types`, `bin` and every target of `exports`.
 * The paths are packed paths, sorted, with no leading `./`.
 *
 * @param {object} pkg
 * @returns {string[]}
 */
export function entryFilesOf(pkg) {
  const found = new Set();
  const take = (value) => {
    if (typeof value === "string") {
      if (!value.includes("*")) found.add(trimDot(value));
    } else if (value && typeof value === "object") {
      for (const inner of Object.values(value)) take(inner);
    }
  };
  take(pkg.main);
  take(pkg.types);
  take(pkg.bin);
  take(pkg.exports);
  return [...found].sort();
}

/**
 * Compares the list of `npm pack --dry-run --json` with the requirements.
 *
 * @param {object} options
 * @param {string[]} options.packed Packed paths.
 * @param {object} options.pkg The manifest.
 * @param {object} options.requirements
 * @param {(relativePath: string) => boolean} options.sourceExists True when the file exists in the package folder.
 */
export function checkPackList({ packed, pkg, requirements, sourceExists }) {
  const problems = [];
  const have = new Set(packed);
  const required = [...new Set([...entryFilesOf(pkg), ...requirements.requiredFiles])];
  for (const file of required) {
    if (!have.has(file)) problems.push(problem("missing", `${file} is not in the tarball`, { path: file }));
  }
  const forbidden = requirements.forbidden.map((entry) => ({ regex: new RegExp(entry.pattern), reason: entry.reason }));
  const out = `${requirements.outputFolder}/`;
  for (const file of packed) {
    const hit = forbidden.find((entry) => entry.regex.test(file));
    if (hit) {
      problems.push(problem("forbidden", `${file} must not be in the tarball: ${hit.reason}`, { path: file }));
      continue;
    }
    if (!file.startsWith(out)) continue;
    const rest = file.slice(out.length);
    const stem = rest.replace(/\.d\.ts$/, "").replace(/\.js$/, "");
    const source = stem !== rest ? `${requirements.sourceFolder}/${stem}.ts` : `${requirements.sourceFolder}/${rest}`;
    if (!sourceExists(source)) problems.push(problem("orphan", `${file} has no source (${source}): the build left an old file`, { path: file }));
  }
  return problems;
}

/**
 * Checks that the build output exists and is not older than the sources.
 *
 * @param {object} options
 * @param {{ path: string, mtimeMs: number }[]} options.sources The files of the source folder and the build inputs.
 * @param {Map<string, number>} options.outputs Output path to modification time.
 * @param {object} options.requirements
 */
export function checkBuild({ sources, outputs, requirements }) {
  const problems = [];
  const tolerance = requirements.mtimeToleranceMs;
  const srcPrefix = `${requirements.sourceFolder}/`;
  const hint = "run `bun run build`";
  for (const source of sources) {
    if (!source.path.startsWith(srcPrefix) || !source.path.endsWith(".ts") || source.path.endsWith(".d.ts")) continue;
    const output = `${requirements.outputFolder}/${source.path.slice(srcPrefix.length, -3)}.js`;
    const time = outputs.get(output);
    if (time === undefined) {
      problems.push(problem("build-missing", `${output} does not exist for ${source.path}; ${hint}`, { path: output }));
    } else if (source.mtimeMs > time + tolerance) {
      problems.push(problem("build-stale", `${output} is older than ${source.path}; ${hint}`, { path: output }));
    }
  }
  if (outputs.size > 0) {
    const oldest = Math.min(...outputs.values());
    for (const input of sources) {
      if (input.path.startsWith(srcPrefix)) continue;
      if (input.mtimeMs > oldest + tolerance) problems.push(problem("build-stale", `the build is older than ${input.path}; ${hint}`, { path: input.path }));
    }
  }
  return problems;
}

/**
 * Checks CHANGELOG.md against the version of the manifest.
 *
 * @param {string} text
 * @param {string} version
 */
export function checkChangelog(text, version) {
  const problems = [];
  const lines = text.split(/\r?\n/);
  const heads = [];
  lines.forEach((line, index) => {
    const match = /^## \[([^\]]+)\](?:\s+-\s+(\S+))?\s*$/.exec(line);
    if (match) heads.push({ index, name: match[1], date: match[2] });
    else if (/^## /.test(line)) heads.push({ index, name: line, date: undefined });
  });
  const body = (head) => {
    const next = heads.find((other) => other.index > head.index);
    return lines.slice(head.index + 1, next ? next.index : lines.length).filter((line) => line.trim() !== "");
  };
  const released = heads.find((head) => head.name.toLowerCase() !== "unreleased");
  if (!released) {
    problems.push(problem("changelog-version", `CHANGELOG.md has no released heading, and the version is ${version}`));
  } else {
    if (released.name !== version) {
      problems.push(problem("changelog-version", `the top released heading of CHANGELOG.md is [${released.name}], and package.json says ${version}`));
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(released.date ?? "")) {
      problems.push(problem("changelog-date", `the heading [${released.name}] of CHANGELOG.md has no date; write "## [${released.name}] - YYYY-MM-DD"`));
    }
    if (body(released).length === 0) problems.push(problem("changelog-empty", `the section [${released.name}] of CHANGELOG.md is empty`));
  }
  const unreleased = heads.find((head) => head.name.toLowerCase() === "unreleased");
  if (unreleased) {
    const count = body(unreleased).length;
    if (count > 0) {
      problems.push(problem("changelog-unreleased", `${count} line${count === 1 ? "" : "s"} under [Unreleased] are not in a released section; move them under [${version}] before the release`));
    }
  }
  return problems;
}

/**
 * The arguments of one `npm view` read. npm can serve its cached copy of the registry entry for some minutes, so a
 * read just after a publish can see the entry from before the publish. `--prefer-online` asks the registry again.
 *
 * @param {string} spec The package name, or the name and the version.
 * @param {string} field The field to read.
 * @param {boolean} json True to read the field as JSON.
 * @returns {string[]}
 */
export function registryViewArgs(spec, field, json) {
  return ["view", spec, field, ...(json ? ["--json"] : []), "--prefer-online", "--loglevel=error"];
}

/**
 * Checks that the registry does not hold the version. A failed lookup is a failed check.
 *
 * @param {object} options
 * @param {string} options.name
 * @param {string} options.version
 * @param {() => { status: number, stdout: string, stderr: string }} options.lookup `npm view <name> versions --json`
 */
export function checkVersionNotPublished({ name, version, lookup }) {
  if (!PACKAGE_NAME.test(String(name)) || !VERSION.test(String(version))) {
    return [problem("registry-input", `${JSON.stringify(name)} at ${JSON.stringify(version)} is not a package name and a version`)];
  }
  const closed = (detail) =>
    problem("registry-unreadable", `cannot read the registry (${detail}); the guard fails closed because it cannot tell whether ${name}@${version} is published`);
  let result;
  try {
    result = lookup();
  } catch (error) {
    return [closed(firstLine(error.message))];
  }
  if (result.status !== 0) {
    if (/\bE404\b/.test(`${result.stderr}\n${result.stdout}`)) return [];
    return [closed(firstLine(result.stderr) || firstLine(result.stdout) || "no output")];
  }
  let versions;
  try {
    versions = JSON.parse(result.stdout);
  } catch {
    return [closed("the answer is not JSON")];
  }
  const list = typeof versions === "string" ? [versions] : versions;
  if (!Array.isArray(list)) return [closed("the answer is not a list of versions")];
  if (list.includes(version)) return [problem("registry-published", `${name}@${version} is already on the registry; npm refuses a second publish of a version`)];
  return [];
}

/**
 * Reads one release asset: the status, the byte count and the sha256 of the body. It stops reading when the body
 * is larger than `maxBytes` and then sets `truncated`.
 *
 * @param {string} url
 * @param {{ maxBytes: number, timeoutMs: number }} options
 * @returns {Promise<{ status: number, bytes: number, sha256: string, truncated?: boolean }>}
 */
export async function defaultFetchAsset(url, { maxBytes, timeoutMs }) {
  const response = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(timeoutMs) });
  if (response.status !== 200 || !response.body) {
    await response.body?.cancel();
    return { status: response.status, bytes: 0, sha256: "" };
  }
  const hash = createHash("sha256");
  let bytes = 0;
  for await (const chunk of response.body) {
    hash.update(chunk);
    bytes += chunk.length;
    if (bytes > maxBytes) {
      // Leaving the loop cancels the body.
      return { status: 200, bytes, sha256: hash.digest("hex"), truncated: true };
    }
  }
  return { status: 200, bytes, sha256: hash.digest("hex") };
}

/** The words of the two kinds of release asset in a message: the code prefix and the name. */
const ASSET_KINDS = {
  bundle: { noun: "TeX bundle", list: "TeX bundles" },
  source: { noun: "release source", list: "release sources" },
};

/**
 * Checks that each TeX bundle of the pin list is at the release URL, with the pinned size and sha256.
 * The same check serves the release sources: a source is a file that the release carries beside the bundles.
 *
 * @param {object} options
 * @param {unknown} options.pins The parsed list: { file, sha256, bytes } entries.
 * @param {"bundle" | "source"} [options.kind] The kind of the pin list. It sets the problem codes and the words of the messages.
 * @param {string} options.baseUrl The release URL. `{version}` stands for the version.
 * @param {string} [options.version]
 * @param {(url: string, options: { maxBytes: number, timeoutMs: number }) => Promise<{ status: number, bytes: number, sha256: string }>} options.fetchAsset
 * @param {number} [options.timeoutMs]
 */
export async function checkBundles({ pins, baseUrl, version, fetchAsset, timeoutMs = 180000, kind = "bundle" }) {
  const words = ASSET_KINDS[kind];
  if (words === undefined) throw new Error(`unknown kind of release asset: ${kind}`);
  if (!Array.isArray(pins) || pins.length === 0) return [problem(`${kind}-pins`, `the list of ${words.list} is not a list, or it is empty`)];
  const bad = pins.filter((pin) => !(BUNDLE_FILE.test(String(pin?.file)) && /^[0-9a-f]{64}$/.test(String(pin?.sha256)) && Number.isInteger(pin?.bytes) && pin.bytes > 0));
  if (bad.length > 0) return bad.map((pin) => problem(`${kind}-pins`, `the list of ${words.list} holds a bad entry: ${JSON.stringify(pin).slice(0, 120)}`));
  const base = (version === undefined ? baseUrl : baseUrl.replaceAll("{version}", version)).replace(/\/?$/, "/");
  const problems = [];
  for (const pin of pins) {
    const url = `${base}${pin.file}`;
    let got;
    try {
      got = await fetchAsset(url, { maxBytes: pin.bytes, timeoutMs });
    } catch (error) {
      problems.push(problem(`${kind}-unreadable`, `${pin.file} cannot be read at ${url}: ${firstLine(error?.message ?? error)}`, { path: pin.file }));
      continue;
    }
    if (got.status !== 200) {
      problems.push(problem(`${kind}-missing`, `${pin.file} (${words.noun}) is not at ${url} (HTTP ${got.status}); upload it to the release`, { path: pin.file }));
    } else if (got.bytes !== pin.bytes) {
      problems.push(problem(`${kind}-size`, `${pin.file} at ${url} has ${got.bytes} bytes; the pin says ${pin.bytes}`, { path: pin.file }));
    } else if (got.sha256 !== pin.sha256) {
      problems.push(problem(`${kind}-sha256`, `${pin.file} at ${url} has sha256 ${got.sha256}; the pin says ${pin.sha256}`, { path: pin.file }));
    }
  }
  return problems;
}

/** Reads the `path` record of a pax header. */
function paxPath(data) {
  let offset = 0;
  while (offset < data.length) {
    const space = data.indexOf(0x20, offset);
    if (space < 0) break;
    const length = Number.parseInt(data.toString("latin1", offset, space), 10);
    if (!(length > 0)) break;
    const record = data.toString("utf8", space + 1, offset + length - 1);
    if (record.startsWith("path=")) return record.slice(5);
    offset += length;
  }
  return undefined;
}

/**
 * Lists the files of an npm tarball. The paths have no `package/` prefix. A path over 100 characters comes from a
 * pax header or a GNU long-name entry. A buffer that is not a gzip tar archive throws.
 *
 * @param {Buffer} buffer
 * @returns {{ path: string, size: number, data: Buffer }[]}
 */
export function readTarEntries(buffer) {
  const tar = gunzipSync(buffer);
  const entries = [];
  let longName;
  let offset = 0;
  while (offset + 512 <= tar.length) {
    const block = tar.subarray(offset, offset + 512);
    if (block.every((byte) => byte === 0)) break;
    const text = (from, to) => block.toString("utf8", from, to).replace(/\0.*$/s, "");
    const size = Number.parseInt(text(124, 136).trim() || "0", 8);
    const type = text(156, 157) || "0";
    const prefix = text(345, 500);
    let name = prefix ? `${prefix}/${text(0, 100)}` : text(0, 100);
    const data = tar.subarray(offset + 512, offset + 512 + size);
    offset += 512 + Math.ceil(size / 512) * 512;
    if (type === "x") {
      longName = paxPath(data) ?? longName;
    } else if (type === "L") {
      longName = data.toString("utf8").replace(/\0.*$/s, "");
    } else if (type === "0") {
      if (longName !== undefined) name = longName;
      longName = undefined;
      entries.push({ path: name.replace(/^package\//, ""), size, data });
    } else if (type !== "g") {
      longName = undefined;
    }
  }
  return entries;
}

/**
 * Compares a tarball with the dry run of the package folder, the manifest and the list of TeX bundles.
 *
 * @param {object} options
 * @param {{ path: string, size: number, data: Buffer }[]} options.tarEntries
 * @param {string[]} options.packed The list of `npm pack --dry-run --json`.
 * @param {object} options.pkg The manifest of the package folder.
 * @param {string | Buffer} options.sourcePins The text of the pin list of the source.
 * @param {string} options.shippedPinsPath The path of the pin list inside the package.
 */
export function checkTarball({ tarEntries, packed, pkg, sourcePins, shippedPinsPath }) {
  const problems = [];
  const inTar = new Set(tarEntries.map((entry) => entry.path));
  const inDry = new Set(packed);
  for (const file of inTar) if (!inDry.has(file)) problems.push(problem("tarball-extra", `${file} is in the tarball but not in the dry run of this tree`, { path: file }));
  for (const file of inDry) if (!inTar.has(file)) problems.push(problem("tarball-lacks", `${file} is in the dry run of this tree but not in the tarball; pack again`, { path: file }));
  const manifest = tarEntries.find((entry) => entry.path === "package.json");
  if (!manifest) {
    problems.push(problem("tarball-manifest", "the tarball has no package.json"));
  } else {
    try {
      const inside = JSON.parse(manifest.data.toString("utf8"));
      if (inside.name !== pkg.name || inside.version !== pkg.version) {
        problems.push(problem("tarball-version", `the tarball holds ${inside.name}@${inside.version}, and this tree is ${pkg.name}@${pkg.version}; pack again`));
      }
    } catch {
      problems.push(problem("tarball-manifest", "the package.json in the tarball is not JSON"));
    }
  }
  const pins = tarEntries.find((entry) => entry.path === shippedPinsPath);
  if (pins && !sameJson(sourcePins, pins.data.toString("utf8"))) {
    problems.push(problem("tarball-pins", `${shippedPinsPath} in the tarball differs from the pin list of the source`));
  }
  return problems;
}

/** Parses the arguments that runGuard takes. Throws an Error with the reason. */
function parseArgs(argv) {
  const parsed = { tarball: undefined, buildOnly: false, bundleUrl: undefined, afterPublish: undefined };
  for (let i = 0; i < argv.length; i += 1) {
    const argument = argv[i];
    const value = () => {
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) throw new Error(`flag ${argument} needs a value`);
      i += 1;
      return next;
    };
    if (argument === "--build-only") parsed.buildOnly = true;
    else if (argument === "--bundle-url") parsed.bundleUrl = value();
    else if (argument === "--after-publish") parsed.afterPublish = value();
    else if (argument.startsWith("--")) throw new Error(`unknown flag ${argument}`);
    else if (parsed.tarball === undefined) parsed.tarball = argument;
    else throw new Error(`unexpected argument ${JSON.stringify(argument)}`);
  }
  return parsed;
}

/** The lines of one named check: one line for success, or one line for each problem. */
function report(name, problems, okText) {
  if (problems.length === 0) return [`ok    ${name}: ${okText}`];
  const shown = problems.slice(0, MAX_LINES_PER_CHECK).map((entry) => `FAIL  ${name}: ${entry.message}`);
  if (problems.length > MAX_LINES_PER_CHECK) shown.push(`FAIL  ${name}: and ${problems.length - MAX_LINES_PER_CHECK} more problems of this check`);
  return shown;
}

/** Compares a tarball with the registry entry of the published version. */
function checkPublished({ tarball, pkg, io }) {
  let bytes;
  try {
    bytes = io.readBinary(tarball);
  } catch (error) {
    return { ok: false, lines: [`FAIL  published: cannot read the tarball ${tarball}: ${firstLine(error.message)}`] };
  }
  const shasum = createHash("sha1").update(bytes).digest("hex");
  const integrity = `sha512-${createHash("sha512").update(bytes).digest("base64")}`;
  let dist;
  try {
    const result = io.npmViewDist(pkg.name, pkg.version);
    if (result.status !== 0) throw new Error(firstLine(result.stderr) || firstLine(result.stdout) || "no output");
    dist = JSON.parse(result.stdout);
  } catch (error) {
    return { ok: false, lines: [`FAIL  published: cannot read the registry entry of ${pkg.name}@${pkg.version} (${firstLine(error.message)}); the guard fails closed`] };
  }
  const problems = [];
  if (dist?.shasum !== shasum) problems.push(`the registry shasum is ${dist?.shasum}, and the local tarball ${tarball} has ${shasum}`);
  if (dist?.integrity !== undefined && dist.integrity !== integrity) problems.push(`the registry integrity is ${dist.integrity}, and the local tarball has ${integrity}`);
  // The release is open until the registry names this version as the latest one. A failed read keeps it open.
  let latest;
  try {
    const result = io.npmViewLatest(pkg.name);
    if (result.status !== 0) throw new Error(firstLine(result.stderr) || firstLine(result.stdout) || "no output");
    latest = result.stdout.trim();
  } catch (error) {
    return { ok: false, lines: [`FAIL  published: cannot read the latest tag of ${pkg.name} (${firstLine(error.message)}); the guard fails closed, and the release stays open`] };
  }
  if (latest !== pkg.version) problems.push(`the latest tag of the registry is ${latest}, and the release is ${pkg.version}`);
  if (problems.length > 0) return { ok: false, lines: problems.map((text) => `FAIL  published: ${text}`) };
  return { ok: true, lines: [`ok    published: the registry shasum ${shasum} equals the local tarball ${tarball}, and latest is ${pkg.version}`] };
}

/**
 * Runs the checks. Does no I/O of its own: `io` supplies the files, the commands and the network.
 *
 * @param {object} options
 * @param {string} options.root The package folder, for messages.
 * @param {string[]} options.argv
 * @param {object} options.requirements
 * @param {object} options.io readText, readBinary, listFiles, mtime, sourceExists, packDryRun, git, npmView, npmViewDist, fetchAsset, bundleUrl
 * @returns {Promise<{ ok: boolean, lines: string[] }>}
 */
export async function runGuard({ argv, requirements, io }) {
  let args;
  try {
    args = parseArgs(argv);
  } catch (error) {
    return { ok: false, lines: [error.message, USAGE] };
  }
  const pkg = JSON.parse(io.readText("package.json"));
  if (args.afterPublish !== undefined) return checkPublished({ tarball: args.afterPublish, pkg, io });

  const lines = [];
  const local = [];
  const add = (name, problems, okText) => {
    lines.push(...report(name, problems, okText));
    local.push(...problems);
  };

  if (!args.buildOnly) {
    const gitProblems = [];
    try {
      const dirty = io.git(["status", "--porcelain", "--untracked-files=no"]).trim();
      if (dirty) gitProblems.push(problem("git-dirty", `these tracked files differ from HEAD: ${dirty.split("\n").slice(0, 5).map((row) => row.trim()).join("; ")}`));
      const head = io.git(["rev-parse", "HEAD"]).trim();
      let tag;
      try {
        tag = io.git(["rev-parse", `v${pkg.version}^{commit}`]).trim();
      } catch {
        gitProblems.push(problem("git-tag", `the tag v${pkg.version} does not exist; create the tag before the release check`));
      }
      if (tag !== undefined && tag !== head) gitProblems.push(problem("git-tag", `tag v${pkg.version} points at ${tag}, and HEAD is ${head}`));
      if (tag !== undefined) {
        // A lightweight tag has no message and no date. `git cat-file -t` gives "tag" for an annotated tag and "commit" for a lightweight one.
        const kind = io.git(["cat-file", "-t", `v${pkg.version}`]).trim();
        if (kind !== "tag") {
          gitProblems.push(problem("git-tag-lightweight", `the tag v${pkg.version} is a lightweight tag (git cat-file -t gives ${kind}); make an annotated tag with git tag -a v${pkg.version}`));
        }
      }
    } catch (error) {
      gitProblems.push(problem("git-failed", `git failed: ${firstLine(error.message)}`));
    }
    add("git", gitProblems, `the tracked files are unchanged and the tag v${pkg.version} is HEAD`);
  }

  const sources = io.listFiles(requirements.sourceFolder);
  const inputs = requirements.buildInputs.map((file) => ({ path: file, mtimeMs: io.mtime(file) })).filter((entry) => entry.mtimeMs !== null);
  const outputs = new Map(io.listFiles(requirements.outputFolder).filter((entry) => entry.path.endsWith(".js")).map((entry) => [entry.path, entry.mtimeMs]));
  add("build", checkBuild({ sources: [...sources, ...inputs], outputs, requirements }), `${sources.filter((entry) => entry.path.endsWith(".ts")).length} source files have a build file that is not older`);

  const packed = io.packDryRun();
  const packProblems = checkPackList({ packed, pkg, requirements, sourceExists: io.sourceExists });
  const readOrNull = (file) => {
    try {
      return io.readText(file);
    } catch (error) {
      packProblems.push(problem("pins-unreadable", `cannot read ${file}: ${firstLine(error.message)}`));
      return null;
    }
  };
  const sourcePins = readOrNull(requirements.bundlePins);
  const shippedPins = packed.includes(requirements.shippedBundlePins) ? readOrNull(requirements.shippedBundlePins) : undefined;
  if (sourcePins !== null && shippedPins != null && !sameJson(shippedPins, sourcePins)) {
    packProblems.push(problem("pins-stale", `${requirements.shippedBundlePins} differs from ${requirements.bundlePins}; run \`bun run build\``));
  }
  add("pack", packProblems, `${packed.length} files: each required file is there and no forbidden file`);

  if (!args.buildOnly) {
    let changelog;
    try {
      changelog = checkChangelog(io.readText(requirements.changelog), pkg.version);
    } catch (error) {
      changelog = [problem("changelog-unreadable", `cannot read ${requirements.changelog}: ${firstLine(error.message)}`)];
    }
    add("changelog", changelog, `the top released heading is [${pkg.version}] and Unreleased is empty`);
    if (args.tarball !== undefined) {
      let tarProblems;
      let bytes;
      try {
        bytes = io.readBinary(args.tarball);
        tarProblems = checkTarball({ tarEntries: readTarEntries(bytes), packed, pkg, sourcePins, shippedPinsPath: requirements.shippedBundlePins });
      } catch (error) {
        tarProblems = [problem("tarball-unreadable", `cannot read the tarball ${args.tarball}: ${firstLine(error.message)}`)];
      }
      const shasum = bytes ? createHash("sha1").update(bytes).digest("hex") : "";
      add("tarball", tarProblems, `${args.tarball} equals the dry run of this tree; shasum ${shasum}`);
    }
  }

  const footer = `The release procedure is in ${requirements.procedure}.`;
  if (local.length > 0) {
    return { ok: false, lines: [...lines, "The network checks did not run: fix the local problems first.", footer] };
  }
  if (args.buildOnly) return { ok: true, lines };

  const registry = checkVersionNotPublished({
    name: pkg.name,
    version: pkg.version,
    lookup: () => io.npmView(pkg.name),
  });
  lines.push(...report("registry", registry, `${pkg.name}@${pkg.version} is not on the registry`));
  let pins;
  try {
    pins = JSON.parse(shippedPins ?? sourcePins);
  } catch {
    pins = undefined;
  }
  let bundleUrl;
  const urlProblems = [];
  if (args.bundleUrl === undefined) {
    try {
      bundleUrl = await io.bundleUrl(pkg.version);
    } catch (error) {
      urlProblems.push(problem("bundle-url", `the release URL of the TeX bundles is not readable from ${requirements.bundleUrlModule}: ${firstLine(error?.message ?? error)}`));
    }
  }
  const bundles = urlProblems.length > 0 ? urlProblems : await checkBundles({
    pins,
    baseUrl: args.bundleUrl ?? bundleUrl,
    version: pkg.version,
    fetchAsset: io.fetchAsset,
    timeoutMs: requirements.fetchTimeoutMs,
  });
  lines.push(...report("bundles", bundles, `${pins?.length ?? 0} TeX bundles are at the release URL with the pinned size and sha256`));
  // The release sources are at the same release URL as the bundles.
  let sourcePinList;
  const sourceProblems = [];
  try {
    sourcePinList = JSON.parse(io.readText(requirements.sourcePins));
  } catch (error) {
    sourceProblems.push(problem("source-pins", `cannot read the pins of the release sources in ${requirements.sourcePins}: ${firstLine(error?.message ?? error)}`));
  }
  let releaseSources = sourceProblems;
  if (sourceProblems.length === 0) {
    releaseSources =
      urlProblems.length > 0
        ? [problem("source-url", "the release sources were not checked: the release URL is not known")]
        : await checkBundles({
            pins: sourcePinList,
            baseUrl: args.bundleUrl ?? bundleUrl,
            version: pkg.version,
            fetchAsset: io.fetchAsset,
            timeoutMs: requirements.fetchTimeoutMs,
            kind: "source",
          });
  }
  lines.push(...report("sources", releaseSources, `${sourcePinList?.length ?? 0} release sources are at the release URL with the pinned size and sha256`));
  const failed = registry.length + bundles.length + releaseSources.length > 0;
  return { ok: !failed, lines: failed ? [...lines, footer] : lines };
}

/** Walks a folder. Returns the files with their paths relative to the package folder. A missing folder gives an empty list. */
function walk(root, folder) {
  const start = path.join(root, folder);
  if (!existsSync(start)) return [];
  const found = [];
  const visit = (dir, rel) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const next = `${rel}/${entry.name}`;
      if (entry.isDirectory()) visit(path.join(dir, entry.name), next);
      else found.push({ path: next, mtimeMs: statSync(path.join(dir, entry.name)).mtimeMs });
    }
  };
  visit(start, posix(folder));
  return found;
}

/**
 * Reads the release URL of the TeX bundles of one version from the built engine. The engine uses the same function
 * for the default of `texBundleUrl`, so the URL is written once, in `src/config.ts`.
 *
 * @param {object} options
 * @param {string} options.root The package folder.
 * @param {{ bundleUrlModule: string, bundleUrlExport: string }} options.requirements
 * @param {string} options.version
 * @returns {Promise<string>}
 */
export async function readBundleUrl({ root, requirements, version }) {
  const file = path.join(root, requirements.bundleUrlModule);
  if (!existsSync(file)) throw new Error(`${requirements.bundleUrlModule} does not exist; run the build first`);
  const module = await import(pathToFileURL(file).href);
  const make = module[requirements.bundleUrlExport];
  if (typeof make !== "function") throw new Error(`${requirements.bundleUrlModule} exports no function ${requirements.bundleUrlExport}`);
  const url = make(version);
  if (typeof url !== "string" || !url.startsWith("https://")) throw new Error(`${requirements.bundleUrlExport} returned ${JSON.stringify(url)}, not an https URL`);
  return url;
}

/** The input and output that the command line uses. */
function realIo(root, requirements) {
  const run = (command, args, timeout) => {
    try {
      const stdout = execFileSync(command, args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], shell: process.platform === "win32" && command === "npm", timeout, maxBuffer: 64 * 1024 * 1024 });
      return { status: 0, stdout, stderr: "" };
    } catch (error) {
      return { status: typeof error.status === "number" ? error.status : 1, stdout: String(error.stdout ?? ""), stderr: String(error.stderr ?? error.message) };
    }
  };
  return {
    readText: (rel) => readFileSync(path.join(root, rel), "utf8"),
    readBinary: (file) => readFileSync(path.resolve(file)),
    listFiles: (folder) => walk(root, folder),
    mtime: (rel) => {
      try {
        return statSync(path.join(root, rel)).mtimeMs;
      } catch {
        return null;
      }
    },
    sourceExists: (rel) => existsSync(path.join(root, rel)),
    packDryRun: () => {
      // `--no-update-notifier`: with a cold npm cache, npm asks the registry for its own latest version after the command.
      const result = run("npm", ["pack", "--dry-run", "--json", "--ignore-scripts", "--no-update-notifier", "--loglevel=error"], requirements.registryTimeoutMs);
      if (result.status !== 0) throw new Error(`npm pack --dry-run failed: ${firstLine(result.stderr) || firstLine(result.stdout)}`);
      return JSON.parse(result.stdout.slice(result.stdout.indexOf("[")))[0].files.map((file) => file.path);
    },
    git: (args) => {
      const result = run("git", args, 30000);
      if (result.status !== 0) throw new Error(firstLine(result.stderr) || "git failed");
      return result.stdout;
    },
    npmView: (name) => run("npm", registryViewArgs(name, "versions", true), requirements.registryTimeoutMs),
    npmViewDist: (name, version) => run("npm", registryViewArgs(`${name}@${version}`, "dist", true), requirements.registryTimeoutMs),
    npmViewLatest: (name) => run("npm", registryViewArgs(name, "dist-tags.latest", false), requirements.registryTimeoutMs),
    fetchAsset: defaultFetchAsset,
    bundleUrl: (version) => readBundleUrl({ root, requirements, version }),
  };
}

/** Takes `--root` and `--requirements` from the arguments. The other arguments go to runGuard. */
function splitArgs(argv, here) {
  const rest = [];
  let root = path.dirname(here);
  let requirements = path.join(here, "release-requirements.json");
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--root" && argv[i + 1] !== undefined) root = path.resolve(argv[++i]);
    else if (argv[i] === "--requirements" && argv[i + 1] !== undefined) requirements = path.resolve(argv[++i]);
    else rest.push(argv[i]);
  }
  return { rest, root, requirements };
}

async function main() {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const { rest, root, requirements: file } = splitArgs(process.argv.slice(2), here);
  let requirements;
  try {
    requirements = loadRequirements(file);
  } catch (error) {
    console.error(`FAIL  ${error.message}`);
    process.exit(1);
  }
  const { ok, lines } = await runGuard({ root, argv: rest, requirements, io: realIo(root, requirements) });
  for (const line of lines) (ok ? console.log : console.error)(line);
  process.exit(ok ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`FAIL  the release guard stopped: ${error?.stack ?? error}`);
    process.exit(1);
  });
}
