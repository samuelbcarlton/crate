# Crate · After Hours

Crate is a music discovery and collection workspace set inside a fictional record lounge. I built it to explore how an AI-shaped request can become a useful, inspectable proposal while keeping catalog facts, business rules and approval under application control.

In the [public portfolio demo](https://crate-after-hours.vercel.app/), browse the Crates, compare recordings in the Listening Booth or open a Staff Pick, then ask Walt to build a collection. Use the sample request, answer Walt’s duration question, and review the evidence and Execution Inspector. Approve the draft and open it in Checkout to edit, reorder or export as JSON or CSV.

- **Catalog.** The reference workspace contains 56 manually adjudicated MusicBrainz recording identities. Versions and other fields can be unknown. Fictional and research data stay in separate contexts.
- **Walt.** The deterministic workflow runs in the browser. The shared engine resolves entities, checks interpretation and runs read-only tools. The browser requires explicit confirmation before saving the draft. The Execution Inspector shows sanitized diagnostics.
- **Stack.** Next.js App Router, React, strict TypeScript, Node.js, Playwright, axe and protected Vercel previews. No account, database, Spotify connection or provider credential is required to use the demo.

## Run and verify

Use Node.js 24 or newer, npm and Google Chrome for the browser suite.

```sh
npm ci
npm run dev
```

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:browser
node scripts/evaluation/walt.mjs --mock
```

The production build exports static files to `out/`. Playwright serves the export on loopback and runs the journey in desktop, tablet and mobile configurations. Requests, preferences and drafts are processed on the device. Drafts, comparisons and preferences persist locally. Checkout exports independent files. Crate does not stream or host music.

## Engineering evidence

- [Portfolio case study and architecture diagram](docs/case-study.md)
- [Static demo architecture and walkthrough](docs/public-demo.md)
- [Portfolio screenshots and handoff](docs/portfolio/README.md)
- [Release-readiness checklist and public-demo decision](docs/release-readiness.md)
- [Historical live Terra evaluation](docs/live-evaluation-report.md) and [Milestone 3D offline interpretation and clarification](docs/intent-validation.md)
- [Catalog evidence and limits](docs/walt-reference.md), [library migration](docs/unified-library.md) and [asset provenance](docs/pixel-art-direction.md)
- [Future roadmap](docs/future-roadmap.md)
