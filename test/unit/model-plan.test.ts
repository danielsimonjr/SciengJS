import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

function read(path: string): string {
  return readFileSync(new URL("../../" + path, import.meta.url), "utf8").replaceAll("\r\n", "\n");
}

const planPath = "superpowers/plans/2026-12-17-universal-model-plan.md";
const plan = read("docs/" + planPath);
const decision = read("docs/analysis/universal-model/decision.md");
const design = read("docs/superpowers/specs/2026-11-01-scieng-engine-design.md");

// These tables use one line per row, with no pipes inside a cell.
function table(text: string, header: string): string[][] {
  const lines = text.split("\n");
  const start = lines.indexOf(header);
  if (start < 0) throw new Error("Missing table " + header);
  const rows: string[][] = [];
  for (let i = start + 2; lines[i]?.startsWith("|"); i++) {
    rows.push(lines[i].split("|").slice(1, -1).map(cell => cell.trim()));
  }
  expect(rows.length).toBeGreaterThan(0);
  return rows;
}

test("the plan assigns each accepted fit change to a phase", () => {
  const changes = table(decision, "| No. | Change | Section of this record |").map(([id]) => Number(id));
  expect(changes).toEqual(Array.from({ length: 13 }, (_, i) => i + 1));
  const assigned: number[] = [];
  for (const [group, phase] of table(plan, "| Changes | Phase |")) {
    expect(phase).toMatch(/\bP[1-6]\b/);
    for (const token of group.split("(")[0].trim().split(/, | and /)) {
      const [first, last = first] = token.split(" to ").map(Number);
      expect(first).toBeGreaterThanOrEqual(1);
      expect(last).toBeGreaterThanOrEqual(first);
      expect(last).toBeLessThanOrEqual(changes.length);
      for (let id = first; id <= last; id++) assigned.push(id);
    }
  }
  expect(assigned.sort((a, b) => a - b)).toEqual(changes);
});

test("the roadmap links each model issue to the tests that cover it", () => {
  const rows = table(read("docs/ROADMAP.md"), "| Topic | Test coverage | Issue |");
  const suites = ["reader", "fit2/structures", "fit2/science", "fit2/documents", "safety/routes", "fit2/geometry"];
  expect(rows).toHaveLength(suites.length);
  for (const [i, suite] of suites.entries()) {
    const [, evidence, issue] = rows[i];
    const file = "test/model/" + suite + ".test.ts";
    expect(issue).toContain("/issues/" + (270 + i) + ")");
    expect(evidence).toContain("](../" + file + ")");
    expect(read(file)).toContain("bun:test");
  }
  expect(read("README.md")).toContain("](docs/ROADMAP.md#universal-model)");
  expect(read("docs/ROADMAP.md")).toContain("/issues/276)");
});

test("each open current-code item has an issue or placeholder in the plan", () => {
  const register = read("docs/analysis/universal-model/challenge-register.md");
  // Later rounds can supersede a previous disposition for the same item.
  const latest = new Map<string, string>();
  for (const row of register.split("\n")) {
    if (!/^\| N\d+ \|/.test(row)) continue;
    const cells = row.split("|");
    latest.set(cells[1].trim(), cells.at(-2)!.trim());
  }
  expect(latest.size).toBeGreaterThanOrEqual(19);
  const items = table(plan, "| Item | Issue | Before |");
  for (const [id, status] of latest) {
    if (!status.startsWith("Open")) continue;
    const issue = status.match(/issue #(\d+)/i)?.[1];
    if (issue) {
      expect(items.some(([, link]) => link.includes("/issues/" + issue + ")")), id).toBe(true);
    } else {
      expect(status).toMatch(/issue to come/i);
      expect(items.some(([name, link]) => name.includes("(item " + id + ")") && link === "Issue to come"), id).toBe(true);
    }
  }
});

test("engine design references in the decision resolve to headings or list items", () => {
  const names = new Set<string>();
  for (const line of decision.split("\n")) {
    if (!line.includes("engine design")) continue;
    for (const [, name] of line.matchAll(/"([^"]+)"/g)) names.add(name);
  }
  const headings = new Set(Array.from(design.matchAll(/^#+ (.+)$/gm), match => match[1]));
  const items = new Set(Array.from(design.matchAll(/^- ([^.:\n]+)[.:]/gm), match => match[1]));
  expect(names.size).toBeGreaterThanOrEqual(11);
  for (const name of names) expect(headings.has(name) || items.has(name), name).toBe(true);
  expect(design).toMatch(/^#+ .*\(invariant I2\)$/m);
});

test("the decision names the live engine functions", () => {
  const functions = {
    "diagnostics.ts": ["returnedText"],
    "ipynb/image.ts": ["checkImage"],
    "svg/safe.ts": ["sanitizeSvg", "linkUrlAllowed", "imageUrlAllowed"],
    "molecule/cell.ts": ["cellVectors"],
  };
  for (const [file, names] of Object.entries(functions)) {
    const source = read("src/" + file);
    for (const name of names) {
      expect(decision.includes("`" + name + "`"), name).toBe(true);
      expect(source).toContain("export function " + name + "(");
    }
  }
});
