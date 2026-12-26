"""Convert independent MusicBrainz and AcousticBrainz observations to the Crate catalog."""
import argparse
from collections import Counter
from datetime import date, datetime, timezone
from hashlib import sha256
import json
import math
from pathlib import Path
import sqlite3
from tempfile import NamedTemporaryFile
from time import perf_counter
from uuid import UUID

LICENSE = "CC0-1.0"
CORE = "MusicBrainz"
ACOUSTIC = "AcousticBrainz"
ROLE_QUALIFIERS = {"guest", "additional", "minor", "solo"}
VERSION_VALUES = {"studio", "live", "remaster", "other"}


def evidence(value, source, source_id, observed, kind="catalog"):
    if value is None:
        return None
    return {
        "value": value, "provider": source, "sourceId": source_id, "license": LICENSE,
        "observedAt": observed, "kind": kind,
    }


def valid_number(value):
    return isinstance(value, (float, int)) and not isinstance(value, bool) and math.isfinite(value)


def normalize(row, acoustic, observed):
    if row["state"] not in {"single-edition", "corroborated"} or not row["hits"]:
        return None
    matches = row["hits"]
    if len({candidate["recordingId"] for candidate in matches}) != 1:
        return None
    hit = matches[0]
    recording = str(UUID(hit["recordingId"]))
    edition = str(UUID(hit["editionId"]))
    artist = str(UUID(row["artistId"])) if row.get("artistId") else None
    credits = row.get("evidenceCredits", row["artist"])
    edition_date = hit.get("date", "")
    year = int(edition_date[:4]) if edition_date[:4].isdigit() else None
    length = hit.get("length")
    duration_source = recording if hit.get("lengthBasis") == "recording" else edition
    tags = sorted({tag for tag in hit.get("instruments", []) if tag and tag.casefold() not in ROLE_QUALIFIERS}) or None
    version = hit.get("version")
    if not version and hit.get("live") is True:
        version = "live"
    tempo = acoustic.get("bpm") if acoustic.get("status") == 200 else None
    tonal = acoustic.get("key") if acoustic.get("status") == 200 else None
    scale = acoustic.get("scale")
    key = f"{tonal} {scale}" if tonal and scale in {"major", "minor"} else None
    related = hit.get("relatedArtistIds")
    acoustic_observed = date.fromisoformat(acoustic.get("observedAt") or observed).isoformat()
    return {
        "id": recording,
        "confidence": "corroborated" if row["state"] == "corroborated" else "edition-linked",
        "title": evidence(hit["displayTitle"], CORE, edition, observed),
        "artist": evidence(credits, CORE, edition, observed),
        "artistId": evidence(artist, CORE, artist, observed),
        "release": evidence(row["release"], CORE, edition, observed),
        "editionId": evidence(edition, CORE, edition, observed),
        "year": evidence(year, CORE, edition, observed),
        "version": evidence(version if version in VERSION_VALUES else None, CORE, edition, observed),
        "durationMs": evidence(length if isinstance(length, int) and length > 0 else None, CORE, duration_source, observed),
        "bpm": evidence(round(tempo, 3) if valid_number(tempo) and tempo > 0 else None, ACOUSTIC, recording, acoustic_observed, "estimate"),
        "key": evidence(key, ACOUSTIC, recording, acoustic_observed, "estimate"),
        "instruments": evidence(tags, CORE, recording, observed),
        "relatedRecordingIds": evidence(
            sorted({str(UUID(value)) for value in hit.get("relatedRecordingIds", []) if value}) or None,
            CORE, recording, observed,
        ),
        "relatedArtistIds": evidence(sorted(set(related)) if related else None, CORE, artist or recording, observed),
    }


def insert(database, recordings, checkpoints, sightings):
    database.execute("PRAGMA foreign_keys = ON")
    database.executescript("""
      CREATE TABLE IF NOT EXISTS source_snapshot (
        sha256 TEXT PRIMARY KEY, name TEXT NOT NULL, bytes INTEGER NOT NULL,
        observed_at TEXT NOT NULL, ingested_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS edition_sighting (
        target_key TEXT NOT NULL, edition_id TEXT, recording_id TEXT,
        status TEXT NOT NULL, observed_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS recording (
        id TEXT PRIMARY KEY,
        confidence TEXT NOT NULL CHECK (confidence IN ('edition-linked', 'corroborated'))
      );
      CREATE TABLE IF NOT EXISTS recording_evidence (
        recording_id TEXT NOT NULL REFERENCES recording(id), field TEXT NOT NULL,
        source_provider TEXT NOT NULL, source_id TEXT NOT NULL,
        observed_at TEXT NOT NULL, license TEXT NOT NULL, kind TEXT NOT NULL,
        value_json TEXT NOT NULL,
        PRIMARY KEY (recording_id, field)
      );
    """)
    with database:
        database.executemany("INSERT OR IGNORE INTO source_snapshot VALUES (?, ?, ?, ?, ?)", checkpoints)
        database.executemany("INSERT INTO edition_sighting VALUES (?, ?, ?, ?, ?)", sightings)
        for item in recordings:
            database.execute("INSERT INTO recording VALUES (?, ?)", (item["id"], item["confidence"]))
            for field, item_evidence in item.items():
                if not isinstance(item_evidence, dict):
                    continue
                database.execute(
                    "INSERT INTO recording_evidence VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                    (item["id"], field, item_evidence["provider"], item_evidence["sourceId"],
                     item_evidence["observedAt"], item_evidence["license"], item_evidence["kind"],
                     json.dumps(item_evidence["value"], ensure_ascii=False)),
                )


