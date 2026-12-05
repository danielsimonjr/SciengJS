#!/usr/bin/env node
// Writes the version lines of the notices and the pins of the source from the lockfile and from the installed files.
// A bump of a pinned package (for example a Dependabot pull request) changes the lockfile and the exact version in
// package.json only. This command moves every other place that names the version, the SHA-256 or the SRI value.
//
// Usage: node scripts/sync-pins.mjs [--check] [--root=<folder>] [--config=<file>]
//   --check   writes nothing and exits 1 when a place is out of date.
// Exit codes: 0 nothing to do or written, 1 --check found an out-of-date place, 2 the config, the lockfile or a pin
// could not be read. The config is scripts/sync-pins.config.json. The variable SYNC_PINS_CONFIG or --config names another file.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SEMVER = String.raw`\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?`;

/** A problem that the user fixes: the command prints it and exits 2. */
class PinError extends Error {}

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Removes each comma that is followed by a closing bracket, outside strings. The lockfile of Bun is JSON with these commas. */
export function stripTrailingCommas(text) {
  let out = "";
  let inString = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      out += ch;
      if (ch === "\\") {
        out += text[i + 1] ?? "";
        i += 1;
      } else if (ch === '"') inString = false;
    } else if (ch === '"') {
      inString = true;
      out += ch;
    } else if (ch === ",") {
      const rest = text.slice(i + 1).match(/^\s*(.)/);
      if (rest === null || (rest[1] !== "}" && rest[1] !== "]")) out += ch;
    } else out += ch;
  }
  return out;
}

/** The resolved version of each top-level package of the lockfile text, as a Map from the name to the version. */
export function lockfileVersions(text) {
  let parsed;
  try {
    parsed = JSON.parse(stripTrailingCommas(text));
  } catch (error) {
    throw new PinError(`the lockfile is not valid JSON: ${error.message}`);
  }
  if (typeof parsed.packages !== "object" || parsed.packages === null) throw new PinError("the lockfile has no packages table");
  const versions = new Map();
  for (const [key, entry] of Object.entries(parsed.packages)) {
    // A nested package has a key such as "mermaid/dayjs". A scoped package has one slash after its scope.
    if (!/^(@[^/]+\/)?[^/]+$/.test(key)) continue;
    const spec = Array.isArray(entry) ? entry[0] : undefined;
    const at = typeof spec === "string" ? spec.lastIndexOf("@") : -1;
    if (at <= 0 || spec.slice(0, at) !== key) throw new PinError(`the lockfile entry ${key} has no name@version`);
    versions.set(key, spec.slice(at + 1));
  }
  return versions;
}

const sha256Hex = (bytes) => createHash("sha256").update(bytes).digest("hex");
const sriOf = (bytes) => `sha256-${createHash("sha256").update(bytes).digest("base64")}`;

/** The state of one run: the text of each file that the config names, the changes and the paths. */
function session(root, config) {
  const files = new Map();
  const changes = [];
  const versions = lockfileVersions(readText(join(root, config.lockfile), "the lockfile"));
  const text = (file) => {
    if (!files.has(file)) files.set(file, { original: readText(join(root, file), file), current: null });
    const entry = files.get(file);
    entry.current ??= entry.original;
    return entry;
  };
  const version = (name) => {
    const found = versions.get(name);
    if (found === undefined) throw new PinError(`the lockfile has no package ${name}`);
    return found;
  };
  /** Replaces the text of one group of a match at its offset, and notes the change. */
  const replaceGroup = (file, regex, replacement, label) => {
    const entry = text(file);
    let count = 0;
    let next = "";
    let last = 0;
    for (const m of entry.current.matchAll(regex)) {
      count += 1;
      const [start, end] = m.indices[1];
      const value = replacement(m);
      next += entry.current.slice(last, start);
      next += value;
      last = end;
      if (value !== m[1]) changes.push({ file, label, from: m[1], to: value });
    }
    if (count === 0) throw new PinError(`${file}: no place for ${label} (the pattern ${regex.source} matches nothing)`);
    entry.current = next + entry.current.slice(last);
  };
  const asset = (name, relative) => {
    const installed = parseJson(readText(join(root, config.assetRoot, name, "package.json"), `the installed package ${name}`), `the package.json of the installed ${name}`);
    if (installed.version !== version(name)) {
      throw new PinError(`the installed ${name} is ${installed.version} and the lockfile says ${version(name)}; run bun install first`);
    }
    const path = join(root, config.assetRoot, name, relative);
    try {
      return readFileSync(path);
    } catch (error) {
      throw new PinError(`cannot read the file of the pin (${path}): ${error.code ?? error.message}`);
    }
  };
  return { files, changes, version, text, replaceGroup, asset };
}

/** Parses JSON text, or throws a problem that names what the text is. */
function parseJson(text, what) {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new PinError(`${what} is not valid JSON: ${error.message}`);
  }
}

/** Builds a regular expression from the text of the config, or throws a problem that names the text. */
function pattern(source, flags, what) {
  try {
    return new RegExp(source, flags);
  } catch (error) {
    throw new PinError(`the pattern of ${what} is not a regular expression: ${error.message}`);
  }
}

function writeText(path, text) {
  try {
    writeFileSync(path, text);
  } catch (error) {
    throw new PinError(`cannot write ${path}: ${error.code ?? error.message}`);
  }
}

