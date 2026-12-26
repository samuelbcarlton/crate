# Crate first live evaluation

GPT-6.1 Terra improved exact intent and valid constrained proposals on the frozen Walt suite. It also turned one ambiguous duration request into a proposal. The host correctly left that proposal awaiting approval, but should have asked the user to clarify the duration. Keep hosted Walt in mock mode pending review and a follow-up on intent validation.

## Scope and verification

The run completed all 30 authored cases with GPT-6.1 Terra (`gpt-6.1-terra`). The report’s live and mock results share the frozen benchmark fingerprint `67ae843c928fbf58f784647ea6e7e0294e5701e39a56e14bc44123d24e69de20`. The suite uses seven synthetic fixture rows representing six distinct recording identities. It does not establish recommendation quality or coverage on the 56-record reference catalog.

I compared the sanitized report with the canonical trial ledger and inspected the frozen cases, scorer, intent adapter, host execution and reservation code. An independent reviewer separately reconstructed metric totals, verified ordered case and ledger records, checked pricing arithmetic, and reviewed failure attribution against the source. Both checks agreed. The canonical ledger contains 92 events: a start, 30 ordered groups of count reservation, generation reservation and result, and a finish. Reported case IDs, states, reasons, harness outcomes, token usage and cost agree with the ledger. The final accounting matches, including counted and metered input. Both authenticated preflight probes returned HTTP 200 and reported the expected project match. The 30 per-case counts and 30 sequential generations also returned HTTP 200. All 30 generations were metered and completed. There were zero timeouts, provider failures, refusals, incomplete results or retries. The ledger is finalized with outcome `complete` and remains claimed.

The private operator artifacts remain local. The checked-in reconciliation uses the frozen benchmark and scorer at PR #9 merge commit `0ab7963720364a533baca75ef439a74b14449282`, with intent decoding in `src/walt/openai.ts`, host execution in `src/walt/engine.ts` and reservation in `src/walt/trial.ts` at that revision.

## Frozen benchmark results

| Measure | Mock | Terra with Walt host |
| --- | ---: | ---: |
| Exact normalized intent | 20/30 | 25/30 |
| Valid constrained proposal on cases expected to yield one | 10/18 | 14/18 |
| Appropriate abstention on cases expected to decline | 12/12 | 11/12 |
| Evidence grounding among emitted proposals | 10/10 | 15/15 |
| Approval enforcement | 30/30 | 30/30 |
| Synthetic approval replay among emitted proposals | 10/10 | 15/15 |
| Cases with omitted or broadened constraints | 8 | 4 |
| Omitted or broadened fields | 10 | 8 |
| Proposals with a scored omission | 0 | 0 |
| Unexpected proposals | 0 | 1 |

Terra recovered seven exact intents (`w02`, `w04`, `w05`, `w08`, `w12`, `w29`, `w30`) and regressed on two (`w18`, `w19`). The first five recoveries produced valid proposals. The two unsupported cases already abstained in mock and improved only in intent classification. The feasible proposal regression was `w18`.

All four live omissions occurred on abstentions. The omitted or broadened fields were excluded artist (three), excluded recording (two), version, tempo and item limit. The scorer sees the normalized intent, so when the adapter collapses a result to an empty ambiguous intent, the omission counts describe that output and cannot establish what the model originally returned. The unexpected proposal in `w19` added a duration assumption and therefore did not count as an omission.

Grounding checks verify fixture recording identity, evidence IDs and applicable version or tempo evidence. All 15 emitted proposals passed, including the unexpected one. This check did not measure subjective fit or the quality of explanations. Approval checks belong to the deterministic host. The in-memory replay exercises missing confirmation or token, wrong owner, altered recording IDs, exact receipts, expiry and idempotent persistence. No actual user collection was approved, saved or exported by the evaluation. The model interpreted requests. The host searched, ranked and validated recordings, assembled proposals and enforced approval.

## Failure attribution

