#!/usr/bin/env node
// Runs a command and fails when the command leaves a new folder or file of this project in the temporary folder.
// A test that makes a folder with a name that starts with a prefix of scripts/temp-leaks.json must remove it.
//
// Usage: node scripts/check-temp-leaks.mjs [--root <dir>] [--config <file>] -- <command> [argument...]
//   --root    The temporary folder to watch. Default: the temporary folder of the system (TEMP, TMP or TMPDIR).
//   --config  The file with the key "prefixes". Default: temp-leaks.json next to this script.
// Exit code: the code of the command when it fails. Otherwise 1 when the run left a new entry, and 0 when it left none.

import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const USAGE = "usage: node scripts/check-temp-leaks.mjs [--root <dir>] [--config <file>] -- <command> [argument...]";

/**
 * Reads the prefix list. A missing file, a file that is not JSON and a list that is not a list of text fail loudly.
 *
 * @param {string} file
 * @returns {string[]}
 */
export function loadPrefixes(file) {
  let data;
  try {
    data = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new Error(`cannot read the prefix file ${file}: ${error.message}`);
  }
  if (!Array.isArray(data?.prefixes) || data.prefixes.length === 0 || data.prefixes.some((prefix) => typeof prefix !== "string" || prefix === "")) {
    throw new Error(`the prefix file ${file} needs a key "prefixes" with a list of prefixes`);
  }
  return data.prefixes;
}

/** The names in a folder that start with a prefix. */
export function listEntries(root, prefixes) {
  return readdirSync(root).filter((name) => prefixes.some((prefix) => name.startsWith(prefix))).sort();
}

/** The names in `after` that are not in `before`. */
export function newEntries(before, after) {
  const known = new Set(before);
  return after.filter((name) => !known.has(name));
}

function main(argv) {
  const split = argv.indexOf("--");
  const own = split < 0 ? argv : argv.slice(0, split);
  const command = split < 0 ? [] : argv.slice(split + 1);
  let root = os.tmpdir();
  let config = path.join(path.dirname(fileURLToPath(import.meta.url)), "temp-leaks.json");
  for (let i = 0; i < own.length; i += 1) {
    if (own[i] === "--root" && own[i + 1] !== undefined) root = path.resolve(own[++i]);
    else if (own[i] === "--config" && own[i + 1] !== undefined) config = path.resolve(own[++i]);
    else {
      console.error(`unexpected argument ${JSON.stringify(own[i])}\n${USAGE}`);
      return 2;
    }
  }
  if (command.length === 0) {
    console.error(USAGE);
    return 2;
  }
  let prefixes;
  let before;
  try {
    prefixes = loadPrefixes(config);
    before = listEntries(root, prefixes);
  } catch (error) {
    console.error(`FAIL  ${error.message}`);
    return 1;
  }
  const run = spawnSync(command[0], command.slice(1), { stdio: "inherit", env: { ...process.env, TEMP: root, TMP: root, TMPDIR: root } });
  const left = newEntries(before, listEntries(root, prefixes));
  if (left.length > 0) {
    const size = (name) => {
      try {
        return statSync(path.join(root, name)).isDirectory() ? "folder" : `${statSync(path.join(root, name)).size} bytes`;
      } catch {
        return "gone";
      }
    };
    console.error(`FAIL  the run left ${left.length} new ${left.length === 1 ? "entry" : "entries"} in ${root}:`);
    for (const name of left) console.error(`  ${name} (${size(name)})`);
    console.error("Each test must remove the folder that it makes. Watched prefixes: " + prefixes.join(", "));
  }
  if (run.error) {
    console.error(`FAIL  cannot start ${command[0]}: ${run.error.message}`);
    return 1;
  }
  if (run.status !== 0) return run.status ?? 1;
  return left.length > 0 ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(main(process.argv.slice(2)));
}
