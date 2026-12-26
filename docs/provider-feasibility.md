# Provider feasibility

Official sources checked December 25, 2026 Eastern time. Spotify findings are documentation-based. Live probes used independent public catalogs only.

## Spotify Personal tier

The December 8 announcement renames Development Mode to Personal and Extended Quota Access to Business. New developers are subject to the updated terms at signup. For existing developers the transition date is January 7, 2027. Personal is for personal, non-commercial use and the owner needs Spotify Premium. Spotify's announcement describes up to five users; the current access and user-management guides specifically describe the owner plus up to five named users, with the owner outside the allowlist quota. Design for one owner. The February announcement specified a one-client-ID limit at that time. The current docs describe quotas across a developer's Personal apps and do not establish how many new client IDs this account can create. Verify in the dashboard when authorized. Business requires a registered business, KYB and approval. The previous 250,000 MAU condition was removed. [Announcement](https://developer.spotify.com/blog/2026-12-08-updates-to-spotify-for-developers), [December changelog](https://developer.spotify.com/personal/documentation/web-api/references/changes/december-2026), [access tiers](https://developer.spotify.com/personal/documentation/web-api/concepts/access-tiers), [user management](https://developer.spotify.com/personal/documentation/web-api/concepts/user-management), [February announcement](https://developer.spotify.com/personal/blog/2026-02-06-update-on-developer-access-and-platform-security).

| Capability | Current Personal documentation and implementation implications |
| --- | --- |
| OAuth | Use server-side Authorization Code for a confidential client, or the official PKCE flow where the client cannot protect a secret. Validate state and use an exactly registered redirect URI, with HTTPS except permitted literal loopback. Store refresh tokens securely server-side and grant scopes incrementally. Client Credentials cannot read or modify a user's data. [Authorization](https://developer.spotify.com/personal/documentation/web-api/concepts/authorization), [redirect URIs](https://developer.spotify.com/personal/documentation/web-api/concepts/redirect_uri), [scopes](https://developer.spotify.com/personal/documentation/web-api/concepts/scopes) |
| Playlists and items | `GET /me/playlists` pages at up to 50. Use `playlist-read-private` for private lists and `playlist-read-collaborative` for collaborative lists. `GET /playlists/{id}/items` pages at up to 100. December expressly corrected the February owner-only rule for accessible user-owned playlists, subject to visibility and authorization. Do not assume access to editorial or algorithmic lists. Follow pagination, handle local/unavailable items and non-track entries, and use current item shapes with defensive handling of legacy or null fields. [List playlists](https://developer.spotify.com/personal/documentation/web-api/reference/get-a-list-of-current-users-playlists), [get items](https://developer.spotify.com/personal/documentation/web-api/reference/get-playlists-items), [December changelog](https://developer.spotify.com/personal/documentation/web-api/references/changes/december-2026), [2024 endpoint restrictions](https://developer.spotify.com/blog/2024-11-27-changes-to-the-web-api) |
| 1,000 items | Estimate one list request for up to 50 lists plus the sum of rounded-up item-page counts for each accessible playlist. Five lists of 200 would require about 11 calls before retries or additional lookups. Observe the list's snapshot ID and refetch only when changed if the integration purpose permits temporary caching. A changed snapshot during paging warrants a fresh pass. Use ETags and cache controls where supplied. Request only needed fields. Personal quotas are account-wide, bucketed and unpublished. Bulk catalog lookups restored in December count per item for quota. Spread reads, keep bounded retries for burst 429s and stop the affected work on `QUOTA_EXCEEDED` until its retry window passes. [Quotas](https://developer.spotify.com/personal/documentation/web-api/concepts/rate-limits-personal), [API calls](https://developer.spotify.com/personal/documentation/web-api/concepts/api-calls), [playlists](https://developer.spotify.com/personal/documentation/web-api/concepts/playlists) |
| Taste and history | `GET /me/top/{type}` with `user-top-read` exposes ranked affinity, with short, medium and long ranges. `GET /me/player/recently-played` with `user-read-recently-played` exposes recent tracks with cursor parameters and up to 50 per call. Treat this as a recent view. No complete historical coverage or public Wrapped endpoint was found in the current Personal reference. Spotify offers separate user data downloads, which do not establish permission for analysis or reuse in Crate. [Top items](https://developer.spotify.com/personal/documentation/web-api/reference/get-users-top-artists-and-tracks), [recent tracks](https://developer.spotify.com/personal/documentation/web-api/reference/get-recently-played), [data packages](https://support.spotify.com/us/article/understanding-your-data/) |
| Search and identity | Search accepts track, artist, album and ISRC filters, with up to 10 results per type per page. December adds an optional single best match across requested types. It is a search result to verify. Catalog and edition differences, relinking and multiple versions can affect matching. The track external ID field was restored in March and is still marked deprecated in the current Search schema. [Search](https://developer.spotify.com/personal/documentation/web-api/reference/search), [March changelog](https://developer.spotify.com/personal/documentation/web-api/references/changes/march-2026) |
| Private export | `POST /me/playlists` with `public:false` and `playlist-modify-private` creates a private playlist. `POST /playlists/{id}/items` adds up to 100 URIs per request. Request write permission only at export. Preview the new list and preserve source lists. On an ambiguous timeout, reconcile the remote draft and resume deliberately to avoid duplicate additions or repeated creation. [Create](https://developer.spotify.com/personal/documentation/web-api/reference/create-playlist), [add items](https://developer.spotify.com/personal/documentation/web-api/reference/add-items-to-playlist) |
| Audio features, analysis and recommendations | Spotify removed access for new Web API use cases in 2024. The December Personal changelog does not restore these endpoints. The same applies to Related Artists. [Endpoint restrictions](https://developer.spotify.com/blog/2024-11-27-changes-to-the-web-api), [December changelog](https://developer.spotify.com/personal/documentation/web-api/references/changes/december-2026) |

### Policy and decisions

The updated policy prohibits analysis of Spotify content or service, including derived functionality, metrics and user profiles. It also prohibits training on or otherwise ingesting Spotify content into ML or AI models. The terms restrict transfer, redistribution and storage. Temporary caching of metadata or cover art is allowed only where strictly needed for the integration. Respect cache controls, applicable display and link-back obligations, privacy disclosures, disconnect and deletion. The user-directed transfer exception is limited to specified personal data or a user's own playlist metadata. Exporting, matching with another catalog, or stripping IDs does not establish permission to analyze Spotify-derived inputs. [Developer policy](https://developer.spotify.com/personal/documentation/policy), [developer terms](https://developer.spotify.com/personal/documentation/terms).

**Crate will keep automated organization, profiling and recommendations independent of Spotify data.** Treat automated sorting of Spotify-sourced playlists by derived music characteristics or preferences as blocked under the published restrictions absent explicit written clearance. Playlist endpoints establish technical capability. Whether independently assembled lists can use a narrow, user-triggered Spotify search and private write flow, and what mapping data may be retained, needs confirmation before implementation. Keep all Spotify content and listening data away from Walt and AI-assisted development. A public demo can coexist as a separate deployment using independently cleared metadata, original artwork and synthetic preferences, with no Spotify integration. Revisit display and artwork rights, and the treatment of a promotional portfolio if it ever exposes Spotify functionality.

## Independent providers

| Provider | Appropriate use | Terms, scaling and costs |
| --- | --- | --- |
| MusicBrainz | MBIDs for works, recordings, releases and artists, ISRCs, release dates and relationship edges. Credit depth depends on entity and edition. Crowd tags and genres are a distinct provenance class | Core data is CC0. Supplementary data including tags and ratings is CC BY-NC-SA 3.0. Service use is free for noncommercial use, with commercial access separately licensed. The API requires a descriptive User-Agent and no more than one request per second absent an agreement. For 1,000 independent recordings, three calls each at 1.15-second spacing would take roughly 58 minutes before retries. Deduplicate and cache permitted assertions. [API](https://musicbrainz.org/doc/MusicBrainz_API), [rate limits](https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting), [licenses](https://musicbrainz.org/doc/About/Data_License) |
| AcousticBrainz | Historical MBID-keyed signal descriptors and predicted moods/genres. BPM, key and other signal features are model estimates that may vary across submissions. Inspect version and submission index before comparing values. No reliable full-catalog meter or instrumentation data should be assumed | Public historical data is CC0 and public read access costs $0. New submissions ended in 2022. Public dumps offer a reproducible alternative to live API consumption. The probe self-limits to less than one call per second; no higher throughput is assumed. [API](https://acousticbrainz.org/data), [license](https://musicbrainz.org/doc/AcousticBrainz), [submissions and dumps](https://community.metabrainz.org/t/acousticbrainz-submissions-data-dumps-and-next-steps/589843) |
| ListenBrainz | Aggregate counts by recording MBID, artist-seeded discovery and community listening patterns. Treat these as platform-specific signals with popularity and coverage bias | Public listens and text dumps are CC0. Verify the applicable API and derived dataset terms before redistribution or AI use. Use aggregate endpoints only. Unauthenticated public probes cost $0. Honor live quota headers and back off on 429. [API](https://listenbrainz.readthedocs.io/en/latest/users/api/index.html), [data](https://listenbrainz.org/data/), [popularity](https://listenbrainz.readthedocs.io/en/latest/users/api/popularity.html), [radio](https://listenbrainz.readthedocs.io/en/latest/users/api/core.html) |
| AcoustID | Optional identity evidence using fingerprints computed from authorized local audio. Requires a registered application key. This is an identity tool, with no BPM or credit claims. Documentation reviewed; fingerprinting was outside this sample | Free service for noncommercial use, with separate commercial arrangements. Limit to 3 requests/second/user per current docs and check the license and distribution terms for any database use. [Web service](https://acoustid.org/webservice), [FAQ](https://acoustid.org/faq) |

Wikidata offers CC0 structured data and public query access for targeted identity and collaborator checks. Use it for targeted leads. Discogs is an edition-credit candidate, but its API distinguishes CC0 and restricted data and requires field-level review before ingestion, storage or redistribution. Neither was used to score the pilot's field coverage. [Wikidata access](https://www.wikidata.org/wiki/Help:Data_access), [license](https://www.wikidata.org/wiki/Wikidata:SPARQL_query_service/Copyright/en), [Discogs terms](https://support.discogs.com/hc/en-us/articles/360009334593-API-Terms-of-Use).

Before public distribution, review each field and its originating license, especially MusicBrainz community tags and derived or aggregate data, and confirm whether the portfolio context fits the provider's non-commercial terms. Default to cleared CC0 factual fields or original labels and artwork. For model prompts, approve a narrow export surface of rights-cleared facts. Check rights separately for images, any clips, and any licensed metadata service or dataset added later.

## Controlled API probe

The sample in [sample.json](../scripts/sample.json) contains 26 independently selected recording targets, with 16 older studio recordings, four recent studio recordings from 2022–2025, and six live versions. This is a deliberately varied convenience sample. No playlist contents, user history, Spotify credentials, audio or cover art were used.

MusicBrainz searches combined recording title, artist and target release. The script examined up to 25 candidates and required normalized agreement on those three fields. Candidate counts are within the inspected results. Only a unique candidate was accepted for follow-up. This conservative gate tests a proposed match rule and does not establish recording identity beyond the sampled catalog evidence. Exact title and release can still match multiple takes, remastered listings or duplicate entities. Search terms, credited aliases, spelling and incomplete release lists can also hide a valid match. For example, the first test of “So in to You” returned no indexed candidate for the chosen release expression. Review release track lists, duration, display credits, version annotations and corroborating identifiers before linking ambiguous records.

The next calls looked up recording details and the first linked performance work, then fetched the default AcousticBrainz low-level and high-level submission for each accepted MBID. The ListenBrainz batch requested counts by MBID and radio candidates for one documented artist seed. See [probe.mjs](../scripts/probe.mjs) and [summarize.mjs](../scripts/summarize.mjs). Provider payloads and local probe output are excluded from the repository.

### Observed coverage

Run window 19:34–19:43 Eastern on December 25, 2026. Combined the first pass and a bounded retry, retaining successful results when retrying returned an error. Eighteen of 26 MusicBrainz searches succeeded. Nine had one exact candidate, eight had multiple and one had zero. Eight searches remained at HTTP 503 after retries and could not be assessed. Across search, recording and work calls there were 36 successful MusicBrainz responses and 57 HTTP 503 responses, including retries. A direct diagnostic response identified MusicBrainz's global throttle. The denominators are conditional on successful resolution or lookup and should not be extrapolated to the user's library.

| Field | Measured presence |
| --- | --- |
| Unique recording MBID from the exact-match gate | 9/26 targets |
| ISRC, duration, first-release date and a linked work | 8/8 successful recording lookups, each |
| Date on the matched target edition in the search response | 6/8 successful recording lookups |
| Dated recording-side performance or recording credit | 2/8 successful recording lookups. This is a date on a credit edge, with potential partial precision |
| Recording artist relations and producer credit | 6/8 successful recording lookups, each |
| Named instrument attributes on performer edges | 4/8 successful recording lookups. This does not establish a complete session roster |
| Writer, lyricist or composer relation | 6/6 successful work lookups, out of eight work IDs tested |
| Returned MusicBrainz recording genres and tags | 6/8 successful recording lookups, each. Preserve their community and licensing provenance |
| AcousticBrainz low- and high-level JSON | 8/9 accepted MBIDs, with 404 on both requests for “American Romance” |
| Estimated BPM, key and scale, average loudness and danceability | 8/8 successful low-level lookups, each |
| Meter | 0/8 had a numeric `rhythm.time_signature` in the checked submission. No verified meter coverage |
| Predicted mood, genre and timbre | 8/8 successful high-level lookups contained each classifier family. These are model outputs |
| ListenBrainz total listens and unique listener counts | Both present for 9/9 accepted MBIDs |
| ListenBrainz artist-seeded discovery | One successful seed for Little Feat returned nine suggestion rows across three artist buckets, including the seed. This confirms endpoint output; relevance was not evaluated |

The acoustic match rate was 6/6 among accepted older studio targets, 2/2 among accepted live targets and 0/1 among accepted recent studio targets. Raw sample sizes were 16, 6 and 4, respectively. Treat these as availability observations. The 2022 end of AcousticBrainz submissions makes it unsuitable as the sole acoustic source for a growing catalog. Use explicit user labels, independent catalog credits and an uncertainty-aware similarity score. Leave missing meter, session credits and acoustic values empty. Get release-specific credits through targeted lookups and independently licensed evidence when a feature needs them.

The initial Node client could not resolve the ListenBrainz hostname in this environment. The curl transport verified the documented popularity POST and radio GET. The initial radio locator with the correct artist path but without a popularity range returned HTTP 400; adding the required range succeeded. Successful responses exposed a rate-limit header of 30 during the curl checks. Follow reset headers rather than treating the observed value as a guaranteed quota.

### Recording-level outcomes

Candidate count is shown on a successful search and HTTP status on failed requests. An em dash indicates no follow-up request. Popularity marks the presence of both aggregate fields. The sample manifest records artist and edition for each title.

| Recording | Exact candidates or search error | Recording/work HTTP | Acoustic low/high HTTP | Popularity |
| --- | --- | --- | --- | --- |
| Dixie Chicken | 1 | 200/200 | 200/200 | yes |
| Spanish Moon | 4 | —/— | —/— | — |
| So in to You | 0 | —/— | —/— | — |
| Uncle John's Band | 4 | —/— | —/— | — |
| Scarlet Begonias | 1 | 200/200 | 200/200 | yes |
| Run-Around | 1 | 200/200 | 200/200 | yes |
| Alive | 4 | —/— | —/— | — |
| Dark Matter | 2 | —/— | —/— | — |
| Peg | 1 | 503/— | 200/200 | yes |
| Deacon Blues | 503 | —/— | —/— | — |
| Crash Into Me | 1 | 200/200 | 200/200 | yes |
| Two Step | 503 | —/— | —/— | — |
| The Weight | 3 | —/— | —/— | — |
| Up on Cripple Creek | 503 | —/— | —/— | — |
| Sultans of Swing | 2 | —/— | —/— | — |
| Telegraph Road | 503 | —/— | —/— | — |
| Simple Man | 503 | —/— | —/— | — |
| Trouble | 2 | —/— | —/— | — |
| Ain't Life Grand | 1 | 200/503 | 200/200 | yes |
| Shake and Pine | 503 | —/— | —/— | — |
| Turn the Page | 1 | 200/200 | 200/200 | yes |
| Into the Mystic | 503 | —/— | —/— | — |
| Call Me the Breeze | 503 | —/— | —/— | — |
| Scooter Blues | 2 | —/— | —/— | — |
| American Romance | 1 | 200/503 | 404/404 | yes |
| Life of Sin | 1 | 200/200 | 200/200 | yes |
