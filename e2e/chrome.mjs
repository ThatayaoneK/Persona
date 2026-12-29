// Asks the real Google Chrome whether it can recognise speech on this computer. It must answer, whatever the answer is, and not crash the page.
import { createServer } from "node:http";
import { chromium } from "playwright";

const server = createServer((_, response) => response.writeHead(200, { "content-type": "text/html" }).end("<p>Persona"));
await new Promise(resolve => server.listen(0, resolve));
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  await page.goto(`http://localhost:${server.address().port}`);
  console.log(await page.evaluate(() => JSON.stringify(navigator.userAgentData?.brands)));
  console.log(await page.evaluate(async () => {
    const kind = window.SpeechRecognition;
    if (!kind?.available || !("processLocally" in kind.prototype)) return "Chrome does not offer it here.";
    return `Chrome answered: ${await kind.available({ langs: ["en-US"], processLocally: true, quality: "dictation" })}`;
  }));
} finally { await browser.close(); server.close(); }
