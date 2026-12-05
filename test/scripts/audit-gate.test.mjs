import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DEFAULT_CONFIG, advisoriesOf, evaluate, loadConfig } from "../../scripts/check-audit.mjs";

const root = resolve(import.meta.dir, "..", "..");
const script = join(root, "scripts", "check-audit.mjs");

const entry = (id, over = {}) => ({ id, package: "katex", reason: "The code path is not reachable.", expires: "2027-03-01", ...over });
const config = (accepted) => loadConfig(JSON.stringify({ command: ["bun", "audit", "--json"], accepted }));
const advisory = (ghsa, over = {}) => ({ id: 1, url: `https://github.com/advisories/${ghsa}`, title: "t", severity: "low", vulnerable_versions: "<1", ...over });
const audit = (...pairs) => Object.fromEntries(pairs);

describe("the reader of the audit output", () => {
  test("it lists each advisory of each package with its GHSA id from the URL", () => {
    const list = advisoriesOf(audit(["katex", [advisory("GHSA-aaaa-bbbb-cccc")]], ["x", [advisory("GHSA-dddd-eeee-ffff", { severity: "high" })]]));
    expect(list.map((a) => [a.package, a.id, a.severity])).toEqual([["katex", "GHSA-aaaa-bbbb-cccc", "low"], ["x", "GHSA-dddd-eeee-ffff", "high"]]);
  });

  test("an advisory with no GHSA URL is listed by its number", () => {
    expect(advisoriesOf(audit(["p", [{ id: 77, url: "https://example.invalid/x", title: "t", severity: "low" }]])).map((a) => a.id)).toEqual(["77"]);
  });

  test("an empty report lists nothing, and a report that is not an object is refused", () => {
    expect(advisoriesOf({})).toEqual([]);
    expect(() => advisoriesOf([])).toThrow(/object/);
    expect(() => advisoriesOf({ p: "x" })).toThrow(/list/);
  });
});

describe("the config reader", () => {
  const bad = (accepted, command = ["bun", "audit", "--json"]) => () => loadConfig(JSON.stringify({ command, accepted }));

  test("an entry needs a GHSA id, a package, a reason and an ISO expiry date", () => {
    expect(bad([entry("GHSA-aaaa-bbbb-cccc", { reason: "" })])).toThrow(/reason/);
    expect(bad([entry("CVE-2026-1")])).toThrow(/id/);
    expect(bad([entry("GHSA-aaaa-bbbb-cccc", { expires: "next year" })])).toThrow(/expires/);
    expect(bad([entry("GHSA-aaaa-bbbb-cccc", { expires: "2027-02-30" })])).toThrow(/expires/);
    expect(bad([entry("GHSA-aaaa-bbbb-cccc", { package: "" })])).toThrow(/package/);
  });

  test("an id twice, a missing command and text that is not JSON are refused", () => {
    expect(bad([entry("GHSA-aaaa-bbbb-cccc"), entry("GHSA-aaaa-bbbb-cccc")])).toThrow(/twice/);
    expect(bad([], [])).toThrow(/command/);
    expect(() => loadConfig("{")).toThrow(/JSON/);
  });
});

describe("the verdict", () => {
  const listed = (ghsa) => audit(["katex", [advisory(ghsa)]]);

  test("an accepted advisory that is current and not expired passes", () => {
    expect(evaluate({ audit: listed("GHSA-aaaa-bbbb-cccc"), config: config([entry("GHSA-aaaa-bbbb-cccc")]), today: "2027-02-01" }).failures).toEqual([]);
  });

  test("an advisory that the list does not name fails", () => {
    const { failures } = evaluate({ audit: listed("GHSA-zzzz-zzzz-zzzz"), config: config([]), today: "2027-02-01" });
    expect(failures.map((f) => [f.kind, f.id])).toEqual([["new", "GHSA-zzzz-zzzz-zzzz"]]);
  });

  test("an entry fails after its expiry date, and passes on the date itself", () => {
    const run = (today) => evaluate({ audit: listed("GHSA-aaaa-bbbb-cccc"), config: config([entry("GHSA-aaaa-bbbb-cccc")]), today }).failures.map((f) => f.kind);
    expect(run("2027-03-01")).toEqual([]);
    expect(run("2027-03-02")).toEqual(["expired"]);
  });

  test("an entry that no current advisory matches fails, so the list holds only live entries", () => {
    const { failures } = evaluate({ audit: {}, config: config([entry("GHSA-aaaa-bbbb-cccc")]), today: "2027-02-01" });
    expect(failures.map((f) => [f.kind, f.id])).toEqual([["stale", "GHSA-aaaa-bbbb-cccc"]]);
  });

  test("an expired entry for an advisory that is gone gives one failure, not two", () => {
    const { failures } = evaluate({ audit: {}, config: config([entry("GHSA-aaaa-bbbb-cccc")]), today: "2028-01-01" });
    expect(failures).toHaveLength(1);
  });
});

