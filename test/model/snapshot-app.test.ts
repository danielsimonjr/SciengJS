import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL("../../" + path, import.meta.url), "utf8");
const policy = () => JSON.parse(read("docs/analysis/universal-model/snapshot-app.json"));
const p1 = "refs/tags/model-snapshot-p1";
const owner = 1813231;

test("the snapshot proposal grants no live authority", () => {
  const p = policy();
  expect(p.enabled).toBe(false);
  expect(p.status).toBe("design_only");
  expect(p.permissions).toStrictEqual({ contents: "write", actions: "read", metadata: "read" });
  expect(p.deployment).toStrictEqual({
    app_id: null, installation_id: null, workflow_id: null, environment_id: null,
    approved_publisher_workflow_sha256: null, approved_ci_workflow_sha256: null,
    dispatcher_id: null, owner_reviewer_id: owner, approved_ruleset_ids: null, approved_policy_sha256: null,
  });
  expect(p.target).toStrictEqual({
    ref: p1, prior_snapshot_count: 0, allow_update: false, allow_delete: false, other_phases: false,
  });
});

test("the OIDC policy pins the manual dispatch on the main branch and leaves the subject unset", () => {
  const p = policy();
  const full_name = "danielsimonjr/SciengJS";
  const ref = "refs/heads/main";
  expect(p.repository).toStrictEqual({ id: 1441516516, full_name, owner_id: owner, ref });
  expect(p.oidc).toStrictEqual({
    issuer: "https://token.actions.githubusercontent.com", audience: "urn:sciengjs:1441516516:snapshot:p1",
    exact_subject: null, workflow_ref: full_name + "/.github/workflows/model-snapshot.yml@" + ref,
    event_name: "workflow_dispatch", ref_type: "branch", runner_environment: "github-hosted",
    environment: "model-snapshot", run_attempt: "1",
  });
});

interface Job {
  name: string;
  if?: string;
  strategy?: { matrix: { include?: { os: string; runtime?: string }[]; os?: string[] } };
}

test("all 15 push checks and only the two PR checks match ci.yml", () => {
  const path = ".github/workflows/ci.yml";
  const workflow = Bun.YAML.parse(read(path)) as { jobs: Record<string, Job> };
  const push: string[] = [];
  const pr: string[] = [];
  for (const job of Object.values(workflow.jobs)) {
    if (job.if !== undefined) {
      expect(job.if).toBe("github.event_name == 'pull_request'");
      pr.push(job.name);
      continue;
    }
    const matrix = job.strategy?.matrix;
    if (!matrix) push.push(job.name);
    else {
      const rows = matrix.include ?? matrix.os!.map(os => ({ os, runtime: "" }));
      for (const row of rows) {
        push.push(job.name.replace("${{ matrix.os }}", row.os).replace("${{ matrix.runtime }}", row.runtime ?? ""));
      }
    }
  }
  expect(new Set(push).size).toBe(15);
  expect(pr.sort()).toEqual(["change fragment", "prose of todo.md"]);
  expect(policy().ci).toStrictEqual({
    workflow_id: 403948121, path, event: "push", require_all_success: push.sort(), pr_only: pr,
  });
});

test("only exact P1 creation proposes an App bypass and every snapshot stays immutable", () => {
  const namespace = ["refs/tags/model-snapshot-*", "refs/tags/model-snapshot-*/**/*"];
  const app = { actor_type: "Integration", actor_id: "<APP_ID>", bypass_mode: "always" };
  function template(name: string, include: string[], exclude: string[], rules: string[], bypass = false) {
    return {
      name, target: "tag", enforcement: "disabled", conditions: { ref_name: { include, exclude } },
      rules: rules.map(type => ({ type })), bypass_actors: bypass ? [app] : [],
    };
  }
  expect(policy().unapproved_ruleset_templates).toStrictEqual([
    template("P1 creation only", [p1], [], ["creation"], true),
    template("All other snapshot creation", namespace, [p1], ["creation"]),
    template("Snapshot immutability", namespace, [], ["update", "deletion"]),
  ]);
});
