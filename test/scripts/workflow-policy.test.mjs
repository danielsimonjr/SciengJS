import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  checkoutsKeepingToken,
  dependabotUpdates,
  installsOutsideLockfile,
  stepsOf,
  unpinnedActions,
  usesOf,
} from "../support/workflow-policy.mjs";

const root = resolve(import.meta.dir, "..", "..");
const config = JSON.parse(readFileSync(join(root, "test/support/ci-coverage.json"), "utf8"));
const workflowFolder = join(root, config.workflowFolder);
const workflows = readdirSync(workflowFolder)
  .filter((name) => /\.ya?ml$/.test(name))
  .map((name) => ({ name, text: readFileSync(join(workflowFolder, name), "utf8") }));

const SHA = "3d3c42e5aac5ba805825da76410c181273ba90b1";
const wf = (text) => [{ name: "x.yml", text }];

describe("the step reader", () => {
  const text = [
    "jobs:",
    "  a:",
    "    steps:",
    "      # persist-credentials: false (a comment does not count)",
    "      - uses: actions/checkout@" + SHA + " # v7.0.1",
    "        with:",
    "          fetch-depth: 0",
    "",
    "      - name: Build",
    "        run: bun run build",
    "  b:",
    "    runs-on: x",
    "    steps:",
    "      - run: echo",
  ].join("\n");

  test("it splits each list of steps into its items and ignores comment lines", () => {
    const steps = stepsOf(text);
    expect(steps.map((s) => s.line)).toEqual([5, 9, 14]);
    expect(steps[0].text).toContain("fetch-depth");
    expect(steps[0].text).not.toContain("persist-credentials");
    expect(steps[1].text).toContain("bun run build");
  });

  test("usesOf lists each remote action and skips a local one", () => {
    const list = usesOf(["      - uses: ./local", "      - uses: a/b@" + SHA + " # v1.2.3", "        uses: c/d@v4"].join("\n"));
    expect(list.map((u) => u.value)).toEqual(["a/b@" + SHA, "c/d@v4"]);
    expect(list[0].comment).toBe("v1.2.3");
  });
});

describe("a checkout that keeps the token", () => {
  const body = (extra) => ["    steps:", "      - uses: actions/checkout@" + SHA + " # v7.0.1", ...extra].join("\n");

  test("a checkout with no `with` block is reported with its line", () => {
    expect(checkoutsKeepingToken(wf(body([])))).toEqual([{ workflow: "x.yml", line: 2 }]);
  });

  test("a checkout whose `with` block does not set the key is reported", () => {
    expect(checkoutsKeepingToken(wf(body(["        with:", "          fetch-depth: 0"])))).toHaveLength(1);
  });

  test("`persist-credentials: true` and a comment that names the key are reported", () => {
    expect(checkoutsKeepingToken(wf(body(["        with:", "          persist-credentials: true"])))).toHaveLength(1);
    expect(checkoutsKeepingToken(wf(body(["        # persist-credentials: false"])))).toHaveLength(1);
  });

  test("the key set to false is accepted, and the key of the next step does not count", () => {
    expect(checkoutsKeepingToken(wf(body(["        with:", "          persist-credentials: false"])))).toEqual([]);
    const next = body([]) + "\n      - uses: other/action@" + SHA + " # v1\n        with:\n          persist-credentials: false";
    expect(checkoutsKeepingToken(wf(next))).toHaveLength(1);
  });
});

describe("an action that is not pinned", () => {
  test("a tag, a branch, a short SHA and a pin with no version comment are reported", () => {
    const text = [
      "      - uses: actions/checkout@v4",
      "      - uses: actions/checkout@main",
      "      - uses: actions/checkout@3d3c42e",
      "      - uses: actions/checkout@" + SHA,
      "      - uses: actions/checkout@" + SHA + " # latest",
    ].join("\n");
    expect(unpinnedActions(wf(text)).map((p) => p.line)).toEqual([1, 2, 3, 4, 5]);
  });

  test("a full SHA with a version comment and a local action are accepted", () => {
    expect(unpinnedActions(wf("      - uses: actions/checkout@" + SHA + " # v7.0.1\n      - uses: ./action"))).toEqual([]);
  });
});

describe("an install that no lockfile checks", () => {
  test.each([
    ["npm install --global --ignore-scripts @scope/tool@1.2.3"],
    ["npm i left-pad"],
    ["npx some-tool"],
    ["bunx some-tool"],
    ["bun x some-tool"],
    ["bun add some-tool"],
    ["bun install"],
    ["yarn add x"],
  ])("`%s` is reported", (command) => {
    expect(installsOutsideLockfile(wf(`        run: ${command}`))).toHaveLength(1);
  });

  test("a frozen install, `npm ci` and a comment are accepted", () => {
    const text = ["        run: bun install --frozen-lockfile", "        run: npm ci --ignore-scripts", "        # npm install would be wrong here"].join("\n");
    expect(installsOutsideLockfile(wf(text))).toEqual([]);
  });
});

