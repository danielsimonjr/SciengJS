#!/usr/bin/env node
// Change fragments. Each change adds one small file in changes/ instead of a line in CHANGELOG.md, so that two
// pull requests never edit the same line. At release time this command moves the fragments into the Unreleased
// section of CHANGELOG.md and removes them.
//
// A fragment is changes/<name>.md. The name has lower case letters, digits and hyphens. The file is:
//   kind: Added
//   <blank line>
//   The text of the entry, as one paragraph.
// The kind is Added, Changed, Deprecated, Removed, Fixed or Security. The kind None makes no entry: the text
// then gives the reason, for a change that users do not see (for example a change of the CI only).
//
// Usage: node scripts/build-changelog.mjs [--check | --check-change --base=<ref> [--author=<login>]] [--root=<folder>]
//          [--changes=<folder>] [--changelog=<file>] [--exempt-authors=<list>]
//   (no mode)       moves the fragments into CHANGELOG.md and removes them.
//   --check         validates the fragments and writes nothing.
//   --check-change  the check of a pull request: it adds a fragment and does not edit CHANGELOG.md by hand.
//                   A change that moves the version in package.json is a release and is exempt.
//                   A change of an exempt author needs no fragment, because a bot that bumps a dependency writes no
//                   changelog text. --author is the login that opened the pull request. The default list is
//                   `dependabot[bot]`. --exempt-authors=<a,b> or the variable CHANGE_EXEMPT_AUTHORS replaces it.
// Exit codes: 0 ok, 1 the check found a problem, 2 an option or a fragment is wrong.
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** The kinds of an entry, in the order of the subsections of the changelog. */
export const KINDS = Object.freeze(["Added", "Changed", "Deprecated", "Removed", "Fixed", "Security"]);
/** The kind of a fragment that makes no entry. */
export const NO_ENTRY = "None";

const DEFAULTS = Object.freeze({
  changes: "changes",
  changelog: "CHANGELOG.md",
  readme: "README.md",
  exemptAuthors: Object.freeze(["dependabot[bot]"]),
});
const NAME = /^[a-z0-9][a-z0-9-]*\.md$/;

/** A problem with an option or a fragment. The command prints it and exits 2. */
export class FragmentError extends Error {}

/** Parses the text of one fragment. */
export function parseFragment(name, text) {
  if (!NAME.test(name)) {
    throw new FragmentError(`${name}: the name must have lower case letters, digits and hyphens, and end with .md`);
  }
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const head = /^kind: (.*)$/.exec(lines[0]);
  if (head === null) throw new FragmentError(`${name}: the first line must be \`kind: <kind>\``);
  const kind = head[1].trim();
  if (kind !== NO_ENTRY && !KINDS.includes(kind)) {
    throw new FragmentError(`${name}: the kind ${kind} is not one of ${[...KINDS, NO_ENTRY].join(", ")}`);
  }
  if ((lines[1] ?? "") !== "") throw new FragmentError(`${name}: the second line must be a blank line`);
  const body = lines.slice(2).map((line) => line.trim()).filter((line) => line !== "");
  if (body.length === 0) throw new FragmentError(`${name}: the fragment has no text`);
  if (body.some((line) => line.startsWith("#"))) throw new FragmentError(`${name}: the text must not hold a heading`);
  if (/^[-*] /.test(body[0])) throw new FragmentError(`${name}: the text must not start with a bullet; the command writes the bullet`);
  return { name, kind, text: body.join(" ") };
}

/** Reads each fragment of a folder, in the order of the names. The README and nothing else may be a file that is not a fragment. */
export function readFragments(folder) {
  let names;
  try {
    names = readdirSync(folder).sort();
  } catch (error) {
    throw new FragmentError(`cannot read the folder ${folder}: ${error.code ?? error.message}`);
  }
  return names
    .filter((name) => name !== DEFAULTS.readme)
    .map((name) => {
      if (!name.endsWith(".md")) throw new FragmentError(`${name} is not a fragment: a fragment is a .md file`);
      return parseFragment(name, readFileSync(join(folder, name), "utf8"));
    });
}

/** Puts the entries of the fragments into the Unreleased section of the changelog text. */
export function mergeUnreleased(changelog, fragments) {
  const entries = fragments.filter((f) => f.kind !== NO_ENTRY);
  if (entries.length === 0) return changelog;
  const start = changelog.indexOf("## [Unreleased]");
  if (start < 0) throw new FragmentError("the changelog has no `## [Unreleased]` section");
  const after = changelog.indexOf("\n## [", start + 1);
  const end = after < 0 ? changelog.length : after + 1;
  // The work text ends with one line feed. The white space that ended the section in the file goes back at the end.
  const original = changelog.slice(start, end);
  const trimmed = original.replace(/\s+$/, "");
  const tail = original.slice(trimmed.length) || "\n";
  let section = `${trimmed}\n`;
  for (const kind of KINDS) {
    const bullets = entries
      .filter((f) => f.kind === kind)
      .sort((a, b) => (a.name < b.name ? -1 : 1))
      .map((f) => `- ${f.text}`);
    if (bullets.length === 0) continue;
    const heading = `### ${kind}`;
    const at = section.indexOf(`\n${heading}\n`);
    if (at >= 0) {
      const bodyStart = at + heading.length + 2;
      const next = section.indexOf("\n### ", bodyStart);
      const body = section.slice(bodyStart, next < 0 ? section.length : next).replace(/\s+$/, "");
      const after = next < 0 ? "" : `\n${section.slice(next + 1)}`;
      section = `${section.slice(0, bodyStart)}${body}\n${bullets.join("\n")}\n${after}`;
      continue;
    }
    const later = KINDS.slice(KINDS.indexOf(kind) + 1)
      .map((k) => section.indexOf(`\n### ${k}\n`))
      .filter((i) => i >= 0)
      .sort((a, b) => a - b)[0];
    const block = `### ${kind}\n\n${bullets.join("\n")}\n`;
    if (later !== undefined) section = `${section.slice(0, later + 1)}${block}\n${section.slice(later + 1)}`;
    else section = `${section}\n${block}`;
  }
  return changelog.slice(0, start) + section.replace(/\s+$/, "") + tail + changelog.slice(end);
}

