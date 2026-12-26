# P1 approval and stop criteria

Act: approve P1 only

Date: 2026-12-26

Plan: `0dc92a34911a691eb42cecc8f5ac24d19696ff0b`

The owner approved the core phase in chat. For P1 only, the owner waived separate account enforcement and authorized the lead to record this decision. This file records that instruction. It carries no independent GitHub signature. The [plan](../../../superpowers/plans/2026-12-17-universal-model-plan.md#signatures) requires a separate owner decision for each pilot run, the go or no-go and the freeze.

## Accepted Q15 thresholds

| Measure | Stop condition |
|---|---|
| Core from P1 to P1b | More than 5 units break. |
| Core from P1b to the end of the slice | More than 3 units break. Include the security tests. |
| Base vocabularies from P1 to the end of the slice | More than 10 units break. |
| Pilot on the first try | Fewer than 70 of 100 documents pass, or either host gives fewer than 32 valid documents out of 50. |
| Size | More than 3 counted input types have a growth ratio above 16. |

Count distinct keys against the start tree of each row. Include container entries and named rules in the core.
Count base entries only in the base row. Report additions separately. A later change cannot clear a stop.

## Estimates and evidence

The lead expects zero core breaks and zero base breaks in each of the security checks and the six parts of the slice. The [worksheet](../owner-review.md#stop-criteria-for-the-owner-to-review) gives each contract. The five stop conditions above control the result.

The order of the tags is `model-snapshot-p1`, `model-snapshot-p1b`, then the two-digit sequence from `model-snapshot-slice-end-01` through `model-snapshot-slice-end-99`. Use a consecutive prefix of that sequence and the last end snapshot in it. Regenerate through the freeze.

The [source table](../size-inventory.md) gives the 53 paths, digests and proposed generators. Use the same settings at 100 KiB and 1 MiB. Start with the default limits, including `maxMathChars` of 8000 and `maxChemChars` of 1000. For a cap of N bytes use N/10 and N. Count a cap with a key. Report other caps without a count. Include the JCS text and the array bytes. Measure DOT again with positions.

No measured state or size result follows from this approval. Record the actual limits, the readers without positions and the minimum count from the probes before the P1b measurement. A missing state or an unset minimum cannot pass the size test.

## Pilot rule and probabilities

Use the arm of the Q7 review or the guide alone by default. Each host gets the same 50 prompts.
The owner signs each run separately. Run again only after a change of the core or a pilot vocabulary.
A stop on either run stands. A further change after the second run stops the work.

| True rate | One run | Two independent runs |
|---|---|---|
| 60 % | 0.023 | 0.001 |
| 65 % | 0.162 | 0.026 |
| 70 % | 0.525 | 0.276 |
| 75 % | 0.879 | 0.773 |
| 80 % | 0.991 | 0.982 |

The table gives the probability of a go. At host rates of 50 % and 95 % the probability for one run is 0.03.
At a prompt correlation of 0.3 and a true rate of 60 % it is 0.041.
The next table keeps the prompt correlation at 0.3 and varies the correlation between runs.

| Correlation between runs | 60 % | 70 % | 75 % |
|---|---|---|---|
| 0.30 | 0.008 | 0.363 | 0.768 |
| 0.65 | 0.016 | 0.417 | 0.797 |
| 0.86 | 0.025 | 0.462 | 0.820 |