def completeness(recording):
    return (recording["confidence"] == "corroborated", sum(value is not None for value in recording.values()))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("checkpoint", type=Path, nargs="+", help="Each directory contains details.json and enriched.json")
    parser.add_argument("--observed", required=True, type=date.fromisoformat, help="UTC or local date confirmed in checkpoint")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--database", type=Path, required=True)
    options = parser.parse_args()
    observed = options.observed.isoformat()
    started = perf_counter()
    snapshots = []
    sightings = []
    recordings = {}
    state_counts = Counter()
    observations = []
    conflicts = set()
    accepted_ids = {}
    ingested_at = datetime.now(timezone.utc).isoformat()
    if options.output.resolve() == options.database.resolve():
        parser.error("Output and database must be different files.")

    for folder in options.checkpoint:
        data = {}
        for name in ("details", "enriched"):
            path = folder / (name + ".json")
            raw = path.read_bytes()
            data[name] = json.loads(raw)
            snapshot_date = date.fromisoformat(data[name].get("observed", observed)).isoformat()
            snapshots.append((sha256(raw).hexdigest(), path.name, len(raw), snapshot_date, ingested_at))
        for row in data["details"]["rows"]:
            target = json.dumps([
                row["cohort"], row["artist"], row["release"], row["title"],
                row.get("evidenceEditionId") if row["cohort"] == "remaster" else None,
            ], ensure_ascii=False)
            row_date = date.fromisoformat(row.get("observedAt") or data["details"].get("observed") or observed).isoformat()
            state_counts[row["state"]] += 1
            candidates = row["hits"]
            sightings.extend(
                (target, item.get("editionId") or row.get("evidenceEditionId"), item.get("recordingId"), row["state"], row_date)
                for item in (candidates or [{}])
            )
            if row["state"] == "ambiguous":
                conflicts.add(target)
            if row["state"] in {"single-edition", "corroborated"}:
                identities = accepted_ids.setdefault(target, set())
                identities.update(str(UUID(candidate["recordingId"])) for candidate in candidates)
                if len(identities) > 1:
                    conflicts.add(target)
            acoustic = data["enriched"]["audioEstimates"].get(candidates[0]["recordingId"], {}) if candidates else {}
            if acoustic:
                acoustic = {**acoustic, "observedAt": acoustic.get("observedAt") or data["enriched"].get("observed") or observed}
            observations.append((target, row, acoustic, row_date))

    for target, row, acoustic, row_date in observations:
        if target in conflicts:
            continue
        recording = normalize(row, acoustic, row_date)
        if recording:
            previous = recordings.get(recording["id"])
            if not previous or completeness(recording) > completeness(previous):
                recordings[recording["id"]] = recording

    rows = sorted(recordings.values(), key=lambda item: item["id"])
    options.output.parent.mkdir(parents=True, exist_ok=True)
    options.database.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=options.database.parent, delete=False) as temporary:
        temporary_db = Path(temporary.name)
    try:
        with sqlite3.connect(temporary_db) as database:
            insert(database, rows, snapshots, sightings)
            evidence_count = database.execute("SELECT count(*) FROM recording_evidence").fetchone()[0]
        temporary_db.replace(options.database)
    finally:
        temporary_db.unlink(missing_ok=True)
    with NamedTemporaryFile(mode="w", encoding="utf-8", dir=options.output.parent, delete=False) as temporary:
        temporary_catalog = Path(temporary.name)
        json.dump(rows, temporary, ensure_ascii=False, indent=2)
        temporary.write("\n")
    temporary_catalog.replace(options.output)
    print(json.dumps({
        "checkpoint_rows": dict(state_counts), "quarantined_targets": len(conflicts),
        "catalog_records": len(rows), "edition_sightings": len(sightings), "evidence_rows": evidence_count,
        "snapshots_bytes": sum(snapshot[2] for snapshot in snapshots), "database_bytes": options.database.stat().st_size,
        "catalog_bytes": options.output.stat().st_size, "build_ms": round((perf_counter()-started)*1000, 2),
    }, indent=2))


if __name__ == "__main__":
    main()
