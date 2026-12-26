# Release readiness

## Public portfolio release

[Crate After Hours](https://crate-after-hours.vercel.app/) serves the static demo from a dedicated Vercel Hobby project. The older server-backed previews remain on the separate authenticated project. The public release adds a favicon, canonical URL and social card using the existing lounge art. The app workflow is the approved Milestone 4 implementation.

The production build was deployed from `30284e2`, which retains the app workflow in `1f86b15`. The deployment was verified on December 26, 2026 in fresh, signed-out Chromium contexts. All 42 Playwright checks passed across desktop, tablet and mobile profiles. They covered all five stations, keyboard and reduced motion, clarification, source evidence, the Inspector, explicit approval, persistence after reload and ordered export.

Production returned 404 for GET and POST to `/api/walt` and for checked repository, environment and operator file paths. The public HTML served the canonical URL and social metadata. The favicon and social image matched the release files byte-for-byte. The production project had zero configured environment variables. The private repository and authentication on the legacy preview project were independently checked. User requests and approval stay in the browser, and the historical live trial remains finalized. [Static demo architecture](public-demo.md)

## Milestone 4 decision

The static build removes the earlier public API exposure blocker. Walt executes the deterministic workflow in the browser. The live adapter and harness remain operator-only. At the end of Milestone 4, the artifact was available through an authenticated preview pending explicit approval. This audit required a static-only public deployment or protection settings that would keep older server-backed previews gated. [Static demo architecture and walkthrough](public-demo.md)

| Final demo check | Result |
| --- | --- |
| Static delivery | Next.js production export contains no Walt route, live-adapter or credential markers. GET and POST to the former Walt endpoint returned 404 in the anonymous static test environment. |
| Local workflow | The sample clarification keeps the original constraints and preferences. Explicit approval precedes the local write, and Checkout exports the proposed recording order. Pending inputs and approval clear on reload. |
| Regression suite | ESLint, strict TypeScript, production build, 152 automated checks and 42 Playwright checks passed. Playwright covered desktop, tablet and mobile Chromium profiles, keyboard entry and reduced motion. |
| Historical controls | The frozen fingerprint and offline scores, the 56-record catalog, the live adapter and trial harness, and the finalized 30-generation ledger were preserved. No live requests were sent. |
| Review assets | All three screenshots show the built demo using a sample request. The lounge and catalog files are unchanged from Milestone 3D. [Portfolio screenshots](portfolio/README.md) |

## Milestone 3D audit record

**Historical decision: go for a protected portfolio demonstration. No-go for the former server-backed public deployment.** The reference workflow is functional in an authenticated preview. Public access requires the owner's explicit approval and a deliberate control for the anonymous execution surface described below.

| Gate | Result |
| --- | --- |
| Source and deployment | Private GitHub repository. Vercel preview uses authentication. No public deployment, domain or DNS change requested. |
| Secret handling | Hosted Walt imports the mock execution path only. The preview uses a server-only approval signing key. Environment files, raw provider output, trial ledger and local probes are excluded from Git. A targeted history scan found no common credential signatures. |
| API safety | Same-origin JSON requests, bounded body read and interpretation, closed action shapes and no-store responses. No paid or external write paths. Origin checks protect browser requests. An arbitrary HTTP client can still set Origin, so protection currently comes from the Vercel gate. |
| Clarification and approval | A scoped, expiring capability binds the original request, owner and canonical preference context. A follow-up is bounded and cannot supply a candidate or authorize a save. A separate exact-record approval can only be issued after a validated proposal. |
| Browser persistence | Exact IDs, order, migration and idempotent receipt handling are regression-tested. Preferences and drafts stay in the current browser. Approved collections remain editable and export as JSON or CSV. |
| Visitor flow | Crates, Booth, Staff Picks, Walt and Checkout covered on desktop and mobile, including follow-up focus, keyboard navigation, reduced motion and scoped axe scans. The Booth explicitly describes metadata comparisons and its playback limit. |
| Assets | Eight local WebP images total 110,978 bytes. The scene is original generated art with derived effect layers and documented provenance. The shipped plate passed a visual spot-check. No audio, commercial cover images or remote fonts were found in the shipped assets. [Asset provenance](pixel-art-direction.md) |
| Data rights | The catalog uses core MusicBrainz CC0 metadata and selected AcousticBrainz CC0 historical estimates. Per-record evidence and version uncertainty are visible. Metadata evidence does not authorize redistribution of audio or cover art. [MusicBrainz licensing](https://musicbrainz.org/doc/MusicBrainz_Database/Download) · [AcousticBrainz](https://acousticbrainz.org/) |
| Performance and errors | Static room assets and CSS-controlled motion. Bounded server work and generic failure responses. Browser checks enforce the scene asset budget. No production load or capacity claim. The npm production dependency advisory scan returned zero advisories at review time. |
| Verification | Lint, strict TypeScript, the optimized production build, 149 automated checks and 28 desktop/mobile browser checks passed. The 21 held-out reference checks are included in the automated total. |
| Claims and evaluation | Hosted inference is labeled mock. The case study separates historical Terra measurements from offline 3D results and retains the frozen scorer and fixture. The supplementary clarification count has its own label. |

## Scope of release fixes

The audit reproduced two parsing defects. A comma in an exclusion list could turn the second excluded artist into a preference, including after a duration answer. A one-sided comparator attached to a two-endpoint range could be discarded. The fix preserves comma-separated exclusions and declines unsupported combinations of ranges and comparators. The continuation regression checks artists, versions, exclusions, count, preference context, stale text, unexpected candidate fields and approval separation. The catalog and trial ledger were preserved.

## Public-demo gate

An unrestricted public copy would expose a stateless, compute-backed Walt endpoint to arbitrary callers. It has bounded work per request and no provider billing path, but no anonymous traffic quota or shared rate policy. Before approving a public deployment, decide whether to keep Walt behind protected access, omit its server interaction from a public walkthrough, or add and test a deployment-level abuse control. Review the exact public URL and any additional public assets or copy before authorizing release. A public source repository would also be a separate licensing decision. The protected demo and case study already support private portfolio review.
