import { withStatus, startingStatus, type Draft } from "../archive/draft.ts";
import { isDateKey } from "../../lib/dates.ts";
import { entryKinds, entryStatuses, type EntryKind, type EntryStatus, type Workspace } from "../../types/entry.ts";

/** What can be read from what somebody said. Something that is not clear is left out, and never guessed. */
export type SuggestedFields = { title: string; note: string; kind: EntryKind; area: Workspace; date: string; status: EntryStatus; project: string; client: string; startDate: string; targetDate: string };
export type SuggestedField = keyof SuggestedFields;
export type Suggestions = {
  fields: Partial<SuggestedFields>;
  skills: string[];
  /** For what could be read in more than one way. The person picks one, or none. */
  choices: { field: "kind" | "area" | "date" | "status" | "project" | "client"; options: string[]; heard: string }[];
  /** Skills that were mentioned, but not clearly as something the person does. */
  maybeSkills: string[];
  /** A time that was mentioned without saying which day, such as "last week". */
  vagueDate: string;
};
export const nothingSuggested: Suggestions = { fields: {}, skills: [], choices: [], maybeSkills: [], vagueDate: "" };

/** The longest transcript kept beside an entry. An entry's details have a limit of 20,000 characters in the account. */
export const maxKeptTranscript = 12_000;
export const maxSkills = 20;
const oneLine = (value: string, most: number) => value.replace(/\s+/g, " ").trim().slice(0, most).trim();

/**
 * Checks suggestions that came from outside Persona, field by field. Anything malformed, unknown or out of range is left out.
 * `said` is the transcript: a name the person never said is not accepted as theirs.
 */
export function checkSuggestions(answer: unknown, said: string): Suggestions {
  if (!answer || typeof answer !== "object" || Array.isArray(answer)) throw new Error("The answer was not in the expected form.");
  const given = answer as Record<string, unknown>;
  const heard = said.toLowerCase().replace(/\s+/g, " ");
  const words = (key: string, most: number) => typeof given[key] === "string" ? oneLine(given[key], most) : "";
  const spoken = (key: string) => { const name = words(key, 100); return name && heard.includes(name.toLowerCase()) ? name : ""; };
  const oneOf = <T extends string>(key: string, values: readonly T[]) => values.find(value => value === given[key]);
  const day = (key: string) => typeof given[key] === "string" && isDateKey(given[key]) ? given[key] : "";
  const note = typeof given.note === "string" ? given.note.trim().slice(0, 20_000) : "";
  const all: { [K in SuggestedField]: SuggestedFields[K] | "" | undefined } = {
    title: words("title", 100), note, kind: oneOf("kind", entryKinds), area: oneOf("area", ["Personal", "Work"] as const), status: oneOf("status", entryStatuses),
    date: day("date"), startDate: day("startDate"), targetDate: day("targetDate"), project: spoken("project"), client: spoken("client"),
  };
  if (all.startDate && all.targetDate && all.targetDate < all.startDate) all.startDate = all.targetDate = "";
  const skills = Array.isArray(given.skills) ? given.skills.filter((item): item is string => typeof item === "string").map(item => oneLine(item, 60)).filter(Boolean) : [];
  return { ...nothingSuggested, fields: Object.fromEntries(Object.entries(all).filter(([, value]) => value)) as Partial<SuggestedFields>, skills: uniqueNames(skills).slice(0, maxSkills) };
}
export function uniqueNames(names: string[]): string[] {
  const seen = new Set<string>();
  return names.filter(name => { const key = name.toLowerCase(); if (seen.has(key)) return false; seen.add(key); return true; });
}

/** Puts one value in the form, with what follows from it. */
export function applyField(draft: Draft, field: SuggestedField, value: string): Partial<Draft> {
  if (field === "status") return withStatus(draft, value as EntryStatus);
  if (field === "kind") {
    const { unsorted: _unsorted, ...extra } = draft.extra;
    return { kind: value as EntryKind, extra };
  }
  return { [field]: value };
}
const fieldValue = (draft: Draft, field: SuggestedField) => field === "kind" && draft.extra.unsorted ? "" : draft[field];

/** What was put in the form, so any of it can be taken out again. */
export type Filled = { prior: Draft; next: Draft; fields: SuggestedField[]; skills: string[] };
const usual = (draft: Draft) => { const { status, progress } = startingStatus(draft.kind, draft.date, draft.extra.unsorted); return { status, progress: String(progress) }; };
const isUsual = (draft: Draft) => { const { status, progress } = usual(draft); return draft.status === status && draft.progress === progress; };

/**
 * Fills the form with what is clear. A field the person already changed is never replaced: `untouched` is the form as it
 * opened. Words the person typed stay first, and what they said is added under them.
 */
export function fillIn(draft: Draft, untouched: Draft, found: Suggestions): Filled {
  let next = draft;
  const fields: SuggestedField[] = [];
  const statusFree = draft.status === untouched.status || isUsual(draft);
  const put = (field: SuggestedField, value: string) => { next = { ...next, ...applyField(next, field, value) }; fields.push(field); };
  for (const field of ["kind", "area", "date", "project", "client", "startDate", "targetDate", "title"] as const) {
    const value = found.fields[field];
    if (value && fieldValue(draft, field) === fieldValue(untouched, field)) put(field, value);
  }
  const { note } = found.fields;
  if (note && !draft.note.includes(note)) put("note", draft.note.trim() ? `${draft.note.trimEnd()}\n\n${note}` : note);
  if (statusFree) {
    if (fields.includes("kind") || fields.includes("date")) next = { ...next, ...usual(next) };
    if (found.fields.status) put("status", found.fields.status);
  }
  const had = next.extra.skills ?? [];
  const skills = found.skills.filter(name => !had.some(item => item.toLowerCase() === name.toLowerCase())).slice(0, Math.max(0, maxSkills - had.length));
  if (skills.length) next = { ...next, extra: { ...next.extra, skills: [...had, ...skills] } };
  return { prior: draft, next, fields, skills };
}
/** Whether a filled field still holds what was put there. Once the person changes it, it is theirs. */
export const stillFilled = (draft: Draft, { next }: Filled, field: SuggestedField) => fieldValue(draft, field) === fieldValue(next, field);
/** Takes out what was filled in, except what the person changed since. */
export function takeBack(draft: Draft, filled: Filled, fields: SuggestedField[] = filled.fields, skills: string[] = filled.skills): Draft {
  const { prior, next } = filled;
  let left = draft;
  for (const field of fields) {
    if (!stillFilled(draft, filled, field)) continue;
    if (field === "status") left = { ...left, status: prior.status, progress: prior.progress };
    else if (field === "kind") left = { ...left, kind: prior.kind, extra: { ...left.extra, unsorted: prior.extra.unsorted } };
    else left = { ...left, [field]: prior[field] };
  }
  // A status that only followed the type and the day follows them back.
  if ((fields.includes("kind") || fields.includes("date")) && !(filled.fields.includes("status") && !fields.includes("status")) && (isUsual(draft) || fields.includes("status")) && (isUsual(prior) || draft.status === next.status))
    left = { ...left, ...(isUsual(prior) ? usual(left) : { status: prior.status, progress: prior.progress }) };
  if (skills.length) left = { ...left, extra: { ...left.extra, skills: left.extra.skills?.filter(name => !skills.includes(name)) } };
  return left;
}
