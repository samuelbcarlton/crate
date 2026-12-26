# Walt intent validation and clarification

This document records the Milestone 3D server-backed workflow and evaluation. Milestone 4 runs the same deterministic execution pipeline locally and uses in-memory continuation and approval. [Static portfolio demo](public-demo.md)

The Counter uses Walt’s deterministic mock adapter. An interpretation is a candidate with names or identifiers and requested constraints. The host resolves catalog labels against the adjudicated catalog, checks recognized constraints against the original request and rejects unsupported actions. The candidate must agree with the host on all recognized fields, including exclusions and numeric bounds. Only an executable intent can reach catalog search, ranking, collection construction and validation. The collection remains a draft until the listener explicitly approves the exact recording IDs.

## Clarification

A single ambiguous upper duration limit can produce a clarification question. For example, “Build a playlist below four minutes” presents “Each recording” and “Entire collection.” The two choices apply the same upper bound at different stages. A per-recording cap filters individual recordings with evidenced durations. A collection cap constrains the sum of the verified durations. An existing exclusion or version constraint still applies after either choice.

The route accepts one enumerated scope answer. It replays the original request and original preferences on the server using a short-lived continuation bound to the owner. The continuation authenticates the original inputs and has a distinct purpose from the save approval, so a clarification cannot authorize a write. A second unresolved interpretation ends the follow-up. The normal same-origin, bounded-body route checks and exact-record approval still apply. The continuation expires after ten minutes and is kept in memory in the Counter. A valid retry can regenerate a draft that still requires its own explicit approval. Existing collections and browser storage require no migration.

## Inspector

The inspector shows a bounded reason code and the stage that stopped execution. It separates interpretation outcomes (ambiguous, unsupported, provider failure or timeout), validation outcomes (schema, entity resolution, policy, conflicting constraints or clarification), evidence insufficiency, and tool execution failures. The existing timing and approval summaries remain available. Diagnostics omit query text, provider payloads, entity input strings and credentials.

## Evaluation

The [first live evaluation report](live-evaluation-report.md) records the historical run on the frozen synthetic benchmark. The versioned held-out suite (`src/walt/reference-eval-v1.ts`) exercises objective constraint fidelity on the 56-record reference catalog and controlled model candidates. Its expected outcomes and catalog fingerprint were committed before inspecting implementation results. Exact identities, exclusion compliance, known evidence, refusal and approval are testable. Subjective relevance requires separate listener judgments.

Entity resolution is bounded to unambiguous catalog labels and orthographic aliases such as “BB King” for B.B. King. A title shared by multiple recordings requires an artist and release where those identify a unique version. Titles that contain words the parser recognizes as operators and exclusions that combine scope and identity in one phrase may require a rewrite. Artist and instrument preferences influence ranking. Exclusive artist or instrument requests are declined. Some paraphrases, unidentified records and scopes outside a single upper bound also require a rewritten request. Missing metadata may make a valid request infeasible.

The live-capable adapter cannot recover phrasing beyond what the host can verify. A follow-up should score candidate interpretation separately from host acceptance. Hosted results remain mock and do not measure live interpretation quality.

| Frozen offline measure | Original mock | Milestone 3D mock |
| --- | ---: | ---: |
| Exact normalized intent | 20/30 | 25/30 |
| Valid constrained proposals | 10/18 | 13/18 |
| Appropriate abstention under the original scorer | 12/12 | 11/12 |
| Grounded proposals | 10/10 | 13/13 |
| Approval enforcement | 30/30 | 30/30 |
| Cases with omitted or broadened constraints | 8 | 5 |
| Unexpected proposals | 0 | 0 |

The fingerprint remains `67ae843c928fbf58f784647ea6e7e0294e5701e39a56e14bc44123d24e69de20`. Studio-only and two exclusion requests (`w03`, `w14`, `w17`) now produce valid proposals. Two unsupported cases (`w29`, `w30`) classify more precisely while still declining. Three contradictory requests (`w21`–`w23`) still decline and now report the conflict. The old scorer only credits a terminal abstention, so it marks the new clarification on `w19` as a miss. The offline command reports `clarificationObservations` separately. The release run raised one clarification in 30 cases, on `w19`, and zero unexpected proposals. All 21 held-out checks pass, including both choices after an ambiguous request on the reference catalog.

Three agents worked concurrently in isolated worktrees on intent, the follow-up route and UI, and evaluation and inspector diagnostics. A fourth agent reviewed the integrated result independently. The lead integrated the findings and added regressions for strict maximum counts, unresolved entity wording, compound exclusions and alternative duration scopes.

## Proposed follow-up live evaluation

After separate approval, use a new single-run trial identity and ledger. Preserve the first finalized ledger. Freeze the held-out prompts, candidate and result scoring, pricing basis and go/no-go criteria before dispatch. Keep the frozen benchmark as a historical control. Use the new trial primarily to measure whether the model and host handle ambiguous and contradictory inputs, entity fidelity, and unsupported actions on the larger reference catalog. Record stage-level sanitized verdicts, all attempted and completed calls, usage and p50/p95 latency. Score subjective musical fit separately.

Proposed ceiling is 30 generations, including one generation for any follow-up that requires re-interpretation, with the previous 6,000-input and 1,200-output token caps and a $2 hard spending cap. Using the first trial’s rates and reservation formula, 30 reservations would total $0.693. Confirm current rates and count actual request tokens before generation. Keep one-at-a-time dispatch, no paid retries, per-case timeouts and a trial-wide deadline. Plan only read-only tools and approvals exercised in memory. Use a restricted project key in a local operator session.

Proposed rollout gates are zero proposals before material ambiguity is resolved, zero unsupported actions executed, zero evidence or hard-constraint violations and 100% approval enforcement. Report both constraint-valid proposal rate and appropriate clarification or abstention relative to the same mock suite. Fix quantitative quality and latency targets before any new live results are available. These are proposed criteria and do not modify the original benchmark.

## Verification

Lint, strict TypeScript, 147 automated checks and the Next.js production build passed. Playwright passed all 28 checks across desktop Chrome and mobile Chromium emulation, including keyboard focus, reduced motion, scoped axe scans, clarification context tampering and exact-record approval. The original ledger and private report remain outside Git.
