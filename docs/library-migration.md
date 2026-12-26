# Reference library browser migration

The real Crates, Listening Booth, Staff Picks, Walt and Checkout use the same 56-record reference catalog. Exact MusicBrainz recording IDs identify all tracks, comparison choices and approvals. Recording titles and release names are display labels. Unknown versions stay unknown.

The reference browser key is `crate-reference-library-v1`. It stores editable ordered collections, the latest choice per unordered pair, explicit artist and instrument preferences, and an opt-in switch for using comparison choices. All preference choices and comparisons use the current vetted catalog. Comparison choices stay local. An opted-in Walt request can include a bounded list of the preferred recording IDs derived from those choices.

## Existing records

| Browser data | Treatment |
| --- | --- |
| `crate-walt-draft-v1:*` | Include well-formed prior Walt receipts whose entire ordered list contains distinct current reference IDs. Keep the original collection ID and revision. A receipt with any invalid or missing ID stays in its original key. Partial imports would change the approved order, so they are rejected. |
| `crate-shop-v1` | Keep fictional collections and comparison history in the labeled demonstration context. No title matching or real-record inference is applied. |
| `crate-independent-drafts-v1` | Keep research drafts in the labeled research context, with their existing evidence and IDs. No automatic classification or promotion is applied. |
| Unrecognized or invalid reference-library document | Protect the existing value by refusing writes. The real library cannot be rendered from unvalidated data. |

Migration is a read-through view until the first successful reference library write. That write commits a versioned snapshot and materializes the valid prior receipts. Existing keys are retained. Subsequent reads resolve by collection ID so an older receipt cannot recreate or overwrite the editable version. If a future catalog removes a recording, previously saved collections keep its exact ID and the original approval. Checkout labels the entry unavailable and permits its removal. Export is blocked until all included IDs resolve. Retired comparison and preference choices stay out of the active view. Browser data is scoped to its origin. A different Vercel preview hostname cannot access a previous preview's localStorage.

The new write workflow still requires Walt's normal server approval. The browser tracks the original approved sequence and revision separately from the editable name and order. An exact repeat of a successful approval returns the same saved identity even after a user edits the collection. A conflicting repeat or an ordinary collection with that ID is rejected. Prior browser data has localStorage's existing trust boundary and is only accepted as a legacy receipt when its stored shape and recording IDs validate. The migration cannot infer or issue a new server approval.

Each successful mutation writes one complete document. Web Locks serialize writers across same-origin tabs where available. Other browsers perform synchronous read and write operations and receive storage events, with no guarantee of concurrent-tab serialization. Failed writes propagate to the interface. No save is reported from an in-memory fallback.

Checkout exports JSON or CSV in the current editable order. JSON retains field-level catalog provenance and null values for unknown version or duration. CSV includes exact recording and edition identifiers, provenance columns and spreadsheet formula escaping. Exports include no approval capability or receipt metadata.
