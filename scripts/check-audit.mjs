#!/usr/bin/env node
// The dependency audit gate. It runs the audit command of the config file and fails on each advisory that the
// accepted list does not name. An accepted entry has an id, a package, a reason and an expiry date. The gate
// also fails on an expired entry and on an entry that no current advisory matches, so the list holds only live
// entries. A report that cannot be read never passes.
//
// Usage: node scripts/check-audit.mjs [--config <file>] [--input <audit.json>] [--today <YYYY-MM-DD>]
//   --config  the config file (default: test/support/audit-accepted.json, relative to the current folder)
//   --input   read the audit JSON from this file and run no command
//   --today   the date for the expiry check (default: the date of the clock, UTC)
// Exit codes: 0 pass, 1 an advisory or an entry fails, 2 the config or the report cannot be read.
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export const DEFAULT_CONFIG = "test/support/audit-accepted.json";
const GHSA = /^GHSA(-[a-z0-9]{4}){3}$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True when the text is a real calendar date in the form YYYY-MM-DD. */
function isDate(text) {
  const m = DATE.exec(text);
  if (m === null) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toISOString().slice(0, 10) === text;
}

/**
 * Reads and checks the config text. Throws an Error that names the first defect.
 * @param {string} text
 * @returns {{ command: string[], accepted: { id: string, package: string, reason: string, expires: string }[] }}
 */
export function loadConfig(text) {
  let config;
  try {
    config = JSON.parse(text);
  } catch (error) {
    throw new Error(`the config is not JSON: ${error.message}`);
  }
  if (!Array.isArray(config.command) || config.command.length === 0 || !config.command.every((w) => typeof w === "string" && w !== "")) {
    throw new Error("the config needs a command: a list of words that prints the audit as JSON");
  }
  if (!Array.isArray(config.accepted)) throw new Error("the config needs an accepted list");
  const seen = new Set();
  for (const e of config.accepted) {
    if (typeof e.id !== "string" || !GHSA.test(e.id)) throw new Error(`an accepted entry needs a GHSA id: ${JSON.stringify(e.id)}`);
    if (seen.has(e.id)) throw new Error(`the id ${e.id} is in the accepted list twice`);
    seen.add(e.id);
    if (typeof e.package !== "string" || e.package === "") throw new Error(`${e.id}: the entry needs a package`);
    if (typeof e.reason !== "string" || e.reason.trim() === "") throw new Error(`${e.id}: the entry needs a reason`);
    if (typeof e.expires !== "string" || !isDate(e.expires)) throw new Error(`${e.id}: expires must be a date in the form YYYY-MM-DD`);
  }
  return config;
}

/**
 * The advisories of an audit report, one entry each, in the order of the report.
 * @param {object} audit the JSON of `bun audit --json`: a package name to a list of advisories
 * @returns {{ package: string, id: string, severity: string, title: string }[]}
 */
export function advisoriesOf(audit) {
  if (audit === null || typeof audit !== "object" || Array.isArray(audit)) throw new Error("the audit report is not an object");
  const found = [];
  for (const [name, list] of Object.entries(audit)) {
    if (!Array.isArray(list)) throw new Error(`the audit report holds no list for ${name}`);
    for (const a of list) {
      const m = /\/advisories\/(GHSA(?:-[a-z0-9]{4}){3})\b/i.exec(String(a.url ?? ""));
      found.push({ package: name, id: m === null ? String(a.id) : m[1], severity: String(a.severity ?? "unknown"), title: String(a.title ?? "") });
    }
  }
  return found;
}

/**
 * Compares the report with the accepted list.
 * @param {{ audit: object, config: ReturnType<typeof loadConfig>, today: string }} input
 * @returns {{ accepted: { package: string, id: string, severity: string, title: string, reason: string, expires: string }[], failures: { kind: "new" | "expired" | "stale", id: string, message: string }[] }}
 */
export function evaluate({ audit, config, today }) {
  const current = advisoriesOf(audit);
  const byId = new Map(config.accepted.map((e) => [e.id, e]));
  const accepted = [];
  const failures = [];
  for (const a of current) {
    const entry = byId.get(a.id);
    if (entry === undefined) {
      failures.push({ kind: "new", id: a.id, message: `${a.id} (${a.severity}, ${a.package}): ${a.title}. Fix the package, or add an entry with a reason and an expiry date.` });
    } else if (entry.expires < today) {
      failures.push({ kind: "expired", id: a.id, message: `${a.id} (${a.package}): the entry expired on ${entry.expires}. Fix the package, or review the reason and set a new date.` });
    } else {
      accepted.push({ ...a, reason: entry.reason, expires: entry.expires });
    }
  }
  const live = new Set(current.map((a) => a.id));
  for (const e of config.accepted) {
    if (!live.has(e.id)) failures.push({ kind: "stale", id: e.id, message: `${e.id} (${e.package}): no current advisory matches this entry. Remove it from the accepted list.` });
  }
  return { accepted, failures };
}

/** The value after the flag, or the default. Throws when the flag has no value. */
function option(args, flag, fallback) {
  const at = args.indexOf(flag);
  if (at < 0) return fallback;
  if (at + 1 >= args.length) throw new Error(`${flag} needs a value`);
  return args[at + 1];
}

/** Runs the audit command and returns its parsed JSON. Throws when the command fails to start or prints no JSON. */
function runAudit(command) {
  const result = spawnSync(command[0], command.slice(1), { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (result.error) throw new Error(`the audit command could not start (${command[0]}): ${result.error.message}`);
  try {
    return JSON.parse(result.stdout);
  } catch {
    const tail = `${result.stderr}`.trim().split(/\r?\n/).slice(-3).join(" | ");
    throw new Error(`the audit command printed no JSON (exit ${result.status}): ${tail}`);
  }
}

/** The command line. Returns the exit code. */
export function main(args, log = console.log) {
  let report;
  try {
    const config = loadConfig(readFileSync(option(args, "--config", DEFAULT_CONFIG), "utf8"));
    const input = option(args, "--input", null);
    let audit;
    if (input === null) {
      audit = runAudit(config.command);
    } else {
      try {
        audit = JSON.parse(readFileSync(input, "utf8"));
      } catch (error) {
        throw new Error(`the audit input is not readable JSON (${input}): ${error.message}`);
      }
    }
    report = evaluate({ audit, config, today: option(args, "--today", new Date().toISOString().slice(0, 10)) });
  } catch (error) {
    log(`check-audit: ${error.message}`);
    return 2;
  }
  for (const a of report.accepted) log(`accepted  ${a.id} (${a.severity}, ${a.package}) until ${a.expires}: ${a.reason}`);
  for (const f of report.failures) log(`FAIL ${f.kind}  ${f.message}`);
  log(report.failures.length === 0 ? `audit gate passed: ${report.accepted.length} accepted advisory(ies), no other` : `audit gate failed: ${report.failures.length} problem(s)`);
  return report.failures.length === 0 ? 0 : 1;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}