function readText(path, what) {
  try {
    return readFileSync(path, "utf8");
  } catch (error) {
    throw new PinError(`cannot read ${what} (${path}): ${error.code ?? error.message}`);
  }
}

/** Checks the shape of the config. A missing key is an error, never a built-in default. */
function checkConfig(config) {
  const need = (ok, what) => {
    if (!ok) throw new PinError(`the config is wrong: ${what}`);
  };
  need(typeof config === "object" && config !== null, "it is not an object");
  need(typeof config.lockfile === "string", "`lockfile` must name a file");
  need(typeof config.assetRoot === "string", "`assetRoot` must name the folder of the installed packages");
  for (const [key, list] of [["notices", config.notices], ["texts", config.texts], ["constants", config.constants], ["lines", config.lines]]) {
    need(Array.isArray(list), `\`${key}\` must be a list`);
  }
  for (const n of config.notices) need(typeof n.file === "string" && Array.isArray(n.packages), "each `notices` entry needs `file` and `packages`");
  for (const t of config.texts) need([t.file, t.package, t.pattern].every((v) => typeof v === "string"), "each `texts` entry needs `file`, `package` and `pattern`");
  for (const c of config.constants) {
    need([c.file, c.name, c.package].every((v) => typeof v === "string"), "each `constants` entry needs `file`, `name` and `package`");
    need(["version", "sha256", "sri"].includes(c.kind), `the kind ${c.kind} of ${c.name} is not version, sha256 or sri`);
    need(c.kind === "version" || typeof c.asset === "string", `${c.name} needs an \`asset\``);
  }
  for (const l of config.lines) need([l.file, l.package, l.match].every((v) => typeof v === "string"), "each `lines` entry needs `file`, `package` and `match`");
}

/** Computes every change. The result holds the changes and the new text of each file. */
export function plan(root, config) {
  checkConfig(config);
  const s = session(root, config);
  for (const { file, packages } of config.notices) {
    for (const name of packages) {
      const regex = new RegExp(`\`${escapeRegExp(name)}\` (${SEMVER})`, "gd");
      s.replaceGroup(file, regex, () => s.version(name), `${name} in the notices`);
    }
  }
  for (const { file, package: name, pattern: source } of config.texts) {
    s.replaceGroup(file, pattern(source, "gd", `${name} in the text`), () => s.version(name), `${name} in the text`);
  }
  for (const { file, name: constant, package: name, kind, asset } of config.constants) {
    const regex = new RegExp(`export const ${escapeRegExp(constant)} = "([^"]*)"`, "gd");
    const value = () => (kind === "version" ? s.version(name) : kind === "sha256" ? sha256Hex(s.asset(name, asset)) : sriOf(s.asset(name, asset)));
    s.replaceGroup(file, regex, value, constant);
  }
  for (const { file, package: name, match } of config.lines) {
    const entry = s.text(file);
    const selector = pattern(match, "", `the modules of ${name}`);
    const lines = entry.current.split("\n");
    let found = 0;
    const out = lines.map((line) => {
      const m = selector.exec(line);
      if (m === null) return line;
      found += 1;
      const bytes = s.asset(name, m[1]);
      let next = line;
      for (const [field, value] of [["sha256", sha256Hex(bytes)], ["sri", sriOf(bytes)]]) {
        const fieldRegex = new RegExp(`(\\b${field}: ")([^"]*)(")`);
        const fm = fieldRegex.exec(next);
        if (fm === null) throw new PinError(`${file}: the line of ${m[1]} has no ${field} field`);
        if (fm[2] !== value) s.changes.push({ file, label: `${field} of ${m[1]}`, from: fm[2], to: value });
        next = next.replace(fieldRegex, (_all, head, _old, tail) => `${head}${value}${tail}`);
      }
      return next;
    });
    if (found === 0) throw new PinError(`${file}: no line for the modules of ${name} (the pattern ${match} matches nothing)`);
    entry.current = out.join("\n");
  }
  return { changes: s.changes, files: s.files };
}

/** Runs the command. Returns the exit code. */
export function main(argv, env = process.env) {
  const flag = (name) => argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
  const check = argv.includes("--check");
  const root = resolve(flag("root") ?? join(HERE, ".."));
  const configPath = resolve(flag("config") ?? env.SYNC_PINS_CONFIG ?? join(HERE, "sync-pins.config.json"));
  try {
    const config = parseJson(readText(configPath, "the config"), `the config ${configPath}`);
    const { changes, files } = plan(root, config);
    for (const c of changes) console.log(`${check ? "stale  " : "changed"} ${c.file}: ${c.label}: ${c.from} -> ${c.to}`);
    if (changes.length === 0) {
      console.log("sync-pins: every pin matches the lockfile");
      return 0;
    }
    if (check) {
      console.log(`sync-pins: ${changes.length} place(s) are out of date; run bun run pins:sync`);
      return 1;
    }
    for (const [file, entry] of files) if (entry.current !== entry.original) writeText(join(root, file), entry.current);
    console.log(`sync-pins: ${changes.length} place(s) written`);
    return 0;
  } catch (error) {
    if (!(error instanceof PinError)) throw error;
    console.error(`sync-pins: ${error.message}`);
    return 2;
  }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
