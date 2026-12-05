// Policy checks of the workflow files and of the Dependabot file. The functions do no I/O: the caller passes
// the text of each file. A comment line never counts, so a rule cannot pass because a comment names a setting.

/** The lines of a workflow text without blank lines and without comment lines, each with its 1-based line number. */
function codeLines(text) {
  return text
    .split(/\r?\n/)
    .map((line, index) => ({ line, number: index + 1 }))
    .filter(({ line }) => line.trim() !== "" && !line.trim().startsWith("#"));
}

const indentOf = (line) => line.length - line.trimStart().length;

/**
 * The steps of every `steps:` list of a workflow. A step is one list item with the lines that it holds.
 * @param {string} text
 * @returns {{ line: number, text: string }[]} the first line number and the code text of each step
 */
export function stepsOf(text) {
  const steps = [];
  let stepsIndent = -1;
  let itemIndent = -1;
  let current = null;
  const close = () => {
    if (current !== null) steps.push({ line: current.line, text: current.lines.join("\n") });
    current = null;
  };
  for (const { line, number } of codeLines(text)) {
    const indent = indentOf(line);
    if (stepsIndent >= 0 && indent <= stepsIndent) {
      close();
      stepsIndent = -1;
    }
    if (/^\s*steps:\s*$/.test(line)) {
      close();
      stepsIndent = indent;
      itemIndent = -1;
      continue;
    }
    if (stepsIndent < 0) continue;
    if (/^\s*- /.test(line) && (itemIndent < 0 || indent === itemIndent)) {
      close();
      itemIndent = indent;
      current = { line: number, lines: [line] };
    } else if (current !== null) {
      current.lines.push(line);
    }
  }
  close();
  return steps;
}

/**
 * Each `uses:` line of a workflow. A path that starts with `./` is a local action and is not listed.
 * @param {string} text
 * @returns {{ line: number, value: string, comment: string }[]}
 */
export function usesOf(text) {
  const found = [];
  for (const { line, number } of codeLines(text)) {
    const m = /^\s*(?:- )?uses:\s*(\S+)\s*(?:#\s*(.*))?$/.exec(line);
    if (m !== null && !m[1].startsWith("./")) found.push({ line: number, value: m[1], comment: (m[2] ?? "").trim() });
  }
  return found;
}

/**
 * A checkout step that leaves the token in the git configuration of the work tree.
 * @param {{ name: string, text: string }[]} workflows
 * @returns {{ workflow: string, line: number }[]}
 */
export function checkoutsKeepingToken(workflows) {
  return workflows.flatMap(({ name, text }) =>
    stepsOf(text)
      .filter((step) => /\buses:\s*actions\/checkout@/.test(step.text) && !/^\s*persist-credentials:\s*false\s*$/m.test(step.text))
      .map((step) => ({ workflow: name, line: step.line })),
  );
}

const PINNED = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_./-]+@[0-9a-f]{40}$/;
const VERSION_COMMENT = /^v\d+(\.\d+){0,2}\b/;

/**
 * An action that is not pinned by a full commit SHA, or whose pin has no version comment.
 * @param {{ name: string, text: string }[]} workflows
 * @returns {{ workflow: string, line: number, uses: string, reason: string }[]}
 */
export function unpinnedActions(workflows) {
  const problems = [];
  for (const { name, text } of workflows) {
    for (const use of usesOf(text)) {
      if (!PINNED.test(use.value)) problems.push({ workflow: name, line: use.line, uses: use.value, reason: "not pinned by a full commit SHA" });
      else if (!VERSION_COMMENT.test(use.comment)) problems.push({ workflow: name, line: use.line, uses: use.value, reason: "no version comment after the SHA" });
    }
  }
  return problems;
}

// A command that takes a package from the registry by a version range or a tag, with no lockfile to check its hash.
const OUTSIDE_LOCKFILE = [
  [/\bnpm\s+(install|i|add)\b/, "npm install takes a package with no lockfile check"],
  [/\b(npx|bunx)\b|\bbun\s+x\b/, "a one-shot runner takes a package with no lockfile check"],
  [/\bbun\s+add\b/, "bun add changes the lockfile in the job"],
  [/\b(pnpm|yarn)\b/, "this repository uses bun.lock"],
  [/\bbun\s+install\b(?!.*--frozen-lockfile)/, "bun install without --frozen-lockfile"],
];

