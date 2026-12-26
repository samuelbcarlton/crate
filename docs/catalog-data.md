# Independent catalog evaluation

Crate evaluated the 100 hand-selected real recordings from the [data pilot](pilot-decision.md) and 15 track-and-edition targets on separately nominated remasters. The pilot includes classic and Southern rock, Americana, blues, 20 recent recordings and 15 live recordings. The follow-up reused release-search checkpoints and compared track title and artist credits on distinct MusicBrainz editions. A recording ID agreed across editions earns corroborated status. One edition provides a candidate. Conflicting IDs are quarantined. The sample is purposive, and cross-edition agreement is an identity-confidence measure. Measuring identification accuracy would require independently adjudicated expected recording IDs.

| Outcome | Targets | Share |
| --- | ---: | ---: |
| Corroborated across editions | 2 | 1.7% |
| One-edition candidate | 25 | 21.7% |
| Ambiguous | 3 | 2.6% |
| Search unavailable | 65 | 56.5% |
| Edition unavailable | 20 | 17.4% |
| Successful lookup with no matching track | 0 | 0% observed |

The 80% confidence target was missed. “So Far Away,” “Money for Nothing” and “Your Latest Trick” returned conflicting recording IDs. Five B.B. King live tracks resolved to one edition each. The remaining ten live targets, all twenty recent targets and all fifteen nominated remaster targets lacked a successful identity lookup. The remaster evaluation remains open. Release-edition dates describe editions, and only explicit evidence supplies a recording version.

The follow-up took 60.794 seconds including pacing. MusicBrainz returned four HTTP 200 and six HTTP 503 responses. The earlier pilot also encountered throttling and timeouts. The AcousticBrainz follow-up returned fourteen HTTP 200 and one HTTP 404. Across the 27 accepted catalog entries, AcousticBrainz provided 26 sets of tempo and key estimates, with one 404. Coverage applies only to this selected, identifiable subset. [MusicBrainz rate limiting](https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting)

| Field | Present out of 27 |
| --- | ---: |
| Title, credit, artist ID, release, edition ID, edition year, duration | 27 each |
| Tempo estimate and key estimate | 26 each |
| Instrument credits | 23 |
| Verified version | 5 live |
| Artist and direct recording relationships | 0 each |

| Edition decade or version | Records | Tempo and key present |
| --- | ---: | ---: |
| 1960s | 5 | 5 |
| 1980s | 7 | 6 |
| 1990s | 10 | 10 |
| 2010s | 5 | 5 |
| Live | 5 | 5 |
| Version unknown | 22 | 21 |

Historical estimates can be wrong or reflect a different submission for a recording ID. Unknown values stay null. The artist relationship lookup failed in the pilot. Relationship ranking is covered by controlled tests, while catalog-based ranking uses available artist IDs, instrument credits and acoustic estimates. Duration from legacy checkpoints is attributed to the edition response because those checkpoints do not distinguish the recording and track duration fields.

## Data sources and decisions

