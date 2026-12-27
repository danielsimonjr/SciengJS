# A GitHub App for the first model snapshot

The owner selected a dedicated GitHub App for [issue 270](https://github.com/danielsimonjr/SciengJS/issues/270).
This design covers only the creation of `refs/tags/model-snapshot-p1`.
The [example](snapshot-app.json) is disabled. The [workflow](../../../.github/workflows/model-snapshot.yml) can only check readiness.
An empty field, a placeholder or an unknown result must stop publication.

## The decision before use

The [plan](../../superpowers/plans/2026-12-17-universal-model-plan.md#signatures) prohibits an App on a ruleset bypass list.
The owner must approve one exception before use. The exception permits only the dedicated App to bypass one creation rule for the exact P1 tag.
The other rules stay in force. Approval of the design cannot activate an exception or make a tag.
The owner approves the time of the tag in a separate review of the protected environment.
The [P1 decision](signatures/kill.md) gives no approval for P1b, a pilot, a go or no-go, or a freeze.

## Trust and access

A GitHub ruleset can identify an App. It cannot identify a workflow.
An external service holds the App key and checks the identity of the job before each request.
Only that service can use the key. The service accepts one operation for one repository and one ref.
It builds the request itself. It accepts no URL, method, ref or token for a GitHub write from the caller.

| Part | Access and limits |
|---|---|
| App | Install only on repository ID `1441516516`. Give it `Contents: write`, `Actions: read` and the default `Metadata: read`. Give it no other permissions. |
| Service | Protect the key in a key store outside Actions. Limit the installation token to this repository. Keep it in the service. Never return a token to the runner. |
| Checks job | Read the code and Actions data. Give it no identity token, App secret or write access. |
| Publication job | Use a new hosted runner after the checks and the review. Only this job can request an OpenID Connect (OIDC) token with `id-token: write`. Give it no repository permissions. Run no project code or third party action in it. |
| Owner | Control the service policy outside the repository. Pin the App ID, installation ID, workflow IDs, file hashes, environment ID, dispatcher ID and exact OIDC subject. Review each change of a pin. |

The GitHub permission to create a ref also permits other writes, including changes to releases.
A person with the key could act as the App outside the service.
Limit key access, log its use and keep the controls for branches, releases, assets and `v*` tags.
Do not give the App an exception on those paths. Check the [other owner controls](owner-review.md) separately.

## Three rulesets for tags

Each row is a separate active ruleset at deployment. The example keeps all three disabled.
Use the App ID for the actor of type `Integration`. The installation ID has a different use.

| Scope | Restriction | Only exception |
|---|---|---|
| Exactly `refs/tags/model-snapshot-p1` | Creation | The dedicated App in mode `always` |
| All other names in `refs/tags/model-snapshot-*` | Creation | None |
| All snapshot names, including P1 | Update and deletion | None |

The second rule excludes only the exact P1 ref. Include nested names in the last two rules.
Test the patterns on GitHub. All matching rules apply together.
A second creation ban with no exception on P1 would block the App.
After a verified creation, remove the exception and restore the full creation ban.
Keep the rules for update and deletion active at all times.

The current workflow checks for zero exceptions on all three operations.
It cannot accept this design as it stands.
GitHub can omit `bypass_actors` from a read when the caller cannot edit the ruleset.
A missing list does not mean an empty list. Do not grant the service permission to edit rules.

## One request and one review

1. The lead requests P1. A named user with write access starts a fresh `workflow_dispatch` on `main`.
   A lead with read access cannot start this run. Prefer a dispatcher other than the owner and prevent self-review.
   If the owner is the only writer and self-review is blocked, stop until the owner selects an eligible dispatcher.
   Require the owner as the sole reviewer of `model-snapshot`. Permit only the branch `main` and prohibit an administrator override.
2. Require successful push CI for the exact run commit. Check the workflow ID and path, event, branch, SHA and latest attempt.
   Read every page. Require each of the 15 jobs in the example exactly once with a successful result.
   The two extra jobs run only on pull requests. A skipped push or a missing required job stops the request.
   Read the head of `main` once after CI. The head must equal the run SHA. Use this SHA for every subsequent operation.
3. Require the exact input `model-snapshot-p1` and no previous snapshot ref.
   Check out that commit with the full history and no stored credentials.
   Check the manifest, pinned hashes and result links. Generate the contract digest at that commit.
   P1 has no previous tag. Keep the extra history check from the P1 approval commit as an audit of the initial changes.
4. Before review, show the owner the tag, commit, contract digest and workflow hash.
   Include the CI run and attempt, snapshot run and environment.
   Store the record once for this run. The service reads the record from the checked run and verifies the GitHub data.
   Treat the contents as data only. Reject missing, duplicate, replaced or inconsistent records.
5. The owner checks the full rulesets with an account that can see every bypass list.
   Compare all matching rules, IDs, revisions, actors, exclusions and the environment against the approved policy.
   Use a local check under owner control. It reads settings only. It sends no owner credential to Actions or the service.
6. Bind the review to the record below. The owner enters its digest in the environment approval comment.
   Require a single approval by user ID `1813231` for the exact environment ID and this run.
   Reject a missing comment, rejection, bypass or different digest.
   Accept only attempt 1 of a new dispatch. A retry needs a new run and review.
7. After approval, the publication job sends a fresh OIDC token to the service over TLS.
   The service checks the claims, run, record and current controls again.
   A lock for the repository and ref covers the final checks and creation.

### The review record

Use one JCS object. Use decimal strings for IDs and lower case hex for hashes.
The owner check and the service compute SHA-256 over the same bytes.
The exact comment is `P1 ` and the 64 hex digits.
The record contains these fields.

| Group | Fields |
|---|---|
| Source | Repository ID, owner ID, exact target ref, commit SHA and contract SHA-256 |
| Checks | CI workflow ID, run ID and attempt, snapshot workflow ID, run ID, attempt and file SHA-256 |
| Access | Environment ID, dispatcher ID, App and installation IDs, policy SHA-256 and the IDs and revision times of the effective rulesets |
| Limits | Expiry time in UTC and the unique ID of the record for that run |

The approved policy specifies every permitted actor, including empty lists.
The owner confirms hidden fields by comparison with that policy before approval.
The service checks all visible fields and compares the rule IDs and revision times again.
If an ID, revision or protection changes, reject the request. If the owner cannot see a list or the service cannot verify its revision, stop.
This check relies on the owner for hidden fields. It cannot prove that an administrator will never change a setting.

## Identity checks in the service

Use a supported OIDC library. Verify the signature with keys from the fixed GitHub issuer.
Restrict the algorithm to the one approved for that issuer. Check the issuer, the one audience in the example, the exact subject, expiry, issue time and start time.
Pin the actual subject format during setup. The subject can include owner and repository IDs.
An environment subject alone does not prove the branch.

| Evidence | Check |
|---|---|
| Repository | Require the exact `repository`, `repository_id` and `repository_owner_id` in the example. Reject a fork, transfer or rename. |
| Workflow | Require `workflow_ref` equal to `danielsimonjr/SciengJS/.github/workflows/model-snapshot.yml@refs/heads/main`. Require `workflow_sha` and `sha` equal to the reviewed commit. |
| Code | Fetch both workflow files at that SHA from GitHub. Compare the bytes with the hashes that the owner pinned in the service. A new file at the same path needs a new review. |
| Job | Require `workflow_dispatch`, `refs/heads/main`, ref type `branch`, environment `model-snapshot` and a hosted runner. Permit only the direct job in the approved file. Reject delegation to another workflow. |
| Run | Match `actor_id`, `run_id` and `run_attempt` to GitHub and to the record. Require successful checks and the expected job in progress. Check the recorded review with the Actions API. |
| Replay | Require a fresh `jti`. Reserve the token ID, run, record and ref together in durable storage. Prevent two requests from using the same approval. |

The reference hashes in the example identify the read-only files at the time of the design.
They cannot authorize a future workflow. The OIDC token alone cannot prove the input tag, the contract digest or the identity of the reviewer.

## Creation and recovery

Under the lock, require no snapshot tags, a valid review and the same successful CI evidence.
Check the full list of refs and the current policy again. Fail on incomplete data, an expired record or a service error.
Record the intent before the write. The only allowed operation is
`POST /repos/danielsimonjr/SciengJS/git/refs` with `ref` equal to `refs/tags/model-snapshot-p1` and `sha` equal to the reviewed commit.
Create a lightweight tag. A later push cannot change the selected commit.

Require a creation response and an independent read of the exact ref with type `commit` and the same SHA.
Store the record digest, policy version, run links, reviewer ID, result and GitHub request ID.
Keep keys, tokens and authorization headers out of all logs.
After a timeout or conflict, read the ref and reconcile it with the recorded intent and the audit event.
Do not repeat the write automatically. Never repair a mismatch by moving or deleting a tag.
On a mismatch or key incident, stop the service, suspend the installation, revoke the credential and notify the owner.
A new request requires a new review.

## Tests before activation

Use simulated data first. Then use a separate test repository with owner approval.
Keep the production service disabled until all checks have evidence.

| Test | Expected result |
|---|---|
| One valid dispatch and one owner review | Exactly one creation of the approved ref at the reviewed SHA and one successful readback |
| Another workflow with the same name, a changed file, a fork, a tag named `main` or a reusable workflow | No write |
| Invalid signature, wrong audience, expired token, reused token ID or a second token for the same approval | No new write |
| Wrong environment, other reviewer, bypass, earlier attempt, changed record or changed rule | No write |
| Missing CI job, skipped push, broken history, missing page, hidden list without owner evidence or API failure | No write |
| P1b, a slice, a release tag, a nested name or an existing snapshot | No write |
| Two valid requests at once, a timeout or a conflicting ref | At most one creation and no automatic second write |
| A writer, a generic workflow token or another App tries to create P1 | GitHub denies creation |
| The App or an administrator tries to move or delete the tag with the rules in force | GitHub denies both operations |

## References

- [GitHub OIDC claims](https://docs.github.com/en/actions/reference/security/oidc)
- [Environment protection](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)
- [Rules that apply together](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets#about-rule-layering)
- [Visibility of the bypass list](https://docs.github.com/en/rest/repos/rules#get-a-repository-ruleset)
- [Review history](https://docs.github.com/en/rest/actions/workflow-runs#get-the-review-history-for-a-workflow-run)
- [Creation of a reference](https://docs.github.com/en/rest/git/refs#create-a-reference)
