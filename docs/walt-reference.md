# Walt's reference catalog

Walt's request workflow uses 56 manually adjudicated MusicBrainz recording identities across seven artists. The 27-row Milestone 2 projection and its original confidence labels remain historical research. Reference-mode Staff Picks uses the same adjudicated library as the other reference stations. The earlier 115-target experiment yielded two cross-edition agreements and missed the 80% target. This focused review adds evidence for selected editions and leaves broader recall and accuracy unmeasured. [Milestone 2 data report](catalog-data.md)

## Milestone 3B additions

Review the primary and alternate track listings side by side. Accept a title when normalized title, credited artist and recording MBID agree across both editions. Compare track position where both tracklists are available. For *Southeastern*, the archived pilot gives title and recording MBID for five tracks on the alternate edition, so only those five enter the reference catalog. For the expanded Buddy Guy reissue, compare the original ten slots and omit the two bonus tracks. The release pages confirm identity within MusicBrainz. They do not establish independent fingerprint or mastering agreement.

| Artist and release | Accepted | Studio | Version unknown | Evidence |
| --- | ---: | ---: | ---: | --- |
| Lynyrd Skynyrd, *Second Helping* | 8 | 7 | 1 | [1987 CD](https://musicbrainz.org/release/d8782628-0d8b-4df0-96b4-3a3cb277977e) · [2009 release](https://musicbrainz.org/release/c3f3b67a-ef8f-4ee1-aa7a-4cf1a723cffe) |
| The Band, *Music From Big Pink* | 11 | 2 | 9 | [1989 CD](https://musicbrainz.org/release/bda0dff7-e959-3057-a7ab-b0846c25ab2b) · [2018 CD](https://musicbrainz.org/release/88739fcb-b0d3-4666-b450-d2044602863f) |
| Jason Isbell, *Southeastern* | 5 | 5 | 0 | [2013 CD](https://musicbrainz.org/release/8a3be0f3-c237-4e0d-bdba-f82b3329a974) · [2013 vinyl, saved pilot](https://musicbrainz.org/release/68687279-e748-4ee8-8f3d-e940462d8929) |
| Buddy Guy, *Damn Right, I’ve Got the Blues* | 9 | 2 | 7 | [1991 CD](https://musicbrainz.org/release/faaecb22-8efe-4341-8183-988ed1bd4548) · [2005 CD](https://musicbrainz.org/release/0fdfb426-c2f4-41b0-adc9-04c52f897d4a) |
| Pearl Jam, *Dark Matter* | 11 | 0 | 11 | [2024 digibook CD](https://musicbrainz.org/release/6e79a063-d987-412c-b554-5f32056b5c8a) · [alternate CD listing](https://musicbrainz.org/release/d5a7920e-963d-4643-a721-e8b2e0a5aaa2) |

Each new row records the primary edition track position, title, recording MBID, displayed duration, and named studio when the selected track has an explicit recording-place credit. The application uses edition dates and whole-second durations from these listings. Historical tempo, key and instrument evidence comes from the frozen projection only when the recording MBID agrees. Although Pearl Jam describes *Dark Matter* as a studio album, the inspected MusicBrainz entries lack track-linked studio evidence. Its eleven tracks therefore retain unknown versions. [Adjudication manifest](../src/walt/reference-editions.json) · [Pearl Jam album announcement](https://pearljam.com/news/new-album-dark-matter-out-april-19-2024/)

The original Buddy Guy slot for “Mustang Sally” pointed to different recording IDs in the [1991 CD](https://musicbrainz.org/recording/97f92f44-f699-4622-9ee6-450beecb6be1) and the [2005 CD](https://musicbrainz.org/recording/726a6c8c-5908-429b-ac5b-85cf5649cdc9). Both IDs remain outside Walt's catalog. The three Dire Straits ambiguity cases from Milestone 2 also remain outside the catalog.

One paced exact MusicBrainz API release lookup on December 26, 2026 returned HTTP 503 with a one-second `Retry-After`. The batch stopped there. One subsequent public release-page request returned a browser-verification page. Adjudication used indexed copies of the public release pages and the saved pilot without automating that verification or resuming the API batch. The 50–100 reference-size target is met at its lower end. Verified live material still comes from a single concert and there are no verified remaster entries. [MusicBrainz service limits](https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting)

| Combined field coverage | Count |
| --- | ---: |
| Two MusicBrainz editions, recording ID, artist, title and duration | 56/56 |
| Track-linked studio evidence | 16/56 |
| Performance-linked live evidence | 10/56 |
| Unknown version | 30/56 |
| Historical estimated tempo and key | 25/56 each |
| Instrument credits | 22/56 |

## Milestone 3A starting set

For Dire Straits, compare the saved pilot and follow-up checkpoints for two original *Brothers in Arms* editions. Each of the two selected titles resolves to the same recording MBID on both editions. Both recording versions remain unknown. Omit the three conflicting titles and retain the pilot's quarantine. [Original edition](https://musicbrainz.org/release/0ab9aaef-5fa3-48f6-b109-a596d1114ac9) · [Alternate edition](https://musicbrainz.org/release/42147fee-c976-45ab-bff6-70f603221eb2)

For B.B. King, use the two saved release identifiers and fetch each release by ID once. On December 26, 2026, both requests returned HTTP 200. Compare all ten track positions, normalized titles, artist credits and exact recording MBIDs. Both release groups identify the album as live, and the recording disambiguations identify the November 21, 1964 Regal Theater performance. This upgrades five single-edition candidates and adds five more recordings from the same concert. The two MusicBrainz editions share a catalog and do not independently establish the fidelity of a particular mastering. [Primary edition](https://musicbrainz.org/release/4c884d96-8e0e-34cf-8f75-b6db47687d5f) · [Alternate edition](https://musicbrainz.org/release/0364504e-544d-43c1-ae8b-8d905a48c0d6)

| Track | Recording MBID | Version evidence |
| --- | --- | --- |
| Walk of Life | 14aa051a-051f-4faf-8a08-ed46dc32c65b | Unknown |
| Brothers in Arms | 00e80381-2362-485c-aa47-942ff63f0ac0 | Unknown |
| Every Day I Have the Blues | e87236ae-1a47-4646-b605-e5d6a7fe468e | Live, Regal track 1 |
| Sweet Little Angel | 3c82a9db-9c99-4787-bca6-6551ec01b6b1 | Live, Regal track 2 |
| It's My Own Fault | 18cfa4b0-61a1-4a11-a121-3df3cadeee52 | Live, Regal track 3 |
| How Blue Can You Get? | 865d01f9-4810-4543-83a4-eda236c1481a | Live, Regal track 4 |
| Please Love Me | 15fb7b37-bde3-46cb-9bb9-6b96b68fce9e | Live, Regal track 5 |
| You Upset Me Baby | 928be528-cf7c-45af-8487-bb29711e8d65 | Live, Regal track 6 |
| Worry, Worry | 6f01882b-b2ef-43a0-97ba-072ecbbf40a9 | Live, Regal track 7 |
| Woke Up This Mornin' | b10acd9e-78b1-4d5d-a737-f696efedbd9b | Live, Regal track 8 |
| You Done Lost Your Good Thing Now | 555e061f-e281-4e64-962b-2f6948953f8a | Live, Regal track 9 |
| Help the Poor | 20963dcb-4c15-4228-b8bc-2dd5b822a116 | Live, Regal track 10 |

All 12 starting entries have a duration and CC0 metadata. Seven retain attributed historical AcousticBrainz estimates. Walt's full reference catalog contains core MusicBrainz data and existing estimates with source identifiers. Test fixtures contain deliberately met or broken constraints and belong exclusively to the evaluation suite. [MusicBrainz core license](https://musicbrainz.org/doc/About/Data_License) · [AcousticBrainz](https://musicbrainz.org/doc/AcousticBrainz)
