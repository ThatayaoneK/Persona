export type CaptureSuggestion = {
  title?: string;
  kind?: string;
  workspace?: string;
  date?: string;
  note?: string;
};

/** AI must run through the private backend. No provider or endpoint is configured yet. */
export async function reviewCapture(_text: string): Promise<CaptureSuggestion[]> {
  throw new Error("AI review is unavailable until the Persona backend is configured.");
}
