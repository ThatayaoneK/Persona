import { fromDateKey, isDateKey, monthNames, toDateKey } from "../../lib/dates.ts";

/** A time that was mentioned. `days` has one day when it is clear, two when it can be meant either way, and none when no day was said. */
export type SpokenDate = { start: number; end: number; words: string; days: string[] };

const weekdays = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const numbers = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const ordinals = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth", "eighteenth", "nineteenth", "twentieth", "twenty[- ]first", "twenty[- ]second", "twenty[- ]third", "twenty[- ]fourth", "twenty[- ]fifth", "twenty[- ]sixth", "twenty[- ]seventh", "twenty[- ]eighth", "twenty[- ]ninth", "thirtieth", "thirty[- ]first"];
const addDays = (key: string, count: number) => { const day = fromDateKey(key); day.setDate(day.getDate() + count); return toDateKey(day); };
/** Weeks start on Monday here, because "last Friday" is about the week before this one. */
const weekPlace = (key: string) => (fromDateKey(key).getDay() + 6) % 7;

const months = monthNames.map(name => name.toLowerCase());
const monthWord = `(${months.map(name => name === "september" ? "sept(?:ember)?|sep" : name === "may" ? "may" : `${name.slice(0, 3)}(?:${name.slice(3)})?`).join("|")})(?:\\.(?= \\d))?`;
const dayWord = `(?:the )?(\\d{1,2}(?:st|nd|rd|th)?|${[...ordinals].slice(1).reverse().join("|")})`;
const year = "(?:,? (\\d{4}))?";
const monthNumber = (word: string) => months.findIndex(name => name.startsWith(word.slice(0, 3))) + 1;
const dayNumber = (word: string) => /^\d/.test(word) ? parseInt(word, 10) : ordinals.findIndex((item, i) => i > 0 && new RegExp(`^${item}$`).test(word));
const keyOf = (y: number, m: number, d: number) => { const key = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`; return isDateKey(key) ? key : ""; };

/** `ahead` is set when the words around it are about something still to come. */
export function spokenDates(text: string, today: string, ahead = false): SpokenDate[] {
  const said = text.toLowerCase().replace(/’/g, "'");
  const found: SpokenDate[] = [];
  const look = (pattern: string, days: (match: RegExpMatchArray) => (string | "")[] | null) => {
    for (const match of said.matchAll(new RegExp(`\\b(?:${pattern})(?![\\w])`, "g"))) {
      const start = match.index, end = start + match[0].length;
      if (found.some(item => start < item.end && end > item.start)) continue;
      const list = days(match);
      if (list) found.push({ start, end, words: text.slice(start, end), days: [...new Set(list.filter(Boolean))] });
    }
  };
  const exact = (count: number) => () => [addDays(today, count)];
  look("(?:the )?day before yesterday", exact(-2));
  look("(?:the )?day after tomorrow", exact(2));
  look("yesterday(?: (?:morning|afternoon|evening|night))?|last night", exact(-1));
  look("tomorrow(?: (?:morning|afternoon|evening|night))?", exact(1));
  look("earlier today|today|this (?:morning|afternoon|evening)|tonight", exact(0));
  look(`(\\d{1,3}|an?|${numbers.slice(1).join("|")}) days? ago`, match => { const word = match[1]; const count = /^\d/.test(word) ? Number(word) : /^an?$/.test(word) ? 1 : numbers.indexOf(word); return [addDays(today, -count)]; });

  // The year that was left out is the one that fits: the latest such day for something that happened, the next one for a plan.
  const withoutYear = (month: number, day: number) => {
    const now = Number(today.slice(0, 4));
    const near = [now - 4, now - 3, now - 2, now - 1, now, now + 1, now + 2, now + 3, now + 4].map(y => keyOf(y, month, day)).filter(Boolean);
    return ahead ? near.find(key => key >= today) ?? "" : near.filter(key => key <= today).at(-1) ?? "";
  };
  const named = (day: string, month: string, y?: string) => { const [m, d] = [monthNumber(month), dayNumber(day)]; return [y ? keyOf(Number(y), m, d) : withoutYear(m, d)]; };
  look(`(?:on )?(?:(?:${weekdays.join("|")}),? )?${dayWord}(?: of)? ${monthWord}${year}`, match => named(match[1], match[2], match[3]));
  look(`(?:on )?(?:(?:${weekdays.join("|")}),? )?${monthWord} ${dayWord}${year}`, match => named(match[2], match[1], match[3]));
  look("(\\d{4})-(\\d{2})-(\\d{2})", match => [keyOf(Number(match[1]), Number(match[2]), Number(match[3]))]);
  // Countries write this in two orders, so both are offered unless only one of them exists.
  look("(\\d{1,2})[/.](\\d{1,2})[/.](\\d{4})", match => { const [a, b, y] = match.slice(1).map(Number); return [keyOf(y, b, a), keyOf(y, a, b)]; });
  look(`(?:on )?the (\\d{1,2}(?:st|nd|rd|th))(?=$|[,.;!?]| (?:and|but|i|we|at|with|because|so)\\b)`, match => {
    const day = dayNumber(match[1]); const [y, m] = today.split("-").map(Number);
    const near = [-2, -1, 0, 1, 2].map(step => { const at = new Date(y, m - 1 + step, 1, 12); return keyOf(at.getFullYear(), at.getMonth() + 1, day); }).filter(Boolean);
    return [ahead ? near.find(key => key >= today) ?? "" : near.filter(key => key <= today).at(-1) ?? ""];
  });
  look(`(?:(?:on|by|until|before) )?(?:(last|this past|this coming|this|next|the) )?(${weekdays.join("|")})(?: (?:morning|afternoon|evening|night))?`, match => {
    const which = match[1] ?? ""; const day = weekdays.indexOf(match[2]); const now = fromDateKey(today).getDay();
    const back = (now - day + 7) % 7 || 7, forward = (day - now + 7) % 7 || 7;
    const [before, after] = [addDays(today, -back), addDays(today, forward)];
    if (which === "this past") return [before];
    if (which === "this coming") return [after];
    if (which === "last") return back <= weekPlace(today) ? [before, addDays(before, -7)] : [before];
    if (which === "next") return forward <= 6 - weekPlace(today) ? [after, addDays(after, 7)] : [after];
    if (which === "this") return [addDays(today, (day + 6) % 7 - weekPlace(today))];
    if (day === now) return [today, ahead ? after : before];
    return [ahead ? after : before];
  });
  look("(?:on )?christmas day", () => [withoutYear(12, 25)]);
  // Times without a day. Saying which one is left to the person.
  look(`(?:over |during |earlier |sometime )?(?:the )?(?:last|this|next|this past|past|previous) (?:few |couple of )?(?:week|weekend|month|year|spring|summer|autumn|fall|winter|days|weeks|months|years)`, () => []);
  look(`(?:about |around |over |almost )?(?:\\d+|an?|a few|a couple of|several|some|many|${numbers.slice(1).join("|")}) (?:week|month|year)s? ago`, () => []);
  look(`(?:a few|a couple of|several|some) days ago|(?:a|some) (?:while|time) (?:ago|back)|the other day|recently|lately`, () => []);
  look(`(?:in |during |since |by )(?:early |late |mid-?)?${monthWord}${year}`, () => []);
  look("(?:in |during |since |by )(?:19|20)\\d{2}", () => []);
  return found.sort((a, b) => a.start - b.start);
}
