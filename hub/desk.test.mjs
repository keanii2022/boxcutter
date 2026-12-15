import test from "node:test";
import assert from "node:assert/strict";
import { asksOf, decide } from "./desk.mjs";

const BOARD = "431a3f36-42db-8119-a8cf-000b0e6cff82";
const PAGE_ID = "423a3f36-42db-8127-8b9e-c0af2db73365";

function pageAt(status) {
  return {
    id: PAGE_ID,
    url: "https://www.notion.so/page",
    parent: { data_source_id: BOARD },
    properties: {
      Business: { title: [{ plain_text: "Corner Cafe" }] },
      "City/street": { rich_text: [{ plain_text: "Millbrae" }] },
      Status: { select: { name: status } },
      "Draft subject": { rich_text: [{ plain_text: "A quick idea" }] },
      "Draft email": { rich_text: [{ plain_text: "Hi there" }] },
      "My notes": { rich_text: [] },
    },
  };
}

function fakeNotion(page) {
  const calls = [];
  const notion = async (method, path, body) => {
    calls.push({ method, path, body });
    if (path.endsWith("/query")) return { results: [page] };
    if (method === "GET") return page;
    return {};
  };
  return { notion, calls };
}

test("lists email drafted rows as asks", async () => {
  const { notion, calls } = fakeNotion(pageAt("email drafted"));
  const [ask] = await asksOf(notion);
  assert.equal(ask.title, "Corner Cafe, Millbrae");
  assert.match(ask.what, /A quick idea/);
  assert.equal(calls[0].body.filter.select.equals, "email drafted");
  assert.deepEqual(ask.choices.map((choice) => choice.label), ["I'll send it", "Make changes", "Skip"]);
});

test("a yes marks it ready to send and sends nothing", async () => {
  const { notion, calls } = fakeNotion(pageAt("email drafted"));
  assert.equal((await decide(notion, { id: PAGE_ID, choice: "approve" })).accepted, true);
  assert.deepEqual(calls.map((call) => call.method), ["GET", "PATCH"]);
  assert.equal(calls[1].body.properties.Status.select.name, "ready to send");
});

test("make changes needs a note; a row already moved is left alone", async () => {
  const waiting = fakeNotion(pageAt("email drafted"));
  assert.equal((await decide(waiting.notion, { id: PAGE_ID, choice: "changes" })).accepted, false);
  assert.equal((await decide(waiting.notion, { id: PAGE_ID, choice: "changes", note: "Mention the menu" })).accepted, true);
  const moved = fakeNotion(pageAt("emailed"));
  assert.equal((await decide(moved.notion, { id: PAGE_ID, choice: "reject" })).accepted, false);
  assert.equal(moved.calls.some((call) => call.method === "PATCH"), false);
});
