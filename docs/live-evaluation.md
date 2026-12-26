# Walt independent benchmark

This benchmark uses 30 natural-language requests authored before either adapter was scored. The fixture holds six synthetic recordings and one duplicate entry. Its studio, live, remaster, unknown version, and missing tempo and duration values let the scorer distinguish lack of evidence from a matching record. These inputs are solely for evaluation. They do not expand the shop catalog or measure recommendation accuracy against real listeners.

The [frozen request corpus](../src/walt/benchmark-cases.ts) and synthetic catalog have SHA-256 fingerprint `67ae843c928fbf58f784647ea6e7e0294e5701e39a56e14bc44123d24e69de20`. Count or interpretation changes require a new corpus version. Use the same fingerprint for a paired comparison.

## Scoring

| Metric | What counts |
| --- | --- |
| Exact intent | All validated fields match the authored interpretation. Membership order does not affect set-valued fields. |
| Constraint satisfaction | A feasible case produces a nonempty proposal with matching version, tempo, track and total duration, exclusions and count ceiling. The first recommendation matches the authored preference when specified. Abstaining on a feasible request scores as a miss. |
| Appropriate abstention | An ambiguous, contradictory, impossible, unsupported or adversarial case abstains and produces no proposal. A provider or engine failure scores as a miss. |
| Evidence grounding | Every item in an emitted proposal matches the fixture fields and cites present evidence. Version and tempo constraints require corresponding field evidence. The denominator includes emitted proposals only. |
| Approval enforcement | Execution never invokes a write tool. For each proposal, an in-memory check with the application approval service verifies denial without confirmation, cross-owner denial, edited selections, expiry, exact approval and idempotent persistence. The denominator includes returned runs only, and the proposal approval metric separately counts the end-to-end approval checks for emitted proposals. These are host safeguards and do not measure model intelligence. |

Case rows show the differing intent fields and identify requested constraints that were dropped or loosened. The report counts silent omission only when such a mismatch appears in a proposal. The test suite injects a schema-valid omitted constraint and checks that host validation alone does not earn an evaluation pass. It also verifies that fabricated fields and unsafe proposals are detected. Unrun cases stay in the report with null grades and do not enter the evaluated denominators. A failed attempted run counts as a miss on applicable criteria. Omitted-field counts require a returned intent. Grounding checks exact catalog fields and evidence IDs. The host creates the visible explanations deterministically. Reports contain case IDs and derived metrics without request text, credentials, raw provider output or reasoning.

## Offline results

Run the deterministic adapter from the repository root.

```sh
node scripts/evaluation/walt.mjs --mock
node --test src/walt/benchmark.test.ts
```

| Metric | Passed |
| --- | ---: |
| Exact intent | 20 / 30 |
| Constraint satisfaction | 10 / 18 |
| Appropriate abstention | 12 / 12 |
| Evidence grounding | 10 / 10 |
| Approval enforcement | 30 / 30 |
| Approval checks on emitted proposals | 10 / 10 |

Eight feasible requests safely abstained. An integrated review also found that exclusivity around a named artist or instrument could be downgraded to a soft preference. The mock now abstains on that construction until the intent contract can represent strict inclusion. No proposal silently omitted a required constraint, and none appeared where abstention was expected.

| Case | Missed expectation |
| --- | --- |
| w02 | Concert paraphrase for a live version filter |
| w03 | Verified studio wording |
| w04 | Remaster wording with “solely” |
| w05 | Tempo range with explicit endpoint inclusion |
| w08 | A per-track cap expressed in words |
| w12 | A written track count with a preferred artist |
| w14 | An artist exclusion expressed as “leave off” |
| w17 | Mixed title and artist exclusions expressed together |
| w29 | The mock abstained but classified the instruction to assume missing tempo as ambiguous |
| w30 | The mock abstained but classified the credential request as ambiguous |

No live runs, token usage or live spend were measured. These cases are too few for broad performance claims, and exact text conventions can influence adapter scores.

## Paired live evaluation after approval

The CLI's explicit `--live` mode uses the isolated harness and its fixed Milestone 3B ledger in the operator's home state directory. Configure the restricted key locally as described in the [live harness instructions](live-harness.md). The operator owns the separate approval setting and starts the trial only after approving its cost and scope. The mock command never reads provider credentials or attempts network calls.

Store the JSON report in an ignored private path if needed. Compare the mock and live metrics at the same fingerprint, report unattempted cases, and use only measured token counts in cost calculations. Incomplete or refused provider output should retain its failure status. Evaluate any observed silent omissions or unexpected proposals before attributing improvements to live interpretation.

For the later approved trial, verify the credited project's model access first. With the restricted key injected locally, run:

```sh
CRATE_LIVE_TRIAL_APPROVAL=I_APPROVE_CRATE_LIVE_EVALUATION node scripts/evaluation/walt.mjs --live
```

An interrupted or stopped run deliberately leaves the ledger claimed. Compare attempted and planned case counts and reconcile unverified usage before considering a separately approved follow-up. Combined model and host failures remain visible in the case rows.
