# Crate · After Hours

Crate is a music discovery and collection workspace set inside a fictional record lounge. I built it to explore how an AI-shaped request can become a useful, inspectable proposal while keeping catalog facts, business rules and approval under application control.

In the protected demo, browse the Crates, compare recordings in the Listening Booth or open a Staff Pick, then ask Walt to build a collection. Try “Build a live B.B. King collection under 12 minutes” and answer Walt’s scope question. Review the evidence, approve the draft and open it in Checkout to edit, reorder or export as JSON or CSV.

- **Catalog.** The reference workspace contains 56 manually adjudicated MusicBrainz recording identities. Versions and other fields can be unknown. Fictional and research data stay in separate contexts.
- **Walt.** The hosted workflow uses a deterministic mock. The host resolves entities, checks interpretation, runs read-only tools, and requires explicit confirmation before a browser-local save. The Execution Inspector shows sanitized diagnostics.
- **Stack.** Next.js App Router, React, strict TypeScript, Node.js, Playwright, axe and protected Vercel previews. No account, database or provider credential is required for local development.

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

The Playwright configuration starts the production build locally and provides an isolated signing key. A hosted environment needs a server-side signing key for clarification and approval. The app persists preferences, comparisons and collections in the browser. Selected preference signals accompany a Walt request only when you opt in. Checkout exports independent files. Crate does not stream or host music.

## Engineering evidence

- [Portfolio case study and architecture diagram](docs/case-study.md)
- [Release-readiness checklist and public-demo decision](docs/release-readiness.md)
- [Historical live Terra evaluation](docs/live-evaluation-report.md) and [Milestone 3D offline interpretation and clarification](docs/intent-validation.md)
- [Catalog evidence and limits](docs/walt-reference.md), [library migration](docs/unified-library.md) and [asset provenance](docs/pixel-art-direction.md)
- [Future roadmap](docs/future-roadmap.md)
