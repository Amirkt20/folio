import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import worker from "./worker.js";

function fixture() {
  const sql = new DatabaseSync(":memory:"),
    objects = new Map();
  sql.exec(readFileSync(new URL("./0000_library.sql", import.meta.url), "utf8"));
  sql.exec(readFileSync(new URL("./0001_cloud.sql", import.meta.url), "utf8"));
  const env = {
    DB: {
      prepare(text) {
        const stmt = sql.prepare(text);
        return {
          bind(...args) {
            return {
              first() {
                return stmt.get(...args);
              },
              run() {
                return { meta: stmt.run(...args) };
              },
              all() {
                return { results: stmt.all(...args) };
              },
            };
          },
        };
      },
      batch(stmts) {
        sql.exec("BEGIN");
        try {
          const results = stmts.map((s) => s.run());
          sql.exec("COMMIT");
          return results;
        } catch (e) {
          sql.exec("ROLLBACK");
          throw e;
        }
      },
    },
    BUCKET: {
      async put(key, value) {
        const data = await new Response(value).arrayBuffer();
        objects.set(key, data);
        return { size: data.byteLength };
      },
      async get(key) {
        return objects.has(key) ? new Response(objects.get(key)) : null;
      },
      async delete(key) {
        objects.delete(key);
      },
    },
  };
  const send = async (path, user, owner, body, more = {}) => {
    const data = body ? JSON.stringify(body) : undefined;
    const headers = {
      "X-Folio": "1",
      ...(user ? { "oai-authenticated-user-id": user } : {}),
      ...(owner ? { "X-Owner": owner } : {}),
      ...more.headers,
    };
    return worker.fetch(
      new Request("https://study.invalid" + path, {
        method: body ? "POST" : "GET",
        body: data,
        ...more,
        headers,
      }),
      env
    );
  };
  const student = async (user) => {
    const { owner } = await (await send("/api/me", user)).json();
    const fetch = (path, body, opts) => send(path, user, owner, body, opts);
    const get = async (path) => (await fetch(path)).json();
    const rpc = async (name, args = {}) =>
      (
        await (
          await fetch("/mcp", {
            jsonrpc: "2.0",
            id: 1,
            method: "tools/call",
            params: { name, arguments: args },
          })
        ).json()
      ).result;
    return {
      owner,
      fetch,
      get,
      rpc,
      save: (s, rev) => fetch("/api/state", { rev, data: JSON.stringify(s) }),
    };
  };
  return { sql, env, student, send, objects };
}
const cid = randomUUID(),
  lid = randomUUID(),
  args = { course_id: cid, lecture_id: lid };
