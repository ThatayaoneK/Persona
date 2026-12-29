import assert from "node:assert/strict";
import { test } from "node:test";
import { extract, sentences } from "./extract.ts";
import { spokenDates } from "./spokenDates.ts";

const today = "2026-12-29"; // A Tuesday.
const read = (text, known) => extract(text, today, known);

test("the example from the brief becomes a full draft", () => {
  const { fields, skills, choices } = read("I finished redesigning the company website last Friday. I improved the homepage, fixed the mobile layout and learned more about accessibility. The project is now complete.");
  assert.deepEqual(fields, { kind: "Achievement", status: "Completed", date: "2026-12-25", project: "Company website", area: "Work", title: "Redesigned the company website", note: "I improved the homepage, fixed the mobile layout and learned more about accessibility." });
  assert.deepEqual([...skills].sort(), ["Accessibility", "Responsive design", "Web design"]);
  assert.deepEqual(choices, []);
});
test("the same words without punctuation or capitals give the same record", () => {
  const { fields } = read("i finished redesigning the company website last friday i improved the homepage and fixed the mobile layout the project is now complete");
  assert.equal(fields.kind, "Achievement"); assert.equal(fields.date, "2026-12-25"); assert.equal(fields.area, "Work"); assert.equal(fields.title, "Redesigned the company website");
});

test("each kind of statement gets its own type", () => {
  for (const [kind, words] of [
    ["Activity", "I went hiking with Tumi on Saturday."], ["Activity", "Yesterday I visited my grandmother in Maun."], ["Activity", "I went to the beach. I felt calm there."],
    ["Achievement", "I passed my driving test today!"], ["Achievement", "I finally got my driver's licence."], ["Achievement", "I got the job at the bank."], ["Achievement", "I finally launched the new shop."], ["Achievement", "I worked on it for months and finally published my book."],
    ["Learning", "I learned how to bake sourdough bread."], ["Learning", "I've been learning Spanish."], ["Learning", "I've been teaching myself to sew."], ["Learning", "I'm studying for my accounting exam."],
    ["Reflection", "I realised that I need more quiet time."], ["Reflection", "Looking back, this year was kinder than I expected."],
    ["Intention", "I want to run a half marathon next year."], ["Intention", "I'd like to spend more time with my kids."],
    ["Commitment", "I promised to call my mother every Sunday."], ["Commitment", "I've decided to stop smoking."],
    ["Interest", "I'm curious about astronomy."], ["Interest", "I'm wondering how solar panels work."], ["Interest", "I'm really interested in how bridges are built."],
  ]) assert.equal(read(words).fields.kind, kind, words);
});

test("what did not happen, or happened to somebody else, is never an achievement", () => {
  for (const words of ["I haven't finished the report.", "I didn't pass the exam.", "I almost finished the painting.", "I never completed the course.", "My sister finished her degree last week.", "She won a prize and passed her test.", "If I finished the course I would be happy.", "I want to finish my book.", "I wish I had won.", "My boss said the company launched a product.", "I finished work at five.", "I would have finished it.", "I doubt I passed the exam.", "I'm not sure I finished everything.", "I didn't get the job.", "I hope I got the job."]) {
    const { fields } = read(words);
    assert.notEqual(fields.kind, "Achievement", words); assert.notEqual(fields.status, "Completed", words);
  }
});
test("an interest or a wish never becomes a commitment", () => {
  for (const words of ["I'm curious about pottery.", "I want to learn pottery.", "I hope to visit Zanzibar.", "I might take up chess."]) assert.notEqual(read(words).fields.kind, "Commitment", words);
  assert.equal(read("I want to learn pottery.").fields.status, undefined);
});
test("unclear statements offer a choice in place of an answer", () => {
  const will = read("I will write to my old teacher.");
  assert.equal(will.fields.kind, undefined); assert.deepEqual(will.choices[0], { field: "kind", options: ["Intention", "Commitment"], heard: "" });
  const both = read("I finished the homepage. The rest of the website is not finished yet.");
  assert.equal(both.fields.status, undefined); assert.deepEqual(both.choices.find(item => item.field === "status").options.sort(), ["Completed", "In progress"]);
  const area = read("I showed my manager and my mum the new office.");
  assert.equal(area.fields.area, undefined); assert.ok(area.choices.some(item => item.field === "area"));
});
test("status follows what is said about it", () => {
  for (const [status, words] of [["In progress", "I'm still working on my novel."], ["In progress", "The garden shed is not finished yet."], ["Paused", "I put the novel aside for now."], ["Paused", "My guitar lessons are on hold."], ["Abandoned", "I gave up on the marathon."], ["Abandoned", "I decided not to continue the course."], ["Completed", "I finished my novel."]]) assert.equal(read(words).fields.status, status, words);
});

