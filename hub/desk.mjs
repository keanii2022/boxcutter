// BoxCutter's two desk commands for the agent hub (agent-hub step 40), run in
// this folder by the hub as the BoxCutter house's asks and decide:
//   node hub/desk.mjs asks      one JSON line per outreach draft waiting on Keani
//   node hub/desk.mjs decide    reads {"id","choice","note"} on standard input, prints {"accepted","reason"}
// Plain JavaScript with no packages. The Notion key is read from the macOS
// Keychain, never from a file. A yes never sends anything: Keani sends every email.

import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const NOTION_VERSION = "2026-03-11";
export const KEYCHAIN_SERVICE = "agent-hub-notion-desk";

// Data source ids (not secrets: useless without the key).
const BOARDS = [{ id: "431a3f36-42db-8119-a8cf-000b0e6cff82", name: "BoxCutter leads" }];
// The board's "Ready for Keani" view. Notion adds a new status option the first time one is used.
const WAITING_STATUS = "email drafted";
export const CHOICES = [
  { id: "approve", label: "I'll send it", status: "ready to send" },
  { id: "changes", label: "Make changes", status: "needs changes", needsNote: true },
  { id: "reject", label: "Skip", status: "skipped" },
];
const PEEK_LETTERS = 280;
// Notion takes 2,000 characters per text piece.
const NOTE_LETTERS = 1900;

export function keychainToken() {
  try {
    return execFileSync("security", ["find-generic-password", "-s", KEYCHAIN_SERVICE, "-w"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}

export function notionWith(token, fetchNotion = fetch) {
  return async (method, path, body) => {
    const response = await fetchNotion(`https://api.notion.com/v1/${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, "Notion-Version": NOTION_VERSION, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || data === null) throw new Error(`Notion said ${response.status}: ${data?.message ?? "no answer"}`);
    return data;
  };
}

const plain = (pieces) => (pieces ?? []).map((piece) => piece.plain_text ?? "").join("");
const textOf = (page, name) => plain(page.properties?.[name]?.rich_text);
const statusOf = (page) => page.properties?.Status?.select?.name ?? "";
const boardOf = (page) => BOARDS.find((board) => board.id === page.parent?.data_source_id);

function askOf(page) {
  const business = plain(page.properties?.Business?.title) || "A business";
  const place = textOf(page, "City/street");
  const draft = textOf(page, "Draft email").replace(/\s+/g, " ").trim();
  const what = [
    `Outreach draft. Subject: ${textOf(page, "Draft subject") || "(none)"}`,
    textOf(page, "Pitch angle"),
    draft.length > PEEK_LETTERS ? `${draft.slice(0, PEEK_LETTERS)}…` : draft,
    "The full draft is on the row in Notion.",
  ].filter((part) => part !== "");
  return {
    id: page.id,
    title: place === "" ? business : `${business}, ${place}`,
    what: what.join("\n"),
    choices: CHOICES.map(({ id, label, needsNote }) => ({ id, label, needsNote: needsNote === true })),
    link: page.url ?? null,
  };
}

export async function asksOf(notion) {
  const pages = [];
  for (const board of BOARDS) {
    const found = await notion("POST", `data_sources/${board.id}/query`, {
      filter: { property: "Status", select: { equals: WAITING_STATUS } },
      page_size: 50,
    });
    pages.push(...(found.results ?? []));
  }
  return pages.map(askOf);
}

export async function decide(notion, answer) {
  const choice = CHOICES.find((each) => each.id === answer?.choice);
  if (choice === undefined) return { accepted: false, reason: "That isn't one of this draft's choices." };
  const note = typeof answer.note === "string" ? answer.note.trim().slice(0, NOTE_LETTERS) : "";
  if (choice.needsNote && note === "") return { accepted: false, reason: "Say what to change in the draft." };
  const id = typeof answer.id === "string" ? answer.id : "";
  if (!/^[0-9a-f-]{32,36}$/i.test(id)) return { accepted: false, reason: "That draft isn't here any more." };
  // Keani may have moved the row in Notion since the desk last looked.
  let page;
  try {
    page = await notion("GET", `pages/${id}`);
  } catch {
    return { accepted: false, reason: "That draft isn't here any more." };
  }
  if (boardOf(page) === undefined) return { accepted: false, reason: "That row isn't on the BoxCutter leads board." };
  if (statusOf(page) !== WAITING_STATUS) return { accepted: false, reason: `That draft was already moved to ${statusOf(page) || "another status"}.` };
  const properties = { Status: { select: { name: choice.status } } };
  if (note !== "") {
    const earlier = textOf(page, "My notes");
    const notes = (earlier === "" ? note : `${earlier}\n${note}`).slice(-NOTE_LETTERS);
    properties["My notes"] = { rich_text: [{ type: "text", text: { content: notes } }] };
  }
  await notion("PATCH", `pages/${id}`, { properties });
  return { accepted: true, reason: `Moved to ${choice.status} in Notion.` };
}

async function readStandardInput() {
  const parts = [];
  for await (const part of process.stdin) parts.push(part);
  return Buffer.concat(parts).toString("utf8");
}

async function main() {
  const what = process.argv[2];
  if (what !== "asks" && what !== "decide") {
    console.error("Use: node hub/desk.mjs asks | decide");
    process.exitCode = 2;
    return;
  }
  const token = keychainToken();
  if (token === "") {
    console.error(`No Notion key in the Keychain under ${KEYCHAIN_SERVICE} yet.`);
    process.exitCode = 1;
    return;
  }
  const notion = notionWith(token);
  if (what === "asks") {
    for (const ask of await asksOf(notion)) console.log(JSON.stringify(ask));
    return;
  }
  let answer = null;
  try {
    answer = JSON.parse(await readStandardInput());
  } catch {
    answer = null;
  }
  console.log(JSON.stringify(await decide(notion, answer)));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