const sample = () => ({
  courses: [{ id: cid, name: "History", cover: 0 }],
  lectures: [
    { id: lid, cid, title: "Cities", pages: ["Architecture", "Planning"], page: 0, marks: [], read: [] },
  ],
  notes: [],
  questions: [],
  cards: [],
  attempts: [],
  tasks: [],
  prefs: { by: "Student", focus: [] },
});
test("Cloud access needs gateway identity and matching account per request", async () => {
  const { student, send, sql } = fixture(),
    alice = await student("one"),
    bob = await student("two");
  assert.notEqual(alice.owner, bob.owner);
  assert.equal((await send("/api/state", "two", alice.owner)).status, 409);
  assert.equal((await send("/api/state", "", alice.owner)).status, 401);
  assert.equal(
    (await alice.fetch("/api/state", null, { headers: { origin: "https://other.invalid" } })).status,
    403
  );
  assert.equal((await alice.save(sample(), 0)).status, 200);
  assert.equal((await bob.get("/api/state")).data, null);
  assert.equal((await bob.get("/api/history")).versions.length, 0);
  assert.deepEqual(JSON.parse((await bob.rpc("list_courses")).content[0].text), []);
  assert.equal((await alice.rpc("read_pages", { ...args, start: 1, end: 3 })).isError, true);
  assert.match((await alice.rpc("read_pages", { ...args, start: 2, end: 2 })).content[0].text, /Planning/);
  const request = {
    ...args,
    title: "Plan",
    request_id: randomUUID(),
    note: "Study aid",
    cards: [{ front: "Question", back: "Answer", page: 1 }],
    questions: [{ q: "Where?", options: ["A", "B"], correct: 1, why: "Only B.", page: 2 }],
  };
  assert.equal((await alice.rpc("save_study_set", request)).isError, false);
  assert.equal(JSON.parse((await alice.rpc("save_study_set", request)).content[0].text).alreadySaved, true);
  const last = await alice.get("/api/state"),
    s = JSON.parse(last.data);
  assert.equal(last.rev, 2);
  assert.equal(s.notes[0].lid, lid);
  assert.equal(s.questions[0].page, 1);
  assert.equal(s.cards[0].page, 0);
  assert.equal((await bob.rpc("save_study_set", request)).isError, true);
  sql.close();
});
test("Concurrent devices use a single revision, stale writes and missing originals are rejected", async () => {
  const { student, sql } = fixture(),
    a = await student("one"),
    b = await student("one");
  assert.equal(a.owner, b.owner);
  const s = sample();
  await a.save(s, 0);
  const results = await Promise.all([a.save(s, 1), b.save(s, 1)]);
  assert.deepEqual(results.map((x) => x.status).sort(), [200, 409]);
  assert.equal((await a.get("/api/changes")).rev, 2);
  assert.equal((await a.save(s, 1)).status, 409);
  s.lectures[0].file = "lecture.pdf";
  assert.notEqual((await b.save(s, 2)).status, 200);
  assert.equal((await a.get("/api/changes")).rev, 2);
  assert.equal((await b.save({ courses: [{}] }, 2)).status, 400);
  sql.close();
});
test("An original is immutable, private, quota checked and recoverable from a prior save", async () => {
  const { student, sql } = fixture(),
    a = await student("alice"),
    b = await student("bob"),
    path = "/api/file/" + lid;
  const put = (u, text, n = text.length) =>
    u.fetch(path, null, { method: "PUT", body: text, headers: { "content-length": String(n) } });
  assert.equal((await put(a, "hello", 104857601)).status, 413);
  assert.equal((await put(a, "hello")).status, 200);
  assert.equal((await put(a, "other")).status, 409);
  assert.equal((await b.fetch(path)).status, 404);
  assert.equal((await put(b, "world")).status, 200);
  assert.equal(await (await b.fetch(path)).text(), "world");
  const s = sample();
  s.lectures[0].file = "lecture.txt";
  await a.save(s, 0);
  s.lectures = [];
  await a.save(s, 1);
  await a.fetch(path, null, { method: "DELETE" });
  assert.equal((await b.fetch("/api/restore", { revision: 1, rev: 2 })).status, 409);
  const restored = await (await a.fetch("/api/restore", { revision: 1, rev: 2 })).json();
  assert.equal(restored.rev, 3);
  assert.equal(JSON.parse(restored.data).lectures[0].file, "lecture.txt");
  assert.equal(await (await a.fetch(path)).text(), "hello");
  assert.equal((await a.get("/api/history")).bytes, 5);
  assert.equal((await a.fetch("/api/restore", { revision: 1, rev: 2 })).status, 409);
  sql.close();
});
test("Automatic backups retain recent revisions and collect unused originals only after grace period", async () => {
  const { student, sql, objects } = fixture(),
    a = await student("alice"),
    s = sample();
  const route = "/api/file/" + lid;
  await a.fetch(route, null, { method: "PUT", body: "test", headers: { "content-length": "4" } });
  sql.exec("UPDATE source_files SET created_at=1");
  s.lectures[0].file = "notes.txt";
  for (let i = 0; i < 13; i++) assert.equal((await a.save(s, i)).status, 200);
  assert.equal((await a.fetch(route)).status, 200);
  s.lectures = [];
  for (let i = 13; i < 28; i++) assert.equal((await a.save(s, i)).status, 200);
  assert.equal((await a.get("/api/history")).versions.length, 8);
  assert.equal((await a.fetch(route)).status, 404);
  assert.equal(objects.size, 8);
  sql.close();
});

import vm from "node:vm";

