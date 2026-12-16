// Writes the option tables of README.md from the options table (src/options.ts).
//   node tools/options-readme.ts          print the block
//   node tools/options-readme.ts --write  replace the block in README.md between the two markers
// A test (test/unit/options-table.test.ts) compares the block in README.md with this output, so the tables cannot go stale.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describeSpec, OPTION_TABLE, type OptionSpec } from "../src/options.ts";

/** The line that starts the generated block in README.md. */
export const OPTION_BLOCK_START = "<!-- options:start -->";
/** The line that ends the generated block in README.md. */
export const OPTION_BLOCK_END = "<!-- options:end -->";

type Row = { pairs: string[]; name: string; spec: OptionSpec };

/** One row for each option and each set of pairs that give the option the same spec. */
function rows(): Row[] {
  const byKey = new Map<string, Row>();
  for (const [pair, options] of Object.entries(OPTION_TABLE as Record<string, Record<string, OptionSpec>>)) {
    for (const [name, spec] of Object.entries(options)) {
      const key = `${name}\u0000${JSON.stringify(spec)}`;
      const row = byKey.get(key);
      if (row === undefined) byKey.set(key, { pairs: [pair], name, spec });
      else row.pairs.push(pair);
    }
  }
  return [...byKey.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.pairs[0]! < b.pairs[0]! ? -1 : 1));
}

/** The generated block, with both markers, in the Markdown of README.md. The text ends with no line break. */
export function optionMarkdown(): string {
  const lines: string[] = [OPTION_BLOCK_START];
  lines.push(
    "The table below comes from the options table of the engine (`src/options.ts`). A test compares it with the README. Run `node tools/options-readme.ts --write` to update it.",
    "",
    "A pair is written as the input type, a colon and the output format. A name that a pair does not list rejects with `E_INPUT`. A value that the option does not allow rejects with `E_INPUT`. A value of `undefined` counts as absent.",
    "",
    "| Pairs | Option | Allowed values | Meaning |",
    "|---|---|---|---|",
  );
  for (const row of rows()) {
    const pairs = row.pairs.map((p) => `\`${p}\``).join(", ");
    lines.push(`| ${pairs} | \`${row.name}\` | ${describeSpec(row.spec)} | ${row.spec.doc} |`);
  }
  const none = Object.entries(OPTION_TABLE as Record<string, Record<string, OptionSpec>>)
    .filter(([, options]) => Object.keys(options).length === 0)
    .map(([pair]) => pair);
  // One list item for each input type: one sentence with every pair is too long for the prose gate.
  const byType = new Map<string, string[]>();
  for (const pair of none) {
    const type = pair.slice(0, pair.indexOf(":"));
    byType.set(type, [...(byType.get(type) ?? []), `\`${pair}\``]);
  }
  lines.push("", "These pairs take no option:", "", ...[...byType.values()].map((pairs) => `- ${pairs.join(", ")}`), OPTION_BLOCK_END);
  return lines.join("\n");
}

if (process.argv[1] !== undefined && process.argv[1].endsWith("options-readme.ts")) {
  if (process.argv.includes("--write")) {
    const file = fileURLToPath(new URL("../README.md", import.meta.url));
    const text = readFileSync(file, "utf8");
    const nl = text.includes("\r\n") ? "\r\n" : "\n";
    const flat = text.replace(/\r\n/g, "\n");
    const start = flat.indexOf(OPTION_BLOCK_START);
    const end = flat.indexOf(OPTION_BLOCK_END);
    if (start < 0 || end < start) throw new Error(`README.md has no block between ${OPTION_BLOCK_START} and ${OPTION_BLOCK_END}`);
    const next = flat.slice(0, start) + optionMarkdown() + flat.slice(end + OPTION_BLOCK_END.length);
    writeFileSync(file, nl === "\n" ? next : next.replace(/\n/g, nl));
    console.log("README.md updated");
  } else {
    console.log(optionMarkdown());
  }
}
