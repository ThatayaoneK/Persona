import { momentTitle } from "./title.ts";
import { areaOf, skillWords } from "./skillWords.ts";
import { spokenDates, type SpokenDate } from "./spokenDates.ts";
import { maxSkills, nothingSuggested, uniqueNames, type Suggestions } from "./suggestions.ts";
import type { EntryKind, EntryStatus, Workspace } from "../../types/entry.ts";

/** Names the archive already uses, so a spoken one can be recognised. */
export type KnownNames = { projects: { name: string; area: Workspace; client: string }[]; clients: string[]; skills: string[] };
export const noNames: KnownNames = { projects: [], clients: [], skills: [] };

/** Cuts speech into sentences. Some recognisers write no full stops, so a long run is cut where a new "I …" begins. */
export function sentences(text: string): string[] {
  const parts = text.replace(/\s+/g, " ").trim().split(/(?<=[.!?…]["'”’)]*)\s+(?=\S)/).filter(Boolean);
  // "Dr. Molefe" is one name, not the end of a sentence.
  const whole: string[] = [];
  for (const part of parts) { if (whole.length && /(?:^|\s)(?:Dr|Mr|Mrs|Ms|Prof|St|e\.g|i\.e|vs)\.$/.test(whole.at(-1)!)) whole[whole.length - 1] += ` ${part}`; else whole.push(part); }
  if (whole.length !== 1 || /[.!?…,;:]/.test(whole[0]) || whole[0].split(" ").length < 14) return whole;
  const cut = whole[0].split(/\s+(?:and then |and |then |so )?(?=(?:i|we|I|We)(?:'ve|'m| have| am| also| then)? (?!think\b|guess\b|know\b)[a-z]+)/).filter(Boolean);
  // "This week" on its own belongs to what follows.
  return cut.reduce<string[]>((all, part) => { if (all.length && all.at(-1)!.split(" ").length < 4) all[all.length - 1] += ` ${part}`; else all.push(part); return all; }, []);
}

const often = "(?:finally|just|recently|also|already|successfully|actually|then|now|eventually|officially|today|yesterday|both|really|basically|quickly|even|only)";
/** Openings that say nothing by themselves. */
const opening = /^(?:(?:so|okay|ok|well|um+|uh+|erm|yeah|yes|and|but|then|also|today|yesterday|last night|this (?:morning|afternoon|evening|week|month)|last (?:week|month|weekend|year|night|\w+day)|on \w+day|earlier today|recently|finally|basically|anyway|right|hi|hello|hey|persona|you know|i mean|i think|i guess|i just wanted to say(?: that)?)\b[,.]?\s*)+/i;
const bare = (sentence: string) => sentence.toLowerCase().replace(/’/g, "'").replace(/[.!?…]+$/, "").replace(/\b(i|we)'d (?=(?:really )?(?:like|love)\b)/g, "$1 would ").replace(opening, "").trim();
const mine = /^(?:i|we|me and|my (?:team|colleagues?|partner|wife|husband|friends?|family|\w+) and i|(?:\w+ )and i)\b/;

/** Finds "I <verb>", with nothing between that turns it around, such as "haven't" or "almost". Later verbs of the same person count too. */
function said(sentence: string, verbs: string): boolean {
  const own = mine.test(sentence);
  const starts = !own && !/^(?:my|his|her|their|your|our|the|this|that|he|she|they|it|you|there|when|if)\b/.test(sentence);
  const direct = `\\b(?:i|we|me and [\\w ]{1,30}?)(?:'ve| have| had|'m| am| are|'re)?(?: ${often})* (?:${verbs})\\b`;
  const later = `(?:,|\\band|\\bthen|, and)(?: ${often})* (?:${verbs})\\b`;
  for (const match of sentence.matchAll(new RegExp(direct, "g"))) {
    // "She thinks I finished", "I doubt I passed", "if I won" and "when I was asked" say something else.
    const lead = sentence.slice(0, match.index).trim();
    if (!/(?:\b(?:if|when|whenever|before|after|until|unless|wish|hope|whether|once|says?|said|thinks?|thought|asked|told me|doubt|not sure|unsure|don't know|pretended|dreamt?|dreamed|imagine[d]?|as soon as)(?: that)?)$/.test(lead)) return true;
  }
  if (starts && new RegExp(`^(?:${often} )*(?:${verbs})\\b`).test(sentence)) return true;
  return (own || starts) && new RegExp(later, "g").test(sentence) && !/\b(?:want|like|hope|plan|going|need|have|would|will|might|could|should|try|trying)\b[^,.]*$/.test(sentence.slice(0, sentence.search(new RegExp(later))));
}
const topic = "(?:it|this|that|everything|(?:the|this|that|my|our)(?: [\\w-]+){1,4}|all of it)";

const finishing = "finished|completed|wrapped up|launched|shipped|delivered|published|released|submitted|accomplished|achieved|reached|won|earned|graduated|passed|qualified|received|got promoted|was promoted|got certified|was awarded|were awarded|broke my (?:personal )?record|got (?:my|the|a) (?:[\\w']+ ){0,2}(?:licen[cs]e|job|degree|diploma|certificate|qualification|promotion|scholarship)|managed to|succeeded in|hit my goal|hit my target";
/** Ends that are part of any day. */
const everyday = /\b(?:finished|completed|wrapped up) (?:(?:my|the|with) )?(?:work|lunch|dinner|breakfast|supper|eating|shift|shopping|my shift|cleaning up|the dishes|the laundry|for the day)\b|\bpassed (?:by|out|through|the time|away|on)\b|\breached (?:out|for)\b|\breceived (?:a|an|some|the) (?:call|email|message|letter|text|parcel|package)\b|\bmanaged to (?:sleep|get some sleep|wake)\b/;
const learning = "learned|learnt|studied|have been studying|been studying|been learning|learning|studying|took a (?:\\w+ )?(?:course|class|lesson)|taking a (?:\\w+ )?(?:course|class)|taught myself|(?:been )?teaching myself|figured out how";
const noticing = "noticed|realised|realized|have been reflecting|been reflecting|been thinking about|feel|felt|am grateful|grateful|am proud|was reminded|understood|have come to|appreciate";
const wanting = "want to|wanna|(?:would )?(?:like|love) to|plan to|planning to|planning on|am planning|hope to|hoping to|am going to|going to|gonna|intend to|aim to|dream of|thinking of|thinking about|considering";
const promising = "promised|committed to|have committed|am committed|commit to|am committing|committing to|have decided to|decided to|decided that i will|agreed to|signed up (?:for|to)|made a commitment|vowed|pledged";
const wondering = "curious about|am curious|interested in|am interested|fascinated by|wondering (?:about|how|why|what)|am wondering|wonder (?:about|how|why|what)|(?:would )?love to know|have been curious|been curious about|intrigued by";
const doing = "went|visited|met|worked|made|cooked|baked|played|ran|walked|hiked|travelled|traveled|watched|read|wrote|helped|spent|attended|joined|organised|organized|hosted|celebrated|had|took|gave|saw|built|fixed|improved|created|designed|redesigned|painted|cleaned|planted|swam|cycled|danced|sang|bought|sold|called|talked|spoke|taught|presented|drove|flew|moved|repaired|updated|wrote|recorded|practised|practiced|volunteered|prepared|tried|started|began|drew|sewed|knitted|climbed|camped|ate|explored|photographed|interviewed|tested|researched|planned|discussed|reviewed|led|ran|caught up|hung out|went out";

type Clue = { kind: EntryKind; at: number };
function kindClues(list: string[]): { clues: Clue[]; willOnly: boolean; needOnly: boolean } {
  const clues: Clue[] = [];
  let willOnly = false, needOnly = false;
  list.forEach((sentence, at) => {
    const add = (kind: EntryKind) => clues.push({ kind, at });
    const before = clues.length;
    const wants = said(sentence, wanting);
    if (said(sentence, wondering)) add("Interest");
    else if (said(sentence, promising)) add("Commitment");
    else if (wants) add("Intention");
    if (/\b(?:my|our) goal is to\b/.test(sentence)) add("Intention");
    if (!wants && said(sentence, finishing) && !everyday.test(sentence)) add("Achievement");
    if (!wants && said(sentence, learning) && !/\bstudied (?:at|the menu)\b/.test(sentence)) add("Learning");
    if (said(sentence, noticing) || /^(?:looking back|on reflection|it struck me|it occurred to me)\b/.test(sentence)) add("Reflection");
    if (!wants && said(sentence, doing)) add("Activity");
    if (clues.length === before && /\b(?:i|we)(?:'ll| will)\b/.test(sentence) && !/\bif\b/.test(sentence)) willOnly = true;
    if (clues.length === before && /\b(?:i|we)(?: really)? (?:need|have|must|should|ought)(?: to)? \w+/.test(sentence) && !/\b(?:i|we) have (?:a|an|the|been|my|no|some|\w+ed)\b/.test(sentence)) needOnly = true;
  });
  return { clues, willOnly, needOnly };
}
function readKind(list: string[]): { kind?: EntryKind; options: EntryKind[] } {
  const { clues, willOnly, needOnly } = kindClues(list);
  if (!clues.length) return { options: willOnly ? ["Intention", "Commitment"] : needOnly ? ["Commitment", "Intention"] : [] };
  const kinds = [...new Set(clues.map(item => item.kind))];
  const first = clues.find(item => item.kind !== "Activity" || kinds.length === 1)!.kind;
  const has = (kind: EntryKind) => kinds.includes(kind);
  const opens = clues[0];
  const sameSentence = clues.filter(item => item.at === opens.at).map(item => item.kind);
  if (opens.kind === "Activity" || sameSentence.includes("Activity")) {
    if (has("Achievement") && first === "Achievement") return { kind: "Achievement", options: [] };
    if (first === "Learning") return sameSentence.includes("Learning") && opens.kind === "Learning" ? { kind: "Learning", options: [] } : { options: ["Activity", "Learning"] };
    // Going somewhere and feeling something about it, or wanting to go again, is still something that was done.
    if (opens.kind === "Activity" && !sameSentence.includes(first)) return { kind: "Activity", options: [] };
    if (opens.kind === "Activity" && first === "Reflection") return { kind: "Activity", options: [] };
  }
  if (first === "Achievement") return { kind: "Achievement", options: [] };
  if (has("Achievement")) return { options: [first, "Achievement"] };
  if ((first === "Interest" && has("Intention")) || (first === "Intention" && has("Interest") && sameSentence.includes("Interest"))) return { options: ["Interest", "Intention"] };
  if (first === "Intention" && has("Commitment")) return { options: ["Commitment", "Intention"] };
  return { kind: first, options: [] };
}

const doneTopic = new RegExp(`^(?:and |so |but |now )*${topic}(?: is|'s| are| was)(?: now| finally| officially| all| all now| pretty much)* (?:complete|completed|finished|done|live|wrapped up)$`);
const notDone = new RegExp(`\\b(?:not(?! sure)|isn't|isnt|aren't|wasn't|never|hasn't been|haven't been)\\b(?: \\w+){0,2} (?:complete|completed|finished|done|ready|live)\\b|\\b(?:haven't|have not|hasn't|didn't|did not|couldn't|could not|still need to|yet to)(?: \\w+){0,2} (?:finish|finished|complete|completed)\\b|\\b(?:almost|nearly|half) (?:done|finished|complete|there)\\b|\\bhalfway\\b`);
function readStatus(list: string[], kind?: EntryKind): { status?: EntryStatus; options: EntryStatus[]; closing: string[] } {
  const found = new Set<EntryStatus>();
  const closing: string[] = [];
  for (const sentence of list) {
    const pausing = /\b(?:on hold|on pause|paused|taking a break from|took a break from|(?:put|set) (?:\w+ ){1,5}aside(?: for now)?)\b/.test(sentence) && !/\b(?:not|isn't|no longer) (?:on hold|paused)\b/.test(sentence);
    const leaving = said(sentence, "gave up(?: on)?|have given up|given up|giving up(?: on)?|decided not to(?: \\w+)?|decided to (?:stop|quit|drop|let go of)|quit|dropped out|let go of|abandoned|stopped working on");
    if (leaving) found.add("Abandoned");
    if (pausing) found.add("Paused");
    if (notDone.test(sentence) || said(sentence, "(?:(?:still|currently|busy|slowly) )*(?:working|building|writing|reading|learning|studying|training|preparing|making|designing|redesigning|developing|practising|practicing)|started (?:working|learning|building|writing|reading|training|studying|a|my|the)|(?:have )?been (?:working|learning|building|writing|studying|training|practising|practicing)") || new RegExp(`^${topic}(?: is|'s| are) (?:still )?(?:in progress|ongoing|under way|underway|coming along)`).test(sentence)) found.add("In progress");
    if (doneTopic.test(sentence)) { found.add("Completed"); if (sentence.split(" ").length <= 8) closing.push(sentence); }
    if (kind === "Achievement" && said(sentence, finishing) && !everyday.test(sentence)) found.add("Completed");
  }
  if (found.size === 1) return { status: [...found][0], options: [], closing };
  return { options: [...found], closing: [] };
}

/** "the company website" from "finished redesigning the company website last friday". */
function objectOf(sentence: string): string {
  const match = sentence.match(new RegExp(`\\b(?:finished|completed|wrapped up|launched|shipped|delivered|published|released|submitted|working on|worked on|building|redesigning)(?: \\w+ing)? (?:the|our|my|a|an|their|this) ([\\w-]+(?: [\\w-]+){0,3}?)(?= (?:last|this|on|yesterday|today|for|with|and|at|in|by|after|before|because|which|that|from|to|of|now|finally|so|but)\\b|[,.;:!?]|$)`));
  return match?.[1] ?? "";
}
const plainWords = /^(?:whole|entire|same|first|second|last|next|new|final|big|small|current|other|old|main|a|an|the|this|that|my|our|school|side|group|personal|work|client'?s?)$/;
const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);
const inText = (text: string, name: string) => name.trim().length > 2 && new RegExp(`(?<![\\p{L}\\p{N}])${name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "iu").test(text);

function readProject(text: string, list: string[], known: KnownNames, work: boolean): string[] {
  const own = known.projects.filter(item => inText(text, item.name)).map(item => item.name);
  // "Website redesign" is meant when both it and "Website" are projects.
  const longest = own.filter(name => !own.some(other => other !== name && inText(other, name)));
  if (longest.length) return longest;
  const called = text.match(/\bproject (?:is )?(?:called|named) ["“]?([\p{L}\p{N}][\p{L}\p{N}'& -]{1,50}?)["”]?(?= (?:and|for|last|which|that|with|on|is|was|yesterday|today|this)\b|[,.;:!?"”]|$)/iu)?.[1];
  if (called) return [capital(called.trim())];
  const proper = text.match(/\bProject ((?:[A-Z][\w'-]*|\d+)(?: [A-Z][\w'-]*)?)/)?.[1];
  if (proper && !/^(?:I|We|The|It|And|But)$/.test(proper)) return [`Project ${proper}`];
  const named = text.match(/\b(?:the|our|my) ((?:[\w'-]+ ){1,3})project\b/i)?.[1].trim();
  if (named && !named.toLowerCase().split(" ").some(word => plainWords.test(word))) return [capital(named)];
  // "The project" by itself means what was just talked about.
  if (work && /\b(?:the|this) project\b/i.test(text)) { const thing = list.map(objectOf).find(Boolean); if (thing && !/^(?:project|work|job|task)$/.test(thing)) return [capital(thing)]; }
  return [];
}
function readClient(text: string, known: KnownNames, projects: string[]): string[] {
  const own = known.clients.filter(name => inText(text, name));
  if (own.length) return own;
  // Only a name written as a name. "My client was happy" does not say who.
  const called = text.match(/\b(?:[Mm]y |[Oo]ur |[Tt]he |a |[Nn]ew )*[Cc]lient,? (?:(?:is |was )?(?:called |named ))?((?:[A-Z][\p{L}\p{N}'&-]*)(?: (?:[A-Z&][\p{L}\p{N}'&-]*))*)/u)?.[1];
  if (called && !/^(?:I|We|The|It|And|But|They|He|She)$/.test(called)) return [called];
  const project = projects.length === 1 ? known.projects.find(item => item.name === projects[0]) : undefined;
  return project?.client ? [project.client] : [];
}

function readSkills(text: string, list: string[], known: KnownNames): { sure: string[]; maybe: string[] } {
  // Somebody else's skill, or one that is only wished for or lacking, is not evidence.
  const own = list.filter(sentence => (mine.test(sentence) || /\b(?:i|we|my|our)\b/.test(sentence) || !/^(?:my|his|her|their|he|she|they|you)\b/.test(sentence)) && !/^(?:my \w+|he|she|they|his \w+|her \w+) (?!and i\b)/.test(sentence));
  const affirmed = own.filter(sentence => !/\b(?:not|never|don't|didn't|can't|couldn't|haven't|bad at|struggle with)\b/.test(sentence));
  const wish = (sentence: string) => said(sentence, wanting) || said(sentence, wondering) || /\b(?:i|we)(?:'ll| will| should| need to)\b/.test(sentence);
  const sure: string[] = [], maybe: string[] = [];
  for (const sentence of affirmed) {
    const into = wish(sentence) ? maybe : sure;
    for (const name of known.skills) if (inText(sentence, name)) into.push(name);
    for (const [words, name] of skillWords) if (words.test(sentence)) into.push(known.skills.find(item => item.toLowerCase() === name.toLowerCase()) ?? name);
    const studied = sentence.match(/\b(?:learn(?:ed|t|ing)?|studied|studying|practi[sc](?:ed|ing)|better at|good at|improved my)(?: (?:a lot|a bit|a little|more|some|much|something|lots))*(?: about)? (?!how\b|that\b|to\b|why\b|what\b|if\b|it\b|from\b|at\b|with\b|for\b|in\b|on\b|the\b|a\b|an\b|my\b|this\b)([\w-]+(?: [\w-]+){0,2}?)(?= (?:and|while|when|because|from|with|at|in|on|for|so|last|this|today|yesterday|by|through|skills?|every|since|but|which|as)\b|[,;:]|$)/)?.[1];
    if (studied && !/^(?:much|things|stuff|lessons?|new|hard|together|again|myself|everything|nothing|anything|better)\b/.test(studied)) maybe.push(capital(studied));
  }
  const names = uniqueNames(sure);
  return { sure: names.slice(0, maxSkills), maybe: uniqueNames(maybe).filter(name => !names.some(item => item.toLowerCase() === name.toLowerCase() || inText(item, name) || inText(name, item))).slice(0, 5) };
}

type DayRole = "date" | "startDate" | "targetDate";
const soon = /\b(?:will|'ll|going to|gonna|want to|would like to|'d like to|plan to|planning to|hope to|need to|have to|must|should|intend to|aim to|due|deadline|promised|committed|decided to|agreed to|(?:i'm|we're|i am|we are) (?:starting|beginning|meeting|seeing|visiting|launching|leaving|moving|having)|(?:i|we) (?:start|begin|leave|move)|(?:it|which|that|course|job) (?:starts|begins))\b/;
function dayRole(sentence: string, mention: SpokenDate, ahead: boolean): DayRole {
  const lead = sentence.slice(Math.max(0, mention.start - 40), mention.start) + mention.words.toLowerCase();
  if (ahead && !/\b(?:starts?|starting|begins?|beginning)\b[^.]*$/.test(lead)) return "targetDate";
  if (/\b(?:due|deadline is|deadline|by|until|before)\b(?: \w+)?(?: \w+)?$/.test(lead.replace(/ [^ ]*$/, "")) && ahead) return "targetDate";
  if (/\b(?:started|starts?|starting|began|begins?|since|from)\b[^,.]*$/.test(lead)) return "startDate";
  return "date";
}

/** Reads what it can from a transcript, on the device and without any AI. The same words always give the same answer. */
export function extract(transcript: string, today: string, known: KnownNames = noNames): Suggestions {
  const text = transcript.replace(/\s+/g, " ").trim();
  if (!text) return nothingSuggested;
  const spoken = sentences(text);
  const list = spoken.map(bare);
  const { kind, options: kindOptions } = readKind(list);
  const { status, options: statusOptions, closing } = readStatus(list, kind);
  const found: Suggestions = { fields: {}, skills: [], choices: [], maybeSkills: [], vagueDate: "" };
  const { fields, choices } = found;
  if (kind) fields.kind = kind; else if (kindOptions.length > 1) choices.push({ field: "kind", options: kindOptions, heard: "" });
  if (status) fields.status = status; else if (statusOptions.length > 1) choices.push({ field: "status", options: statusOptions, heard: "" });

  // Dates, each with what it is about. One that is about somebody's plan or a different thing never becomes the entry's day.
  const days: Record<DayRole, { days: string[]; words: string }[]> = { date: [], startDate: [], targetDate: [] };
  /** Days on which something happened to somebody else, or to something the person has. */
  const others: SpokenDate[] = [];
  spoken.forEach((sentence, i) => {
    const plain = sentence.toLowerCase().replace(/’/g, "'");
    // "We recorded it yesterday and will publish it on Friday" is about two times, so each is read with the words around it.
    const near = (at: SpokenDate) => `${plain.slice(0, at.start).split(/[,;]| and | but | then /).at(-1)}${plain.slice(at.start, at.end)}${plain.slice(at.end).split(/[,;.]| and | but | then /)[0]}`;
    const aheadAt = (at: SpokenDate) => soon.test(near(at)) || (soon.test(plain) && /\b(?:by|until|due|before)\b/.test(near(at)));
    for (const first of spokenDates(sentence, today)) {
      const ahead = aheadAt(first);
      const mention = ahead ? spokenDates(sentence, today, true).find(item => item.start === first.start) ?? first : first;
      if (!mention.days.length) { if (!ahead) found.vagueDate ||= mention.words.trim(); continue; }
      if (ahead && mention.days.every(day => day < today)) { days.date.push(mention); continue; }
      const role = dayRole(plain, mention, ahead);
      if (role === "date" && !mine.test(list[i]) && /^(?:my|his|her|their|he|she|they)\b/.test(list[i])) { others.push(mention); continue; }
      days[role].push(mention);
    }
  });
  for (const role of ["date", "startDate", "targetDate"] as const) {
    const all = [...new Set(days[role].flatMap(item => item.days))];
    if (all.length === 1) fields[role] = all[0];
    // The first sentence says what the entry is about, so its day comes before days mentioned later.
    else if (all.length > 1 && role === "date") choices.push({ field: "date", options: all.slice(0, 3), heard: days[role].map(item => item.words.trim()).join(", ") });
  }
  // "My proposal was approved yesterday" may or may not be about the entry's day, so the person is asked.
  const otherDays = [...new Set(others.flatMap(item => item.days))];
  if (otherDays.length && !days.date.length) choices.push({ field: "date", options: otherDays.slice(0, 3), heard: others.map(item => item.words.trim()).join(", ") });
  if (fields.date) found.vagueDate = "";
  // Something that is planned has no day on which it happened.
  if ((kind === "Intention" || kind === "Commitment") && fields.date && fields.date > today) { fields.targetDate ??= fields.date; delete fields.date; }
  if (fields.startDate && fields.targetDate && fields.targetDate < fields.startDate) { delete fields.startDate; delete fields.targetDate; }

  const leaning = areaOf(text);
  const projects = readProject(text, list, known, leaning === "Work");
  if (projects.length === 1) fields.project = projects[0]; else if (projects.length) choices.push({ field: "project", options: projects.slice(0, 4), heard: "" });
  const clients = readClient(text, known, projects);
  if (clients.length === 1) fields.client = clients[0]; else if (clients.length) choices.push({ field: "client", options: clients.slice(0, 4), heard: "" });
  const knownArea = known.projects.find(item => item.name === fields.project)?.area ?? (fields.client ? "Work" : undefined);
  const area = leaning === "both" ? undefined : leaning || knownArea;
  if (area) fields.area = area; else if (leaning === "both") choices.push({ field: "area", options: ["Work", "Personal"], heard: "" });

  const skills = readSkills(text, list, known);
  found.skills = skills.sure; found.maybeSkills = skills.maybe;
  const main = Math.max(0, list.findIndex((item, i) => item.split(" ").length > 1 && !closing.includes(list[i])));
  const { title, whole } = momentTitle(spoken[main], today);
  if (title) fields.title = title;
  // The title already says its own sentence, and the status says that it is done. Everything else stays as it was spoken.
  const rest = spoken.filter((_, i) => !(i === main && whole) && !closing.includes(list[i])).join(" ");
  if (rest) fields.note = rest;
  return found;
}
