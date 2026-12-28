import type { PropsWithChildren } from "react";
import { ScrollViewStyleReset, useServerDocumentContext } from "expo-router/html";

/** The display face is served with the website, so opening a private archive tells no other company and works offline. */
const ranges = {
  latin: "U+20-7E,U+A0-FF,U+131,U+152-153,U+1D5-1D8,U+1DB-1DC,U+2BB-2BC,U+2C6,U+2DA,U+2DC,U+300-304,U+308-309,U+323,U+329,U+1EA0-1EA1,U+1EA4-1EAD,U+1EB8-1EB9,U+1EBE-1EC7,U+1ECC-1ECD,U+1ED0-1ED9,U+2002,U+2009,U+200B,U+2013-2014,U+2018-201A,U+201C-201E,U+2022,U+2026,U+2032-2033,U+2039-203A,U+2044,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215",
  "latin-ext": "U+20,U+A0,U+100-12B,U+12E-130,U+134-151,U+154-165,U+168-17F,U+18F,U+192,U+1A0-1A1,U+1AF-1B0,U+1CD-1DC,U+1E6-1E7,U+1F8-1F9,U+218-21B,U+237,U+251,U+259,U+261,U+2B0,U+2B2-2B3,U+2B7-2B8,U+2BC,U+2BE-2BF,U+2C7-2CC,U+2DD,U+2E1-2E3,U+300-301,U+303-304,U+308-309,U+323,U+329,U+1D43,U+1D47-1D49,U+1D4D,U+1D4F-1D50,U+1D52,U+1D56-1D58,U+1D5B,U+1D9C,U+1DA0,U+1DBB,U+1E0C-1E0F,U+1E20-1E21,U+1E24-1E25,U+1E2A-1E2B,U+1E36-1E3B,U+1E3E-1E3F,U+1E42-1E49,U+1E5A-1E63,U+1E6C-1E6F,U+1E80-1E85,U+1E8E-1E8F,U+1E92-1E93,U+1E97,U+1E9E,U+1EF2-1EF9,U+2020,U+20A1,U+20A4,U+20A6-20A7,U+20A9,U+20AB,U+20AE,U+20B1-20B2,U+20B4-20B5,U+20B8-20BA,U+20BD,U+20BF,U+2113",
};
const displayFace = Object.entries(ranges).flatMap(([set, range]) => ["normal", "italic"].map(style =>
  `@font-face { font-family: "Source Serif 4"; font-style: ${style}; font-weight: 200 900; font-display: swap; src: url(/fonts/source-serif-4-${set}-wght-${style}.woff2) format("woff2"); unicode-range: ${range}; }`)).join("\n");

/** For a moment after an update, a page can ask for a script that its server does not have yet. It would stay blank, so it is opened again, a few times at most. */
const openAgain = `addEventListener("error", function (event) {
  if (!event.target || event.target.tagName !== "SCRIPT") return;
  try {
    var tries = Number(sessionStorage.getItem("persona-tries") || 0);
    if (tries >= 5 || window.personaOpening) return;
    window.personaOpening = true;
    sessionStorage.setItem("persona-tries", String(tries + 1));
    setTimeout(function () { location.reload(); }, 1500 * (tries + 1));
  } catch (_) {}
}, true);`;

export default function Root({ children }: PropsWithChildren) {
  // Expo hands the app's scripts and styles to this shell. Without them the exported site is blank.
  const { htmlAttributes, headNodes, bodyAttributes, bodyNodes } = useServerDocumentContext();
  return (
    <html lang="en" {...htmlAttributes}>
      <head>
        <meta charSet="utf-8" />
        <title>Persona</title>
        <script dangerouslySetInnerHTML={{ __html: openAgain }} />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#f8f7f2" />
        <meta name="description" content="Persona is a private space to document your life, your work, and the moments that matter." />
        <link rel="icon" type="image/png" href="/favicon.png" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <style>{`${displayFace}
          [role="main"]:focus, main:focus { outline: none; }
          html, body { min-height: 100%; background: #f8f7f2; } body { margin: 0; font-family: system-ui, Arial, sans-serif; -webkit-font-smoothing: antialiased; } * { box-sizing: border-box; } button, input, textarea { font: inherit; }`}</style>
        <ScrollViewStyleReset />
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}
