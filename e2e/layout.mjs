// Looks at every screen at five widths, for anything that does not fit: node e2e/layout.mjs [address] [folder for pictures] [widths]
// Without an address it serves the exported website. It only writes made-up entries to a throwaway browser profile.
import { mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { strToU8, zipSync } from "fflate";
import { chromium } from "playwright";

const heights = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 };
/** All five, or those named, such as 390,768. */
const widths = Object.fromEntries(Object.entries(heights).filter(([width]) => !process.argv[4] || process.argv[4].split(",").includes(width)));
const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".png": "image/png", ".woff2": "font/woff2", ".ttf": "font/ttf", ".webmanifest": "application/manifest+json" };
const isFile = path => statSync(path, { throwIfNoEntry: false })?.isFile();
// A plain static host, without the isolation headers some hosts cannot send.
const server = createServer((request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, "http://x").pathname));
  const file = [path, `${path}.html`, join(path, "index.html"), path.startsWith("/entry/") ? "/entry/[id].html" : "/+not-found.html"].map(item => join(dist, item)).find(isFile);
  response.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
});
const online = process.argv[2]?.replace(/\/$/, "");
if (!online) await new Promise(resolve => server.listen(0, resolve));
const site = online || `http://localhost:${server.address().port}`;
const pictures = process.argv[3];
if (pictures) mkdirSync(pictures, { recursive: true });

/** Made-up entries, some with words too long for a narrow screen. */
function backup() {
  const year = new Date().getFullYear();
  const day = back => new Date(Date.now() - back * 86400000).toISOString().slice(0, 10);
  let count = 0;
  const entry = (date, title, area, kind, status, more = {}) => ({ id: `e${++count}`, title, note: "", area, kind, status, progress: status === "Completed" ? 100 : status === "In progress" ? 40 : 0, date, history: [{ id: `h${count}`, date, text: "Added" }], updatedAt: `${date}T10:00:00.000Z`, startDate: "", targetDate: "", completedDate: status === "Completed" ? date : "", plannedMonths: [], project: "", client: "", links: [], related: [], extra: {}, ...more });
  const long = "Presented the whole of the redesigned appointment and reminder journey to the leadership team in Francistown";
  const entries = [
    entry(day(1), "Sunday lunch with my cousins", "Personal", "Activity", "Completed", { note: "We cooked together and stayed at the table until dark.", extra: { threads: ["t1"], milestone: true } }),
    entry(day(2), long, "Work", "Achievement", "Completed", { note: `${long}. `.repeat(6), project: "Internationalisation-and-accessibility-programme", client: "Department of Telecommunications and Infrastructure", links: ["https://example.com/a-very-long-address/that-goes-on/and-on/without-a-single-space/anywhere/in-it"], related: ["e1"], startDate: day(40), targetDate: day(3), extra: { threads: ["t1", "t2"], skills: ["Telecommunicationsinfrastructuremanagement", "Listening", "Public speaking"] } }),
    entry(day(4), "Pneumonoultramicroscopicsilicovolcanoconiosis-research", "Personal", "Learning", "In progress", { extra: { skills: ["Reading"] } }),
    entry(day(6), "Finish the portfolio website", "Work", "Commitment", "In progress", { targetDate: day(-9), plannedMonths: [day(0).slice(0, 7)], project: "Portfolio" }),
    entry(day(20), "Learn to swim properly", "Personal", "Intention", "Planned", { targetDate: day(5), plannedMonths: [day(0).slice(0, 7), day(31).slice(0, 7)] }),
    entry(day(8), "A thought I have not placed yet", "Personal", "Activity", "Completed", { extra: { unsorted: true } }),
    entry(day(9), "Film photography", "Personal", "Interest", "Planned"),
    entry(day(33), "Call my grandmother every week", "Personal", "Commitment", "In progress", { plannedMonths: [day(31).slice(0, 7)] }),
    ...Array.from({ length: 24 }, (_, i) => entry(`${year - 1 - (i % 2)}-${String(1 + (i % 12)).padStart(2, "0")}-1${i % 9}`, ["Morning run by the dam", "Client workshop", "Finished a 10 km race", "How to price a project"][i % 4], i % 4 % 2 ? "Work" : "Personal", ["Activity", "Activity", "Achievement", "Learning"][i % 4], "Completed", i % 4 % 2 ? { project: "Booking app" } : {})),
    { ...entry(day(60), "Learning to live in a new city, one season after another", "Personal", "Activity", "Completed", { extra: { thread: true }, note: "How it began, and where it led." }), id: "t1" },
    { ...entry(day(50), "Speaking in public", "Personal", "Activity", "Completed", { extra: { thread: true } }), id: "t2" },
  ];
  const reflections = [{ month: day(0).slice(0, 7), note: "This month I noticed how much calmer I am with a plan.", updatedAt: new Date().toISOString() }, { month: `${year - 1}-06`, note: "A slower month, and a good one.", updatedAt: new Date().toISOString() }];
  const image = readFileSync(new URL("../public/icon-512.png", import.meta.url));
  const voice = [{ id: "f1", name: "a photograph with a rather long file name from the family lunch on Sunday.png", entryId: "e1", recordedAt: new Date().toISOString(), durationMs: 0, mimeType: "image/png", file: "files/f1.png" }];
  return Buffer.from(zipSync({ "files/f1.png": image, "archive.json": strToU8(JSON.stringify({ format: "persona-archive", version: 2, exportedAt: new Date().toISOString(), entries, reflections, voice })) }));
}

