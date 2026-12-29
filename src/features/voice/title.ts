import { maxTitle, nameFromWords } from "../capture/naming.ts";
import { spokenDates } from "./spokenDates.ts";

const unusual: Record<string, string> = { writing: "wrote", building: "built", making: "made", reading: "read", running: "ran", teaching: "taught", drawing: "drew", sewing: "sewed", growing: "grew", doing: "did", putting: "put", setting: "set", giving: "gave", taking: "took", rewriting: "rewrote", rebuilding: "rebuilt", choosing: "chose", selling: "sold", buying: "bought", leading: "led", shooting: "shot", cutting: "cut", knitting: "knitted", planning: "planned", mapping: "mapped", shopping: "shopped", editing: "edited", swimming: "swam", hanging: "hung", laying: "laid", digging: "dug", getting: "got", holding: "held", going: "went", paying: "paid", training: "trained", learning: "learned", reviewing: "reviewed" };
/** The words of "finished …ing" that can be put in the past with certainty. Others stay as they were said. */
const regular = /^(?:re)?(?:design|paint|clean|record|repair|plant|develop|test|cook|assembl|organis|organiz|decorat|translat|creat|updat|renovat|updat|prepar|produc|revis|migrat|analys|analyz|animat|install|sort|pack|fix|colour|illustrat|draft|print|cod|bak|mov|restor|research|audit|document|polish|publish)ing$/;
function past(word: string): string {
  if (unusual[word]) return unusual[word];
  return regular.test(word) ? `${word.slice(0, -3)}ed` : "";
}
const lead = /^(?:(?:so|okay|ok|well|um+|uh+|erm|yeah|yes|and|but|then|also|basically|anyway|right|hi|hello|hey persona|hey|you know|i mean|i think|i guess|finally|recently|i just wanted to say(?: that)?)\b[,.]?\s*)+/i;
const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/** A short name for the sentence that says what it is about. `whole` is set when nothing of the sentence is lost by it. */
export function momentTitle(sentence: string, today: string): { title: string; whole: boolean } {
  let words = sentence.replace(/’/g, "'").replace(/[.!?…]+$/, "").replace(/\b(?:um+|uh+|erm)\b,? ?/gi, "").trim();
  // The day has its own place in an entry, so it is taken out where the sentence reads the same without it.
  for (const mention of spokenDates(words, today).reverse()) {
    if (!mention.days.length) continue;
    const [head, tail] = [words.slice(0, mention.start).trimEnd(), words.slice(mention.end).trimStart()];
    // "Today was hard" needs its first word.
    if (!head && /^(?:is|was|has|had|felt|went)\b/.test(tail)) continue;
    if (!tail || /^[,;]|^(?:and|with|at|in)\b/.test(tail)) words = `${head.replace(/ (?:on|by)$/i, "")} ${tail}`.replace(/ ([,;])/g, "$1").trim();
    else if (!head || lead.test(`${head} `) && !head.replace(lead, "").trim()) words = tail.replace(/^, ?/, "");
  }
  words = words.replace(lead, "").replace(/\s+/g, " ").replace(/[,;]$/, "").trim();
  const starting = words;
  const cut = (pattern: RegExp, by = "") => { const next = words.replace(pattern, by); const changed = next !== words; words = next; return changed; };
  const aux = "(?:i|we)(?:'ve| have)?(?: (?:finally|just|recently|also|already|successfully|actually|eventually|officially))*";
  const gerund = words.match(new RegExp(`^(?:${aux} )?(?:(?:finally|just) )?(?:finished|completed|wrapped up) (\\w+ing)\\b`, "i"));
  const did = gerund && past(gerund[1].toLowerCase());
  if (gerund && did) words = `${did}${words.slice(gerund[0].length)}`;
  else if (!cut(/^(?:i|we)(?:'d| would)? (?:really )?(?:want|like|love|hope|plan|intend|aim) to (?:know more about |learn more about )?/i) && !cut(/^(?:i'm|i am|we're|we are) (?:really |very |so )?(?:planning to|planning on|hoping to|going to|thinking (?:of|about)|curious about|interested in|fascinated by) /i) && !cut(/^(?:i|we)(?:'ve| have)? (?:promised|committed|decided|agreed) to /i) && !cut(/^(?:i|we)(?:'ve| have) been (?=\w+ing\b)/i) && !cut(/^(?:i'm|i am|we're|we are) (?=(?:still |currently )?\w+ing\b)/i)) cut(new RegExp(`^${aux} (?=[a-z]+(?:ed|t|n|d|m|e|w|g|k)?\\b)(?!am\\b|was\\b|were\\b|will\\b|can\\b|need\\b|think\\b|don't\\b|didn't\\b|never\\b|feel\\b|felt\\b)`, "i"));
  // A second statement has its own place in the note.
  const comma = words.search(/(?:, (?:and|but|so|which|because|then)|,| and (?:then )?(?:i|we)| because| so that| but) /i);
  let whole = true;
  if (comma > 14 && words.length > 60) { words = words.slice(0, comma); whole = false; }
  words = capital(words.trim());
  if (words.length > maxTitle) return { title: nameFromWords(capital(starting)).title, whole: false };
  return { title: words, whole };
}
