#!/usr/bin/env node
// Installs a published version of the package in an empty folder, as a user does, and renders one `dot` input and one
// `tikz` input to svg. The probe runs with no SCIENG_ variable, so it uses the defaults of the package: the `tikz` render
// downloads the core bundle from the release URL of that version into an empty cache folder. Step 15 of the release
// procedure (key "procedure" in scripts/release-requirements.json). The release workflow runs it after the publish.
//
// Usage: node scripts/check-installed.mjs <version>
// Exit 0 when the install and both renders pass, 1 otherwise.

import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const USAGE = "usage: node scripts/check-installed.mjs <version>";
const PACKAGE = "@danielsimonjr/sciengjs";
const CORE_BUNDLE = "scieng-tex-core.sctb";
const VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
// The registry can take some time to serve a new version, so a failed install gets three more attempts.
const ATTEMPTS = 4;
const WAIT_MS = 30000;

/** The version of the arguments. Throws the usage line for anything but one exact version. */
export function parseVersion(argv) {
  if (argv.length !== 1 || !VERSION.test(argv[0])) throw new Error(USAGE);
  return argv[0];
}

/** A copy of the environment with no SCIENG_ variable, so the probe uses the defaults of the installed package. */
export function cleanEnv(env) {
  return Object.fromEntries(Object.entries(env).filter(([key]) => !key.toUpperCase().startsWith("SCIENG_")));
}

/** The problems of a probe result: the version, the two renders and the core bundle in the cache. */
export function checkProbe(result, version, coreBundle) {
  const valid =
    result !== null &&
    typeof result === "object" &&
    typeof result.version === "string" &&
    typeof result.dot === "string" &&
    typeof result.tikz === "string" &&
    Array.isArray(result.cached);
  if (!valid) return ["the probe returned no result object"];
  const problems = [];
  if (result.version !== version) problems.push(`the installed package is ${result.version}, not ${version}`);
  if (!result.dot.includes("<svg")) problems.push("the dot render returned no svg");
  if (!result.tikz.includes("<svg") || !result.tikz.includes("<path")) problems.push("the tikz render returned no svg with a path");
  if (!result.cached.includes(coreBundle)) problems.push(`the cache holds no ${coreBundle}, so the core bundle did not come from the release URL`);
  return problems;
}

/** The lines of a failure: the label with the first line of the message, then each other line that is not blank, indented. */
function failureLines(label, message) {
  const [first, ...rest] = String(message).split(/\r?\n/);
  return [`FAIL  ${label}: ${first}`, ...rest.filter((line) => line.trim() !== "").map((line) => `      ${line}`)];
}

/**
 * Runs the check with the given io. The io makes the folder, installs, runs the probe, waits and removes the folder.
 * @returns {Promise<{ ok: boolean, lines: string[] }>}
 */
export async function runCheck({ argv, io }) {
  let version;
  try {
    version = parseVersion(argv);
  } catch (error) {
    return { ok: false, lines: [error.message] };
  }
  const spec = `${PACKAGE}@${version}`;
  const folder = io.makeFolder();
  try {
    let lastError;
    for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
      try {
        io.install(folder, spec);
        lastError = undefined;
        break;
      } catch (error) {
        lastError = error;
        if (attempt < ATTEMPTS) await io.sleep(WAIT_MS);
      }
    }
    if (lastError !== undefined) {
      return { ok: false, lines: failureLines("install", `npm install ${spec} failed ${ATTEMPTS} times; the last error: ${lastError.message}`) };
    }
    const lines = [`ok    install: npm installed ${spec} in an empty folder`];
    let result;
    try {
      result = io.probe(folder, path.join(folder, "cache"));
    } catch (error) {
      return { ok: false, lines: [...lines, ...failureLines("render", error.message)] };
    }
    const problems = checkProbe(result, version, CORE_BUNDLE);
    if (problems.length > 0) return { ok: false, lines: [...lines, ...problems.map((problem) => `FAIL  render: ${problem}`)] };
    return { ok: true, lines: [...lines, "ok    render: dot to svg and tikz to svg, with the core bundle from the release URL"] };
  } finally {
    io.remove(folder);
  }
}

// The probe runs in the folder of the install. It prints one JSON line as the last line of its output.
const PROBE = [
  'import { render } from "@danielsimonjr/sciengjs";',
  'import { readdirSync, readFileSync } from "node:fs";',
  'import { join } from "node:path";',
  "const cacheDir = process.argv[2];",
  "const text = (result) => new TextDecoder().decode(result.bytes);",
  'const pkg = JSON.parse(readFileSync(join(process.cwd(), "node_modules", "@danielsimonjr", "sciengjs", "package.json"), "utf8"));',
  'const dot = await render({ type: "dot", source: "digraph G { a -> b }", format: "svg" }, {});',
  String.raw`const tikz = await render({ type: "tikz", source: "\\begin{tikzpicture}\\draw (0,0) -- (1,1);\\end{tikzpicture}", format: "svg" }, { cacheDir, timeoutMs: 120000 });`,
  "const cached = readdirSync(cacheDir, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => entry.name);",
  "console.log(JSON.stringify({ version: pkg.version, dot: text(dot), tikz: text(tikz), cached }));",
  "",
].join("\n");

/** The io of a real run: npm and node in a temporary folder. On Windows npm is a .cmd file, which starts only through a shell. */
function realIo() {
  const windows = process.platform === "win32";
  // A command that hangs stops after its time limit and counts as a failure.
  const run = (command, args, cwd, env, timeout) => {
    const shell = windows && command === "npm";
    const line = shell ? ["npm.cmd", ...args.map((arg) => `"${arg}"`)].join(" ") : undefined;
    const result = shell
      ? spawnSync(line, { cwd, env, encoding: "utf8", shell: true, timeout })
      : spawnSync(command, args, { cwd, env, encoding: "utf8", timeout });
    if (result.status !== 0) {
      throw new Error(`${command} ${args.join(" ")} exited with ${result.status ?? result.signal}: ${(result.stderr || result.stdout || result.error?.message || "").trim()}`);
    }
    return result.stdout;
  };
  return {
    makeFolder: () => {
      const folder = mkdtempSync(path.join(tmpdir(), "sciengjs-installed-"));
      writeFileSync(path.join(folder, "package.json"), JSON.stringify({ name: "installed-check", private: true, type: "module" }));
      writeFileSync(path.join(folder, "probe.mjs"), PROBE);
      return folder;
    },
    install: (folder, spec) => run("npm", ["install", "--no-audit", "--no-fund", "--prefer-online", spec], folder, process.env, 600000),
    probe: (folder, cacheDir) => {
      const output = run(process.execPath, ["probe.mjs", cacheDir], folder, cleanEnv(process.env), 300000);
      const last = output.trim().split("\n").at(-1) ?? "";
      try {
        return JSON.parse(last);
      } catch {
        throw new Error(`the probe printed no JSON line: ${last.slice(0, 200)}`);
      }
    },
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    remove: (folder) => rmSync(folder, { recursive: true, force: true }),
  };
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await runCheck({ argv: process.argv.slice(2), io: realIo() });
  for (const line of result.lines) console.log(line);
  process.exit(result.ok ? 0 : 1);
}