test("days are worked out from today, and only when they are clear", () => {
  const days = (words, ahead) => spokenDates(words, today, ahead).map(item => item.days);
  for (const [words, day] of [["yesterday", "2026-12-28"], ["last night", "2026-12-28"], ["the day before yesterday", "2026-12-27"], ["three days ago", "2026-12-26"], ["on Saturday", "2026-12-26"], ["last Friday", "2026-12-25"], ["on the 5th of March", "2026-03-05"], ["March 5, 2024", "2024-03-05"], ["the third of June", "2026-06-03"], ["on December 31", "2025-12-31"], ["31/01/2026", "2026-01-31"], ["2026-02-03", "2026-02-03"], ["on the 25th.", "2026-12-25"], ["Friday the 25th of December", "2026-12-25"]]) assert.deepEqual(days(words), [[day]], words);
  assert.deepEqual(days("by Friday", true), [["2027-01-01"]]); assert.deepEqual(days("on 5 January", true), [["2027-01-05"]]);
  // Said on a Tuesday, "last Monday" can be yesterday or a week earlier.
  assert.deepEqual(days("last Monday"), [["2026-12-28", "2026-12-21"]]);
  assert.deepEqual(days("03/04/2026"), [["2026-04-03", "2026-03-04"]]);
  for (const words of ["last week", "a while ago", "in March", "a few weeks ago", "last summer", "the other day", "in 2019", "two months ago"]) assert.deepEqual(days(words), [[]], words);
  for (const words of ["31 February", "I may go", "the 25th anniversary", "march on", "one day"]) assert.deepEqual(days(words).flat(), [], words);
});
test("a date is never invented, and an uncertain one is pointed out", () => {
  assert.equal(read("I painted the fence.").fields.date, undefined);
  const vague = read("I painted the fence last week.");
  assert.equal(vague.fields.date, undefined); assert.equal(vague.vagueDate, "last week");
  const two = read("I met Kabo on Friday and Neo on Saturday.");
  assert.equal(two.fields.date, undefined); assert.deepEqual(two.choices.find(item => item.field === "date").options, ["2026-12-25", "2026-12-26"]);
});
test("a day that is still ahead is a target, and a beginning is a start", () => {
  const plan = read("I promised to finish the report by Friday.").fields;
  assert.equal(plan.targetDate, "2027-01-01"); assert.equal(plan.date, undefined); assert.equal(plan.kind, "Commitment");
  assert.equal(read("I started learning Spanish on the 1st of November.").fields.startDate, "2026-11-01");
  // What starts on 4 January, said in December, is about the coming one.
  for (const words of ["I got the job, I start on the fourth of January.", "The course starts on 4 January."]) assert.equal(read(words).fields.startDate, "2027-01-04", words);
});
test("a day that belongs to somebody else is asked about, and never dropped in silence", () => {
  const { fields, choices } = read("My brother got married on Saturday and I gave a speech.");
  assert.equal(fields.date, undefined); assert.deepEqual(choices.find(item => item.field === "date"), { field: "date", options: ["2026-12-26"], heard: "on Saturday" });
});

test("projects and clients come from the archive or from being named", () => {
  const known = { projects: [{ name: "Harbour app", area: "Work", client: "Sefalana" }, { name: "Garden", area: "Personal", client: "" }], clients: ["Sefalana", "Acme"], skills: ["Illustration"] };
  const harbour = read("I worked on the harbour app and did some illustration.", known);
  assert.equal(harbour.fields.project, "Harbour app"); assert.equal(harbour.fields.client, "Sefalana"); assert.equal(harbour.fields.area, "Work"); assert.deepEqual(harbour.skills, ["Illustration"]);
  assert.equal(read("I worked on the atlas project today.").fields.project, "Atlas");
  assert.equal(read("I started a project called Blue Door and painted a sign.").fields.project, "Blue Door");
  assert.equal(read("I had lunch with our client Mma Ramotswe.").fields.client, "Mma Ramotswe");
  for (const words of ["My client was happy.", "I met a client today.", "I finished the project.", "I worked on a new project.", "I projected the film."]) { const { fields } = read(words, known); assert.equal(fields.client, undefined, words); assert.equal(fields.project, undefined, words); }
  assert.deepEqual(read("I met Acme and Sefalana.", known).choices.find(item => item.field === "client").options, ["Sefalana", "Acme"]);
});
test("skills need evidence about the person", () => {
  for (const words of ["My sister is learning pottery.", "I'm not good at public speaking.", "I went to the shop."]) assert.deepEqual(read(words).skills, [], words);
  const wish = read("I want to learn pottery.");
  assert.deepEqual(wish.skills, []); assert.deepEqual(wish.maybeSkills, ["Pottery"]);
  assert.deepEqual(read("I've been learning Spanish.").maybeSkills, ["Spanish"]);
});

test("titles are short, and nothing that was said is lost", () => {
  for (const [title, words] of [["Went hiking with Tumi", "So, um, I went hiking with Tumi on Saturday."], ["Learn pottery", "I want to learn pottery."], ["Astronomy", "I'm curious about astronomy."], ["Passed my driving test", "Today I passed my driving test!"], ["Wrote my thesis", "I've finally finished writing my thesis."], ["Working on my novel", "I'm working on my novel."], ["Visited my grandmother in Maun", "Yesterday I visited my grandmother in Maun."]]) assert.equal(read(words).fields.title, title, words);
  const long = "I went to the market with my sister and her three children, and we bought more fruit than we could carry, and then it rained.";
  const { title, note } = read(long).fields;
  assert.ok(title.length <= 100); assert.equal(note, long);
});
test("empty, strange and very long speech is handled", () => {
  assert.deepEqual(read("  ").fields, {}); assert.ok(read("Dumela. Ke a leboga.").fields.title);
  assert.deepEqual(sentences("I met Dr. Molefe. He was kind."), ["I met Dr. Molefe.", "He was kind."]);
  const started = performance.now(); read("I went to the market and I bought apples because it was Friday and ".repeat(1500)); assert.ok(performance.now() - started < 3000);
});
