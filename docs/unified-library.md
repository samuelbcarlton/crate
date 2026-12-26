# Unified reference library

Crates, Listening Booth, Staff Picks, Walt and Checkout use the same read-only set of 56 adjudicated MusicBrainz recording IDs. The reference catalog supplies track descriptions, provider sources, edition links, recording versions and historical estimates. Unknown values stay unknown. There is no title-based identity match. Two versions can share a title and still retain their own recording IDs. [Reference evidence](walt-reference.md)

The fictional demonstration is available through an explicit station switch, which stays selected for the current browser tab. It retains the fictional shop state and its original comparisons, conversation and export tools. The Research catalog switch on Staff Picks opens the frozen Milestone 2 catalog, which includes provisional entries, and its own research drafts. Neither mode feeds real-library rankings or Walt personalization. [Data quality and license report](catalog-data.md)

## Collections and migration

The reference library uses one versioned browser-local state document for collections, comparisons and saved preferences. Crates can create collections and add recordings. Staff Picks can save a preset. Walt's server signs an ordered proposal and verifies a separate owner-bound confirmation before returning a matching receipt. The browser retains that original receipt independently of the editable collection. Retrying an identical approval after rename, removal or reordering cannot overwrite the edits or duplicate the collection. A different receipt for the same ID fails.

Checkout renames and reorders collections, removes tracks and exports the current order with recording MBIDs, version evidence and provenance. JSON retains structured evidence. CSV guards spreadsheet formulas. Neither format contains browser session credentials, approval tokens, comparisons or preference records. [Walt security boundary](walt-architecture.md)

Earlier Walt local receipts are discovered by their exact keys. Only a complete, valid ordered list of current reference recording IDs is promoted. Valid receipts keep the same draft ID and appear on read, then materialize on the next library write. Old keys remain in place. A partially unresolved, conflicting or malformed legacy entry stays in its old storage. The legacy fictional and research keys continue to back their original contexts, including research drafts containing IDs that also happen to be in the current reference set. [Storage migration details](library-migration.md)

Browser storage is origin-scoped. The migration runs when an older storage layout is present on the same origin. Existing drafts from a different Vercel deployment URL remain on that origin. There is no cross-device or cross-host sync.

## Saved preferences

A reference comparison stores the latest directional, tie or skip choice for an unordered pair. The user can save an artist and an instrument and choose whether to include comparison choices. Walt applies saved signals only when the user checks **Use saved preferences for this request**. The browser sends canonical artist IDs, normalized credited instruments and at most 12 reference recording IDs with positive net pairwise wins. It does not send the individual pair history. Clearing artist and instrument selections or switching off comparisons removes those influences on future requests.

Saved signals break ties after deterministic request scoring. Explicit prompt preferences take precedence in their corresponding categories. Hard constraints, duplicate rules and duration validation still apply. Reasons identify the applied preference separately from catalog field evidence. This is an explicit scoring rule without a statistical learning claim. The server mock consumes the optional context. The frozen live benchmark has no access to browser preferences.

## Evaluation and release gate

The protected preview uses the deterministic mock and requires no OpenAI API credential. The 30 authored evaluation requests, expected outcomes and trial spending controls remain frozen. The isolated live harness still needs an eligible credited project with confirmed model access, a restricted local project key, and a separate approval for billable execution. [Offline evaluation](live-evaluation.md) · [Credit and approval setup](live-trial-setup.md)
