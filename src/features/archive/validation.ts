export type EntryDraft = { title: string; progress: number; startDate?: string; targetDate?: string };

export function validateEntryDraft(draft: EntryDraft): string | null {
  if (!draft.title.trim()) return "Add a title before saving.";
  if (!Number.isFinite(draft.progress) || draft.progress < 0 || draft.progress > 100) {
    return "Progress must be a number from 0 to 100.";
  }
  if (draft.startDate && draft.targetDate && draft.targetDate < draft.startDate) return "The target date is before the start date.";
  return null;
}
