import test from "node:test";
import assert from "node:assert/strict";
import { canShow, caseStudyPaper, paperDocument, profilePaper } from "./paper.ts";

const entry = (title, kind, over = {}) => ({ id: title, title, kind, note: "", area: "Work", status: "Completed", date: "2026-03-04", startDate: "", completedDate: "", project: "", client: "", links: [], extra: {}, ...over });
const names = paper => paper.sections.map(section => [section.title, section.items.map(item => item.title)]);

test("only finished Work can stand on a profile", () => {
  assert.deepEqual([entry("a", "Achievement"), entry("b", "Activity", { area: "Personal" }), entry("c", "Activity", { status: "Paused" }), entry("d", "Activity", { extra: { unsorted: true } }), entry("e", "Reflection")].map(canShow), [true, false, false, false, false]);
});
test("a skill is listed only with what shows it, and notes and links only when asked for", () => {
  const all = [entry("Won the pitch", "Achievement", { note: "Private thoughts", links: ["https://example.com/"], extra: { skills: ["Pitching"] } }), entry("Read about tax", "Learning", { extra: { skills: ["Tax"] } })];
  const who = { name: "Lee", headline: "Designer", about: "I draw." };
  const paper = profilePaper(who, all, { notes: false, links: false });
  assert.deepEqual(names(paper), [["Achievements", ["Won the pitch"]], ["Skills", ["Pitching"]], ["Learning", ["Read about tax"]]]);
  assert.equal(paper.sections[1].items[0].detail, "Shown in Won the pitch");
  assert.ok(!/Private|example/.test(paperDocument(paper)));
  assert.match(paperDocument(profilePaper(who, all, { notes: true, links: true })), /Private thoughts.*example\.com/s);
});
test("a case study runs from the aim to the outcome and says what stopped", () => {
  const paper = caseStudyPaper("Atlas <1>", [entry("Shipped", "Achievement", { date: "2026-05-02", client: "Kin" }), entry("Second map", "Activity", { status: "Abandoned", date: "2026-04-01" }), entry("Draw a map", "Intention", { startDate: "2026-01-09" })], { notes: true, links: true });
  assert.deepEqual(names(paper), [["The aim", ["Draw a map"]], ["What was done", ["Second map"]], ["What came of it", ["Shipped"]]]);
  assert.deepEqual(paper.lines, ["For Kin", "January 2026 to May 2026"]);
  assert.equal(paper.sections[1].items[0].detail, "April 2026 · Let go");
  assert.ok(paperDocument(paper).includes("<h1>Atlas &lt;1&gt;</h1>"));
});
