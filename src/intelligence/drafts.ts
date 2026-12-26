export type IndependentDraft = Readonly<{ name: string; recordingIds: readonly string[] }>;

export function readDrafts(raw: string | null, knownIds: ReadonlySet<string>): IndependentDraft[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw ?? '[]');
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  return parsed.slice(0, 25).flatMap((draft: unknown) => {
    if (typeof draft !== 'object' || draft === null || !('name' in draft) || !('recordingIds' in draft)
        || typeof draft.name !== 'string' || !draft.name.trim() || !Array.isArray(draft.recordingIds)) return [];
    const recordingIds = [...new Set(
      draft.recordingIds.slice(0, 100).filter((id: unknown): id is string =>
        typeof id === 'string' && knownIds.has(id)),
    )];
    return recordingIds.length ? [{ name: draft.name.trim().slice(0, 80), recordingIds }] : [];
  });
}
