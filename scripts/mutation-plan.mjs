#!/usr/bin/env node
// Prints the job matrix of the mutation workflow as JSON: one entry for each mutant list of the config folder.
// The runner names the lists (`--list`). A list can name what its tests need in the key `needs`, a list of words
// (for example "tex-bundles"). The matrix entry holds the words in one text, separated by spaces, so that a
// workflow step can test it with `contains(matrix.needs, 'word')`. A new list joins the matrix with no edit of
// the workflow.
//
// Usage: node scripts/mutation-plan.mjs [--root=<dir>] [--config=<path>] [--runner=<file>]
//   --root    the repository root (default: MUTATION_ROOT, then the current folder)
//   --config  one list or a folder of lists, relative to the root (default: MUTATION_CONFIG, then test/mutation)
//   --runner  the mutation runner, relative to the root (default: MUTATION_RUNNER, then test/mutation/run-mutants.mjs)
// Exit codes: 0 the matrix is printed, 1 a list has a defect in `needs`, 2 the runner cannot name the lists.
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { basename, resolve } from "node:path";
import { pathToFileURL } from "node:url";

/**
 * Reads the value of a flag, then of an environment variable, then the default.
 * @param {string[]} args
 */
function option(args, name, envName, fallback) {
  const hit = args.find((arg) => arg.startsWith(`--${name}=`));
  if (hit !== undefined) return hit.slice(name.length + 3);
  return process.env[envName] ?? fallback;
}

/**
 * The words that a list needs. Throws an Error that names the list when `needs` is not a list of words.
 * @param {string} name
 * @param {unknown} needs
 * @returns {string[]}
 */
export function needsOf(name, needs) {
  if (needs === undefined) return [];
  if (!Array.isArray(needs)) throw new Error(`${name}: needs must be a list of words`);
  for (const word of needs) {
    if (typeof word !== "string" || !/^[a-z0-9][a-z0-9-]*$/.test(word)) {
      throw new Error(`${name}: a word of needs must be lower-case letters, digits and hyphens: ${JSON.stringify(word)}`);
    }
  }
  if (new Set(needs).size !== needs.length) throw new Error(`${name}: needs names a word twice`);
  return needs;
}

/**
 * The matrix of a set of lists.
 * @param {{ list: string, needs: unknown }[]} lists
 * @returns {{ include: { list: string, name: string, needs: string }[] }}
 */
export function matrixOf(lists) {
  return {
    include: lists.map(({ list, needs }) => ({ list, name: basename(list, ".json"), needs: needsOf(list, needs).join(" ") })),
  };
}

/** Runs the plan. Returns the exit code and the text to print on the standard output. */
export function main(args) {
  const root = resolve(option(args, "root", "MUTATION_ROOT", process.cwd()));
  const config = option(args, "config", "MUTATION_CONFIG", "test/mutation");
  const runner = resolve(root, option(args, "runner", "MUTATION_RUNNER", "test/mutation/run-mutants.mjs"));
  const run = spawnSync(process.execPath, [runner, "--list", `--root=${root}`, `--config=${config}`], { encoding: "utf8" });
  if (run.status !== 0) {
    console.error(`the runner cannot name the lists (exit ${run.status}): ${run.stderr.trim().split("\n").slice(-3).join(" | ")}`);
    return { code: 2, out: "" };
  }
  try {
    const names = JSON.parse(run.stdout);
    const lists = names.map((list) => ({ list, needs: JSON.parse(readFileSync(resolve(root, list), "utf8")).needs }));
    return { code: 0, out: `${JSON.stringify(matrixOf(lists))}\n` };
  } catch (error) {
    console.error(error.message);
    return { code: 1, out: "" };
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { code, out } = main(process.argv.slice(2));
  process.stdout.write(out);
  process.exitCode = code;
}
