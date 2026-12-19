export type EntryDraft = { title: string; progress: number };

export function validateEntryDraft(draft: EntryDraft): string | null {
  if (!draft.title.trim()) return "Add a title before saving.";
  if (!Number.isFinite(draft.progress) || draft.progress < 0 || draft.progress > 100) {
    return "Progress must be a number from 0 to 100.";
  }
  return null;
}