- The checked-in projection uses MusicBrainz CC0 core metadata and AcousticBrainz CC0 historical measurements. Instrument credits retain names and omit role qualifiers. MusicBrainz supplementary data carries a separate noncommercial share-alike license and is outside this ingestion. The projection stores field-level source IDs, observation dates, licenses and estimate flags. SQLite records input SHA-256 hashes and ingestion timestamps. [MusicBrainz dump licenses](https://metabrainz.org/datasets/postgres-dumps) · [AcousticBrainz](https://musicbrainz.org/doc/AcousticBrainz)
- Canonical MusicBrainz metadata is CC0 and useful for candidate lookup. Its representative recording needs separate edition corroboration for live and remaster requests. [Derived datasets](https://metabrainz.org/datasets/derived-dumps) · [Canonical data semantics](https://musicbrainz.org/doc/Canonical_MusicBrainz_data)
- ListenBrainz offers public CC0 listen dumps. Crate leaves individual histories out. Evaluate aggregate artist relationships only after confirming the specific dataset's source, licensing and useful coverage. [ListenBrainz datasets](https://listenbrainz.org/data/)
- Soundcharts describes audio features in terms of streaming-platform analysis. Before using it, obtain the feature source and confirm contractual rights for caching, similarity computation and redistribution in a portfolio demo. The evaluation used public documentation and made no API calls or purchases. [Soundcharts feature documentation](https://help.soundcharts.com/en/articles/13010288-what-are-music-audio-features)
- Spotify remains isolated from ingestion, ranking and future agent context. See the [architecture and Spotify decision gates](intelligence-architecture.md).

## Reproduce

Run from the repository root with Node 24 or later and Python 3. Use saved pilot and follow-up checkpoint directories for an exact rebuild. Running the optional follow-up against live services can change results. Use a contact-bearing MusicBrainz user agent and retain the runner's pacing and backoff. Keep raw checkpoints and databases in an ignored directory.

```sh
CRATE_PROBE_USER_AGENT='CrateFeasibility/0.2 (your contact URL)' \
  node scripts/catalog/probe.mjs "$pilot_dir" .probe/catalog/followup
python3 scripts/catalog/build.py "$pilot_dir" .probe/catalog/followup \
  --observed 2026-12-25 --output src/intelligence/catalog.json \
  --database .probe/catalog/catalog.sqlite3
node scripts/catalog/evaluate.mjs "$pilot_dir" .probe/catalog/followup
node scripts/catalog/examples.mjs
```

Four saved JSON inputs occupied 99,940 bytes. A rebuild produced 150 edition sightings and 269 assertions in 14.15 ms, generating a 118,784-byte SQLite database and a 70,800-byte JSON projection. Retain the pilot's original source checkpoints when exact reproduction is needed.

### Canonical benchmark

An HTTP 206 range response returned the first 2,097,152 bytes of the December 17, 2026 canonical archive, whose full compressed size is 2,379,578,851 bytes. The resulting 9,175,040-byte inflated prefix yielded 1,000 distinct real recording MBIDs. Parsing took 7.33 ms, inserting and indexing took 4.96 ms, and positive lookup p95 was 0.019 ms. SQLite used 270,336 bytes. The arbitrary prefix contained none of the original 100 targets. This local benchmark measures candidate-index processing and positive lookup. Full-catalog recall, edition verification, acoustic joins and cold-cache performance remain unmeasured.

```sh
mkdir -p .probe/catalog
archive=musicbrainz-canonical-dump-20261217-080003
curl --fail --silent --show-error --max-time 28 --max-filesize 2097152 \
  --range 0-2097151 -o .probe/catalog/canonical-prefix.tar.zst \
  "https://data.metabrainz.org/pub/musicbrainz/canonical_data/$archive/$archive.tar.zst"
node scripts/catalog/inflate-canonical.mjs .probe/catalog/canonical-prefix.tar.zst \
  .probe/catalog/canonical-benchmark-prefix.tar
python3 scripts/catalog/benchmark-canonical.py .probe/catalog/canonical-benchmark-prefix.tar \
  .probe/catalog/canonical-benchmark-new.sqlite3
```

## Collections for manual review

Run the examples script for complete track lists, IDs, scores and evidence. The same presets are available in Staff Picks. All durations below are rounded to the nearest second.

| Request | Recordings | Duration | First result |
| --- | ---: | ---: | --- |
| Fit a short set within 18 minutes | 3 | 15:09 | Brothers in Arms |
| Under 100 estimated BPM | 5 | 23:52 | Brothers in Arms |
| 100–140 estimated BPM | 8 | 33:36 | Elephant |
| Prefer Dire Straits | 8 | 36:02 | Brothers in Arms |
| Similar to Brothers in Arms | 8 | 34:04 | Walk of Life |

Check the examples for useful ordering and whether the explanations justify each suggestion. The ranking tests verify constraints, duplicate prevention, evidence and stable order. Listening quality remains a manual judgment.
