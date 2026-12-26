# Crate · From a music request to an approved collection

[Open the public Crate demo](https://crate-after-hours.vercel.app/)

I built Crate to make the path from “find me a few live takes” to a collection I could inspect, edit and export. The record lounge gives the workflow a clear place to start. The engineering problem was deciding which parts of a request a model could interpret and which decisions needed catalog evidence, deterministic code or explicit approval. I wanted to practice structured API integration, TypeScript domain design, evaluation and debugging on a workflow with visible consequences when an interpretation is wrong.

## A small catalog with visible evidence

The reference library contains 56 manually adjudicated recording identities across seven artists. A recording had to agree across two selected MusicBrainz edition listings. That gives cross-edition evidence within MusicBrainz. It does not establish independent acoustic identity or mastering equivalence. Verified live entries come from one concert, and many versions and optional features are unknown. The app preserves those unknowns and links to the relevant recording and editions. Optional historical estimates are labeled as such. [Catalog methodology and coverage](walt-reference.md)

Next.js and React render the lounge and stations. Strict TypeScript connects the reference catalog, recording comparisons and ordered collections. Browser-local storage keeps the workflow lightweight and preserves exact identity and order across the legacy migration. Exports are independent JSON and CSV files. The app ships generated pixel art and procedural overlays, with reduced-motion support and no recorded audio.

## Execution and trust boundaries

```mermaid
flowchart LR
    A["Counter request and opt-in preferences"] --> B["Bounded interpretation adapter"]
    B --> C["Shared engine resolves entities and checks constraints"]
    C -->|Missing duration scope| D["One clarification question"]
    D -->|Scope choice and original context| C
    C -->|Unresolved or unsupported| E["Stop with a diagnostic"]
    C -->|Validated intent| F["Search → rank → assemble → validate"]
    F -->|Feasible with evidence| G["Review exact recording IDs"]
    F -->|Insufficient evidence| E
    G -->|Explicit approval| H["Browser-local collection"]
    H --> I["Checkout edit and export"]
    C -.-> J["Sanitized execution inspector"]
    F -.-> J
```

The portfolio deployment is static. Its deterministic adapter, validator and catalog tools run in the browser, so a collection request needs neither a server endpoint nor a model call. The browser session keeps the original inputs for one scope answer and offers approval only after a feasible proposal. The user’s confirmation applies to the exact ordered IDs of the active draft. Local confirmation controls the UI workflow. It is not server authentication or a security boundary against a visitor who controls their browser.

In the historical operator path, the Terra adapter returned a strict structured intent. The shared engine resolved identity, checked constraints and evaluated tool evidence. The model could never authorize a write. The evaluation exercised the separate signed approval service in memory. The public inspector uses the shared diagnostic model and shows step timing, validation and the local save outcome. [Static implementation and tradeoffs](public-demo.md) · [Historical signed continuation and validation](intent-validation.md)

## What the evaluations showed

| Frozen synthetic suite | Original mock | Historical live Terra | 3D offline mock |
| --- | ---: | ---: | ---: |
| Exact intent | 20/30 | 25/30 | 25/30 |
| Valid constrained proposals | 10/18 | 14/18 | 13/18 |
| Terminal abstention under the frozen scorer | 12/12 | 11/12 | 11/12 |
| Grounded proposals | 10/10 | 15/15 | 13/13 |
| Host approval enforcement | 30/30 | 30/30 | 30/30 |
| Unexpected proposals | 0 | 1 | 0 |

The one approved live trial completed 30 sequential generations and consumed 14,532 tokens. The uncached estimate was $0.022776 against $0.693 reserved and a $2 cap. Recorded case steps had p50 of 1.833 s and p95 of 3.516 s. Reservation, verified usage and estimated cost are different quantities. The launcher retained a claimed ledger, bounded requests and tokens, and issued no paid retries. The evaluation used synthetic fixtures and exercised approval in memory. [Sanitized live report and accounting](live-evaluation-report.md)

| Historical live failure | 3D engineering response |
| --- | --- |
| `w03` called a supported studio-only request unsupported | The deterministic path verifies the recognized version filter. |
| `w14` returned ambiguous for an artist exclusion | Resolve the named artist and check that its exclusion survives validation. |
| `w17` returned ambiguous for mixed artist and recording exclusions | Resolve the two entity types independently and preserve both constraints. |
| `w18` returned ambiguous for a combined tempo, count and exclusion request | Require the full executable intent and expose the rejection stage. The historical result cannot identify whether the model or adapter caused the ambiguity. |
| `w19` guessed a duration scope and produced an approval-gated proposal | Ask for duration scope before ranking or issuing an approval capability. |

The third column is a historical live measurement. The fourth is offline and demonstrates changes in the deterministic workflow. The frozen scorer still classifies `w19` as a missed terminal abstention. The supplemental report records one clarification in 30 cases. All 21 reference checks passed, including both duration answers and controlled candidate failures. Their expected outcomes were authored before inspecting implementation results. Neither suite measures listener satisfaction or production-scale reliability.

## Why static hosting

The 56-record catalog and existing deterministic rules are small enough to execute on the device. Keeping one engine preserves the evaluation path and the interactive demo without duplicating ranking logic. Static hosting removes server execution and model spending from the anonymous path. The tradeoff is device-local storage, a constrained grammar, and no live interpretation in the demo. A refresh clears pending clarification and approval state.

## Verification

The final build passed ESLint, strict TypeScript, 152 automated checks and 42 Playwright checks across desktop Chrome and tablet and mobile Chromium profiles. The anonymous static test completes clarification, evidence inspection, approval, persistence and ordered export without a Walt network request or cookie. It checks keyboard navigation and reduced-motion behavior. The same 42 checks passed against the public Vercel hostname in fresh, signed-out contexts. Production returned 404 for GET and POST to the former Walt API. [Portfolio screenshots](portfolio/README.md)

## What I would measure next

The host currently limits successful language to what it can verify. A future live evaluation should separate candidate accuracy, host acceptance and clarification quality, using held-out requests and the same constrained tool interface. A separate blind listener study would test musical usefulness. Public deployment, new provider experiments and broader catalog scope are independent decisions. [Release decision](release-readiness.md) · [Future roadmap](future-roadmap.md)
