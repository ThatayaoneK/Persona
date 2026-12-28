// Run after `expo export --platform web`. Makes dist ready for any web host, then writes dist/sw.js with the list of
// files the website needs to open without a connection.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const dist = process.argv[2] ?? "dist";
const list = () => readdirSync(dist, { recursive: true, withFileTypes: true }).filter(item => item.isFile()).map(item => `/${relative(dist, join(item.parentPath, item.name)).split(sep).join("/")}`);
// Expo puts the database engine and icon font in node_modules/.pnpm. Many hosts and upload tools skip hidden folders and
// node_modules, and Persona could not open without them.
const [hidden, plain] = ["/assets/node_modules/.pnpm/", "/assets/packages/"];
if (existsSync(join(dist, hidden))) {
  renameSync(join(dist, hidden), join(dist, plain));
  for (const file of list().filter(name => /\.(html|js|css|json)$/.test(name))) {
    const content = readFileSync(join(dist, file), "utf8");
    if (content.includes(hidden)) writeFileSync(join(dist, file), content.replaceAll(hidden, plain));
  }
  rmSync(join(dist, "/assets/node_modules"), { recursive: true });
}
const all = list();
const needed = all.filter(file => file !== "/sw.js" && !file.startsWith("/(") && file !== "/_sitemap.html" && (
  /\.(html|js|css|wasm|woff2|webmanifest)$/.test(file) || /^\/[^/]+\.png$/.test(file) || /\/Ionicons\.[^/]+\.ttf$/.test(file))).sort();
if (!needed.includes("/index.html") || !needed.some(file => file.endsWith(".wasm")) || !needed.some(file => file.endsWith(".ttf"))) throw new Error("The export is missing files the website needs.");
if (needed.some(file => file.includes("/.") || file.includes("node_modules"))) throw new Error("The website needs a file from a folder that hosts skip.");
const hash = createHash("sha256");
for (const file of needed) hash.update(file).update(readFileSync(join(dist, file)));
const template = readFileSync(fileURLToPath(new URL("service-worker.js", import.meta.url)), "utf8");
writeFileSync(join(dist, "sw.js"), template.replace("__VERSION__", hash.digest("hex").slice(0, 16)).replace("__FILES__", () => JSON.stringify(needed)));
console.log(`Offline copy: ${needed.length} files`);
