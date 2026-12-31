import { describe, expect, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "..", "..");
const read = (path) => readFileSync(join(root, path), "utf8");
const reports = [
  "DEPENDENCY_GRAPH.md",
  "FILE_INVENTORY.md",
  "TEST_COVERAGE.md",
  "dependency-graph.json",
  "dependency-graph.yaml",
  "dependency-layers.json",
  "dependency-summary.compact.json",
  "duplicate-symbols.json",
  "duplicate-symbols.md",
  "file-inventory.json",
  "package-export-surfaces.json",
  "test-coverage.json",
  "unused-analysis.json",
  "unused-analysis.md",
].map((name) => "docs/architecture/" + name);
const guides = ["API", "ARCHITECTURE", "COMPONENTS", "DATAFLOW", "OVERVIEW"].map(
  (name) => "docs/architecture/" + name + ".md",
);
const tracked = () =>
  execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" }).split("\0").filter(Boolean);

describe("the generated architecture reports", () => {
  test("Git ignores each generated report and tracks each written guide", () => {
    const files = tracked();
    for (const path of reports) {
      expect([path, files.includes(path)]).toEqual([path, false]);
      expect([path, spawnSync("git", ["check-ignore", "--no-index", "-q", path], { cwd: root }).status]).toEqual([path, 0]);
    }
    for (const path of guides) expect([path, files.includes(path)]).toEqual([path, true]);
  });

  test("the written guides keep only the invariant counts", () => {
    for (const path of guides) {
      const text = read(path);
      const section = text.slice(text.indexOf("## Verification"));
      for (const line of section.split("\n")) {
        const row = /^\| (\w+) \| ([^|]+?) \| ([^|]+?) \|$/.exec(line);
        if (!row || row[1] === "Claim") continue;
        expect([path, row[1], row[2]]).toEqual([path, row[1], row[1] === "runtimeCircularDeps" ? "0" : "generated"]);
      }
    }
  });

  test("CI generates the reports, checks the guides and saves the reports as an artifact", () => {
    const ci = read(".github/workflows/ci.yml");
    const job = ci.slice(ci.indexOf("\n  architecture-docs:"), ci.indexOf("\n  prose:"));
    expect(job).toContain("bun run docs:check");
    expect(job.indexOf("bun run docs:check")).toBeLessThan(job.indexOf("name: architecture-reports"));
    expect(job).toContain("name: architecture-reports");
  });
});
