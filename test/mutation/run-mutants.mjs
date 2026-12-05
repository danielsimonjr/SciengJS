// Mutation audit runner. It reads the mutants of a JSON config, applies one mutant at a time to its file,
// runs the test file of the mutant, and restores the original file. A mutant is killed only when bun reports
// a failing test (a "(fail)" line) and exits non-zero. A passing baseline runs before the first mutant and
// after the last one; the run stops when a baseline fails. A run that times out is never a kill: the runner's
// own limit and bun's per-test limit each give the result "timeout".
//
// The result of a mutant is one of these words.
//   killed    a test failed with the mutant applied.
//   survived  every test passed, and the test run skipped no test.
//   not run   every test passed, but the test run skipped a test (bun counts it under "skip" or "todo"). The skipped
//             test can be the one that kills the mutant, so the mutant is neither killed nor survived.
//   timeout   a time limit stopped the run.
//   invalid   the mutant cannot be applied: the original text does not occur exactly once in the file, or the
//             entry is malformed. A mutant of this kind is never skipped and never counted as killed.
// The run exits 1 when any mutant is invalid, or when any non-equivalent mutant is not killed. "not run" is the
// only result that a flag can allow (--allow-not-run, for a partial local run where a browser is missing).
// An equivalent mutant has a reason in the key `equivalent` (a text) and is not scored; its entry must still be valid.
//
// Each file is copied to a backup (the file name plus BACKUP_SUFFIX) before a mutant is written. The SHA-256
// of the mutated text goes to a hash file (the file name plus HASH_SUFFIX). The backup restores the file on
// every exit path: normal end, SIGINT, SIGTERM, an uncaught exception, and process exit. A restore happens only
// when the file still holds the recorded mutation. A hard kill (for example SIGKILL, or TerminateProcess on
// Windows) cannot run a handler, so the next start restores such a file before it runs anything else. A file
// that differs from the recorded mutation is left alone, and the run exits non-zero so that a person decides.
//
// Options (flag, then environment variable, then default):
//   --root=<dir>         MUTATION_ROOT        the repository root (default: the current directory)
//   --config=<path>      MUTATION_CONFIG      one mutant list, or a folder whose `*.json` files are all mutant lists,
//                                             relative to the root (default: test/mutation/mutants.json)
//   --report=<file>      MUTATION_REPORT      a markdown report with the full text of each mutant (default: none)
//   --timeout-ms=<n>     MUTATION_TIMEOUT_MS  the longest run of one bun test, in milliseconds (default: 300000)
//   --validate                                check each entry of the lists and run no test: the file and the test
//                                             file exist, the original text occurs exactly once, the replacement
//                                             differs, the id is unique in its list, `equivalent` is null or a reason
//   --list                                    print the names of the lists as a JSON array and stop
//   --allow-not-run      MUTATION_ALLOW_NOT_RUN=1  do not fail the run for a mutant that is "not run"
//   BUN_BIN                                   the bun executable (default: bun)
import { copyFileSync, existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";

const BACKUP_SUFFIX = ".mutation-backup";
const HASH_SUFFIX = ".mutation-hash";

const args = process.argv.slice(2);
function option(name, envName, fallback) {
  const hit = args.find((arg) => arg.startsWith(`--${name}=`));
  if (hit !== undefined) return hit.slice(name.length + 3);
  return process.env[envName] ?? fallback;
}

const root = resolve(option("root", "MUTATION_ROOT", process.cwd()));
const configArg = option("config", "MUTATION_CONFIG", "test/mutation/mutants.json");
const reportPath = option("report", "MUTATION_REPORT", "");
const timeoutMs = Number(option("timeout-ms", "MUTATION_TIMEOUT_MS", "300000"));
const validateOnly = args.includes("--validate");
const listOnly = args.includes("--list");
const allowNotRun = args.includes("--allow-not-run") || process.env.MUTATION_ALLOW_NOT_RUN === "1";
const bun = process.env.BUN_BIN ?? "bun";

const toPosix = (path) => path.split("\\").join("/");

/** The lists to read: the file that `--config` names, or each `*.json` file of the folder that it names. */
function loadLists() {
  const target = resolve(root, configArg);
  // A missing or unreadable config fails loudly. There is no built-in list to fall back to.
  const files = statSync(target).isDirectory()
    ? readdirSync(target).filter((name) => name.endsWith(".json")).sort().map((name) => resolve(target, name))
    : [target];
  if (files.length === 0) throw new Error(`no mutant list in ${target}`);
  return files.map((file) => {
    const mutants = JSON.parse(readFileSync(file, "utf8")).mutants;
    if (!Array.isArray(mutants) || mutants.length === 0) throw new Error(`no mutants in ${file}`);
    return { name: toPosix(relative(root, file)), mutants };
  });
}

const lists = loadLists();
const mutants = lists.flatMap((list) => list.mutants);

if (listOnly) {
  console.log(JSON.stringify(lists.map((list) => list.name)));
  process.exit(0);
}

const backupOf = (path) => `${path}${BACKUP_SUFFIX}`;
const hashOf = (path) => `${path}${HASH_SUFFIX}`;
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/**
 * The text of a mutant as it applies to a file. The list writes a line break as LF. A checkout with CRLF line
 * ends gets the same line ends in the mutant text.
 */
function forFile(fileText, text) {
  return text.replace(/\r?\n/g, fileText.includes("\r\n") ? "\r\n" : "\n");
}

/** The number of times that the original text of a mutant occurs in the text of its file. */
function occurrences(m, fileText) {
  return fileText.split(forFile(fileText, m.original)).length - 1;
}

/** The defects of one entry that need no test run. The list is empty for a valid entry. */
function problemsOf(m) {
  const found = [];
  // A replacement may be the empty text: the mutant then deletes the original text.
  for (const key of ["id", "file", "test", "original", "replacement"]) {
    if (typeof m[key] !== "string" || (m[key] === "" && key !== "replacement")) found.push(`the key ${key} is not a text`);
  }
  if (found.length > 0) return found;
  if (m.equivalent !== null && (typeof m.equivalent !== "string" || m.equivalent.trim() === "")) {
    found.push("the key equivalent must be null or a reason");
  }
  if (m.original === m.replacement) found.push("the replacement equals the original");
  const path = resolve(root, m.file);
  if (!existsSync(path)) {
    found.push(`the file ${m.file} does not exist`);
  } else {
    const hits = occurrences(m, readFileSync(path, "utf8"));
    if (hits !== 1) found.push(`the original text occurs ${hits} times`);
  }
  if (!existsSync(resolve(root, m.test))) found.push(`the test file ${m.test} does not exist`);
  return found;
}

/** The ids that a list holds more than once. */
function repeatedIds(list) {
  const seen = new Set();
  const twice = new Set();
  for (const m of list.mutants) (seen.has(m.id) ? twice : seen).add(m.id);
  return twice;
}

/** Checks every entry of every list. Returns the problems, each with the list and the id. */
function validateLists() {
  const problems = [];
  for (const list of lists) {
    const twice = repeatedIds(list);
    for (const m of list.mutants) {
      const own = problemsOf(m);
      if (twice.has(m.id)) own.push("the id occurs twice in the list");
      for (const detail of own) problems.push({ list: list.name, id: m.id, detail });
    }
  }
  return problems;
}

if (validateOnly) {
  const problems = validateLists();
  for (const p of problems) console.log(`${p.list}: ${p.id}: ${p.detail}`);
  console.log(`validated ${mutants.length} mutants in ${lists.length} list(s): ${problems.length} problem(s)`);
  process.exit(problems.length === 0 ? 0 : 1);
}

/**
 * Restores each file that a backup covers, but only when the file still holds the mutation that this runner
 * wrote, which the hash file records. A file that differs is not touched: the run reports both paths and leaves
 * the backup and the hash file in place for a person to decide. Returns the number of files restored and the
 * conflicts. Safe to call more than once.
 */
function restoreFromBackups({ quiet = false } = {}) {
  let restored = 0;
  const conflicts = [];
  for (const m of mutants) {
    if (typeof m.file !== "string") continue;
    const path = resolve(root, m.file);
    if (!existsSync(backupOf(path))) continue;
    const current = existsSync(path) ? sha256(readFileSync(path)) : "";
    // A file that already equals its backup is an original: only the leftovers go.
    if (current === sha256(readFileSync(backupOf(path)))) {
      rmSync(backupOf(path), { force: true });
      rmSync(hashOf(path), { force: true });
      continue;
    }
    const expected = existsSync(hashOf(path)) ? readFileSync(hashOf(path), "utf8").trim() : "";
    if (expected === "" || current !== expected) {
      conflicts.push({ path, backup: backupOf(path), hash: hashOf(path) });
      continue;
    }
    copyFileSync(backupOf(path), path);
    rmSync(backupOf(path), { force: true });
    rmSync(hashOf(path), { force: true });
    restored += 1;
  }
  if (!quiet) {
    for (const c of conflicts) {
      console.error(
        `left ${c.path} alone: it differs from the mutation that an earlier run wrote. ` +
          `The original is in ${c.backup}, and the mutation hash is in ${c.hash}. ` +
          "Keep your edit, or copy the original back. Then delete both files.",
      );
    }
  }
  return { restored, conflicts };
}

// The child that runs now. A stop signal kills it, so no bun test outlives the runner.
let activeChild = null;

function stop(reason, code) {
  if (activeChild !== null) activeChild.kill("SIGKILL");
  restoreFromBackups();
  console.error(`mutation run stopped (${reason}); the source files are restored`);
  process.exit(code);
}

process.on("SIGINT", () => stop("SIGINT", 1));
process.on("SIGTERM", () => stop("SIGTERM", 1));
process.on("uncaughtException", (err) => {
  console.error(err);
  stop("uncaught exception", 1);
});
process.on("exit", () => restoreFromBackups({ quiet: true }));

// bun prints this text under a test that it stopped at its own time limit.
const BUN_TIME_LIMIT = /timed out after \d+ms/;
// bun prints "N skip" and "N todo" in its summary. A test of either kind did not run.
const NOT_RUN_COUNT = /^\s*(\d+) (?:skip|todo)\b/gm;

function runBun(testFile) {
  return new Promise((resolveRun, rejectRun) => {
    const child = spawn(bun, ["test", testFile], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
    activeChild = child;
    let out = "";
    child.stdout.on("data", (chunk) => (out += chunk));
    child.stderr.on("data", (chunk) => (out += chunk));
    let stoppedByRunner = false;
    const timer = setTimeout(() => {
      stoppedByRunner = true;
      child.kill("SIGKILL");
    }, timeoutMs);
    child.once("error", (err) => {
      clearTimeout(timer);
      activeChild = null;
      rejectRun(err);
    });
    child.once("close", (status) => {
      clearTimeout(timer);
      activeChild = null;
      resolveRun({
        passed: status === 0,
        failedLine: /\(fail\)/.test(out),
        timedOut: stoppedByRunner || BUN_TIME_LIMIT.test(out),
        // bun prints this text before the message of a failed expect(). An error that the code throws does not print it.
        assertion: /expect\(received\)/.test(out),
        notRun: [...out.matchAll(NOT_RUN_COUNT)].reduce((sum, m) => sum + Number(m[1]), 0),
      });
    });
  });
}

async function baseline(testFiles) {
  for (const testFile of testFiles) {
    if (!(await runBun(testFile)).passed) return "FAIL";
  }
  return "pass";
}

function lineNumber(text, index) {
  return text.slice(0, index).split("\n").length;
}

/** The result word of a run with a mutant applied. */
function resultOf(run) {
  // A timeout is never a kill, even when a test failed earlier in the same run.
  if (run.timedOut) return "timeout";
  if (!run.passed && run.failedLine) return "killed";
  if (run.passed && run.notRun > 0) return "not run";
  return "survived";
}

/** Runs one list: the baseline, each mutant, the baseline again. Returns the results of the list. */
async function runList(list) {
  const started = Date.now();
  const testFiles = [...new Set(list.mutants.map((m) => m.test))];
  const before = await baseline(testFiles);
  if (before !== "pass") {
    console.error(`baseline failed before the first mutant of ${list.name}; no mutant was run`);
    process.exit(1);
  }
  const twice = repeatedIds(list);
  const results = [];
  for (const m of list.mutants) {
    const own = problemsOf(m);
    if (twice.has(m.id)) own.push("the id occurs twice in the list");
    if (own.length > 0) {
      results.push({ ...m, list: list.name, result: "invalid", detail: own.join("; ") });
      console.error(`${list.name} ${m.id} invalid: ${own.join("; ")}`);
      continue;
    }
    const path = resolve(root, m.file);
    const original = readFileSync(path, "utf8");
    const from = forFile(original, m.original);
    const to = forFile(original, m.replacement);
    const index = original.indexOf(from);
    const mutated = original.slice(0, index) + to + original.slice(index + from.length);
    const line = lineNumber(original, index);
    copyFileSync(path, backupOf(path));
    const mutatedBytes = Buffer.from(mutated, "utf8");
    writeFileSync(hashOf(path), sha256(mutatedBytes));
    try {
      writeFileSync(path, mutatedBytes);
      const run = await runBun(m.test);
      const result = resultOf(run);
      results.push({
        ...m,
        list: list.name,
        line,
        result,
        failure: result === "killed" ? (run.assertion ? "assertion" : "error") : undefined,
        detail: result === "not run" ? `the test run skipped ${run.notRun} test(s)` : undefined,
      });
      console.error(`${list.name} ${m.id} ${result}`);
    } finally {
      const { conflicts } = restoreFromBackups();
      if (conflicts.length > 0) throw new Error("a mutated file changed during the run; the run stops");
    }
  }
  const after = await baseline(testFiles);
  return { name: list.name, before, after, results, elapsedMs: Date.now() - started };
}

async function main() {
  // A leftover from an interrupted run is restored only when it still holds that run's mutation.
  const { restored, conflicts } = restoreFromBackups();
  if (restored > 0) console.error(`restored ${restored} file(s) that an interrupted run had mutated`);
  if (conflicts.length > 0) {
    console.error("the run did not start: resolve the files named above first");
    process.exit(1);
  }

  const ran = [];
  for (const list of lists) ran.push(await runList(list));
  const results = ran.flatMap((r) => r.results);
  const before = ran.every((r) => r.before === "pass") ? "pass" : "FAIL";
  const after = ran.every((r) => r.after === "pass") ? "pass" : "FAIL";

  const valid = results.filter((r) => r.result !== "invalid");
  const scored = valid.filter((r) => r.equivalent === null);
  const count = (word) => scored.filter((r) => r.result === word).length;
  const killed = count("killed");
  const equivalent = valid.filter((r) => r.equivalent !== null).length;
  const assertionKills = scored.filter((r) => r.failure === "assertion").length;
  const invalid = results.length - valid.length;
  const summary =
    `killed ${killed} of ${scored.length} non-equivalent mutants (${assertionKills} by an assertion, ${killed - assertionKills} by an error); ` +
    `${count("timeout")} timed out (never a kill); ${equivalent} equivalent excluded; ${invalid} invalid; ` +
    `${count("survived")} survived; ${count("not run")} not run`;

  if (reportPath !== "") {
    const lines = [
      "# Mutation report",
      "",
      `Baseline before: ${before}. Baseline after: ${after}.`,
      "",
      `Summary: ${summary}.`,
      "",
      "| list | seconds |",
      "|---|---|",
      ...ran.map((r) => `| ${r.name} | ${(r.elapsedMs / 1000).toFixed(1)} |`),
      "",
      "| id | file:line | result | equivalent reason | list |",
      "|---|---|---|---|---|",
    ];
    for (const r of results) {
      const where = r.line !== undefined ? `${r.file}:${r.line}` : r.file;
      lines.push(`| ${r.id} | ${where} | ${r.result} | ${r.equivalent ?? ""} | ${r.list} |`);
    }
    lines.push("", "## Mutants", "");
    for (const r of results) {
      lines.push(`### ${r.id}: ${r.result}`, "", `- list: ${r.list}`, `- file: ${r.file}`, `- test: ${r.test}`);
      if (r.line !== undefined) lines.push(`- line: ${r.line}`);
      if (r.failure !== undefined) lines.push(`- failure: ${r.failure}`);
      if (r.equivalent !== null) lines.push(`- equivalent: ${r.equivalent}`);
      if (r.detail !== undefined) lines.push(`- detail: ${r.detail}`);
      if (r.line !== undefined) {
        lines.push("", "original text:", "", "```", r.original, "```", "", "mutated text:", "", "```", r.replacement, "```");
      }
      lines.push("");
    }
    writeFileSync(reportPath, lines.join("\n"));
  }

  // Each non-equivalent mutant must be killed. An invalid mutant fails the run, equivalent or not.
  const failed = results.filter(
    (r) => r.result === "invalid" || (r.equivalent === null && r.result !== "killed" && !(r.result === "not run" && allowNotRun)),
  );
  console.log(
    JSON.stringify(
      {
        before,
        after,
        summary,
        lists: ran.map((r) => ({ list: r.name, seconds: Math.round(r.elapsedMs / 100) / 10, before: r.before, after: r.after })),
        failed: failed.map((r) => ({ list: r.list, id: r.id, result: r.result, detail: r.detail })),
        results: results.map(({ list, id, result, equivalent }) => ({ list, id, result, equivalent })),
      },
      null,
      2,
    ),
  );
  if (before !== "pass" || after !== "pass" || failed.length > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  stop("error", 1);
});
