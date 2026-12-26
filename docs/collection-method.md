# Deterministic collection scoring

The collection builder works from version-specific recording IDs and admissible, attributed catalog evidence. The same normalized input and request produce the same order. An optional version selection and BPM range are strict filters. A missing value cannot satisfy either filter. Artist and instrument selections contribute preferences. Seed recordings are excluded from the result because the seed acts as a listening reference.

| Evidence | Points |
| --- | ---: |
| Preferred artist ID | 8 |
| Catalog link to a preferred artist | 3 |
| Each matching explicit instrument credit | 4 |
| Same artist as the closest seed | 5 |
| Catalog artist relationship to the closest seed | 3 |
| Direct catalog recording relationship to the closest seed | 4 |
| Each shared credited instrument with the closest seed | 1, up to 3 |
| BPM within 5, 10, or 15 of the closest seed | 3, 2, or 1 |
| Same key assertion as the closest seed | 1 |

The engine uses the strongest seed instead of summing across the seed list. Equal seed scores use recording ID order. Equal candidate scores also use recording ID order. Reasons include the relevant provider source IDs. Acoustic estimates are labeled as estimates. Unknown fields give no points, and entries without matching evidence remain identifiable as catalog entries without a preference match.

Known durations sort ahead of unknown durations when a duration budget applies. An individually over-budget track is excluded before ranking. The builder walks the ranked list, skips unknown durations and entries that exceed the remaining budget, and records the count of unknown-duration entries it encountered. It deduplicates by recording ID within each collection. A different performance or mix remains eligible when its catalog identity differs. A repeated ID keeps the corroborated record when available. An uncapped collection with an unknown duration displays an unknown total.

The greedy packing preserves priority order. It does not optimize for the maximum attainable duration or number of tracks. The weights are authored and currently uncalibrated. Their deterministic tests check behavior and evidence, while the examples are suitable for manual listening review.
