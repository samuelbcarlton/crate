# Architecture

Use a TypeScript domain library for identity, collection membership and scoring. Next.js loads catalog fixtures and presents domain results. Keep live provider fetches out of page rendering. Use background batches or an explicit refresh when a larger catalog and provider terms justify it.

## Catalog and persistence

- Give recordings internal stable IDs. Keep separate entities for musical work, recording, release, and a release's ordered track. Use artist identities and role-specific credit edges attached to the work, recording or release that supports them. Retain partial dates with their precision.
- Model external IDs as source-qualified cross-references. Resolve direct verified MBID links first. Use ISRC as corroboration with version, duration, artist and release evidence. Normalize text with aliases to propose candidates. Require review for collisions, ambiguous versions or missing corroboration. Track redirects and manual decisions. Similarity links between takes or remasters are useful even when exact identity is unresolved.
- Represent metadata as source assertions with upstream key/link, retrieval date, license, evidence type, confidence and any edition or model version. Preserve conflicting assertions. Distinguish editorial labels, crowd tags, classifier estimates and user overrides. Restrict fields and rows by permitted purpose when selecting, exporting or grounding.
- In Postgres, use tables for these entities and their evidence, with foreign keys and indexes for external identity, credits and collection order. Store ordered immutable source-list snapshots separately from editable collections. Many-to-many collection members allow overlapping labels. Write an import and its items in one transaction with an idempotency key. Use revision checks on edits, and record feedback, match corrections and exports with user ownership.
- Keep user-provided preferences and comparison choices in a distinct namespace from catalog assertions. If approved, isolate the Spotify adapter at the storage and access levels, with its own short-lived cache, protected tokens and deletion path. Recommendation and Walt service roles have no read access to that store. Preserve data-origin restrictions through joins and exports.
- Separate the protected personal runtime and public demo in deployment, secrets, databases and fixtures. Preview uses synthetic preferences and explicitly approved catalog fields. Leave any Spotify adapter disabled there.

## Recommendation and evaluation

Start with explicit labels and credit attributes. Compute deterministic candidate scores with weighted categorical overlap and distance on comparable, approved numeric estimates. Normalize by shared evidence and report overlap across the full requested feature set. Require a minimum evidence level and shrink uncertain scores toward a neutral baseline. Missing values stay null. Stable IDs break ties consistently. Store weights and feature versions so results can be reproduced.

Use multi-label rules and user overrides for collections. Explore clustering only after coverage supports it. Compare medoid or agglomerative clusters under a mixed-feature distance, and check stability under different weights and resamples before naming them. Keep classification and clustering explainable by reporting shared tags, credits or feature ranges. A numerical match with one overlapping field has weak evidence.

Record pairwise choices with context, choice order, version IDs, tie/skip and optional reason. Begin with explicit weight adjustments. Once there are enough comparisons, test regularized logistic preference modeling on feature differences with held-out comparisons. Choose new comparisons near predicted ties, with sufficient shared evidence and a diversity cap, and mix in occasional random comparisons to reduce selection bias. Let the user correct, dismiss or undo an inference and recompute from the event history. Measure held-out pair accuracy, recommendation acceptance, evidence coverage and diversity. Keep the source list and prior drafts intact.

## Walt

Walt is an understated proprietor. He can make a subjective case for a groove, a player or a particular live set and should distinguish taste from evidence. His availability never gates organization, comparison or export.

Start with simulated fixtures and a local adapter behind the same typed contract. Later, a server-only Responses API endpoint can expose allowlisted read-only functions such as `findRecordings`, `getSupportedCredits` and `rankIndependentCandidates`. Require strict argument schemas, per-user authorization, bounded result counts and a fixed tool allowlist. Treat catalog values as data. The server resolves IDs and validates tool outputs. Tools return vetted, permitted fields and evidence IDs. Keep Spotify content and personal listening records out of prompts, logs, tools and evaluation. Allow only explicitly approved preferences after filtering. Keep a bounded, user-deletable conversation summary locally and use `store: false` where applicable. Review abuse-monitoring retention and do not equate this flag with zero retention.

Return typed entries with a recording ID, evidence IDs, an opinion or recommendation reason and an uncertainty indicator. Render credits and dates from the validated evidence object and reject unsupported references or mismatched entities. For ungrounded facts return an abstention. Handle schema failures, refusals and incomplete responses. Keep arbitrary factual prose out of the first live version. Use adversarial and ambiguous fixtures to check that source text cannot override tool rules and that similarly named recordings stay distinct.

Choose GPT-6 Luna for a later opt-in trial, then compare response quality against the simulated baseline and an approved sample. Set timeouts, small output limits, low reasoning for short requests, bounded turns and no built-in search. Budget all calls in a turn, including repeated context, tool results, retries and reasoning tokens. Before each provider call, atomically reserve its worst-case token cost against an application cap and user rate limits. Settle from returned usage and keep uncertain charges reserved until reconciled. Track request IDs and token counts with a price-table version, without logging prompt contents. Disable calls when the cap is reached. Treat provider notifications and prepaid credit separately from the required application enforcement.

## Estimated cost

Official sources checked December 25, 2026 Eastern time. All estimates are USD.

| Component | Planning estimate |
| --- | --- |
| Research and first local prototype | $0 incremental software cost using local tooling and simulated Walt |
| Preview | Vercel Hobby $0 within personal/non-commercial usage allowances. Configure Vercel Authentication for preview URLs and verify from a logged-out session. Pro starts at $20 per developer seat per month if eventually needed |
| Postgres | $0 locally or on Neon Free within published project allowances, including 1 GB storage per project and 100 CU-hours per project. Avoid provisioning before persistence needs it |
| Walt standard GPT-6 Luna | $0.10 input and $0.50 output per million short-context tokens. With 5,000 aggregate input and 900 output tokens per complete turn, estimated $0.00095 per turn, about $0.05 for 50 turns, $0.24 for 250, and $0.95 for 1,000 |
| Walt longer tool turns | 20,000 input and 3,000 output tokens per turn estimate $0.0035 per turn, or $3.50 for 1,000. Actual billing follows measured usage. Estimates assume standard short-context rates, no cache discounts and app-hosted tool calls |

Official references and pricing. [OpenAI quickstart](https://developers.openai.com/api/docs/quickstart), [function calling](https://developers.openai.com/api/docs/guides/function-calling), [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs), [data controls](https://developers.openai.com/api/docs/guides/your-data), [model](https://developers.openai.com/api/docs/models/gpt-6-luna), [pricing](https://developers.openai.com/api/docs/pricing), [Vercel Hobby](https://vercel.com/docs/plans/hobby), [Vercel protection](https://vercel.com/docs/deployment-protection), [Neon plans](https://neon.com/docs/introduction/plans).
