// Drives the exported website in a real browser: node e2e/website.mjs chromium|firefox|webkit
// Add an address, such as https://example.com, to check a website that is already online.
import { mkdtempSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import * as playwright from "playwright";

const name = process.argv[2] ?? "chromium";
const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".png": "image/png", ".woff2": "font/woff2", ".ttf": "font/ttf", ".webmanifest": "application/manifest+json" };
const isFile = path => statSync(path, { throwIfNoEntry: false })?.isFile();
// A plain static host, without the isolation headers some hosts cannot send.
const server = createServer((request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, "http://x").pathname));
  const file = [path, `${path}.html`, join(path, "index.html"), path.startsWith("/entry/") ? "/entry/[id].html" : "/+not-found.html"].map(item => join(dist, item)).find(isFile);
  response.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
});
const online = process.argv[3]?.replace(/\/$/, "");
if (!online) await new Promise(resolve => server.listen(8099, resolve));
const site = online ?? "http://localhost:8099";

// A lasting profile, because private windows do not keep an archive in every browser.
const context = await playwright[name].launchPersistentContext(mkdtempSync(join(tmpdir(), "persona-")), { viewport: { width: 390, height: 844 }, acceptDownloads: true });
context.setDefaultTimeout(20_000);
const shown = (page, role, options) => page.getByRole(role, options).filter({ visible: true }).first();
/** Saves what was written, and closes the message that it was kept. The address changes last, so a reload before that would open Capture again. */
const save = async page => { await shown(page, "button", { name: "Save", exact: true }).click(); await shown(page, "button", { name: "Done" }).click(); await page.waitForURL(url => !url.pathname.startsWith("/entry/")); };
const words = (page, text) => page.getByText(text).filter({ visible: true }).first();
/** Icons are drawn with a font, which is among the last things to arrive. */
const drawn = page => page.waitForFunction(() => [...document.fonts].some(font => font.family.includes("ionicons") && font.status === "loaded"));
/** How Firefox and WebKit report a download that ended because its page was left. Each step checks what the person would see, so these are only listed. */
const cutShort = /^(?:NetworkError:\s*)?A network error occurred\.$|due to access control checks\.$/;
const problems = [];
let step = "opening";
let page;
const open = async () => { const made = await context.newPage(); made.on("pageerror", error => { if (cutShort.test(error.message)) console.log(`${step}: ${error.message}`); else problems.push(`${step}: ${error.message}`); }); made.on("response", response => { if (response.status() >= 400) console.log(`${response.status()} ${response.url()}`); }); return made; };
try {
  page = await open();
  step = "reaching sign-up on a first visit";
  await page.goto(`${site}/account?mode=create`);
  // A copy built without account settings, as in CI, says so instead of showing the form.
  await shown(page, "heading", { name: "Create your account" }).or(words(page, /Accounts are not set up/)).first().waitFor();
  await page.goto(site);
  await shown(page, "button", { name: "Start without an account" }).click();
  // The warning is only there when an account could have been made instead.
  const go = shown(page, "button", { name: "Continue without an account" });
  const begin = shown(page, "button", { name: "Open my archive" });
  await go.or(begin).first().waitFor();
  const accounts = await go.isVisible();
  if (accounts) await go.click();
  await begin.click();
  if (accounts) await shown(page, "button", { name: /You are not signed in/ }).waitFor();

  step = "saving an entry with a photo and a link";
  await shown(page, "button", { name: "Capture" }).click();
  await page.getByLabel("What would you like to remember?").fill("First moment");
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), shown(page, "button", { name: "Photo or file" }).click()]);
  await chooser.setFiles(fileURLToPath(new URL("../public/icon-192.png", import.meta.url)));
  await shown(page, "img", { name: "Photo: icon-192.png" }).waitFor();
  await shown(page, "button", { name: "Link", exact: true }).click();
  await page.getByLabel("Add a link", { exact: true }).fill("example.com/page");
  await save(page);
  await words(page, "First moment").waitFor();

  step = "keeping it after a reload";
  await page.reload();
  await shown(page, "button", { name: /^First moment\./ }).click();
  await shown(page, "img", { name: "Photo: icon-192.png" }).waitFor();
  await words(page, "example.com/page").waitFor();

  step = "changing an entry";
  await shown(page, "button", { name: "Edit", exact: true }).click();
  await page.getByLabel("Notes", { exact: true }).fill("Written later");
  await shown(page, "button", { name: "Save changes" }).click();
  await words(page, "Changes saved.").waitFor();
  await words(page, "Written later").waitFor();

  step = "adding an update to something that is still open";
  await shown(page, "button", { name: "Edit", exact: true }).click();
  await shown(page, "button", { name: "More details" }).click();
  await shown(page, "radio", { name: "In progress" }).click();
  await shown(page, "button", { name: "Save changes" }).click();
  await shown(page, "button", { name: "Add an update" }).click();
  await page.getByLabel("What happened?").fill("One step further");
  await shown(page, "radio", { name: "Completed" }).click();
  await shown(page, "button", { name: "Save update" }).click();
  await page.getByLabel("What happened?").waitFor({ state: "detached" });
  await words(page, "One step further").waitFor();

  step = "finding it in Timeline by those words and by its year";
  await page.goto(`${site}/timeline`);
  await page.getByLabel("Search your archive").fill("one step further");
  await shown(page, "button", { name: /^First moment\./ }).waitFor();
  await shown(page, "button", { name: "Clear search and filters" }).click();
  await shown(page, "button", { name: /Go to a year or month/ }).click();
  await shown(page, "radio", { name: String(new Date().getFullYear()) }).click();
  await shown(page, "button", { name: /^First moment\./ }).waitFor();

  step = "keeping Wrapped out of sight until a year is over";
  if (await page.getByRole("tab", { name: "Wrapped" }).filter({ visible: true }).count()) throw new Error("Wrapped is showing already.");

  step = "making a backup";
  await page.goto(`${site}/backup`);
  const [download] = await Promise.all([page.waitForEvent("download"), shown(page, "button", { name: "Export everything" }).click()]);
  if (statSync(await download.path()).size < 5000) throw new Error("The backup is too small.");

  step = "opening an entry and an unknown page from their addresses";
  await page.goto(`${site}/entry/does-not-exist`);
  await words(page, "Entry not found").waitFor();
  await drawn(page);
  await page.goto(`${site}/nothing/here`);
  await words(page, "Page not found").waitFor();
  await drawn(page);

  step = "being a website on a computer";
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(site);
  await words(page, "First moment").waitFor();
  if (await page.getByRole("tab").filter({ visible: true }).count()) throw new Error("The phone menu is showing on a computer.");
  await shown(page, "link", { name: "Timeline" }).click();
  await page.waitForURL(/\/timeline/);
  await page.getByLabel("Search your archive").fill("one step further");
  // The screen that was left stays drawn underneath, so take the one on top.
  await page.getByRole("button", { name: /^First moment\./ }).last().click();
  await shown(page, "button", { name: "Edit" }).click();
  await page.getByLabel("Title").filter({ visible: true }).first().fill("Not saved");
  await page.getByRole("link", { name: "Personal" }).last().click();
  await words(page, "Leave without saving?").waitFor();
  await shown(page, "button", { name: "Leave" }).click();
  await page.waitForURL(/\/personal/);
  await page.setViewportSize({ width: 390, height: 844 });

  step = "using several tabs at once";
  await page.goto(site);
  await words(page, "First moment").waitFor();
  const others = [await open(), await open()];
  for (const other of others) { await other.goto(site); await words(other, "First moment").waitFor(); }
  await shown(others[0], "button", { name: "Capture" }).click();
  await others[0].getByLabel("What would you like to remember?").fill("From another tab");
  await save(others[0]);
  // Nobody touches the other two. The entry appears in them by itself.
  for (const tab of [page, others[1], others[0]]) await words(tab, "From another tab").waitFor();
  // Every tab saves at the same moment, and nothing is lost.
  const tabs = [page, ...others];
  for (const [i, tab] of tabs.entries()) { await shown(tab, "button", { name: "Capture" }).click(); await tab.getByLabel("What would you like to remember?").fill(`Together ${i}`); }
  await Promise.all(tabs.map(save));
  for (const tab of tabs) for (const i of tabs.keys()) await words(tab, `Together ${i}`).waitFor();
  for (const other of others) await other.close();

  // Playwright's pretend offline mode breaks page loads in WebKit. The quality checks cover it there by really stopping the server.
  if (!online || name !== "webkit") {
    step = "opening without a connection";
    await drawn(page);
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    if (online) await context.setOffline(true);
    else { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
    await page.goto(`${site}/review`);
    await words(page, "First moment").waitFor();
    await drawn(page);
    await page.goto(`${site}/entry/new`);
    await page.getByLabel("What would you like to remember?").fill("Written offline");
    await save(page);
    await words(page, "Written offline").waitFor();
    await drawn(page);
  }
  if (problems.length) throw new Error(problems.join(" | "));
  console.log(`::notice title=${name}::The website works in ${name} ${context.browser()?.version() ?? ""}`);
} catch (error) {
  const seen = await page?.locator("body").innerText().catch(() => "") ?? "";
  console.log(`::error title=${name}, ${step}::${[error.message.split("\n")[0], ...problems, `On screen: ${seen.slice(0, 300)}`].join(" | ").replace(/\n/g, " ")}`);
  process.exitCode = 1;
} finally {
  await context.close();
  if (!online) server.close();
}
