import { isDateKey, todayKey } from "../../lib/dates.ts";

/** A date of birth from what was typed, or "" while it is not a real one. */
export function toBirthDate(day: string, month: string, year: string, today = todayKey()): string {
  if (!/^\d{1,2}$/.test(day) || !/^\d{1,2}$/.test(month) || !/^\d{4}$/.test(year)) return "";
  const key = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  return isDateKey(key) && year >= "1900" && key <= today ? key : "";
}