describe("the Dependabot reader", () => {
  const text = [
    "version: 2",
    "updates:",
    '  - package-ecosystem: "github-actions"',
    '    directory: "/"',
    "    schedule:",
    '      interval: "weekly"',
    "    open-pull-requests-limit: 2",
    "    groups:",
    "      all-minor:",
    '        patterns: ["*"]',
    '        update-types: ["minor", "patch"]',
    "      tools:",
    "        patterns: [a, b]",
    "  - package-ecosystem: bun # the lockfile is bun.lock",
    "    directory: /",
    "    schedule:",
    "      interval: daily",
    "    ignore:",
    "      - dependency-name: mermaid",
    '        update-types: ["version-update:semver-major"]',
    "      - dependency-name: other",
    "      - dependency-name: manifold",
    '        versions: [">=3.5.0", "4.x"] # a comment',
    "    commit-message:",
    '      prefix: "x"',
  ].join("\n");

  test("it reads the ecosystem, the directory, the interval and the limit of each block", () => {
    expect(dependabotUpdates(text).map((u) => [u.ecosystem, u.directory, u.interval, u.limit])).toEqual([
      ["github-actions", "/", "weekly", 2],
      ["bun", "/", "daily", null],
    ]);
  });

  test("it reads each group with its patterns and update types", () => {
    expect(dependabotUpdates(text)[0].groups).toEqual({
      "all-minor": { patterns: ["*"], updateTypes: ["minor", "patch"] },
      tools: { patterns: ["a", "b"], updateTypes: [] },
    });
    expect(dependabotUpdates(text)[1].groups).toEqual({});
  });

  test("it reads each ignore rule, and a group of one block does not leak into the next", () => {
    expect(dependabotUpdates(text)[1].ignore).toEqual([
      { name: "mermaid", updateTypes: ["version-update:semver-major"], versions: [] },
      { name: "other", updateTypes: [], versions: [] },
      { name: "manifold", updateTypes: [], versions: [">=3.5.0", "4.x"] },
    ]);
    expect(dependabotUpdates(text)[0].ignore).toEqual([]);
  });
});

describe("the workflow files of this repository", () => {
  test("each checkout drops the token", () => {
    expect(checkoutsKeepingToken(workflows)).toEqual([]);
  });

  test("each action is pinned by a full commit SHA with a version comment", () => {
    expect(unpinnedActions(workflows)).toEqual([]);
  });

  test("each install comes from the lockfile", () => {
    expect(installsOutsideLockfile(workflows)).toEqual([]);
  });

  test("no workflow is a trial: no file name starts with trial- and no trigger names a trial branch", () => {
    for (const w of workflows) {
      expect([w.name, /^trial-/.test(w.name)]).toEqual([w.name, false]);
      const code = w.text
        .split("\n")
        .filter((line) => !/^\s*#/.test(line))
        .join("\n");
      expect([w.name, /^\s*-\s*["']?trial\//m.test(code)]).toEqual([w.name, false]);
    }
  });

  test("the step reader finds steps in each workflow, so no rule passes on an empty read", () => {
    expect(workflows.length).toBeGreaterThan(0);
    expect(workflows.every((w) => stepsOf(w.text).length > 0)).toBe(true);
  });
});

describe("the Dependabot file", () => {
  const path = join(root, ".github/dependabot.yml");
  const updates = () => dependabotUpdates(readFileSync(path, "utf8"));

  test("it exists", () => {
    expect(existsSync(path)).toBe(true);
  });

  test("each ecosystem has a low limit of open pull requests", () => {
    for (const u of updates()) expect([u.ecosystem, u.limit !== null && u.limit >= 1 && u.limit <= 2]).toEqual([u.ecosystem, true]);
  });

  test("each ecosystem has one group for the minor and patch updates, and no group takes a major update", () => {
    for (const u of updates()) {
      const groups = Object.values(u.groups);
      expect([u.ecosystem, groups.length]).toEqual([u.ecosystem, 1]);
      expect([u.ecosystem, groups[0].patterns, groups[0].updateTypes]).toEqual([u.ecosystem, ["*"], ["minor", "patch"]]);
    }
  });

  test("an ignore rule names a major update or a range of versions, never a whole package", () => {
    for (const u of updates()) {
      for (const rule of u.ignore) {
        const major = rule.updateTypes.length === 1 && rule.updateTypes[0] === "version-update:semver-major" && rule.versions.length === 0;
        const range = rule.updateTypes.length === 0 && rule.versions.length > 0;
        expect([rule.name, major || range]).toEqual([rule.name, true]);
      }
    }
  });

  test("Mermaid stays on its major, and manifold-3d stays below 3.5.0 until a person reviews its dependency growth", () => {
    const rules = Object.fromEntries(updates().find((u) => u.ecosystem === "bun").ignore.map((rule) => [rule.name, rule]));
    expect(rules.mermaid.updateTypes).toEqual(["version-update:semver-major"]);
    expect(rules["manifold-3d"].versions).toEqual([">=3.5.0"]);
  });

  test("it updates the workflow pins and the packages of the lockfile each week", () => {
    const byEcosystem = Object.fromEntries(updates().map((u) => [u.ecosystem, u]));
    expect(Object.keys(byEcosystem).sort()).toEqual(["bun", "github-actions"]);
    for (const u of Object.values(byEcosystem)) expect([u.directory, u.interval]).toEqual(["/", "weekly"]);
  });
});
