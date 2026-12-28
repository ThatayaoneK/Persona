/** The longest name an entry can have. */
export const maxTitle = 100;
/** Words that end in a full stop without ending the sentence. */
const shortForms = /(?:^|[\s(])(?:Dr|Mr|Mrs|Ms|Prof|St|vs|etc|e\.g|i\.e|approx|[A-Z])\.$/i;

function firstSentence(line: string): string {
  for (const match of line.matchAll(/[.!?…]+["'”’)]*(?=\s)/g)) {
    const sentence = line.slice(0, match.index + match[0].length);
    if (!shortForms.test(sentence)) return sentence;
  }
  return line;
}
/** Names an entry after its first words. Every word that was written stays, either in the title or in the note. */
export function nameFromWords(words: string): { title: string; note: string } {
  const all = words.trim();
  const line = all.split("\n", 1)[0].trim();
  const first = firstSentence(line);
  if (first.length <= maxTitle) return { title: first.replace(/([^.])\.$/, "$1"), note: all.slice(first.length).trim() };
  // Too long for a name, so the name is only its beginning and the note keeps it whole.
  const start = first.slice(0, 80);
  return { title: `${start.replace(/\s+\S*$/, "") || start}…`, note: all };
}

type Kept = { name: string; recordedAt: string; mimeType: string };
/** Names an entry that has no words after what was added to it. Empty when nothing was. */
export function nameFromKept(kept: Kept[], link: string): string {
  const [first] = kept;
  if (!first) return link.slice(0, maxTitle);
  const when = new Date(first.recordedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  if (!first.name) return `Voice note, ${when}`;
  return first.mimeType.startsWith("image/") ? `Photo, ${when}` : first.name.slice(0, maxTitle);
}
