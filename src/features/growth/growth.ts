import type { ArchiveEntry } from "../../types/entry.ts";

export const stages = ["curious", "learning", "shown"] as const;
export type Stage = (typeof stages)[number];
export type Skill = { name: string; stage: Stage; entries: ArchiveEntry[]; /** The entries where it was used, which is all that can show a skill. */ evidence: ArchiveEntry[] };

/** Something done or reached with the skill. Finishing a course is learning, and never proof of using what it taught. */
const usedIn = (entry: ArchiveEntry) => entry.status === "Completed" && !entry.extra.unsorted && entry.kind !== "Learning" && entry.kind !== "Interest" && entry.kind !== "Reflection";
function stageOf(entry: ArchiveEntry): Stage {
  if (usedIn(entry)) return "shown";
  return entry.kind === "Learning" || (entry.status === "In progress" && !entry.extra.unsorted) ? "learning" : "curious";
}
/** Names of skills that are used, the most recent first. Capital letters do not make a different skill. */
export function skillsUsed(entries: ArchiveEntry[]): string[] {
  const names = new Map<string, string>();
  for (const entry of entries) for (const name of entry.extra.skills ?? []) if (!names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
  return [...names.values()];
}
/** Every skill with the entries behind it, where each stands by what is recorded. It is a description and never a grade. */
export function growthMap(entries: ArchiveEntry[]): Skill[] {
  return skillsUsed(entries).map(name => {
    const own = entries.filter(entry => entry.extra.skills?.some(item => item.toLowerCase() === name.toLowerCase()));
    const stage = own.map(stageOf).reduce((most, item) => stages.indexOf(item) > stages.indexOf(most) ? item : most);
    return { name, stage, entries: own, evidence: own.filter(usedIn) };
  });
}
const handed = new Map<string, string>();
/** Hands a skill to the page that writes about it. Its name is private, so only a number goes in the address, which means nothing after a reload. */
export function handSkill(name: string): string { const key = String(handed.size + 1); handed.set(key, name); return key; }
export const handedSkill = (key: string | undefined): string | undefined => key ? handed.get(key) : undefined;
