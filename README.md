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
