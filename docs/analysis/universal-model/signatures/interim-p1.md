# Owner decision on the interim P1 baseline

Act: accept the interim baseline and allow merges before the pilot

Date: 2026-12-27

Commit: `52d1edef7fdc97f888ab4a7ff0aecc69c529868c`

Contract SHA-256: `c7d7978365ac07f8698f38c476d9e5502fe3955c57219549f17b575a6ddc1699`

The owner gave this decision in chat. The lead recorded the decision.
This record does not claim an independent GitHub review.

Use the [verified commit](https://github.com/danielsimonjr/SciengJS/commit/52d1edef7fdc97f888ab4a7ff0aecc69c529868c) and the contract digest above in place of the P1 tag.
The [push checks](https://github.com/danielsimonjr/SciengJS/actions/runs/52045894743) passed.
The digest covers the manifest parts, vectors, indexes and expected results from that tree.
The history check must reproduce the digest before it uses the commit.
A later head of `main` cannot move this baseline.
A tag with a different target requires reconciliation before use.

The current account may merge pull requests for the work before the pilot.
This exception lets the lead start P1b without the separate account or the protected P1 tag.
Keep the [stop criteria](kill.md), recorded results and CI checks.
The owner delegated implementation choices to the lead.

The exception grants no change to live access, tag creation or release rights.
The [dedicated App](../snapshot-app.md) remains a design.
Each pilot run, the go or no-go and the freeze still need separate decisions.
The independent signature rules apply to those acts.