/** Runs in the page. Says what sticks out, is cut off, or lies on top of something else. */
function faults() {
  const found = new Set();
  const wide = document.documentElement.clientWidth;
  const name = element => `${element.getAttribute("aria-label") || element.innerText?.trim().slice(0, 50) || element.tagName}`.replace(/\s+/g, " ");
  if (document.documentElement.scrollWidth > wide + 1) found.add(`the page scrolls sideways, ${document.documentElement.scrollWidth} px wide`);
  const shown = [...document.querySelectorAll("#root *")].filter(element => element.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !element.closest("[aria-hidden=true]") && element.getClientRects().length);
  for (const element of shown) {
    const box = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    if (!box.width || !box.height) continue;
    if (/auto|scroll/.test(style.overflowX) && element.scrollWidth > element.clientWidth + 1) found.add(`"${name(element)}" scrolls sideways, ${element.scrollWidth} in ${element.clientWidth} px`);
    if (box.right > wide + 1 || box.left < -1) found.add(`"${name(element)}" reaches past the edge, ${Math.round(box.left)} to ${Math.round(box.right)}`);
    const words = [...element.childNodes].some(node => node.nodeType === 3 && node.data.trim());
    if (words && element.scrollWidth > element.clientWidth + 1 && style.display !== "inline") found.add(`the words "${name(element)}" are cut off or spill out, ${element.scrollWidth} in ${element.clientWidth} px`);
    // Words that leave the box they belong to, such as a button that is too narrow.
    const button = words && element.closest("button, a, [role=button], [role=radio], [role=tab], [role=checkbox]");
    if (button) { const frame = button.getBoundingClientRect(); if (box.right > frame.right + 1 || box.left < frame.left - 1) found.add(`"${name(element)}" is wider than its button`); }
  }
  const pressed = shown.filter(element => element.matches("button, a, input, textarea, [role=button], [role=radio], [role=checkbox], [role=switch], [role=tab]"));
  const main = [...document.querySelectorAll("[role=main]")].pop();
  const inside = pressed.filter(element => main?.contains(element) && getComputedStyle(element.closest("[style*=sticky]") ?? element).position !== "sticky");
  for (const [i, one] of inside.entries()) for (const other of inside.slice(i + 1)) {
    if (one.contains(other) || other.contains(one)) continue;
    // The button that shows a password sits inside its field on purpose.
    if (one.matches("input") && one.parentElement === other.parentElement) continue;
    const [a, b] = [one.getBoundingClientRect(), other.getBoundingClientRect()];
    if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) found.add(`"${name(one)}" and "${name(other)}" overlap`);
  }
  return [...found];
}

