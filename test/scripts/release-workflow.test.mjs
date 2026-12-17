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
    // A release of the tag can exist before the job: a run before, or another writer. The job keeps no file that it did
    // not check, so it downloads each pinned file that the release has and stops when one differs.
    const step = stepsOf(job("github-release")).find((s) => /gh release view "\$TAG"/.test(s.text))?.text ?? "";
    expect(step).toContain('gh release download "$TAG" --pattern "$file" --dir "$existing"');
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
