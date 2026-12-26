"""Benchmark a bounded, independently licensed canonical metadata prefix."""
import argparse
import csv
import io
import json
from pathlib import Path
import sqlite3
import tarfile
from time import perf_counter
import unicodedata
from uuid import UUID


def lookup(artist, title):
    string = unicodedata.normalize("NFKD", artist + title).casefold()
    return "".join(char for char in string if char.isascii() and char.isalnum())


def canonical_rows(archive, limit):
    rows = {}
    with tarfile.open(archive, "r:") as tar:
        for entry in tar:
            if not entry.isfile() or Path(entry.name).name != "canonical_musicbrainz_data.csv":
                continue
            extracted = tar.extractfile(entry)
            if extracted is None:
                break
            with io.TextIOWrapper(extracted, encoding="utf-8", newline="") as lines:
                for row in csv.DictReader(lines):
                    try:
                        recording = str(UUID(row["recording_mbid"]))
                        edition = str(UUID(row["release_mbid"]))
                    except (TypeError, ValueError, AttributeError):
                        continue
                    artist, title = row["artist_credit_name"], row["recording_name"]
                    if artist and title:
                        rows.setdefault(recording, (recording, edition, artist, title, lookup(artist, title)))
                    if len(rows) == limit:
                        return list(rows.values())
            break
    raise ValueError(f"Truncated prefix returned fewer than {limit} distinct canonical recordings.")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("archive", type=Path)
    parser.add_argument("database", type=Path)
    parser.add_argument("--manifest", type=Path, default=Path("scripts/pilot/manifest.json"))
    options = parser.parse_args()
    if options.database.exists():
        parser.error("Choose a new local benchmark database path.")
    started = perf_counter()
    rows = canonical_rows(options.archive, 1000)
    parse_ms = (perf_counter() - started) * 1000
    targets = [(artist, title) for _, artist, _, titles in json.loads(options.manifest.read_text()) for title in titles]
    started = perf_counter()
    with sqlite3.connect(options.database) as database:
        database.execute("CREATE TABLE candidate (recording TEXT PRIMARY KEY, edition TEXT, artist TEXT, title TEXT, key TEXT)")
        database.executemany("INSERT INTO candidate VALUES (?,?,?,?,?)", rows)
        database.execute("CREATE INDEX candidate_lookup ON candidate (key)")
        database.commit()
        ingest_ms = (perf_counter() - started) * 1000

        def search(key):
            return database.execute("SELECT recording FROM candidate WHERE key = ? LIMIT 50", (key,)).fetchall()

        # Positive lookup timing uses real keys in the loaded prefix.
        hits = []
        for _, _, _, _, key in rows:
            started = perf_counter()
            assert search(key)
            hits.append((perf_counter() - started) * 1000)
        target_hits = sum(bool(search(lookup(artist, title))) for artist, title in targets)

    result = {
        "distinct_canonical_recordings": len(rows), "prefix_tar_bytes": options.archive.stat().st_size,
        "database_bytes": options.database.stat().st_size, "parse_ms": round(parse_ms, 2),
        "sqlite_ingest_and_index_ms": round(ingest_ms, 2),
        "positive_lookup_p95_ms": round(sorted(hits)[949], 4),
        "original_target_hits_in_prefix": target_hits, "original_targets": len(targets),
    }
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
