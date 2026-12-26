# Roadmap

## Milestone 0A

Establish the private repository, validate public-provider coverage, document Spotify restrictions, and design an independent recommendation and presentation path. Review the documentation and the probe's limitations before application work.

## Milestone 1

Build a narrow TypeScript/Next.js prototype with a small cleared fixture and a static shop composition. Use synthetic labels and preferences and a simulated Walt. Persist demo drafts and feedback in browser-local storage with a reset control. Keep the domain interfaces independent of persistence so Postgres can be added when account sync matters.

Acceptance criteria:

- The Shop links to The Crates, The Listening Booth, The Counter and Checkout through keyboard-accessible navigation and equivalent hotspots. Mobile and reduced-motion layouts support the same workflow.
- Browse at least 20 seed recordings using approved factual metadata or fully fictional fixtures, with missing fields and provenance visible. Distinguish at least one studio/live pairing and detect an exact duplicate.
- Add the same recording to more than one collection. After refresh, restore draft order and explicit preferences. Export an independent ordered JSON or CSV draft. The baseline seed list remains immutable.
- Compare two recordings, choose one or record a tie or skip, and see one deterministic recommendation with an evidence-backed explanation. Automated checks cover duplicate IDs, missing data, stable ranking and preservation of source order.
- Simulated Walt returns typed results from the same approved fixture and abstains from unsupported factual claims. Run the full organization flow with the Counter disabled.
- Document test, typecheck and build commands. Verify a protected Vercel preview when a functional build exists, including expected access behavior in an unauthenticated session. Use no personal listening data, paid API calls or live Spotify credentials.

## Risks and prototype contingencies

| Risk | Contingency |
| --- | --- |
| Spotify terms or quota block the intended integration | Complete independent drafts, explanations and file export first. Use fixture-based UI for demonstrations |
| Identity collisions between live, studio and remastered tracks | Queue uncertain candidates for evidence-based review. Keep versions independently addressable |
| Sparse session credits, meter or acoustic features | Use original labels, explicit preferences and sourced relationships. Expose unknowns and feature support instead of filling values |
| Provider throttling or unavailable endpoints | Keep a small approved offline fixture and retry outside rendering. Honor rate controls and expand coverage incrementally |
| Walt generates unsupported claims or exceeds spend | Simulate first, validate evidence at render time, cap requests at the application layer and preserve the Walt-free flow |
| Shop assets hurt mobile performance or accessibility | Start with a still image, conventional navigation and optional animation. Validate keyboard, motion preferences, focus and logged-out preview access |

## Later milestones

Add Postgres and app authentication for persistent preferences when cross-device use becomes necessary. Expand independent catalog coverage and improve ranking with measured feedback. Develop layered shop art and motion. Consider paid Walt only after approval of spend and model input policy. A Spotify integration needs separate account authorization and a narrowly scoped, policy-cleared use case before implementation. Public release requires approval.

## Independent data milestone

The 100-target pilot is the decision point for moving beyond the fictional prototype. Use the [pilot report](pilot-results.md) and the [data rights and acceptance gates](pilot-decision.md) to choose the next scope.

1. Build the next useful increment as a source-declared, independent collection workspace. Support manual entries and a small approved metadata import, preserve source order, allow manual resolution, and let the owner label and export overlapping groups.
2. Expand enrichment in measured batches. Start with a rights-cleared, edition-resolved reference set, document deferred requests, and audit identity and evidence by era and live/studio cohort. Keep the preview's fictional catalog separate.
3. Compare group suggestions with a simple era/version baseline in a blind owner review. Expand toward 1,000 only after identity, evidence, relevance and licensing gates pass. Keep optional acoustic estimates outside the required path.
4. Treat the pixel-art upgrade as a presentation-only workstream. Review the supplied reference images and an original scene before integrating new assets. Rerun the existing functional and accessibility checks on the new build.

## Milestone 2 foundation

The approved visual stack is integrated. [Catalog evaluation](catalog-data.md) records the actual identification and metadata results. [Music intelligence architecture](intelligence-architecture.md) describes the local data model, deterministic workbench, Spotify boundary and ranked follow-up gates. [Walt tool evaluation](agent-evaluation.md) defines the future bounded agent and inspector. Evaluate identity and relevance with independently verified data next.

## Milestone 3A

Bounded Walt execution, a 12-record adjudicated reference set, an explicit review and browser-local save, and a sanitized execution inspector. The protected review build runs with the deterministic mock. A separately approved live-model trial can exercise the same intent schema and expectations under explicit request and spend limits. [Walt architecture and trial setup](walt-architecture.md) · [Evaluation results](walt-evaluation.md) · [Reference evidence](walt-reference.md)

## Milestone 3B

The countertop preview stays in mock mode. An independent 30-case benchmark reports exact intent, hard constraints, abstention, grounding and approval separately. An isolated, locally metered trial is ready for separate owner approval. Walt's reference catalog expands to 56 corroborated identities, and the inspector shows server and approval timings. [Benchmark](live-evaluation.md) · [Reference evidence](walt-reference.md) · [Live trial and credit eligibility](live-trial-setup.md)


## Milestone 3C

The five reference stations use one recording identity and collection model. Checkout can edit and export approved Walt collections, saved preferences are opt-in per run, and legacy fictional and research contexts stay isolated. [Unified library and migration](unified-library.md)