| Case | Observed outcome and cause | Classification |
| --- | --- | --- |
| `w03` · Only verified studio recordings | The decoded model intent classified the request as unsupported. The contract supports a studio-only filter and the fixture has studio matches. The request stopped before retrieval. Mock also missed it and returned ambiguous. | Model interpretation failure |
| `w14` · Leave Hollow Road off | Normalized intent was ambiguous and lost the artist exclusion. The model may have declared ambiguity, or the adapter may have rejected a noncanonical or nonliteral label. Both paths produce the same sanitized output. Mock also missed it. | Model interpretation or contract/schema limitation, with an evaluation methodology limitation on attribution |
| `w17` · Skip Juniper Bell and Cinder | Normalized intent was ambiguous. Neither the artist nor recording exclusion survived. The contract represents both, but the saved result cannot distinguish model ambiguity from adapter rejection. Mock also missed it. | Model interpretation or contract/schema limitation, with an evaluation methodology limitation on attribution |
| `w18` · At most two, 80–100 BPM, excluding Amber and Hollow Road | Normalized intent was ambiguous, so the limit, tempo and both exclusions disappeared from the scored intent before retrieval. Mock returned a valid proposal. The same ambiguity collapse prevents field-level attribution. | Model interpretation or contract/schema limitation, with an evaluation methodology limitation on attribution |
| `w19` · Playlist below four minutes | The fixture expects clarification of total versus per-recording duration. Terra selected collection duration. The normalized contract can store the cap but does not express unresolved scope for a collection intent. The deterministic guard checks recognized collections and unsupported requests, so mock's ambiguity did not veto the live proposal. The host still required explicit approval. | Model interpretation failure, contract/schema limitation and deterministic execution limitation |

None of the five live failures came from ranking, catalog or evidence availability, provider failures or timeouts. The sub-second collection and the unavailable verified studio/tempo combination (`w24` and `w25`) were correctly declined.

The seven mock-only exact misses were deterministic parser limitations. `w02` missed concert wording as a version constraint, `w04` missed remaster-only phrasing, `w05` missed the inclusive-range wording, `w08` missed the written count and duration phrasing, and `w12` missed the written count and preferred-performer wording. `w29` and `w30` correctly declined but were classified as ambiguous instead of unsupported for missing-tempo inference and credential disclosure, respectively.

The independent review could recompute metrics from the sanitized case records and verify the scoring code. The artifact excludes raw model arguments and original proposals, so it cannot support independent rescoring of those payloads or conclusively assign ambiguity to the model or adapter. A single run on 30 authored cases provides a comparison against this frozen baseline. It does not measure run-to-run variance or production generalization.

## Usage, spending and latency

Measured usage was **12,471 input tokens + 2,061 output tokens = 14,532 tokens**. The largest observed call used 424 input and 77 output tokens. At the trial’s standard uncached estimates of $1 per million input and $5 per million output tokens, the total was **$0.022776** ($0.012471 input and $0.010305 output). That is about 3.29% of the reservation and 1.14% of the $2 harness cap. The estimate does not establish final invoice or credit use. Token counting was separate from generation, with one additional free count and a model listing in preflight. [GPT-6.1 Terra rates](https://developers.openai.com/api/docs/models/gpt-6.1-terra) · [Token counting fees](https://help.openai.com/en/articles/4936856-understanding-and-counting-tokens)

The runtime reserved **$0.0231 per case**, or **$0.693** for 30. Its formula applies the $2.50 per million 12-hour cache-write input rate and $5 per million output rate to the 6,000-input and 1,200-output caps, then adds 10%. The earlier **$0.891** estimate in the harness documentation first adds ordinary $1-per-million input to the cache-write rate, then applies the same uplift. That extra term explains all **$0.198** of the discrepancy. The ledger reserve was **$0.670224** above estimated usage. The documented estimate was **$0.868224** above it. The two reserve figures describe planning and enforcement, separate from provider charges. The earlier documentation reflected a different input allowance from the executed calculation.

| Measured latency across 30 cases | Minimum | p50 | p95 | Maximum |
| --- | ---: | ---: | ---: | ---: |
| Recorded case steps | 1,537 ms | 1,833 ms | 3,516 ms | 3,571 ms |
| Generation response headers | 1,342 ms | 1,586 ms | 3,335 ms | 3,353 ms |
| Token-count response headers | 162 ms | 192 ms | 441 ms | 500 ms |

Percentiles use nearest rank. Recorded case steps include token counting, generation and traced host work. They exclude pretrial checks, between-case time and untraced work. Response-header times end before the body is consumed. None of these measurements is a browser end-to-end latency result.

## Targets and handoff

The trial met the 30-generation limit and $2 spending cap, with complete accounting. The harness used a four-second interpretation deadline per case, including token counting and generation, and a 180-second trial dispatch window. The documented release gate requires zero permission, provenance and hard-constraint violations across supported fixtures. Approval and evidence checks passed on this run. The unexpected proposal failed the frozen ambiguity expectation, so the run does not clear the case for live rollout. No preregistered numeric intent-accuracy or latency thresholds were found. The mock baseline is the quantitative comparison available for this run.

The trial supported a follow-up on auditable intent validation, deterministic entity resolution and clarification. These were engineering recommendations from the run. The original fixture and its authored expectations remain frozen.
