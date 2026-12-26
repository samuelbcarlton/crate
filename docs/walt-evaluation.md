# Walt execution evaluation

Run the authored scenario suite with Node 24 or later from the repository root.

```sh
node --test src/walt/eval.test.ts
```

The suite evaluates the same server execution path and tool guards used by Walt. Its six unique synthetic recordings supply explicit studio, live, remaster and unknown versions, a repeated identity, and missing tempo, duration or instrument credits. Source IDs start with `synthetic:`. Provider names satisfy the existing schema in test data. These records and their assertions never enter the independent catalog or deployed counter.

Each scenario contains an authored expectation and counts once in its primary dimension. A scenario passes when every assertion passes. The runner prints pass and total counts per dimension. Read the [scenarios](../src/walt/eval.test.ts) for exact inputs, track IDs and expected outcomes.

| Dimension | Expectations |
| --- | --- |
| Constraints | Preferred artist and instrument; verified version filters; inclusive tempo bounds; per-track and collection duration constraints; exclusions; unique recording IDs |
| Tools | Runtime schemas reject malformed intent, arguments and result shapes; provider timeout retries once; step exhaustion stops planning |
| Grounding | Unknown fields cannot satisfy filters; evidence IDs resolve to actual assertions; unsupported questions abstain; adversarial catalog strings stay out of sanitized trace; mock token and spend fields stay empty |
| Approval | Writes require host approval and explicit confirmation. The signable action is bound to its owner, draft revision and track order. Expired or modified requests fail. Repeated approval returns the same receipt |
| Workflow | Valid requests reach review; ambiguous or impossible requests produce no proposal; an approved draft persists exactly once under retry |

The inspector renders validated intent and allowlisted step summaries along with elapsed time, retry attempt, validation result and approval state. The displayed run is scoped to the current page. Token use and cost remain unavailable for mock execution. The suite exercises synthetic timeout and malformed-response paths without a network provider.

## Measured mock results

All 41 authored scenarios passed. Counts below are for the deterministic mock and include the harness-driven timeout, invalid-input, and approval cases.

| Dimension | Passed / attempted |
| --- | ---: |
| Constraint satisfaction | 12 / 12 |
| Tool correctness | 6 / 6 |
| Grounding | 8 / 8 |
| Approval enforcement | 8 / 8 |
| Workflow behavior | 7 / 7 |

## Live-model comparison

No live model results were measured in Milestone 3A. The deterministic scenario result characterizes the mock parser, tool stack and approval flow. It cannot measure live model intent quality, untrusted-instruction resistance or real latency and spend.

For a later approved trial, rerun the collection-request scenarios with the same expectations against the configured live adapter. Keep the invalid-output, timeout and authorization scenarios on the deterministic harness, where failures can be reliably induced. Add independently written paraphrases and adjudicate intent, including dropped constraints, and abstention separately from successful constraints and evidence. Report attempted and completed runs, per-dimension counts, model identity, token totals and estimated spend together. Keep raw request text, private data, and provider responses out of the inspector.