// Simulate separate devices against the real cloud routes, with in-memory D1 and R2.
// No network, accounts, browser cookies or production data are used.
const html = readFileSync(new URL("./Folio.html", import.meta.url), "utf8");
const browserCode = new vm.Script(
  html
    .split("<script>")[1]
    .split("</script>")[0]
    .replace(/init\(\);\s*$/, "")
);
async function device(env, account, search = "") {
  const box = () => ({
    classList: { add() {}, remove() {} },
    innerHTML: "",
    textContent: "",
    append() {},
    appendChild() {},
    remove() {},
  });
  const targets = { "#app": box(), "#overlay": box(), "#toast": box() };
  const document = {
    body: box(),
    documentElement: {},
    addEventListener() {},
    createElement: box,
    querySelector: (q) => targets[q] || null,
    querySelectorAll: () => [],
  };
  const handlers = {},
    navigation = [],
    channel = [];
  const window = {
    addEventListener(event, fn) {
      handlers[event] = fn;
    },
    scrollTo() {},
    BroadcastChannel: class {
      constructor() {
        channel.push(this);
      }
      postMessage(data) {
        channel.forEach((c) => {
          if (c !== this) c.onmessage?.({ data });
        });
      }
      close() {}
    },
  };
  const sessionStorage = {
    length: 0,
    key() {
      return null;
    },
    removeItem() {},
  };
  const location = {
    protocol: "https:",
    hostname: "study.invalid",
    search,
    replace: (link) => navigation.push(link),
  };
  const fetch = (path, opts = {}) => {
    const headers = new Headers(opts.headers);
    if (account) {
      headers.set("oai-authenticated-user-id", account);
      headers.set("oai-authenticated-user-full-name", account);
    }
    if (opts.body instanceof Blob) headers.set("content-length", String(opts.body.size));
    return worker.fetch(new Request("https://study.invalid" + path, { ...opts, headers }), env);
  };
  const ctx = vm.createContext({
    document,
    window,
    sessionStorage,
    location,
    fetch,
    history: { replaceState() {} },
    navigator: {},
    BroadcastChannel: window.BroadcastChannel,
    crypto,
    console,
    URL,
    Blob,
    File,
    structuredClone,
    clearTimeout,
    setTimeout: () => 0,
    clearInterval,
    setInterval: () => 0,
  });
  browserCode.runInContext(ctx);
  const run = (code) => vm.runInContext(code, ctx);
  await run("init()");
  return {
    run,
    targets,
    handlers,
    channel,
    navigation,
    switchTo(name) {
      account = name;
    },
  };
}

test("Two devices load the real starter library, merge edits, sync ChatGPT notes and pause on overlapping writes", async () => {
  const { env, student, sql } = fixture();
  const a = await device(env, "Simone");
  assert.match(a.targets["#app"].innerHTML, /Neural Networks/);
  assert.equal(a.run("rev"), 1);
  assert.equal(a.run("S.prefs.ui"), "en");
  assert.equal(a.run("S.courses.length"), 5);
  assert.equal(a.run("S.prefs.by"), "Simone");
  const b = await device(env, "Simone"),
    c = await device(env, "Farah", "?lang=fa");
  assert.equal(c.run("document.documentElement.dir"), "rtl");
  assert.notEqual(a.run("me.owner"), c.run("me.owner"));
  assert.equal(a.run("S.notes[0].id"), b.run("S.notes[0].id"));
  await Promise.all([a.run('S.notes[0].body="First"; save()'), b.run('S.notes[1].body="Second"; save()')]);
  await Promise.all([a.run("syncCloud()"), b.run("syncCloud()")]);
  for (const x of [a, b]) {
    assert.equal(x.run("rev"), 3);
    assert.equal(x.run("S.notes[0].body"), "First");
    assert.equal(x.run("S.notes[1].body"), "Second");
    assert.equal(x.run("dirty||saveError||blocked"), false);
  }
  const mcp = await student("Simone");
  const rpcResult = await mcp.rpc("save_study_set", {
    course_id: b.run("S.courses[0].id"),
    title: "Review",
    note: "Practice notes",
    request_id: randomUUID(),
  });
  assert.equal(rpcResult.isError, false);
  await a.run("syncCloud(true)");
  await b.run("syncCloud()");
  assert.equal(a.run("S.notes[0].body"), "Practice notes");
  assert.notEqual(c.run("S.notes[0].body"), "Practice notes");
  await a.run('S.notes[0].body="Version A"; save()');
  await b.run('S.notes[0].body="Version B"; save()');
  assert.equal(b.run("blocked && dirty"), true);
  assert.equal(b.run("S.notes[0].body"), "Version B");
  assert.equal(JSON.parse((await mcp.get("/api/state")).data).notes[0].body, "Version A");
  b.switchTo("Farah");
  await b.run("syncCloud()");
  assert.deepEqual(b.navigation, ["/login"]);
  assert.equal(b.run("S.notes.length"), 0);
  sql.close();
});

