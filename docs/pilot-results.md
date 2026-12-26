# Independent music data pilot

**Decision: go for an independent manual organizer and selective enrichment. No-go for automatic organization of a 1,000-recording library.** The attempted pipeline identified provisional recording IDs for 15 of 100 targets. All 85 furthest from a match encountered provider service errors, which leaves their catalog coverage unknown. This run supports a narrow evidence-backed workflow and an offline computation budget. It does not establish identity accuracy or personalized relevance.

## Sample and method

The [frozen manifest](../scripts/pilot/manifest.json) defines 100 targets in 20 artist/release groups of five. It includes classic rock, Southern rock, Americana, recent releases, blues, live blues and live jam recordings. The names, artists and edition hints were selected from independent catalog knowledge, without using the owner's collection, Spotify data, audio files, artwork or preferences. The release-group clustering makes this a convenience sample, especially once the throttle concentrated availability on three artists. Data was requested December 25, 2026 Eastern time. Observed data falls under the field-specific terms in [data rights and decision gates](pilot-decision.md).

The pilot searched MusicBrainz by normalized artist and official release title, then tried the earliest dated edition and one alternate from up to 100 returned releases. It matched normalized track or recording title and artist credit on a returned edition and retained recording MBIDs separately from release and work identities. One observed edition gives a candidate that still needs version review. Two agreeing editions can corroborate identity within the sample. A conflict requires manual review. The run also checked four title-and-artist searches without the release anchor to observe ambiguity directly.

For provisional matches, AcousticBrainz supplied its default indexed low-level submission by recording MBID. BPM and key are historical model estimates. MusicBrainz supplied relationships and separately marked community genre assertions. Field absence, failed requests and unmatched rows were counted separately. Genre tags are included in aggregate coverage, with no tag-based grouping or redistribution in this test. No audio or provider payload is committed.

## Identity and availability

| Outcome | Targets |
| --- | ---: |
| One matching recording ID on one successfully inspected edition | 15 |
| Cross-edition corroboration | 0 |
| Release indexed, edition fetch unavailable | 20 |
| Release search unavailable | 65 |
| Genuine no-match or conflicting IDs observed among returned edition track lists | 0 |

| Sample stratum | Targets | Single-edition candidates |
| --- | ---: | ---: |
| Classic rock | 20 | 5 |
| Southern rock | 20 | 0 |
| Americana | 15 | 5 |
| Recent | 20 | 0 |
| Blues | 10 | 5 |
| Live blues | 5 | 0 |
| Live jam | 10 | 0 |

Seven of 20 release searches succeeded after a bounded retry of the failures. Three of 14 edition requests and zero of three separate artist-network requests succeeded. Across release search, edition metadata, artist lookup and four ambiguity checks, MusicBrainz returned HTTP 200 on 11 of 57 requests and HTTP 503 on 46. All 46 503s indicated a global rate-limit zone. The runner used at least 1.25 seconds between starts per provider and widened spacing after 503/429 according to response headers and a minimum four-second cooldown. MusicBrainz occupied 13 seconds of summed request time, excluding pacing and backoff. The throttle and uneven completion dominate end-to-end planning. A higher request rate would hurt shared service capacity.

- **Title collision.** “Money for Nothing” by Dire Straits returned 121 indexed search results. All 25 inspected normalized-title/artist hits were separate recording IDs, including annotated live performances and a 5.1 mix. The edition lookup supplied one specific album recording ID. The three other title-only ambiguity checks returned HTTP 503, so an overall collision rate could not be estimated.
- **Edition unavailable.** The Band's *Music From Big Pink* returned 25 matching editions, but both attempted edition lookups returned HTTP 503. Artist and album text alone could not confirm “The Weight” or the other four sampled tracks.
- **Search unavailable.** Steely Dan's *Aja*, Little Feat's *Dixie Chicken*, and both sampled live-jam releases were among the unavailable search groups. Their individual recordings remain unassessed.

## Field coverage and grouping

Counts below use the 15 single-edition candidates. Across the original sample, the same numerators have a denominator of 100, with 85 unresolved. The 15 candidates came from one edition each of Dire Straits' *Brothers in Arms*, Jason Isbell's *Southeastern*, and Buddy Guy's *Damn Right, I've Got the Blues*.

| Field | Present in candidate subset | Provenance or limitation |
| --- | ---: | --- |
| Edition date and linked work | 15/15 each | MusicBrainz edition date and recording/work relationship. Edition date does not establish session date |
| Instruments and performer, production or writing credit | 15/15 each | Credited role or instrument on returned recording/work relationships. Credits can be incomplete |
| Recording-side artist relationship | 15/15 | Credited recording links support narrow collaborator trails |
| Separate artist network | 0 verified | Three artist-network requests returned HTTP 503 |
| Recording genre assertions | 10/15 | MusicBrainz community genres. Edition and artist genres had no observed coverage |
| BPM and musical key | 15/15 each | Historical AcousticBrainz model estimates. All 15 low-level lookups succeeded |
| Live designation | 0/15 | No live recording survived identity lookup. The results cannot validate the live pipeline |

A deterministic grouping smoke test suggested 15 candidates with guitar credits, five with a pre-1990 edition date, and three with estimated tempos under 100 BPM. Groups overlapped. The guitar rule matched all three artists and therefore had limited value for splitting this subset. Tempo and era produced smaller groups. The rules abstained on the 85 unresolved rows and produced no live group. The 15 provisional matches each offered at least two grouping evidence axes. For a useful independent organizer, users should be able to add and correct purpose-driven labels, such as drive, mood and listening context, without any provider lookup.

The 1,000-row offline benchmark repeats the pilot fixture and does no I/O. Over 40 iterations, p95 parsing was about 5.2 ms and warm grouping about 0.47 ms in a local run. This establishes headroom for the small rule functions. It does not measure database, rendering, provider throughput or subjective recommendation quality.

## Decision

The proposed bulk gates require 85 edition-resolved identities, 70 rows with two useful evidence axes, and an audit and blind relevance review. This run found 15 provisional identities and 15 rows with two axes, without cross-edition corroboration. It could not audit 40 identities or measure subjective precision and preference improvement. Basic local grouping passed the computation budget. Live lookup availability and edition verification are the pertinent constraints.

Proceed with user-authored labels, manually confirmed identities, optional independently licensed catalog fields and ordered export. Start with 100 verified edition anchors or a permitted local CC0 reference slice. Compare the resulting suggestions with a simple era/version baseline before further automation. Reserve time for human correction and document its rate and duration. Keep the Spotify library and derived data outside this workflow until the applicable rights are resolved. A paid provider or audio-analysis service needs a separately approved contract and rights-cleared inputs.

## Reproduce

Use Node 24 or newer. Raw lookup results are kept under the ignored `.probe/pilot/` path. Set a descriptive User-Agent with maintainer contact. Let the first run complete before retrying, then work from its checkpoints.

```sh
export CRATE_PROBE_USER_AGENT='CrateFeasibility/0.2 (maintainer contact)'
node scripts/pilot/run.mjs --search
node scripts/pilot/run.mjs --search --retry
node scripts/pilot/run.mjs --detail --enrich --ambiguity
node scripts/pilot/report.mjs
```

[MusicBrainz API](https://musicbrainz.org/doc/MusicBrainz_API) · [Rate limiting](https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting) · [AcousticBrainz API](https://acousticbrainz.org/data) · [Licensing and acceptance gates](pilot-decision.md)
