// Writes the list of the packages and TikZ libraries of the tex stage for README.md from the detection table.
//   node tools/tex/readme-libraries.ts          print the block
//   node tools/tex/readme-libraries.ts --write  replace the block in README.md between the two markers
// A test (test/unit/tex-libraries.test.ts) compares the block in README.md with this output, so the list cannot go stale.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { COLOR_TABLES, knownLibraries, knownPackages, libraryBundles } from "../../src/tex/detect.ts";

/** The line that starts the generated block in README.md. */
export const LIBRARY_BLOCK_START = "<!-- tex-libraries:start -->";
/** The line that ends the generated block in README.md. */
export const LIBRARY_BLOCK_END = "<!-- tex-libraries:end -->";

const byName = (a: string, b: string): number => (a.toLowerCase() < b.toLowerCase() ? -1 : 1);
const code = (names: readonly string[]): string => names.map((n) => `\`${n}\``).join(", ");

/** The generated block, with both markers, in the Markdown of README.md. The text ends with no line break. */
export function libraryMarkdown(): string {
  const packages = knownPackages();
  const libraries = knownLibraries();
  const lines: string[] = [LIBRARY_BLOCK_START];
  lines.push(
    "The generated lists below come from the detection table of the tex stage (`src/tex/detect.ts` and `src/tex/libraries.json`). A test compares them with the table. Run `node tools/tex/readme-libraries.ts --write` to update them.",
    "",
    "Packages. A bundle loads only when the source needs one of its packages or libraries.",
    "",
    "| Bundle | Packages |",
    "|---|---|",
  );
  for (const [bundle, names] of Object.entries(packages.bundles)) lines.push(`| \`${bundle}\` | ${code(names)} |`);
  lines.push(
    "",
    `The xcolor name tables ${code(COLOR_TABLES)} load the bundle \`color\`. A package option, a class option or \`\\PassOptionsToPackage\` can name a table.`,
    "",
    "A package with the GPL as its only licence rejects with `E_UNSUPPORTED`. The message names the replacement:",
    "",
    "| Package | Replacement |",
    "|---|---|",
  );
  for (const [name, replacement] of Object.entries(packages.rejected)) lines.push(`| \`${name}\` | ${replacement} |`);

  const tikz = [...new Set([...libraries.tikz, ...libraries.pgf])].sort(byName);
  /** The table rows of a list of libraries: one row for each set of bundles. */
  const groupRows = (kind: "tikz" | "pgf", names: readonly string[]): string[] => {
    const groups = new Map<string, string[]>();
    for (const name of names) {
      const key = ["core", ...libraryBundles(kind, name)!].join(" + ");
      groups.set(key, [...(groups.get(key) ?? []), name]);
    }
    return [...groups]
      .sort(([a], [b]) => a.length - b.length || (a < b ? -1 : 1))
      .map(([key, group]) => `| ${key.split(" + ").map((b) => `\`${b}\``).join(" + ")} | ${code(group)} |`);
  };
  lines.push(
    "",
    `TikZ libraries. \`\\usetikzlibrary{...}\` accepts ${tikz.length} libraries of the pinned PGF release, as one name or in a comma list. The table gives the bundles that each library needs.`,
    "",
    "| Bundles | Libraries |",
    "|---|---|",
  );
  lines.push(...groupRows("tikz", tikz));
  lines.push(
    "",
    `\`\\usepgflibrary{...}\` accepts ${libraries.pgf.length} pgf libraries. The table gives the bundles that each pgf library needs.`,
    "",
    "| Bundles | Libraries |",
    "|---|---|",
  );
  lines.push(...groupRows("pgf", [...libraries.pgf].sort(byName)));
  lines.push(
    "",
    "A library that needs LuaTeX or a second program rejects with `E_UNSUPPORTED`. The message names the library and the line:",
    "",
    "| Library | Reason |",
    "|---|---|",
  );
  for (const rule of libraries.rejected) lines.push(`| \`${rule.prefix}\` and its sub-libraries | ${rule.reason} |`);
  lines.push("", "A library that is in no bundle rejects with `E_UNSUPPORTED` in the same way.", LIBRARY_BLOCK_END);
  return lines.join("\n");
}

if (process.argv[1] !== undefined && process.argv[1].endsWith("readme-libraries.ts")) {
  if (process.argv.includes("--write")) {
    const file = fileURLToPath(new URL("../../README.md", import.meta.url));
    const text = readFileSync(file, "utf8");
    const nl = text.includes("\r\n") ? "\r\n" : "\n";
    const flat = text.replace(/\r\n/g, "\n");
    const start = flat.indexOf(LIBRARY_BLOCK_START);
    const end = flat.indexOf(LIBRARY_BLOCK_END);
    if (start < 0 || end < start) throw new Error(`README.md has no block between ${LIBRARY_BLOCK_START} and ${LIBRARY_BLOCK_END}`);
    const next = flat.slice(0, start) + libraryMarkdown() + flat.slice(end + LIBRARY_BLOCK_END.length);
    writeFileSync(file, nl === "\n" ? next : next.replace(/\n/g, nl));
    console.log("README.md updated");
  } else {
    console.log(libraryMarkdown());
  }
}
