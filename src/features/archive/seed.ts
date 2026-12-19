import type { ArchiveEntry } from "@/types/entry";
const stamp = new Date().toISOString();
const date = stamp.slice(0, 10);
export const seedEntries: ArchiveEntry[] = [
  { id: "sample-1", title: "A slower kind of Sunday", note: "A long walk, no headphones, and a little time to notice what’s around me.", area: "Personal", kind: "Reflection", status: "Completed", progress: 100, date, updatedAt: stamp, history: [{ id: "sample-1-update", date, text: "Added as reflection · completed" }] },
  { id: "sample-2", title: "Design systems foundations", note: "Finished the component audit and mapped the core patterns for the next release.", area: "Work", kind: "Learning", status: "In progress", progress: 65, date, updatedAt: stamp, history: [{ id: "sample-2-update", date, text: "Added as learning · in progress" }] },
  { id: "sample-3", title: "Ran my first 10K", note: "At the finish line I felt proud of every slow training run that got me there.", area: "Personal", kind: "Achievement", status: "Completed", progress: 100, date, updatedAt: stamp, history: [{ id: "sample-3-update", date, text: "Added as achievement · completed" }] },
  { id: "sample-4", title: "Make more time for reading", note: "Keep a book by the bed and read a few pages before reaching for my phone.", area: "Personal", kind: "Intention", status: "In progress", progress: 45, date, updatedAt: stamp, history: [{ id: "sample-4-update", date, text: "Added as intention · in progress" }] },
  { id: "sample-5", title: "Ship the research playbook", note: "Bring interview templates and synthesis examples together for the team.", area: "Work", kind: "Commitment", status: "In progress", progress: 75, date, updatedAt: stamp, history: [{ id: "sample-5-update", date, text: "Added as commitment · in progress" }] },
  { id: "sample-6", title: "Botanical illustration", note: "Explore simple ink studies of leaves and flowers.", area: "Personal", kind: "Interest", status: "Planned", progress: 0, date, updatedAt: stamp, history: [{ id: "sample-6-update", date, text: "Added as interest · planned" }] },
];
