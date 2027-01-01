/** Generate the architecture reports and check the written guides without storing changing counts. */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(import.meta.resolve("@danielsimonjr/repo-tools/dist/cli.js"));
const folder = "docs/architecture";

/** Run the pinned repo-tools and return its exit code. */
function run(args) {
  const result = spawnSync(process.execPath, [cli, ...args], { stdio: "inherit" });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

/** The Markdown files of the architecture folder. */
function markdown() {
  return readdirSync(folder).filter((name) => name.toLowerCase().endsWith(".md")).sort();
}

const mode = process.argv[2];
if (mode === "map") {
  const saved = new Map();
  for (const name of markdown()) {
    const path = join(folder, name);
    const content = readFileSync(path);
    if (!content.toString("utf8").split(/\r?\n/).some((line) => line.trim() === "<!-- repo-map:no-verification -->")) {
      saved.set(path, content);
    }
  }
  try {
    process.exitCode = run(["map", "."]);
  } finally {
    for (const [path, content] of saved) writeFileSync(path, content);
  }
} else if (mode === "check") {
  const scratch = mkdtempSync(join(tmpdir(), "sciengjs-architecture-"));
  const originals = new Map();
  try {
    for (const name of markdown()) {
      const text = readFileSync(join(folder, name), "utf8");
      if (!text.split(/\r?\n/).some((line) => line.trim() === "<!-- repo-map:no-verification -->")) originals.set(name, text);
    }
    const out = relative(process.cwd(), scratch);
    let generated = new Map();
    try {
      process.exitCode = run(["map", "."]);
      for (const name of originals.keys()) generated.set(name, readFileSync(join(folder, name), "utf8"));
    } finally {
      for (const [name, text] of originals) writeFileSync(join(folder, name), text);
    }
    if (process.exitCode === 0) {
      // Fill only the generated counts. An explicit value remains a claim that the check must verify.
      for (const [name, original] of originals) {
        const before = original.split("\n");
        const after = generated.get(name).split("\n");
        if (before.length !== after.length) throw new Error("The map changed the lines of " + name);
        const checked = before.map((line, index) =>
          /^\| \w+ \| generated \| [^|]+ \|\r?$/.test(line) ? after[index] : line,
        );
        writeFileSync(join(scratch, name), checked.join("\n"));
      }
      process.exitCode = run(["check", ".", "--docs=" + out]);
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
} else {
  console.error("Usage: node scripts/architecture-docs.mjs <map|check>");
  process.exitCode = 1;
}
