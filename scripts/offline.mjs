// Run after `expo export --platform web`. Writes dist/sw.js with the list of files the website needs to open without a connection.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const dist = process.argv[2] ?? "dist";
const all = readdirSync(dist, { recursive: true, withFileTypes: true }).filter(item => item.isFile()).map(item => `/${relative(dist, join(item.parentPath, item.name)).split(sep).join("/")}`);
const needed = all.filter(file => file !== "/sw.js" && !file.startsWith("/(") && file !== "/_sitemap.html" && (
  /\.(html|js|css|wasm|woff2|webmanifest)$/.test(file) || /^\/[^/]+\.png$/.test(file) || /\/Ionicons\.[^/]+\.ttf$/.test(file))).sort();
if (!needed.includes("/index.html") || !needed.some(file => file.endsWith(".wasm")) || !needed.some(file => file.endsWith(".ttf"))) throw new Error("The export is missing files the website needs.");
const hash = createHash("sha256");
for (const file of needed) hash.update(file).update(readFileSync(join(dist, file)));
const template = readFileSync(fileURLToPath(new URL("service-worker.js", import.meta.url)), "utf8");
writeFileSync(join(dist, "sw.js"), template.replace("__VERSION__", hash.digest("hex").slice(0, 16)).replace("__FILES__", () => JSON.stringify(needed)));
console.log(`Offline copy: ${needed.length} files`);
