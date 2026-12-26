# Crate portfolio assets

[Project case study](../case-study.md) · [Walkthrough](../public-demo.md) · [Engineering validation](../release-readiness.md)

The screenshots show the actual deterministic portfolio build with its bundled reference catalog and a sample request. They contain no private listening information, operator output, credentials or external artwork. Review before posting on a public site. To recapture the set from a built export, run `CRATE_PORTFOLIO_SCREENSHOTS=docs/portfolio/screenshots npm run test:browser -- --project=desktop --grep "shop hero|Walt reviews"`.

| Screenshot | Suggested alt text |
| --- | --- |
| [Crate After Hours lounge](screenshots/crate-lounge.png) | Pixel-art record lounge with labeled station links and amber lighting. |
| [Walt’s Counter](screenshots/crate-walt-counter.png) | Walt asks whether a twelve-minute limit applies to each recording or the whole collection. |
| [Execution Inspector](screenshots/crate-execution-inspector.png) | Deterministic execution steps, validated collection and pending approval in the Walt inspector. |

## Suggested description

I built Crate, a Next.js and TypeScript music discovery workspace inside an interactive pixel-art record lounge. It turns requests into evidence-backed drafts by separating interpretation, validation, deterministic ranking and explicit user approval. The static demo runs on the device. A separate, budgeted live-model evaluation exposed ambiguity failures that informed the clarification design.

## Suggested résumé bullets

- Built a static Next.js and TypeScript portfolio app with a 56-record adjudicated catalog, deterministic recommendation workflows, accessible station navigation and browser-local JSON/CSV collection export.
- Designed a structured interpretation and validation pipeline that preserves hard constraints, clarifies ambiguous duration scope and requires explicit approval before saving an exact recording list.
- Evaluated GPT-6.1 Terra on 30 frozen cases, measured 14,532 tokens and an estimated $0.023 in spend, and used observed failures to guide the validator, clarification flow and execution diagnostics.