describe("the command line", () => {
  const folders = [];
  afterEach(() => {
    for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
  });

  /** Runs the script in a child process with its own temporary folder. Returns the exit code and the output. */
  function run(files, args) {
    const folder = mkdtempSync(join(tmpdir(), "sciengjs-audit-"));
    folders.push(folder);
    for (const [name, text] of Object.entries(files)) writeFileSync(join(folder, name), text);
    const result = spawnSync(process.execPath, [script, ...args.map((a) => a.replace("%", folder))], {
      cwd: folder,
      encoding: "utf8",
      env: { ...process.env, TEMP: folder, TMP: folder, TMPDIR: folder },
    });
    return { code: result.status, out: `${result.stdout}${result.stderr}` };
  }

  const cfg = JSON.stringify({ command: ["bun", "audit", "--json"], accepted: [entry("GHSA-aaaa-bbbb-cccc")] });
  const hit = JSON.stringify(audit(["katex", [advisory("GHSA-aaaa-bbbb-cccc")]]));
  const other = JSON.stringify(audit(["katex", [advisory("GHSA-zzzz-zzzz-zzzz")]]));
  const common = ["--config", "%/cfg.json", "--today", "2027-02-01"];

  test("exit 0 for an accepted advisory", () => {
    const r = run({ "cfg.json": cfg, "audit.json": hit }, [...common, "--input", "%/audit.json"]);
    expect([r.code, r.out]).toEqual([0, expect.stringContaining("GHSA-aaaa-bbbb-cccc")]);
  });

  test("exit 1 for an advisory that the list does not name, and the output names it", () => {
    const r = run({ "cfg.json": cfg, "audit.json": other }, [...common, "--input", "%/audit.json"]);
    expect(r.code).toBe(1);
    expect(r.out).toContain("GHSA-zzzz-zzzz-zzzz");
  });

  test("exit 2 when the audit output is empty or is not JSON, never a pass", () => {
    expect(run({ "cfg.json": cfg, "audit.json": "" }, [...common, "--input", "%/audit.json"]).code).toBe(2);
    expect(run({ "cfg.json": cfg, "audit.json": "No vulnerabilities" }, [...common, "--input", "%/audit.json"]).code).toBe(2);
  });

  test("exit 2 when the config is missing, and exit 2 when the command cannot start", () => {
    expect(run({ "audit.json": hit }, [...common, "--input", "%/audit.json"]).code).toBe(2);
    const missing = JSON.stringify({ command: ["sciengjs-no-such-command-9f2a"], accepted: [] });
    expect(run({ "cfg.json": missing }, common).code).toBe(2);
  });

  test("exit 0 for a clean report with no entry", () => {
    const empty = JSON.stringify({ command: ["bun", "audit", "--json"], accepted: [] });
    expect(run({ "cfg.json": empty, "audit.json": "{}" }, [...common, "--input", "%/audit.json"]).code).toBe(0);
  });
});

describe("the files of this repository", () => {
  const text = readFileSync(join(root, DEFAULT_CONFIG), "utf8");

  test("the accepted list is valid and each reason is a full sentence", () => {
    const parsed = loadConfig(text);
    for (const e of parsed.accepted) expect(e.reason.length).toBeGreaterThan(40);
  });

  test("the audit workflow installs from the lockfile, then runs the gate", () => {
    const workflow = readFileSync(join(root, ".github/workflows/audit.yml"), "utf8");
    const install = workflow.indexOf("run: bun install --frozen-lockfile");
    const gate = workflow.search(/run: bun run check:audit\s*$/m);
    expect(install).toBeGreaterThan(-1);
    expect(gate).toBeGreaterThan(install);
  });

  test("a scheduled run reads new advisories when no pull request does", () => {
    const audit = readFileSync(join(root, ".github/workflows/audit.yml"), "utf8");
    expect(audit).toMatch(/^\s+schedule:\s*$/m);
    expect(audit).toMatch(/^\s+- cron: /m);
  });

  test("package.json names the script", () => {
    expect(JSON.parse(readFileSync(join(root, "package.json"), "utf8")).scripts["check:audit"]).toBe("node scripts/check-audit.mjs");
  });
});