const FRAGMENT_PATH = /^changes\/[^/]+\.md$/;

/** True when the login is on the list. The list holds no empty login, so no login and the empty login are never on it. */
export function isExemptAuthor(author, exemptAuthors = DEFAULTS.exemptAuthors) {
  return exemptAuthors.includes(author);
}

/** The logins of a comma list, without the white space and without the empty items. */
function splitList(text) {
  return text.split(",").map((item) => item.trim()).filter((item) => item !== "");
}

/**
 * The problems of a change. `changed` lists `{status, path}` of the files that the change touches against its base, and
 * `versionChanged` is true when the change moves the version in package.json. A change of the version is a release.
 * `author` is the login that opened the pull request. A change of an author on `exemptAuthors` has no problem.
 */
export function checkChange({ changed, versionChanged, author, exemptAuthors = DEFAULTS.exemptAuthors }) {
  if (versionChanged || isExemptAuthor(author, exemptAuthors)) return [];
  const problems = [];
  if (changed.some((c) => c.path === "CHANGELOG.md")) {
    problems.push("CHANGELOG.md is edited by hand: write a fragment in changes/ instead, and the release builds the section");
  }
  if (!changed.some((c) => c.status === "A" && FRAGMENT_PATH.test(c.path) && c.path !== `changes/${DEFAULTS.readme}`)) {
    problems.push("the change adds no fragment: add changes/<name>.md with a kind and a text (kind None, with a reason, for a change that users do not see)");
  }
  return problems;
}

const defaultGit = (root) => (args) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

/** The changed paths of a change against its base, and the question whether it moves the version. */
function readChange(git, base) {
  const changed = git(["diff", "--name-status", "-M", `${base}...HEAD`])
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => {
      const parts = line.split("\t");
      return { status: parts[0][0], path: parts.at(-1) };
    });
  const version = (ref) => {
    try {
      return JSON.parse(git(["show", `${ref}:package.json`])).version;
    } catch (error) {
      throw new FragmentError(`cannot read the version of package.json at ${ref}: ${error.message}`);
    }
  };
  return { changed, versionChanged: version(base) !== version("HEAD") };
}

/** Runs the command. Returns the exit code. `deps.git` replaces the call of git in a test. */
export async function main(argv, env = process.env, deps = {}) {
  try {
    const given = {};
    const flags = new Set();
    for (const arg of argv) {
      const m = /^--([a-z-]+)(?:=(.*))?$/.exec(arg);
      if (m === null) throw new FragmentError(`unknown option ${arg}`);
      if (["check", "check-change"].includes(m[1]) && m[2] === undefined) flags.add(m[1]);
      else if (["root", "changes", "changelog", "base", "author", "exempt-authors"].includes(m[1]) && m[2] !== undefined) given[m[1]] = m[2];
      else throw new FragmentError(`unknown option ${arg}`);
    }
    const root = resolve(given.root ?? join(fileURLToPath(import.meta.url), "..", ".."));
    const folder = join(root, given.changes ?? env.CHANGES_FOLDER ?? DEFAULTS.changes);
    const changelogPath = join(root, given.changelog ?? env.CHANGELOG_FILE ?? DEFAULTS.changelog);
    const fragments = readFragments(folder);
    if (flags.has("check-change")) {
      if (given.base === undefined) throw new FragmentError("--check-change needs --base=<ref>");
      const listed = given["exempt-authors"] ?? env.CHANGE_EXEMPT_AUTHORS;
      const exemptAuthors = listed === undefined ? DEFAULTS.exemptAuthors : splitList(listed);
      const problems = checkChange({ ...readChange(deps.git ?? defaultGit(root), given.base), author: given.author, exemptAuthors });
      for (const problem of problems) console.log(`problem: ${problem}`);
      if (problems.length === 0) {
        const exempt = isExemptAuthor(given.author, exemptAuthors);
        console.log(exempt ? `changes: the author ${given.author} is exempt from the rules of the fragments` : "changes: the change follows the rules of the fragments");
      }
      return problems.length === 0 ? 0 : 1;
    }
    if (flags.has("check")) {
      console.log(`changes: ${fragments.length} fragment(s); the fragments are valid`);
      return 0;
    }
    if (fragments.length === 0) {
      console.log("changes: no fragment to build");
      return 0;
    }
    const next = mergeUnreleased(readFileSync(changelogPath, "utf8"), fragments);
    writeFileSync(changelogPath, next);
    for (const f of fragments) unlinkSync(join(folder, f.name));
    console.log(`changes: ${fragments.length} fragment(s) built into ${changelogPath} and removed`);
    return 0;
  } catch (error) {
    if (!(error instanceof FragmentError)) throw error;
    console.error(`build-changelog: ${error.message}`);
    return 2;
  }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