const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "persona-layout-")), { viewport: { width: 390, height: 844 }, colorScheme: "light" });
context.setDefaultTimeout(20_000);
const page = await context.newPage();
const shown = (role, options) => page.getByRole(role, options).filter({ visible: true }).first();
const problems = [];
page.on("pageerror", error => problems.push(`${where}: ${error.message}`));
let where = "opening";
let looks = 0;
/** Looks at the screen in view at every width. */
async function look(name, only = Object.keys(widths)) {
  for (const width of only) {
    await page.setViewportSize({ width: Number(width), height: widths[width] });
    await page.waitForTimeout(350);
    where = `${name} at ${width}`; looks++;
    for (const fault of await page.evaluate(faults)) problems.push(`${where}: ${fault}`);
    if (!pictures) continue;
    // The whole length of the page, up to three screens, drawn in one picture.
    const height = await page.evaluate(() => { const main = [...document.querySelectorAll("[role=main]")].filter(item => item.getClientRects().length).pop(); return main ? main.scrollHeight - main.clientHeight : 0; });
    if (height > 0) { await page.setViewportSize({ width: Number(width), height: Math.min(widths[width] * 3, widths[width] + height) }); await page.waitForTimeout(200); }
    await page.screenshot({ path: join(pictures, `${width}-${name.replace(/[^a-z]+/gi, "-")}.jpg`), type: "jpeg", quality: 70 });
  }
}
/** Some steps look different on a phone and on a computer, so they start again at each width. */
async function lookAfter(name, path, act) {
  for (const width of Object.keys(widths)) {
    where = `${name} at ${width}`;
    await page.setViewportSize({ width: Number(width), height: widths[width] });
    await page.goto(site + path);
    await act(Number(width));
    await look(name, [width]);
  }
}
try {
  await page.goto(site);
  await shown("button", { name: "Start without an account" }).waitFor();
  await page.evaluate(() => document.fonts.ready);
  await look("first screen");
  if (await shown("button", { name: "Sign in" }).isVisible()) {
    await lookAfter("sign in", "/", async () => { await shown("button", { name: "Sign in" }).click(); await page.getByLabel("Email").fill("not-an-address"); await shown("button", { name: "Sign in" }).click(); });
    await lookAfter("create account", "/", async () => { await shown("button", { name: "Create an account" }).click(); await page.getByLabel("Display name").waitFor(); });
    await lookAfter("warning", "/", async () => { await shown("button", { name: "Start without an account" }).click(); });
    await shown("button", { name: "Continue without an account" }).click();
  } else await shown("button", { name: "Start without an account" }).click();
  await shown("button", { name: "Open my archive" }).waitFor();
  await look("welcome");
  await shown("button", { name: "Open my archive" }).click();
  await shown("heading", { name: /Welcome/ }).waitFor();
  await look("empty overview");

  where = "restoring a backup";
  await page.goto(`${site}/backup`);
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), shown("button", { name: "Choose a backup file" }).click()]);
  await chooser.setFiles({ name: "made-up.zip", mimeType: "application/zip", buffer: backup() });
  await page.getByText(/restored|added/i).filter({ visible: true }).first().waitFor();

  const year = new Date().getFullYear() - 1;
  const screens = { overview: "/", personal: "/personal", work: "/work", timeline: "/timeline", wrapped: "/wrapped", "monthly plan": "/monthly-plan", review: "/review", settings: "/settings", threads: "/threads", thread: "/thread?id=t1", "growth map": "/growth", unsorted: "/unsorted", reminders: "/reminders", voice: "/voice", backup: "/backup", profile: "/profile", "work export": "/export-work", "share wrapped": `/share-wrapped?period=${year}`, account: "/account", "reset password": "/reset-password", "sync review": "/sync-review", "short entry": "/entry/e1", "long entry": "/entry/e2", "open entry": "/entry/e3", "not found": "/nothing/here" };
  for (const [name, path] of Object.entries(screens)) {
    where = name;
    await page.goto(site + path);
    await page.getByRole("main").last().waitFor();
    await page.waitForTimeout(900);
    await look(name);
  }
  await lookAfter("timeline filters", "/timeline", async width => { if (width < 900) await shown("button", { name: "Filters" }).click(); else await shown("radio", { name: String(year) }).click(); });
  await lookAfter("life at a glance", "/timeline", async () => { await shown("radio", { name: "Life at a glance" }).click(); });
  await lookAfter("capture", "/entry/new", async () => { await page.getByLabel("What would you like to remember?").waitFor(); });
  await lookAfter("capture details", "/entry/new?area=Work", async () => { await shown("radio", { name: "Another day" }).click(); await shown("button", { name: "More details" }).click(); });
  await lookAfter("edit entry", "/entry/e2", async () => { await shown("button", { name: "Edit" }).click(); });
  await lookAfter("kept", "/entry/new", async () => { await page.getByLabel("What would you like to remember?").fill("One more moment"); await shown("button", { name: "Save", exact: true }).click(); await shown("button", { name: "Done" }).waitFor(); });
} catch (error) { problems.push(`${where}: ${error.message.split("\n")[0]}`); }
const list = [...new Set(problems)];
if (pictures) writeFileSync(join(pictures, `problems-${process.argv[4] ?? "all"}.txt`), list.join("\n"));
for (const problem of list) console.log(`::error title=Layout::${problem}`);
console.log(`::notice title=Layout::Looked at ${looks} screens and widths on ${online ? "the live website" : "a local copy"}, and found ${list.length} problems.`);
process.exitCode = list.length ? 1 : 0;
await context.close();
if (!online) server.close();
