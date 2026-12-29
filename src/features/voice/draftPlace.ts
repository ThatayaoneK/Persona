/** The screen a form was on, read from the name it is kept under: "draft:kind:about:month[:thread][:skill name]", or "draft:" and an entry's id. */
export function draftPlace(draft: string): { id: string; kind?: string; about?: string; month?: string; thread?: string; /** Its name, which never goes in an address. */ skill?: string } {
  const [, place, skill] = draft.replace(/^draft:/, "").match(/^(.*?)(?::skill (.*))?$/s) ?? [];
  const [first = "", ...rest] = (place ?? "").split(":");
  if (!rest.length) return { id: first };
  const parts = { kind: first, about: rest[0], month: rest[1], thread: rest[2], skill };
  return { id: "new", ...Object.fromEntries(Object.entries(parts).filter(([, value]) => value)) };
}
