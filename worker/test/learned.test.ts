// A claim can say how it reached the writer (`learned`): reads tag it, expand returns it, a bad value
// is refused, and the briefing shows what the person said themselves before their other unconfirmed lessons.
import assert from "node:assert/strict";
import { test } from "node:test";
import { type Caller, handleMcp } from "../src/mcp.ts";
import { memoryD1 } from "./d1.ts";

const OWNER: Caller = { user: "owner", agent: "claude" };

async function setup() {
  const db = memoryD1();
  await db.prepare("INSERT INTO projects(name, description, created_at) VALUES('kypp', '', '2026-11-06T00:00:00Z')").run();
  return db;
}

function agent(db: D1Database, session: string) {
  return async (name: string, args: Record<string, unknown> = {}) => {
    const req = new Request("https://k/mcp", { method: "POST", headers: { "X-Kypp-Project": "kypp", "Mcp-Session-Id": session },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) });
    const { result } = await (await handleMcp(req, db, OWNER, { s1: null })).json() as any;
    return { text: result.content[0].text as string, error: !!result.isError };
  };
}

test("a claim says how it was learned: recall tags it, expand returns it", async () => {
  const db = await setup();
  const w = agent(db, "w");
  const id = (await w("claim", { subject: "merge flow", content: "merge your own PR once CI is green", learned: "told", evidence: "Vu said so in chat" })).text.split("\n")[0];
  await w("claim", { subject: "port", content: "wrangler dev merge listens on 8787", learned: "outcome" });
  await w("claim", { subject: "plain", content: "a merge lesson with evidence only", evidence: "read the code" });

  const lines = (await agent(db, "r")("recall", { query: "merge", include_candidates: true })).text;
  assert.match(lines, /merge flow — merge your own PR once CI is green \[told: Vu said so in chat\]/);
  assert.match(lines, /port — wrangler dev merge listens on 8787 \[outcome\]$/m);
  assert.match(lines, /plain — a merge lesson with evidence only \[checked: read the code\]$/m);
  assert.equal(JSON.parse((await agent(db, "r")("expand", { handle: id })).text).learned, "told");
});

test("an unknown learned value is refused", async () => {
  const out = await agent(await setup(), "w")("claim", { subject: "s", content: "a lesson", learned: "dreamt" });
  assert.equal(out.error, true);
  assert.match(out.text, /use one of told, outcome, observed, inferred/);
});

test("the briefing shows the person's own words first among their unconfirmed lessons", async () => {
  const db = await setup();
  const w = agent(db, "w");
  await w("claim", { scope: "user", subject: "told one", content: "the person wants short PR descriptions", learned: "told" });
  for (const n of [1, 2, 3]) await w("claim", { scope: "user", subject: `guess ${n}`, content: `a later inferred habit number ${n}`, learned: "inferred" });
  const brief = (await agent(db, "r")("briefing")).text;
  const section = brief.split("# how you work, from your other sessions (unconfirmed)\n")[1];
  assert.ok(section, brief);
  assert.match(section.split("\n")[0], /told one/);
});
