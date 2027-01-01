import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import worker from "./worker.js";

test("Private site data, lecture retrieval and append-only study tools share one owner boundary", async () => {
  const sql = new DatabaseSync(":memory:");
  sql.exec(readFileSync(new URL("./0000_library.sql", import.meta.url), "utf8"));
  const objects = new Map();
  const env = {
    DB: {
      prepare(q) {
        const stmt = sql.prepare(q);
        return {
          bind(...args) {
            return {
              first() {
                return stmt.get(...args);
              },
              run() {
                return { meta: stmt.run(...args) };
              },
            };
          },
        };
      },
    },
    BUCKET: {
      put(key, blob) {
        objects.set(key, blob);
      },
      get(key) {
        const v = objects.get(key);
        return v == null ? null : new Response(v);
      },
      async delete(key) {
        objects.delete(key);
      },
    },
  };
  const send = (path, user, owner, body) =>
    worker.fetch(
      new Request("https://study.invalid" + path, {
        method: body ? "POST" : "GET",
        headers: {
          "x-folio": "1",
          ...(user ? { "oai-authenticated-user-id": user } : {}),
          ...(owner ? { "x-owner": owner } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      }),
      env
    );
  const owner = (await (await send("/api/me", "one")).json()).owner,
    other = (await (await send("/api/me", "two")).json()).owner;
  assert.notEqual(owner, other);
  assert.equal((await send("/api/state", "two", owner)).status, 409);
  assert.equal((await send("/api/state", "", owner)).status, 401);
  let lid = randomUUID(),
    cid = randomUUID();
  const data = JSON.stringify({
    courses: [{ id: cid, name: "History" }],
    lectures: [{ id: lid, cid, title: "Cities", pages: ["Architecture", "Planning"] }],
    notes: [],
    questions: [],
    cards: [],
  });
  assert.equal((await send("/api/state", "one", owner, { rev: 0, data })).status, 200);
  assert.equal((await send("/api/state", "one", owner, { rev: 0, data })).status, 409);
  const rpc = async (name, args = {}, user = "one") =>
    (
      await (
        await send("/mcp", user, null, {
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name, arguments: args },
        })
      ).json()
    ).result;
  assert.equal((await rpc("list_courses", {}, "two")).isError, true);
  const args = { course_id: cid, lecture_id: lid };
  assert.equal((await rpc("read_pages", { ...args, start: 1, end: 3 })).isError, true);
  assert.match((await rpc("read_pages", { ...args, start: 2, end: 2 })).content[0].text, /Planning/);
  assert.equal(
    (
      await rpc("save_study_set", {
        ...args,
        title: "Plan",
        note: "Study aid",
        cards: [{ front: "Question", back: "Answer" }],
      })
    ).isError,
    false
  );
  const last = await (await send("/api/state", "one", owner)).json();
  assert.equal(last.rev, 2);
  assert.equal(JSON.parse(last.data).notes[0].lid, lid);
  assert.equal((await (await send("/api/state", "two", other)).json()).data, null);
  sql.close();
});
