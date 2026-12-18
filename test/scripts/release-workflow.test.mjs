// Tests of the release workflow. The workflow runs steps 8 to 15 of the release procedure when an annotated tag
// arrives, and only when the repository variable RELEASES_ENABLED is true. One job holds the registry token and the
// OIDC token, and that job runs no package install and no build.
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { jobBlock } from "../support/ci-coverage.mjs";
import { stepsOf } from "../support/workflow-policy.mjs";

const ROOT = join(import.meta.dir, "..", "..");
const FILE = join(ROOT, ".github", "workflows", "release.yml");
const text = existsSync(FILE) ? readFileSync(FILE, "utf8") : "";
const code = text
  .split(/\r?\n/)
  .filter((line) => !/^\s*#/.test(line))
  .join("\n");
const GATE = "    if: vars.RELEASES_ENABLED == 'true'";

/** The names of the jobs, in the order of the file. */
const jobs = (() => {
  const lines = code.split("\n");
  const start = lines.indexOf("jobs:");
  return start < 0 ? [] : lines.slice(start + 1).flatMap((line) => /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(line)?.[1] ?? []);
})();
const job = (name) => jobBlock(code, name);
const jobWith = (pattern) => jobs.find((name) => pattern.test(job(name))) ?? "";
const stepIndex = (name, pattern) => stepsOf(job(name)).findIndex((step) => pattern.test(step.text));

describe("the release workflow", () => {
  test("exists and has the five jobs in order", () => {
    expect(existsSync(FILE)).toBe(true);
    expect(jobs).toEqual(["verify", "github-release", "guard", "publish", "installed"]);
  });

  test("starts only on the push of a version tag", () => {
    // The block of `on:` runs to the next key with no indent. It must hold the tag trigger and nothing else.
    const lines = code.split("\n");
    const start = lines.indexOf("on:");
    const end = lines.findIndex((line, index) => index > start && /^\S/.test(line));
    expect(start).toBeGreaterThanOrEqual(0);
    expect(lines.slice(start, end).filter((line) => line.trim() !== "")).toEqual(["on:", "  push:", "    tags: ['v*.*.*']"]);
    expect(code.match(/^on:/gm)).toHaveLength(1);
  });

  test("each job runs only when the repository variable RELEASES_ENABLED is true", () => {
    for (const name of jobs) expect([name, job(name).split("\n").includes(GATE)]).toEqual([name, true]);
  });

  test("the default permission is read, and a cancel never stops a release half way", () => {
    expect(code).toMatch(/^permissions:\n {2}contents: read\n/m);
    expect(code).toMatch(/^concurrency:\n {2}group: release-\$\{\{ github\.ref \}\}\n {2}cancel-in-progress: false\n/m);
  });

  test("each job needs the job before it", () => {
    expect(job("github-release")).toMatch(/^ {4}needs: verify$/m);
    expect(job("guard")).toMatch(/^ {4}needs: \[verify, github-release\]$/m);
    expect(job("publish")).toMatch(/^ {4}needs: \[verify, guard\]$/m);
    expect(job("installed")).toMatch(/^ {4}needs: \[verify, publish\]$/m);
  });
});

describe("the secrets and the write permissions", () => {
  test("the secret NPM is the only secret, and only the publish step reads it, in its own env", () => {
    expect([...code.matchAll(/secrets\.[A-Za-z_]+/g)].map((m) => m[0])).toEqual(["secrets.NPM"]);
    const steps = stepsOf(job("publish"));
    const holder = steps.filter((step) => step.text.includes("secrets.NPM"));
    expect(holder).toHaveLength(1);
    expect(holder[0].text).toMatch(/^\s+env:\n\s+NODE_AUTH_TOKEN: \$\{\{ secrets\.NPM \}\}$/m);
    expect(holder[0].text).toContain("npm publish");
  });

  test("only the publish job names a deployment environment, and the environment is npm", () => {
    // The owner can keep the secret NPM in the environment npm, with a deployment rule for the tags v*.
    expect(jobs.filter((name) => /^ {4}environment:/m.test(job(name)))).toEqual(["publish"]);
    expect(job("publish").split("\n")).toContain("    environment: npm");
  });

  test("only the publish job requests an OIDC token, and only the release job can write the contents", () => {
    expect(jobs.filter((name) => /id-token: write/.test(job(name)))).toEqual(["publish"]);
    expect(jobs.filter((name) => /contents: write/.test(job(name)))).toEqual(["github-release"]);
    expect(jobs.filter((name) => /actions: read/.test(job(name)))).toEqual(["verify"]);
  });

  test("the jobs that can write or publish run no package install, no build and no test", () => {
    for (const name of ["github-release", "publish"]) {
      for (const command of ["bun install", "bun run build", "bun test", "npm install", "npm ci", "bun run smoke"]) {
        expect([name, command, job(name).includes(command)]).toEqual([name, command, false]);
      }
    }
  });

  test("the registry token reaches npm through a user configuration file that holds no token", () => {
    const publish = stepsOf(job("publish")).find((step) => step.text.includes("npm publish"))?.text ?? "";
    expect(publish).toContain("printf '//registry.npmjs.org/:_authToken=${NODE_AUTH_TOKEN}\\n'");
    expect(publish).toContain('NPM_CONFIG_USERCONFIG="$npmrc" npm publish');
    expect(code).not.toContain("registry-url");
  });
});

describe("the steps of the release procedure", () => {
  test("verify checks the tag, waits for the CI and tex runs of the tag commit, and checks the bundles", () => {
    const verify = job("verify");
    expect(verify).toContain('git cat-file -t "$TAG"');
    expect(verify).toContain("git merge-base --is-ancestor");
    expect(verify).toMatch(/for workflow in ci\.yml tex\.yml/);
    expect(verify).toContain("gh run download");
    expect(stepIndex("verify", /gh run download/)).toBeLessThan(stepIndex("verify", /tools\/tex\/check-bundles\.mjs/));
    expect(stepIndex("verify", /tools\/tex\/check-bundles\.mjs/)).toBeLessThan(stepIndex("verify", /upload-artifact/));
  });

  test("the release job checks the bundles again and uploads each file of the two pin lists", () => {
    const check = stepIndex("github-release", /tools\/tex\/check-bundles\.mjs/);
    const release = stepIndex("github-release", /gh release create/);
    expect(check).toBeGreaterThanOrEqual(0);
    expect(check).toBeLessThan(release);
    const upload = stepsOf(job("github-release"))[release].text;
    expect(upload).toContain("src/tex/bundles.json");
    expect(upload).toContain("src/tex/release-sources.json");
    expect(upload).toContain("--verify-tag");
    expect(upload).toContain("--notes-file");
  });

  test("the guard job runs the release guard on the tarball that it packs, and hands the tarball and its hash on", () => {
    const pack = stepIndex("guard", /npm pack/);
    const guard = stepIndex("guard", /bun run check:release "\$TARBALL"/);
    const upload = stepIndex("guard", /upload-artifact/);
    expect(pack).toBeGreaterThanOrEqual(0);
    expect(pack).toBeLessThan(guard);
    expect(guard).toBeLessThan(upload);
    expect(job("guard")).toMatch(/^ {6}sha256: \$\{\{ steps\.pack\.outputs\.sha256 \}\}$/m);
  });

  test("the publish job checks the hash, publishes with provenance and then reads the registry", () => {
    const hash = stepIndex("publish", /sha256sum/);
    const publish = stepIndex("publish", /npm publish/);
    const published = stepIndex("publish", /release-guard\.mjs --after-publish/);
    expect(hash).toBeGreaterThanOrEqual(0);
    expect(hash).toBeLessThan(publish);
    expect(publish).toBeLessThan(published);
    expect(job("publish")).toContain('npm publish "$TARBALL" --ignore-scripts --access public --provenance');
  });

  test("a run again compares each file that the release already has with the checked file, byte for byte", () => {
    // A release of the tag can exist before the job: a run before, or another writer. The job downloads each pinned file
    // that the release has, and stops when one differs. The job does not check the other files of the release.
    const step = stepsOf(job("github-release")).find((s) => /gh release view "\$TAG"/.test(s.text))?.text ?? "";
    expect(step).toContain('gh release download "$TAG" --pattern "$file" --dir "$existing" --clobber');
    expect(step).toContain('cmp -s "$existing/$file" "$assets/$file"');
    expect(step.indexOf("cmp -s")).toBeLessThan(step.indexOf("gh release upload"));
    expect(step).toMatch(/::error::.*other bytes/);
  });

  test("a run again after a publish skips the guard and the publish, and still checks the registry", () => {
    expect(stepsOf(job("guard")).find((step) => /check:release/.test(step.text))?.text).toContain("if: steps.registry.outputs.published != 'true'");
    expect(stepsOf(job("publish")).find((step) => /npm publish/.test(step.text))?.text).toContain("if: needs.guard.outputs.published != 'true'");
    expect(stepsOf(job("publish")).find((step) => /--after-publish/.test(step.text))?.text).not.toContain("if:");
  });

  test("the last job installs the published version as a user does and renders dot and tikz", () => {
    expect(job("installed")).toContain('node scripts/check-installed.mjs "$VERSION"');
  });
});

describe("the build plan", () => {
  const plan = readFileSync(join(ROOT, "docs/superpowers/plans/2026-11-01-scieng-engine-build.md"), "utf8");
  test("names the workflow and its variable, and no longer says that CI holds no publish job", () => {
    // The test compares booleans, so a failure does not print the whole plan.
    expect(plan.includes("`.github/workflows/release.yml`")).toBe(true);
    expect(plan.includes("`RELEASES_ENABLED`")).toBe(true);
    expect(plan.includes("CI holds no publish job")).toBe(false);
  });
});

// The step that makes the GitHub release, run in bash with a stub of gh. The stub keeps the files of the release in a
// folder, and it writes each call to a log. The step runs on Linux only: the runner of the job is Linux, and the step
// needs bash 4 or later.
describe("the release step, run with a stub of gh", () => {
  const onLinux = process.platform === "linux";
  const STEP = /^ {6}- name: Make the release, or add the files that it does not have$/m;
  const GH = [
    "#!/usr/bin/env bash",
    'echo "gh $*" >> "$STUB/calls.log"',
    'if [ "$1 $2" = "release view" ]; then',
    '  [ -d "$STUB/release" ] || exit 1',
    '  if [ "${5:-}" = "assets" ]; then ls -1 "$STUB/release"; fi',
    "  exit 0",
    "fi",
    'if [ "$1 $2" = "release download" ]; then',
    '  pattern="$5"; dir="$7"; clobber="${8:-}"; found=0',
    '  if [ -n "${STUB_EMPTY_DOWNLOAD:-}" ]; then exit 0; fi',
    '  for path in "$STUB/release"/$pattern; do',
    '    [ -f "$path" ] || continue',
    '    if [ -e "$dir/$(basename "$path")" ] && [ "$clobber" != "--clobber" ]; then echo "already exists" >&2; exit 1; fi',
    '    cp "$path" "$dir/"; found=1',
    "  done",
    '  [ "$found" = 1 ] || { echo "no assets match the file pattern" >&2; exit 1; }',
    "  exit 0",
    "fi",
    'if [ "$1 $2" = "release upload" ]; then cp "$4" "$STUB/release/"; exit 0; fi',
    'if [ "$1 $2" = "release create" ]; then mkdir -p "$STUB/release"; exit 0; fi',
    "exit 3",
  ].join("\n");

  /** The script of the step, with the indent of the YAML block removed. */
  const script = () => {
    const step = stepsOf(job("github-release")).find((s) => STEP.test(s.text))?.text ?? "";
    const lines = step.split("\n");
    const start = lines.findIndex((line) => /^\s*run: \|\s*$/.test(line));
    const body = lines.slice(start + 1);
    const indent = Math.min(...body.filter((line) => line.trim() !== "").map((line) => line.length - line.trimStart().length));
    return body.map((line) => line.slice(indent)).join("\n");
  };

  /**
   * Runs the step in a new folder. `pins` is the text of the two pin lists, `checked` the names of the checked files
   * that the job has, and `release` the files of a release that exists before the step (null: no release).
   */
  const run = ({ pins = [["a.sctb", "b.sctb"], ["c.dtx"]], checked = ["a.sctb", "b.sctb", "c.dtx"], release = null, lists = null, emptyDownload = false } = {}) => {
    const { mkdtempSync, mkdirSync, writeFileSync, readdirSync, rmSync } = require("node:fs");
    const { tmpdir } = require("node:os");
    const { spawnSync } = require("node:child_process");
    const root = mkdtempSync(join(tmpdir(), "release-step-"));
    try {
      const work = join(root, "work");
      const temp = join(root, "temp");
      const stub = join(root, "stub");
      for (const folder of [join(work, "src", "tex"), join(temp, "release-files"), join(stub, "bin")]) mkdirSync(folder, { recursive: true });
      const [bundles, sources] = lists ?? pins.map((names) => JSON.stringify(names.map((file) => ({ file }))));
      writeFileSync(join(work, "src", "tex", "bundles.json"), bundles);
      writeFileSync(join(work, "src", "tex", "release-sources.json"), sources);
      writeFileSync(join(work, "CHANGELOG.md"), "# Changelog\n\n## [9.9.9] - 2026-12-18\n\n### Fixed\n\n- A fix.\n");
      for (const name of checked) writeFileSync(join(temp, "release-files", name), `checked ${name}`);
      if (release !== null) {
        mkdirSync(join(stub, "release"));
        for (const [name, bytes] of Object.entries(release)) writeFileSync(join(stub, "release", name), bytes);
      }
      writeFileSync(join(stub, "bin", "gh"), GH, { mode: 0o755 });
      const out = spawnSync("bash", ["-c", script()], {
        cwd: work,
        encoding: "utf8",
        env: { ...process.env, PATH: `${join(stub, "bin")}:${process.env.PATH}`, STUB: stub, RUNNER_TEMP: temp, TAG: "v9.9.9", VERSION: "9.9.9", ...(emptyDownload ? { STUB_EMPTY_DOWNLOAD: "1" } : {}) },
      });
      const log = (() => {
        try {
          return readFileSync(join(stub, "calls.log"), "utf8");
        } catch {
          return "";
        }
      })();
      const files = release === null && !log.includes("release create") ? [] : (() => {
        try {
          return readdirSync(join(stub, "release")).sort();
        } catch {
          return [];
        }
      })();
      return { status: out.status, output: `${out.stdout}${out.stderr}`, log, files };
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  };

  test.skipIf(!onLinux)("makes the release with each file of the two pin lists", () => {
    const out = run();
    expect(out.status).toBe(0);
    expect(out.log).toMatch(/^gh release create v9\.9\.9 --verify-tag .*\/release-files\/a\.sctb .*\/release-files\/b\.sctb .*\/release-files\/c\.dtx$/m);
  });

  test.skipIf(!onLinux)("stops before gh when the pin lists cannot be read", () => {
    const out = run({ lists: ["not json", "[]"] });
    expect(out.status).not.toBe(0);
    expect(out.log).not.toContain("release create");
  });

  test.skipIf(!onLinux)("stops before gh when the pin lists name no file", () => {
    const out = run({ pins: [[], []], checked: [] });
    expect(out.status).not.toBe(0);
    expect(out.output).toContain("::error::The pin lists must name one or more files");
    expect(out.log).not.toContain("release create");
  });

  test.skipIf(!onLinux)("stops before gh when a pinned name is not a plain file name, or comes two times", () => {
    for (const pins of [[["a*.sctb"], []], [["../a.sctb"], []], [["a.sctb"], ["a.sctb"]], [["a b.sctb"], []]]) {
      const out = run({ pins, checked: ["a.sctb"] });
      expect([pins, out.status === 0]).toEqual([pins, false]);
      expect([pins, out.log.includes("gh release")]).toEqual([pins, false]);
      expect([pins, out.output.includes("each a plain file name, once only")]).toEqual([pins, true]);
    }
  });

  test.skipIf(!onLinux)("stops before gh with a clear message when a checked file is missing", () => {
    for (const release of [null, { "a.sctb": "checked a.sctb" }]) {
      const out = run({ checked: ["b.sctb", "c.dtx"], release });
      expect(out.status).not.toBe(0);
      expect(out.output).toMatch(/::error::.*a\.sctb.*missing|::error::.*missing.*a\.sctb/);
      expect(out.output).not.toContain("other bytes");
      expect(out.log).not.toMatch(/release (create|upload)/);
    }
  });

  test.skipIf(!onLinux)("a run again uploads only the files that the release does not have", () => {
    const out = run({ release: { "a.sctb": "checked a.sctb" } });
    expect(out.status).toBe(0);
    expect(out.log).not.toContain("release create");
    expect(out.log).toMatch(/^gh release upload v9\.9\.9 .*\/b\.sctb$/m);
    expect(out.log).not.toMatch(/^gh release upload v9\.9\.9 .*\/a\.sctb$/m);
    expect(out.files).toEqual(["a.sctb", "b.sctb", "c.dtx"]);
  });

  test.skipIf(!onLinux)("a run again stops when a file of the release has other bytes, and uploads nothing", () => {
    const out = run({ release: { "a.sctb": "other bytes" } });
    expect(out.status).not.toBe(0);
    expect(out.output).toMatch(/::error::.*a\.sctb.*other bytes/);
    expect(out.log).not.toContain("release upload");
  });

  test.skipIf(!onLinux)("a run again stops with a clear message when the download gives no file, and uploads nothing", () => {
    const out = run({ release: { "a.sctb": "checked a.sctb" }, emptyDownload: true });
    expect(out.status).not.toBe(0);
    expect(out.output).toMatch(/::error::.*a\.sctb.*missing after the download/);
    expect(out.output).not.toContain("other bytes");
    expect(out.log).not.toContain("release upload");
  });

  test.skipIf(!onLinux)("a run again names each file of the release that is not in the pin lists", () => {
    const out = run({ release: { "a.sctb": "checked a.sctb", "extra.bin": "x" } });
    expect(out.status).toBe(0);
    expect(out.output).toMatch(/::warning::.*extra\.bin/);
    expect(out.output).not.toMatch(/::warning::.*a\.sctb/);
  });
});

describe("a second run of the publish job", () => {
  // A rerun of the failed jobs does not run the guard job again, so the output of the guard can be old. The publish
  // job reads the registry itself before it publishes.
  test("the publish job reads the registry again before the publish, and the publish runs only when the version is absent", () => {
    const read = stepIndex("publish", /npm view "@danielsimonjr\/sciengjs@\$VERSION" version --prefer-online/);
    const publish = stepIndex("publish", /npm publish/);
    expect(read).toBeGreaterThanOrEqual(0);
    expect(read).toBeLessThan(publish);
    expect(stepsOf(job("publish"))[publish].text).toContain("steps.registry.outputs.published != 'true'");
  });

  test("each read of the registry in the workflow asks the registry again", () => {
    const reads = code.split("\n").filter((line) => /npm view /.test(line));
    expect(reads.length).toBeGreaterThanOrEqual(2);
    for (const line of reads) expect(line).toContain("--prefer-online");
  });
});
