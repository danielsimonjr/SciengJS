// Finds the module entries of package.json that the README does not document.
// The functions do no I/O: the caller passes the parsed package.json and the text of the README.

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The import specifier of each module entry of `exports`, root first. A string target, such as `./package.json`,
 * is a plain file and not a module, so it has no specifier.
 */
export function moduleSpecifiers(pkg) {
  return Object.entries(pkg.exports)
    .filter(([, target]) => typeof target === "object" && target !== null)
    .map(([key]) => (key === "." ? pkg.name : pkg.name + key.slice(1)));
}

/** The entries of a section: one text for each `### ` heading that names a specifier in backticks. The key is the specifier. */
export function entriesOf(sectionText) {
  const entries = new Map();
  for (const block of sectionText.split(/^### /m).slice(1)) {
    const heading = block.split(/\r?\n/, 1)[0].match(/^`([^`]+)`\s*$/);
    if (heading !== null) entries.set(heading[1], block);
  }
  return entries;
}

/** The names that the import line of an entry takes from the specifier, or undefined when the entry has no such line. */
export function importedNames(entry, specifier) {
  const line = entry.match(new RegExp(`^import \\{([^}]*)\\} from "${escapeRegExp(specifier)}";\\s*$`, "m"));
  return line === null ? undefined : line[1].split(",").map((name) => name.trim()).filter(Boolean);
}

/** The identifiers in backticks of the paragraph that starts with `Main exports:`, or undefined when the entry has no such paragraph. */
export function listedExports(entry) {
  const paragraph = entry.match(/^Main exports:[^\n]*(?:\n(?!\s*\n)[^\n]*)*/m);
  if (paragraph === null) return undefined;
  return [...paragraph[0].matchAll(/`([A-Za-z_$][\w$]*)`/g)].map((m) => m[1]);
}

/**
 * The problems of the documentation of the entries: a module entry with no entry in the section, an entry without an
 * import line, a list of exports or a sentence that says when to use it, and a specifier in the README that
 * package.json does not export.
 */
export function entryProblems({ pkg, section, readme }) {
  const specifiers = moduleSpecifiers(pkg);
  const entries = entriesOf(section);
  const problems = [];
  for (const specifier of specifiers) {
    const entry = entries.get(specifier);
    if (entry === undefined) {
      problems.push(`${specifier}: the section has no entry`);
      continue;
    }
    if ((importedNames(entry, specifier) ?? []).length === 0) problems.push(`${specifier}: the entry has no import line that names an export`);
    if ((listedExports(entry) ?? []).length === 0) problems.push(`${specifier}: the entry has no "Main exports:" paragraph with a name`);
    if (!/^Use it when /m.test(entry)) problems.push(`${specifier}: the entry has no "Use it when" sentence`);
  }
  const named = readme.match(new RegExp(`${escapeRegExp(pkg.name)}(?:/[A-Za-z0-9_-]+)?`, "g")) ?? [];
  for (const specifier of new Set(named)) {
    if (!specifiers.includes(specifier)) problems.push(`${specifier}: the README names it, but package.json does not export it`);
  }
  return problems;
}
