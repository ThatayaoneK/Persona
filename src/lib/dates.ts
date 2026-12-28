/** Dates are stored as YYYY-MM-DD and months as YYYY-MM, both in the device's own calendar. */
export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export const todayKey = () => toDateKey(new Date());
export const monthOf = (dateKey: string) => dateKey.slice(0, 7);

export function fromDateKey(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}
export function isDateKey(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && toDateKey(fromDateKey(value)) === value;
}
export function addMonths(month: string, count: number): string {
  const [year, index] = month.split("-").map(Number);
  return toDateKey(new Date(year, index - 1 + count, 1, 12)).slice(0, 7);
}
/** The language and order dates are written in: the device's own when it is English, because Persona is. */
const own = new Intl.DateTimeFormat().resolvedOptions().locale;
export const locale = /^en\b/i.test(own) ? own : "en-GB";
/** The names of the months, in order. */
export const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;
/** "March 2026", or "2026" for a whole year. */
export const monthLabel = (month: string) => month.length === 4 ? month : `${monthNames[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
export const longDate = (key: string) => fromDateKey(key).toLocaleDateString(locale, { weekday: "long", month: "long", day: "numeric" });
export const fullDate = (key: string) => fromDateKey(key).toLocaleDateString(locale, { weekday: "long", year: "numeric", month: "long", day: "numeric" });
export function shortDate(key: string): string {
  const date = fromDateKey(key);
  const thisYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString(locale, { month: "short", day: "numeric", ...(thisYear ? {} : { year: "numeric" }) });
}
/** A moment, such as when something was recorded. */
export const momentLabel = (at: string | number) => new Date(at).toLocaleString(locale, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
/** Weeks of a month, Sunday first, with null for days outside it. */
export function monthGrid(month: string): (string | null)[][] {
  const first = fromDateKey(`${month}-01`);
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells: (string | null)[] = [...Array<null>(first.getDay()).fill(null), ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}
/** Minutes after midnight, as a clock time. */
export function timeLabel(at: number): string {
  const hour = Math.floor(at / 60);
  return `${hour % 12 || 12}:${String(at % 60).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}
