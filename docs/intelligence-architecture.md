# Music intelligence architecture

## Storage and trust boundaries

| Layer | Current implementation | Persistence boundary |
| --- | --- | --- |
| Raw licensed observations | Official MusicBrainz and AcousticBrainz lookup checkpoints. The ingestion runner records provider, endpoint outcomes, snapshot dates and SHA-256 fingerprints | Ignored local files, with separate provider rights and no Spotify or listening history |
| Normalized identity and metadata | Python builds SQLite tables for source snapshots, edition sightings, recording identity and field assertions. Recording MBIDs identify performances or mixes. Release MBIDs identify the edition evidence. Cross-edition conflicts are quarantined | Private local SQLite; transactional writes in a scratch database with a replacement on success |
| Application catalog and features | Small deterministic JSON projection contains only approved metadata fields and historical acoustic estimates. TypeScript ranking combines independent evidence and explicit inputs | Protected Next.js build serves this read-only fixture. The browser makes no provider requests at runtime |
| User preferences and collections | Staff Picks includes a real-catalog workbench. Each build uses explicit seed, artist, instrument, version, tempo and duration choices. Independent drafts store ordered IDs under a separate browser-local key and can overlap | Browser-local only for this increment. Existing fictional collections, Walt and exports use their established state |
| Future AI execution | Typed tool input/output guards, bounded budgets, authorization policy and sanitized trace shape. Ranking and collection validation remain application functions | Offline contract tests. A future signed-in server owns preferences, execution audit, approval and retention |

Keep provider availability in ingestion results and field presence in normalized records. An HTTP 503 has no bearing on whether a field exists. A lookup with a documented absent field uses null. A recording ID may appear on multiple release editions, including reissues. Keep those sightings independent of the recording identity, and use explicit provider evidence when a version filter requires live, studio or remaster. A release date describes the edition and cannot establish a session date.

## Local tools and migration

Python and SQLite keep the current build runnable with the standard library. The database stores snapshot content hashes, ingestion timestamps and source assertions with license and observation dates. The published catalog JSON is reproducible from the checkpoints and does not include database timestamps or raw payloads. Rebuild both local outputs after interruption. The application only uses the checked-in JSON projection, so hosted requests do not need secrets, storage services or provider access.

For the next larger offline batch, use Python with DuckDB to stream a pinned CC0 canonical CSV or Parquet projection, keep edition sighting tables, and join a permitted AcousticBrainz slice by exact recording MBID. Index normalized artist/title for candidate discovery while retaining version labels, alternate keys, IDs and ambiguity. Compare row counts, coverage and snapshot hashes against SQLite before switching the ingestion implementation. DuckDB is a candidate for batch analysis and is not a runtime dependency. [DuckDB Python API](https://duckdb.org/docs/stable/clients/python/overview)

A future PostgreSQL migration can use a transaction to import a pinned normalized snapshot into staging, validate keys and allowed fields, then publish a catalog version. Use unique recording identities, edition sightings with foreign keys, and field assertions keyed by entity/field/source/snapshot. Separate owner-scoped preferences, collection memberships ordered by position, and sanitized trace rows. A collection may reuse a recording from another collection. Enforce duplicate constraints within a revision. Add ownership enforcement and retention policies before hosting any user state. [PostgreSQL constraints](https://www.postgresql.org/docs/current/ddl-constraints.html)

## Spotify boundary

The reviewed policy restricts analysis of Spotify content and services and ingestion into AI. The independent catalog, preference features and future Walt execution stay outside Spotify. The only considered future adapter would do user-directed OAuth and playlist operations. The endpoint and scope documentation establishes technical capability, while the policy and licensed purpose require their own review. [Spotify Developer Policy](https://developer.spotify.com/policy) · [Personal tier](https://developer.spotify.com/personal/documentation/web-api/concepts/access-tiers)

A future review must resolve each intended operation before implementation:

- Confirm developer tier eligibility, registered redirects, account access and the allowed personal use case. For server-side confidential access, use the authorization code flow with server-held secrets. Use PKCE for clients without a safe place to hold a secret. Keep access and refresh tokens in the adapter's server-side boundary. [Authorization](https://developer.spotify.com/personal/documentation/web-api/concepts/authorization)
- Check playlist ownership/access, the exact allowed reading purpose, consent, cache/retention/deletion and redistribution limits. Request `playlist-read-private` or `playlist-read-collaborative` only where the intended read requires it. Reading user's data or receiving a Spotify export does not make its derived analysis permitted. [Scopes](https://developer.spotify.com/personal/documentation/web-api/concepts/scopes) · [December 2026 changes](https://developer.spotify.com/personal/documentation/web-api/references/changes/december-2026)
- Before any independent collection export to Spotify, obtain clarification that Crate can resolve independently selected recordings to Spotify URIs for this purpose, that the chosen transient treatment and retention are permitted, and that it can create a new playlist and add the approved URIs. The read/search and write purpose each need approval. Use the minimum `playlist-modify-private` scope for an explicit private export, and request `playlist-modify-public` only if the user separately approves a permitted public playlist. Keep mapping isolated from storage, ranking and model inputs. Confirm the account, destination, content and visibility before writes. Handle partial batches and retries without duplicate additions. [Create playlist](https://developer.spotify.com/personal/documentation/web-api/reference/create-playlist) · [Add items](https://developer.spotify.com/personal/documentation/web-api/reference/add-items-to-playlist)

The current export workflow creates local artifacts. The independent lab saves a separate local draft and has no adapter for Spotify or a paid AI provider.

## Next engineering gates

1. Obtain a version-resolved reference sample and audit precision independently before expanding the catalog. Review recent, live and remaster coverage separately. Start with a pinned canonical candidate index and reconcile it against edition evidence.
2. Evaluate the five example collections with a listener or curator. Record accepted and rejected items against a simple baseline and separate relevance from hard-constraint correctness.
3. Use [Walt's tool guards and evaluation plan](agent-evaluation.md) to build a deterministic execution harness and sanitized inspector before enabling any model provider. Keep the existing visual experience stable while advancing data depth and traceable recommendations.
