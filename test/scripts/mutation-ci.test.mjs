// The mutation audit runs in CI: each list is checked on each pull request, and each list runs on a schedule.
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { stepsOf, usesOf } from "../support/workflow-policy.mjs";

const root = resolve(import.meta.dir, "..", "..");
const listFolder = join(root, "test", "mutation");
const workflow = readFileSync(join(root, ".github", "workflows", "mutation.yml"), "utf8").replace(/\r\n/g, "\n");
const listFiles = readdirSync(listFolder).filter((name) => name.endsWith("-mutants.json") || name === "mutants.json");

/** The lines of the workflow that are not comments. */
const code = workflow
  .split("\n")
  .filter((line) => !/^\s*#/.test(line))
  .join("\n");

describe("the lists of the repository", () => {
  test("every list is valid on the current source: each original text occurs once, no entry is malformed", () => {
    const r = spawnSync(process.execPath, [join(listFolder, "run-mutants.mjs"), "--validate", "--config=test/mutation", `--root=${root}`], {
      encoding: "utf8",
      timeout: 60000,
    });
    expect(r.stdout.trim().split("\n").slice(-1)[0]).toMatch(/: 0 problem\(s\)$/);
    expect(r.status).toBe(0);
    // The limit of the test equals the limit of the child process. The default limit of 5 s of the test runner is too short under load.
  }, 60000);

  test("the runner reads every JSON file of the folder, so a file that is not a list does not hide in it", () => {
    expect(readdirSync(listFolder).filter((name) => name.endsWith(".json")).sort()).toEqual([...listFiles].sort());
  });

  test("a word of `needs` is a word that the workflow acts on", () => {
    for (const name of listFiles) {
      const needs = JSON.parse(readFileSync(join(listFolder, name), "utf8")).needs ?? [];
      for (const word of needs) expect(code).toContain(`contains(matrix.needs, '${word}')`);
    }
  });

  test("the lists that need the TeX bundles are the lists whose tests skip without them", () => {
    const needing = listFiles.filter((name) => (JSON.parse(readFileSync(join(listFolder, name), "utf8")).needs ?? []).includes("tex-bundles")).sort();
    // A test file that reads the variable of the bundle folder. The pattern needs `process.env`, so this file does not match it.
    const gated = /process\.env(?:\.SCIENG_TEX_BUNDLE_DIR|\[BUNDLE_DIR_VAR\])/;
    const reading = listFiles
      .filter((name) => {
        const tests = new Set(JSON.parse(readFileSync(join(listFolder, name), "utf8")).mutants.map((m) => m.test));
        return [...tests].some((test) => gated.test(readFileSync(join(root, test), "utf8")));
      })
      .sort();
    expect(needing).toEqual(reading);
  });
});

describe("the workflow mutation.yml", () => {
  test("it runs on a pull request, on a push to main, every week and on request", () => {
    for (const trigger of ["pull_request:", "push:", "schedule:", "workflow_dispatch:"]) expect(code).toContain(`  ${trigger}`);
  });

  test("a pull request runs the check of the lists with no test run, on the folder", () => {
    const steps = stepsOf(workflow).map((step) => step.text);
    expect(steps.some((step) => /run: node test\/mutation\/run-mutants\.mjs --validate --config=test\/mutation\s*$/.test(step))).toBe(true);
  });

  test("the full run is for the schedule and for a request, never for a pull request", () => {
    expect(code).toMatch(/plan:[\s\S]*?if: github\.event_name == 'schedule' \|\| github\.event_name == 'workflow_dispatch'/);
    expect(code).toContain("needs: plan");
  });

  test("the matrix comes from the plan script, so a new list joins with no edit of the workflow", () => {
    expect(code).toContain("node scripts/mutation-plan.mjs");
    expect(code).toContain("fromJSON(needs.plan.outputs.matrix)");
  });

  test("the list name reaches the shell through an environment variable, not through the text of the command", () => {
    expect(code).toContain("LIST: ${{ matrix.list }}");
    expect(code).toContain('--config="$LIST"');
    expect(code).not.toMatch(/run:.*\$\{\{\s*matrix\./);
  });

  test("no step reads a secret, and the token has read access only", () => {
    expect(code).not.toMatch(/secrets\./);
    expect(code).toMatch(/permissions:\n  contents: read\n/);
  });

  test("each action is one that the other workflows of the repository already pin", () => {
    const others = readdirSync(join(root, ".github", "workflows"))
      .filter((name) => name !== "mutation.yml" && /\.ya?ml$/.test(name))
      .flatMap((name) => usesOf(readFileSync(join(root, ".github", "workflows", name), "utf8")).map((u) => u.value));
    const own = usesOf(workflow).map((u) => u.value);
    expect(own.length).toBeGreaterThan(0);
    for (const use of own) expect(others).toContain(use);
  });
});