/**
 * A `run:` line that installs a package from outside the lockfile of the repository.
 * @param {{ name: string, text: string }[]} workflows
 * @returns {{ workflow: string, line: number, reason: string }[]}
 */
export function installsOutsideLockfile(workflows) {
  const problems = [];
  for (const { name, text } of workflows) {
    for (const { line, number } of codeLines(text)) {
      for (const [pattern, reason] of OUTSIDE_LOCKFILE) {
        if (pattern.test(line)) problems.push({ workflow: name, line: number, reason: `${reason}: ${line.trim()}` });
      }
    }
  }
  return problems;
}

/**
 * The update blocks of a Dependabot file: the ecosystem, the directory, the interval, the limit of open pull requests,
 * the groups (name, patterns and update types) and the ignore rules (dependency name and update types) of each.
 * The reader takes lists in the inline form `[a, b]`.
 * @param {string} text
 * @returns {{ ecosystem: string, directory: string | null, interval: string | null, limit: number | null,
 *   groups: Record<string, { patterns: string[], updateTypes: string[] }>, ignore: { name: string, updateTypes: string[] }[] }[]}
 */
export function dependabotUpdates(text) {
  const updates = [];
  const value = (raw) => raw.replace(/\s+#.*$/, "").trim().replace(/^["']|["']$/g, "");
  const list = (raw) => (/^\[(.*)\]$/.exec(raw.replace(/\s+#.*$/, "").trim())?.[1] ?? "").split(",").map(value).filter((word) => word !== "");
  let group = null;
  let inGroups = false;
  let inIgnore = false;
  for (const { line } of codeLines(text)) {
    let m;
    if ((m = /^\s*- package-ecosystem:\s*(.+)$/.exec(line)) !== null) {
      updates.push({ ecosystem: value(m[1]), directory: null, interval: null, limit: null, groups: {}, ignore: [] });
      group = null;
      inGroups = false;
      inIgnore = false;
    } else if (updates.length === 0) {
      continue;
    } else if ((m = /^\s*directory:\s*(.+)$/.exec(line)) !== null) updates.at(-1).directory = value(m[1]);
    else if ((m = /^\s*interval:\s*(.+)$/.exec(line)) !== null) updates.at(-1).interval = value(m[1]);
    else if ((m = /^\s*open-pull-requests-limit:\s*(.+)$/.exec(line)) !== null) updates.at(-1).limit = Number(value(m[1]));
    else if (/^\s{4}groups:\s*$/.test(line)) {
      inGroups = true;
      inIgnore = false;
    } else if (/^\s{4}ignore:\s*$/.test(line)) {
      inIgnore = true;
      inGroups = false;
    } else if (/^\s{4}\S/.test(line)) {
      inGroups = false;
      inIgnore = false;
    } else if (inGroups && (m = /^\s{6}([A-Za-z0-9_-]+):\s*$/.exec(line)) !== null) {
      group = { patterns: [], updateTypes: [] };
      updates.at(-1).groups[m[1]] = group;
    } else if (inGroups && group !== null && (m = /^\s*patterns:\s*(.+)$/.exec(line)) !== null) group.patterns = list(m[1]);
    else if (inGroups && group !== null && (m = /^\s*update-types:\s*(.+)$/.exec(line)) !== null) group.updateTypes = list(m[1]);
    else if (inIgnore && (m = /^\s*- dependency-name:\s*(.+)$/.exec(line)) !== null) updates.at(-1).ignore.push({ name: value(m[1]), updateTypes: [], versions: [] });
    else if (inIgnore && updates.at(-1).ignore.length > 0 && (m = /^\s*update-types:\s*(.+)$/.exec(line)) !== null) updates.at(-1).ignore.at(-1).updateTypes = list(m[1]);
    else if (inIgnore && updates.at(-1).ignore.length > 0 && (m = /^\s*versions:\s*(.+)$/.exec(line)) !== null) updates.at(-1).ignore.at(-1).versions = list(m[1]);
  }
  return updates;
}
