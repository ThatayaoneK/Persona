export const maxLinks = 20;
/** A web address the way a browser writes it, or null when it is not one. Only web pages, so a link can never run anything. */
export function toLink(typed: string): string | null {
  const value = typed.trim();
  if (!value || /\s/.test(value)) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`);
    return (url.protocol === "https:" || url.protocol === "http:") && url.hostname.includes(".") && !url.username && url.href.length <= 2000 ? url.href : null;
  } catch { return null; }
}
/** Short enough to read in a list. */
export const linkLabel = (link: string) => link.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
