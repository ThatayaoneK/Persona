import test from "node:test";
import assert from "node:assert/strict";
import { linkLabel, toLink } from "./links.ts";

test("a link is completed, and only web pages are accepted", () => {
  assert.equal(toLink(" example.com/a "), "https://example.com/a");
  assert.equal(toLink("http://example.com"), "http://example.com/");
  for (const bad of ["", "two words", "notes", "javascript:alert(1)", "javascript://example.com/%0aalert(1)", "file:///etc/passwd", "https://", "https://me:secret@example.com"]) assert.equal(toLink(bad), null, bad);
  assert.equal(linkLabel("https://www.example.com/a/"), "example.com/a");
});
