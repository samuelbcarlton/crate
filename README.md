# Crate

Crate is a personal music discovery and playlist organization project set in a fictional independent record shop circa 1984. Milestone 0A establishes feasibility and the project boundaries. Application development begins after review.

- [Product specification](docs/product-spec.md)
- [Provider feasibility and probe results](docs/provider-feasibility.md)
- [Data, recommendations and Walt](docs/architecture.md)
- [Visual design direction](docs/design-direction.md)
- [Milestones and acceptance criteria](docs/roadmap.md)
- [Backlog](docs/backlog.md)

`scripts/sample.json` is an independently selected public-catalog sample. `scripts/probe.mjs` uses Node.js built-ins and curl 7.84+ for ListenBrainz. It requires no npm installation or provider credentials. Supply a descriptive contact-bearing user agent, then run the commands from this repository.

```sh
CRATE_PROBE_USER_AGENT='CrateFeasibility/0.1 (your contact URL or email)' node scripts/probe.mjs
node scripts/summarize.mjs
```

The probe performs sequential, throttled requests per provider, writes field-presence and status results to ignored `.probe/results.json`, and may take several minutes. Use the curated sample as supplied. Results can change as catalogs and aggregate listening counts change. Use `--retry` to reuse completed MusicBrainz results and retry incomplete lookups, or `--listenbrainz-only` with existing results to refresh aggregate coverage and discovery.

Project directory is `~/Developer/crate`. Private assets belong in the separate `~/Developer/portfolio-assets/crate` directory. Use Node.js, npm, TypeScript and Next.js for the first prototype, the private GitHub repository for review, and Vercel for an access-controlled preview once a functional prototype exists.

## Run the record shop

Use Node 24 or newer. The application uses an explicitly fictional catalog, and preferences and drafts are saved in this browser. Simulated Walt reads from that same catalog. Checkout downloads independent JSON and CSV drafts.

```sh
npm ci
npm run dev
```

For verification, use installed Google Chrome for the browser suite. The browser tests start the production build on a local port and exercise both a desktop viewport and a mobile viewport with touch emulation.

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:browser
```

See [Milestone 1 implementation notes](docs/milestone-1.md) for the integration. [After Hours art and asset provenance](docs/pixel-art-direction.md) and [Spotify playback feasibility](docs/spotify-playback.md) cover the revised lounge and the future listening options.

## Music intelligence

Open Staff Picks in the protected preview to inspect the independent catalog and build a local draft. Use the [catalog evaluation](docs/catalog-data.md) for reproduction and measured coverage, the [architecture](docs/intelligence-architecture.md) for storage and licensing boundaries, and the [Walt evaluation plan](docs/agent-evaluation.md) for future agent work. Run `node scripts/catalog/examples.mjs` to print the five example collections with evidence and ordered recording IDs.

### Agentic Walt foundation

At the Counter, submit a collection request, review Walt's evidence, and approve a browser-local save. The Execution Inspector shows validated intent, tool attempts and outcomes. This preview runs the deterministic mock adapter. See the [architecture and secure live-trial setup](docs/walt-architecture.md), [reference catalog](docs/walt-reference.md) and [evaluation results](docs/walt-evaluation.md).

For Milestone 3B, run the [independent benchmark](docs/live-evaluation.md) offline. The [live-trial runbook](docs/live-trial-setup.md) describes credit eligibility, model access, and the separate approval gate for the local harness.

Milestone 3C connects the reference stations through one browser-local library. See [unified identities, draft migration, and preference controls](docs/unified-library.md).
