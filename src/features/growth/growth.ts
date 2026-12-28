import type { ArchiveEntry } from "../../types/entry.ts";

export const stages = ["curious", "learning", "shown"] as const;
export type Stage = (typeof stages)[number];
export type Skill = { name: string; stage: Stage; entries: ArchiveEntry[] };

/** What one entry says about a skill. Something finished shows it, and something learned or under way is learning. */
function stageOf(entry: ArchiveEntry): Stage {
  const done = entry.status === "Completed" && !entry.extra.unsorted;
  if (done && (entry.kind === "Achievement" || entry.kind === "Activity" || entry.kind === "Commitment")) return "shown";
  return entry.kind === "Learning" || entry.status === "In progress" ? "learning" : "curious";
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
    return { name, stage, entries: own };
  });
}
