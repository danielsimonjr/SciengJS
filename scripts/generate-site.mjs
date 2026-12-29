/** Build both project pages from the README and the public TypeScript entry points. */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { writeSite } from "./site.mjs";

const json = (path) => JSON.parse(readFileSync(path, "utf8"));
const pkg = json("package.json");
const github = pkg.repository.url.replace(/^git\+|\.git$/g, "");
const readme = readFileSync("README.md", "utf8").replaceAll("\r\n", "\n");
const install = readme.match(/^## Install\n\n```sh\n([\s\S]+?)\n```/m)?.[1];
const quickStart = readme.match(/^## Quick start\n\n```js\n([\s\S]+?)\n```/m)?.[1];
if (!install || !quickStart) throw new Error("Check the Install and Quick start sections in README.md");

/** Read the same source graph as docs:map without changing the architecture reports. */
function publicEntries() {
  const scratch = mkdtempSync(join(tmpdir(), "sciengjs-reference-"));
  const out = relative(process.cwd(), scratch);
  try {
    execFileSync(process.execPath, [
      fileURLToPath(import.meta.resolve("@danielsimonjr/repo-tools/dist/cli.js")),
      "map", ".", "--api-entry=src/index.ts", `--api-surface=${out}/api.json`, `--out=${out}`,
    ]);
    const { symbols, unresolved } = json(join(scratch, "api.json"));
    if (unresolved.length || !symbols.length) throw new Error("Incomplete API for src/index.ts");
    const entries = symbols.map((symbol) => ({
      group: pkg.name,
      name: symbol.name,
      description: symbol.summary,
      signature: symbol.kind === "function"
        ? `${symbol.name}${symbol.typeParams ?? ""}(${symbol.params})${symbol.returnType ? ": " + symbol.returnType : ""}`
        : `${symbol.kind} ${symbol.name}`,
      href: `${github}/blob/main/${symbol.declaredIn}#L${symbol.line}`,
    }));

    // Only package subpaths with a declaration entry expose TypeScript exports.
    const { modules } = json(join(scratch, "dependency-graph.json"));
    for (const [key, target] of Object.entries(pkg.exports)) {
      if (key === "." || !target.types) continue;
      const entry = target.types.replace(/^\.\/dist\//, "src/").replace(/\.d\.ts$/, ".ts");
      const names = modules.src[entry]?.exports;
      if (!names?.length) throw new Error(`Missing exports for ${entry}`);
      for (const name of names) {
        entries.push({ group: pkg.name + key.slice(1), name, href: `${github}/blob/main/${entry}` });
      }
    }
    return entries;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

writeSite(process.argv[2] ?? "site", {
  name: "SciengJS",
  pitch: pkg.description,
  github,
  docs: `${github}/blob/main/docs/README.md`,
  npm: `https://www.npmjs.com/package/${pkg.name}`,
  features: [
    ["Diagrams", "Render Graphviz DOT and Mermaid diagrams to SVG or PNG."],
    ["Science", "Draw formulas from LaTeX, plot CSV data and preview FITS images."],
    ["Local rendering", "Each render runs in a worker with time and memory limits."],
  ],
  install,
  quickStart,
  entries: publicEntries(),
});