test("Tab logout is scoped to the previous account and account changes cannot push old data", async () => {
  const { env, student, sql } = fixture(),
    a = await device(env, "Maya"),
    b = await device(env, "Nina");
  const owner = a.run("me.owner");
  b.channel[0].onmessage({ data: { logout: owner } });
  assert.equal(b.run("sessionEnded"), false);
  a.channel[0].onmessage({ data: { logout: owner } });
  assert.equal(a.run("sessionEnded"), true);
  assert.equal(a.run("S.courses.length"), 0);
  a.run("draw()");
  assert.doesNotMatch(a.targets["#app"].innerHTML, /Neural Networks/);
  assert.deepEqual(a.navigation, ["/login"]);
  b.switchTo("Maya");
  await b.run('S.notes[0].body="Not Maya"; save()');
  assert.equal(b.run("sessionEnded"), true);
  const maya = await student("Maya");
  assert.equal((await maya.get("/api/state")).rev, 1);
  const d = await device(env, "Lina");
  await d.run("cloudExit()");
  assert.deepEqual(d.navigation, ["/signout-with-chatgpt?return_to=%2F"]);
  sql.close();
});

test("The Folio tools prompt binds study sets to one lecture or an entire course", async () => {
  const { env, sql } = fixture(),
    { run } = await device(env, "Dana");
  const all = run(
    'toolPrompt(buildJob({cid:S.courses[0].id,custom:"",kind:"questions",writing:"English",count:"9"}))'
  );
  assert.match(all, /list_lectures/);
  assert.match(all, /Omit lecture_id/);
  assert.match(all, /Generate 9 items/);
  assert.doesNotMatch(all, /Return a JSON array/);
  const one = run(
    'toolPrompt(buildJob({cid:S.courses[0].id,lid:S.lectures[0].id,custom:"",kind:"explain",language:"Persian",start:1,end:1}))'
  );
  assert.match(one, /from page 1 through 1/);
  assert.match(one, /Persian/);
  assert.ok(one.includes(run("S.lectures[0].id")));
  sql.close();
});

test("60 concurrent accounts and 120 simulated devices isolate identical file and course IDs", async () => {
  const { sql, student, objects } = fixture();
  const students = await Promise.all(Array.from({ length: 60 }, (_, i) => student("student" + i)));
  assert.equal(new Set(students.map((user) => user.owner)).size, 60);
  const route = "/api/file/" + lid;
  await Promise.all(
    students.map(async (user, i) => {
      const library = sample(),
        label = "student" + i;
      library.courses[0].name = label;
      library.lectures[0].file = "shared-name.txt";
      library.lectures[0].pages = [label];
      const up = await user.fetch(route, null, {
        method: "PUT",
        body: label,
        headers: { "content-length": String(label.length) },
      });
      assert.equal(up.status, 200);
      assert.equal((await user.save(library, 0)).status, 200);
      const other = await student(label);
      const writes = await Promise.all([user.save(library, 1), other.save(library, 1)]);
      assert.deepEqual(writes.map((r) => r.status).sort(), [200, 409]);
      assert.equal(await (await other.fetch(route)).text(), label);
      assert.equal(JSON.parse((await other.get("/api/state")).data).courses[0].name, label);
      assert.equal(
        JSON.parse((await other.rpc("read_pages", { ...args, start: 1, end: 1 })).content[0].text)[0].text,
        label
      );
      assert.equal((await other.get("/api/history")).versions.length, 2);
    })
  );
  assert.equal(objects.size, 180);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM shelves").get().n, 60);
  sql.close();
});
