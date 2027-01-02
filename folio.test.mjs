import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import vm from "node:vm";
import { Readable } from "node:stream";
import { EventEmitter } from "node:events";
import { randomUUID, generateKeyPairSync, sign } from "node:crypto";
import { makeLocal } from "./server.mjs";
import {
  begin,
  callback,
  consume,
  digest,
  exchange,
  generate,
  planGranted,
  validateJWT,
} from "./plan.mjs";
const html = readFileSync(new URL("./Folio.html", import.meta.url), "utf8");
function app() {
  const elem = () => ({
    append() {},
    appendChild() {},
    setAttribute() {},
    classList: { add() {}, remove() {} },
    addEventListener() {},
    focus() {},
    remove() {},
    querySelector() {
      return null;
    },
    showModal() {},
    innerHTML: "",
  });
  const items = { "#app": elem(), "#overlay": elem(), "#toast": elem() };
  const document = {
    documentElement: {},
    body: elem(),
    querySelector(q) {
      return items[q] || null;
    },
    querySelectorAll: () => [],
    addEventListener() {},
    createElement: elem,
  };
  const env = vm.createContext({
    document,
    window: { addEventListener() {}, scrollTo() {} },
    location: { protocol: "file:", search: "" },
    crypto,
    console,
    URL,
    URLSearchParams,
    TextDecoder,
    Response,
    AbortController,
    MessageChannel,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    Blob,
    File,
    structuredClone,
    clearTimeout,
    setTimeout: () => 0,
    clearInterval,
    setInterval: () => 0,
  });
  const js = html.split("<script>")[1].split("</script>")[0];
  vm.runInContext(js.replace(/init\(\);\s*$/, ""), env);
  const run = (code) => vm.runInContext(code, env);
  run("S=sample();draw()");
  return { run, items };
}
test("Portable file is self contained with embedded cover art and PDF engine", () => {
  assert.ok(html.length > 8000000);
  assert.equal((html.match(/data:image\/png;base64,/g) || []).length, 2);
  assert.equal((html.match(/<\/script>/g) || []).length, 1);
  assert.doesNotMatch(html, /\/\*(?:LAKE|BOOKS|WORKER|PDF|ICONS|APP)\*\//);
  const { run, items } = app();
  assert.match(items["#app"].innerHTML, /Neural Networks/);
  assert.equal(run("S.courses.length"), 5);
  assert.equal(run("typeof actions.account"), "function");
  assert.equal(run("icons.BookOpen.length>1&&workerSource.length>1000000"), true);
});
test("Navigation, editable data, no unbound buttons, isolated course filters", () => {
  const { run, items } = app();
  for (const target of [
    "home",
    "notes",
    "cards",
    "questions",
    "planner",
    "stats",
    "activity",
    "course",
    "reader",
  ]) {
    run(
      `go("${target}",${
        target === "course" ? "S.courses[0].id" : target === "reader" ? "S.lectures[2].id" : '""'
      })`
    );
    assert.ok(items["#app"].innerHTML.length > 100);
    const a = [...items["#app"].innerHTML.matchAll(/data-act="(\w+)"/g)];
    for (const [, key] of a) assert.equal(run("typeof actions." + key), "function", key);
  }
  run("actions.next();actions.mark();actions.done()");
  assert.equal(run("lecture(lid).page"), 3);
  assert.equal(run("lecture(lid).marks[0]"), 3);
  assert.equal(run("lecture(lid).read[0]"), 3);
  assert.equal(run('of("lectures",cid).length'), 4);
  run('S.courses[0].name="<script>alert(1)</script>";go("home")');
  assert.doesNotMatch(items["#app"].innerHTML, /<script>/);
  assert.match(run('format("## تست\\n\\n**Recall**")'), /dir="auto"/);
});
test("Backup checks and file import for Persian, Markdown and text", async () => {
  const { run } = app();
  assert.equal(run("validBackup({folio:1,files:{},contents:S}).courses.length"), 5);
  assert.throws(() => run("validBackup({folio:1,files:{},contents:{}})"));
  assert.equal((await run('parseFile(new File(["سلام\\n---\\nHello"],"lecture.md"))')).pages.length, 2);
  assert.equal(run('asPages("a".repeat(7800)).length'), 3);
  await run('fileStore("sample",new Blob(["course data"]))');
  assert.equal(await (await run('fileStore("sample")')).text(), "course data");
});
test("Tutor builds selected pages, validates generated items, saves by lecture", async () => {
  const { run } = app();
  run(
    `const l=S.lectures[2];const make=kind=>buildJob({kind,cid:l.cid,lid:l.id,start:'3',end:'3',language:'Persian',writing:'English',custom:'',count:'4'});`
  );
  assert.match(run('make("explain").prompt(make("explain").pages,1)'), /Persian/);
  assert.equal(run('make("full").pages.length'), 1);
  assert.equal(run('make("full").pages[0].i'), 2);
  assert.equal(run('buildJob({kind:"cards",cid:l.cid,lid:"",count:"3"}).pages.length'), 14);
  assert.throws(() => run(`parsePractice('[{"q":"x","options":["A","A"],"correct":0}]','questions')`));
  await run(`storeResult(make('cards'),'[{"front":"new","back":"card"}]')`);
  assert.equal(run("S.cards.at(-1).page"), 2);
  assert.equal(run("S.cards.at(-1).lid===l.id"), true);
  await run(`storeResult(make('questions'),'[{"q":"new","options":["A","B"],"correct":1}]')`);
  assert.equal(run("S.questions.at(-1).correct"), 1);
  run("editNote=()=>{};togglePreview=()=>{}");
  await run(`storeResult(make('exam'),'## Exam notes')`);
  assert.equal(run("S.notes.at(-1).body"), "## Exam notes");
  assert.equal(run("S.notes.at(-1).lid===l.id"), true);
});
test("Flashcards, retention scheduling and marking incorrect answers", () => {
  const { run } = app();
  run('go("cards"); startReview(true); actions.flip(); rate("good")');
  assert.equal(run("S.cards[0].interval"), 2);
  run(
    'active=null;go("questions");view="quiz";active={origin:"",questions:S.questions.slice(0,2),answers:{[S.questions[0].id]:0,[S.questions[1].id]:1}};finishExam()'
  );
  assert.equal(run("S.attempts.at(-1).score"), 1);
  assert.equal(run("S.questions[1].wrong"), true);
});
test("Official dynamic registration, reauthorization and identity checks", async () => {
  const host = "urn:uuid:" + randomUUID(),
    dest = "http://127.0.0.1:43827/auth/callback",
    tx = begin(host, dest);
  const q = new URL(tx.url).searchParams;
  assert.equal(q.get("client_id"), "dynamic_agent_client");
  assert.equal(q.get("code_challenge"), digest(tx.verifier));
  assert.equal(q.get("redirect_uri"), dest);
  assert.match(q.get("scope"), /chatgpt.tokens.use.direct/);
  assert.throws(() =>
    callback(tx, new URLSearchParams({ state: "mismatch", code: "x", client_id: "test_client" }))
  );
  const client = "test_client";
  assert.equal(
    callback(tx, new URLSearchParams({ state: tx.state, code: "x", client_id: client })).client,
    client
  );
  const tx2 = begin(host, dest, { client_id: client, subject: "a" });
  assert.equal(callback(tx2, new URLSearchParams({ state: tx2.state, code: "x" })).client, client);
  assert.throws(() =>
    callback(tx2, new URLSearchParams({ state: tx2.state, code: "x", client_id: "different" }))
  );
  const kp = generateKeyPairSync("rsa", { modulusLength: 2048 }),
    key = { ...kp.publicKey.export({ format: "jwk" }), kid: "test", alg: "RS256" };
  const pack = (o) => Buffer.from(JSON.stringify(o)).toString("base64url"),
    data =
      pack({ kid: "test", alg: "RS256" }) +
      "." +
      pack({
        iss: "https://auth.openai.com",
        aud: client,
        sub: "one",
        exp: Date.now() / 1000 + 1000,
        nonce: tx.nonce,
      });
  const jwt = data + "." + sign("RSA-SHA256", Buffer.from(data), kp.privateKey).toString("base64url");
  assert.equal(validateJWT(jwt, { keys: [key] }, client, tx.nonce).sub, "one");
  assert.throws(() => validateJWT(jwt, { keys: [key] }, client, "bad"));
  assert.ok(!planGranted({ access_token: "x", scopes: ["openid"] }));
});
test("Incomplete and failed ChatGPT streams are never saved as completed results", async () => {
  const chunks = [{ type: "response.output_text.delta", delta: "پاسخ" }];
  const event = (x) => new Response(x.map((z) => "data: " + JSON.stringify(z) + "\r\n\r\n").join("")).body;
  await assert.rejects(consume(event(chunks)));
  await assert.rejects(consume(event([...chunks, { type: "response.failed" }])));
  assert.equal(await consume(event([...chunks, { type: "response.completed" }])), "پاسخ");
  const orig = globalThis.fetch;
  try {
    globalThis.fetch = async (url, o) => {
      if (url.endsWith("/models"))
        return Response.json({
          models: [{ slug: "example", display_name: "Example", visibility: "list" }],
        });
      assert.equal(url, "https://api.openai.com/v1/responses");
      const body = JSON.parse(o.body);
      assert.equal(body.stream, true);
      assert.equal(body.store, false);
      assert.equal(body.model, "example");
      return new Response(event([...chunks, { type: "response.completed" }]));
    };
    assert.equal(
      await generate(
        { access_token: "testing", scopes: ["resource.invoke", "chatgpt.tokens.use.direct"] },
        { prompt: "Review", images: [] },
        new AbortController().signal
      ),
      "پاسخ"
    );
  } finally {
    globalThis.fetch = orig;
  }
});
test("Local server separates sessions, guards file ownership and prevents stale saves", async () => {
  const root = mkdtempSync(join(tmpdir(), "folio-test-")),
    host = "127.0.0.1:43827",
    app = makeLocal(root, "http://" + host, html);
  async function send(url, method = "GET", cookie = "", content = "", owner = "", extra = {}) {
    const req = Readable.from([Buffer.from(content)]);
    Object.assign(req, {
      method,
      url,
      headers: { cookie, host, "x-owner": owner, "x-folio": "1", ...extra },
    });
    const res = new EventEmitter();
    res.headers = {};
    res.setHeader = (k, v) => (res.headers[k] = v);
    res.end = (s) => {
      res.body = s;
    };
    res.writeHead = (status, headers) => {
      res.statusCode = status;
      Object.assign(res.headers, headers);
    };
    await app.controller(req, res);
    return res;
  }
  try {
    const c1 = (await send("/")).headers["Set-Cookie"].split(";")[0],
      c2 = (await send("/")).headers["Set-Cookie"].split(";")[0];
    const a = JSON.parse((await send("/api/me", "GET", c1)).body),
      b = JSON.parse((await send("/api/me", "GET", c2)).body);
    assert.notEqual(a.owner, b.owner);
    const update = JSON.stringify({
      data: JSON.stringify({ courses: [{ name: "Private" }] }),
      owner: a.owner,
      rev: 0,
    });
    assert.equal((await send("/api/state", "POST", c1, update)).statusCode, 200);
    assert.equal((await send("/api/state", "POST", c1, update)).statusCode, 409);
    assert.equal((await send("/api/state", "POST", c2, update)).statusCode, 409);
    assert.doesNotMatch((await send("/api/state", "GET", c2, "", b.owner)).body, /Private/);
    const path = "/api/file/" + randomUUID();
    assert.equal((await send(path, "PUT", c1, "File", a.owner)).statusCode, 200);
    assert.equal((await send(path, "GET", c1, "", a.owner)).body.toString(), "File");
    assert.equal((await send(path, "GET", c2, "", b.owner)).statusCode, 404);
    assert.equal((await send("/api/me", "GET", c1, "", "", { host: "example.com" })).statusCode, 403);
    assert.equal((await send("/api/state", "GET", "")).statusCode, 401);
    assert.match(
      JSON.parse((await send("/api/connect", "POST", c1, "{}")).body).url,
      /^https:\/\/auth\.openai\.com/
    );
  } finally {
    app.close();
    rmSync(root, { recursive: true, force: true });
  }
});
test("Simulated approval creates a separate library, keeps tokens server side and reconnects", async () => {
  const root = mkdtempSync(join(tmpdir(), "folio-auth-")),
    host = "127.0.0.1:43827",
    app = makeLocal(root, "http://" + host, html);
  const original = globalThis.fetch;
  let cookie = "",
    owner = "",
    nonce = "",
    signed = false;
  async function call(url, body) {
    const req = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []);
    Object.assign(req, {
      method: body ? "POST" : "GET",
      url,
      headers: { cookie, host, "x-owner": owner, "x-folio": "1" },
    });
    const res = new EventEmitter();
    res.headers = {};
    res.setHeader = (k, v) => (res.headers[k] = v);
    res.write = (chunk) => {
      res.frames = (res.frames || "") + chunk;
      return true;
    };
    res.end = (s) => {
      res.body = s;
    };
    res.writeHead = (status, headers) => {
      res.statusCode = status;
      Object.assign(res.headers, headers);
    };
    await app.controller(req, res);
    if (res.headers["Set-Cookie"]) cookie = res.headers["Set-Cookie"].split(";")[0];
    if (res.headers.Location) return res.headers.Location;
    if (res.frames)
      return res.frames
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line));
    return url === "/" ? null : JSON.parse(res.body);
  }
  const client = "test_folio",
    kp = generateKeyPairSync("rsa", { modulusLength: 2048 }),
    key = { ...kp.publicKey.export({ format: "jwk" }), kid: "k", alg: "RS256" },
    issuer = "https://auth.openai.com";
  const pack = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  globalThis.fetch = async (url, options) => {
    if (url.endsWith("/openid-configuration"))
      return Response.json({ issuer, jwks_uri: issuer + "/jwks", revocation_endpoint: issuer + "/revoke" });
    if (url.endsWith("/jwks")) return Response.json({ keys: [key] });
    if (url.endsWith("/revoke")) return new Response("");
    if (url === "https://api.openai.com/v1/models") {
      assert.equal(options.headers.Authorization, "Bearer test_token_only");
      return Response.json({ models: [{ slug: "study", visibility: "list" }] });
    }
    if (url === "https://api.openai.com/v1/responses") {
      assert.equal(options.headers.Authorization, "Bearer test_token_only");
      const b = JSON.parse(options.body);
      assert.equal(b.store, false);
      assert.equal(b.stream, true);
      assert.equal(b.model, "study");
      assert.equal(b.input[0].content[0].text, "A lecture about stars");
      return new Response(
        'data: {"type":"response.output_text.delta","delta":"A test summary"}\n\ndata: {"type":"response.completed"}\n\n'
      );
    }
    if (url.endsWith("/oauth/token")) {
      const input = options.body;
      assert.equal(input.get("client_id"), client);
      const payload =
        pack({ kid: "k", alg: "RS256" }) +
        "." +
        pack({
          iss: issuer,
          aud: client,
          sub: "one",
          name: "Learner",
          email: "learner@example.invalid",
          exp: Date.now() / 1000 + 1000,
          nonce,
        });
      const id_token =
        payload + "." + sign("RSA-SHA256", Buffer.from(payload), kp.privateKey).toString("base64url");
      signed = true;
      return Response.json({
        access_token: "test_token_only",
        refresh_token: "simulated",
        expires_in: 3600,
        scope: "openid profile email resource.invoke chatgpt.tokens.use.direct",
        id_token,
      });
    }
    throw Error("Unexpected request");
  };
  try {
    await call("/");
    const guest = (await call("/api/me")).owner;
    owner = guest;
    const auth = new URL((await call("/api/connect", { id: "" })).url);
    nonce = auth.searchParams.get("nonce");
    assert.equal(
      await call(
        "/auth/callback?code=example&client_id=" + client + "&state=" + auth.searchParams.get("state")
      ),
      "/?connected=1"
    );
    const account = await call("/api/me");
    assert.ok(signed && account.plan && account.connected);
    assert.notEqual(guest, account.owner);
    owner = account.owner;
    assert.doesNotMatch(JSON.stringify(account), /test_token_only|refresh_token|id_token/);
    assert.equal(account.email, "learner@example.invalid");
    assert.equal(account.welcome, true);
    await call("/api/acknowledge", { owner });
    assert.equal((await call("/api/me")).welcome, false);
    const job = { prompt: "A lecture about stars", images: [], owner };
    assert.match((await call("/api/ai/stream", { ...job, owner: guest })).error, /Account changed/);
    const frames = await call("/api/ai/stream", job);
    assert.deepEqual(frames, [
      { type: "start" },
      { type: "text", delta: "A test summary" },
      { type: "done", text: "A test summary" },
    ]);
    assert.doesNotMatch(JSON.stringify(frames), /test_token_only/);
    assert.equal(statSync(join(root, "token-" + digest(owner) + ".json")).mode & 0o777, 0o600);
    assert.equal((await call("/api/state", { rev: 0, data: '{"courses":[]}', owner })).rev, 1);
    assert.equal((await call("/api/logout", {})).confirmed, true);
    assert.equal((await call("/api/me")).owner, guest);
    const retry = new URL((await call("/api/connect", { id: account.owner })).url);
    nonce = retry.searchParams.get("nonce");
    assert.equal(retry.searchParams.get("client_id"), client);
    assert.equal(
      await call("/auth/callback?code=example&state=" + retry.searchParams.get("state")),
      "/?connected=1"
    );
    assert.equal((await call("/api/state")).rev, 1);
  } finally {
    globalThis.fetch = original;
    app.close();
    rmSync(root, { recursive: true, force: true });
  }
});
test("Uploaded notes stay isolated when turned into study sets and the offline tool can save", async () => {
  const { run } = app();
  run(
    `const n=S.notes[0]; n.title='Only this note'; n.body='One particular definition can describe a useful named category.';const job=buildJob({kind:'cards',noteId:n.id,cid:n.cid,lid:n.lid,language:'Persian',writing:'English',count:3,custom:''})`
  );
  assert.equal(run("job.pages.length"), 1);
  assert.match(run("job.pages[0].text"), /particular/);
  assert.doesNotMatch(run("job.title"), /undefined/);
  run("let submitFn;modal=(title,body,width,handler)=>{submitFn=handler};offlineTools(job);");
  await run(`submitFn({result:JSON.stringify([{front:'front',back:'back'}])})`);
  assert.equal(run("S.cards.at(-1).lid===n.lid"), true);
  assert.equal(run("S.cards.at(-1).page"), null);
  run(`S=blank();go('home');`);
  assert.match(run("home()"), /Create course/);
});
test("File mode boots without hosted credentials when persistent browser storage is unavailable", async () => {
  const { run, items } = app();
  await run("init()");
  assert.match(items["#app"].innerHTML, /My library/);
  assert.equal(run("volatile"), true);
});

test("English first, optional Persian RTL, independent tutoring preferences and literal course names", () => {
  const { run, items } = app();
  assert.equal(run("document.documentElement.lang"), "en");
  assert.equal(run("document.documentElement.dir"), "ltr");
  assert.equal(run("S.prefs.ui"), "en");
  assert.equal(run("S.prefs.language"), "English");
  assert.equal(run("S.prefs.writing"), "English");
  assert.match(items["#app"].innerHTML, /My courses/);
  run('S.courses[0].name="Settings"; S.lectures[2].title="My notes"; S.prefs.ui="fa";draw()');
  assert.equal(run("document.documentElement.lang"), "fa");
  assert.equal(run("document.documentElement.dir"), "rtl");
  assert.equal(run("S.prefs.language"), "English");
  assert.match(items["#app"].innerHTML, /تنظیمات/);
  assert.match(items["#app"].innerHTML, /درس‌های من/);
  assert.match(items["#app"].innerHTML, /صفحهٔ ۳ از/);
  assert.match(items["#app"].innerHTML, />Settings</);
  assert.match(items["#app"].innerHTML, />My notes</);
  assert.match(run("courseSelect(S.courses[0].id)"), />Settings<\/option>/);
  assert.equal(run('tr("To page (of 15)")'), "تا صفحه (از ۱۵)");
  assert.equal(
    run('tr("10 questions available. Answers and explanations appear after submission.")').includes(
      "۱۰ سؤال"
    ),
    true
  );
  assert.equal(run("Array.from(faStrings).filter(([k,v])=> !k || !v).length"), 0);
  for (const [target, expected] of [
    ["notes", "یادداشت‌های من"],
    ["cards", "مرور فاصله‌دار"],
    ["questions", "بانک سؤال"],
    ["planner", "برنامهٔ مطالعه"],
    ["stats", "صفحه‌های خوانده‌شده"],
    ["course", "بارگذاری فایل"],
    ["reader", "توضیح صفحه"],
  ]) {
    run(
      `go("${target}",${
        target === "course" ? "S.courses[0].id" : target === "reader" ? "S.lectures[2].id" : '""'
      })`
    );
    assert.ok(items["#app"].innerHTML.includes(expected), target);
  }
  run('S.prefs.language="Persian";S.prefs.ui="en";go("home")');
  assert.equal(run("document.documentElement.dir"), "ltr");
  assert.equal(run("S.prefs.language"), "Persian");
  assert.match(items["#app"].innerHTML, /My library/);
});
test("GitHub Pages starts without identity, backend, or external requests", async () => {
  const { run, items } = app();
  await run('location.protocol="https:"; location.hostname="amirkt20.github.io";init()');
  assert.equal(run("me.mode"), "file");
  assert.match(items["#app"].innerHTML, /Use ChatGPT/);
  assert.match(items["#app"].innerHTML, /Neural Networks/);
  assert.equal(run('location.hostname="localhost";publicDemo()'), false);
});
test("Settings expose a persistent reversible locale without changing note content", async () => {
  const { run, items } = app();
  run(
    'const dTest={showModal(){},querySelector(){return null},append(){}};const fTest={};const query=document.querySelector;document.querySelector=q=>q==="dialog"?dTest:q==="#form"?fTest:query(q); const FormData=class{constructor(form){return Object.entries(form)}};settings()'
  );
  assert.match(items["#overlay"].innerHTML, /Interface language/);
  assert.match(items["#overlay"].innerHTML, /value="en" selected/);
  assert.match(items["#overlay"].innerHTML, /فارسی/);
  await run('fTest.onsubmit({preventDefault(){},target:{ui:"fa",language:"Persian",writing:"English"}})');
  await run("saving");
  assert.equal(run("JSON.parse(prev).prefs.ui"), "fa");
  assert.equal(run("JSON.parse(prev).prefs.writing"), "English");
  run("settings()");
  assert.match(items["#overlay"].innerHTML, /زبان برنامه/);
  assert.match(items["#overlay"].innerHTML, /value="fa" selected/);
  assert.match(items["#overlay"].innerHTML, /ذخیرهٔ تنظیمات/);
  await run('fTest.onsubmit({preventDefault(){},target:{ui:"en"}})');
  assert.equal(run("document.documentElement.lang"), "en");
  assert.match(items["#app"].innerHTML, /My courses/);
});

test("Independent edits on two devices merge and same-note edits never overwrite", () => {
  const { run } = app();
  run(
    "const base=structuredClone(S),a=structuredClone(S),b=structuredClone(S);a.notes[1].title='Local';b.notes[2].body='Remote';b.prefs.language='Persian';a.prefs.writing='Dutch';const merged=mergeCloud(base,a,b)"
  );
  assert.equal(run("merged.notes[1].title"), "Local");
  assert.equal(run("merged.notes[2].body"), "Remote");
  assert.equal(run("merged.prefs.writing"), "Dutch");
  assert.equal(run("merged.prefs.language"), "Persian");
  assert.throws(() => run("b.notes[1].title='Conflict';mergeCloud(base,a,b)"), /overlap/);
  assert.throws(() => run("mergeCloud(base,a,blank())"), /overlap/);
});
test("Hosted account and backup controls are localized, with no paid generation fallback", () => {
  const { run, items } = app();
  items.dialog = items["#overlay"];
  items["#form"] = {};
  run(
    "me={mode:'hosted',owner:'example',connected:true,name:'Cloud user',email:'student@example.org'};draw();settings('account')"
  );
  assert.match(items["#app"].innerHTML, /Cloud library/);
  assert.match(items["#overlay"].innerHTML, /Cloud user/);
  assert.doesNotMatch(items["#overlay"].innerHTML, /API key|Sign-in only/);
  run("S.prefs.ui='fa';draw();settings('storage')");
  assert.equal(run("document.documentElement.dir"), "rtl");
  assert.match(items["#overlay"].innerHTML, /پشتیبان/);
  assert.match(items["#overlay"].innerHTML, /cloudImport/);
});

function studyDevice() {
  const { run, items } = app();
  items.dialog = items["#overlay"];
  items["#form"] = {};
  items["#liveAnswer"] = { setAttribute() {} };
  items["#aiMessage"] = {};
  items["#aiProgress"] = {};
  run(`me={mode:"local",owner:"verified-student",plan:true,connected:true,email:"student@example.invalid"};
       const source=S.lectures[2], initial=S.notes.length;
       const options={cid:source.cid,lid:source.id,language:"Persian",writing:"English",start:1,end:8,custom:"Explain gently"};
       editNote=()=>{}; togglePreview=()=>{};save=async()=>{};
       let inputs=[];`);
  return { run, items };
}
test("Desktop streams a selection into one note with its actual course and lecture", async () => {
  const { run, items } = studyDevice();
  await run(`request=async(path,opt)=>{
    if(path!=="/api/ai/stream")throw Error("unexpected endpoint");
    inputs.push(JSON.parse(opt.body));
    return new Response('{"type":"start"}\\n{"type":"text","delta":"study"}\\n{"type":"done","text":"A saved summary"}\\n',{headers:{"Content-Type":"application/x-ndjson"}});
  };
  directStudy(buildJob({...options,kind:"summary"}))`);
  assert.equal(run("S.notes.length===initial+1"), true);
  assert.equal(run("S.notes.at(-1).body"), "A saved summary");
  assert.equal(run("S.notes.at(-1).cid===source.cid&&S.notes.at(-1).lid===source.id"), true);
  assert.equal(run("inputs.length"), 1);
  assert.equal(run("inputs[0].owner"), "verified-student");
  assert.match(run("inputs[0].prompt"), /Summarize.*English/);
  assert.equal(items["#liveAnswer"].textContent, "A saved summary");
  assert.doesNotMatch(items.dialog.innerHTML, /Copy prompt|Paste the answer/);
});
test("A missing terminal frame does not save partial text. Retry keeps the finished pages", async () => {
  const { run, items } = studyDevice();
  await run(`const sequence=buildJob({...options,kind:"explain"});
 request=async(path,opt)=>{
  inputs.push(JSON.parse(opt.body));
  const body=inputs.length===2?{type:"text",delta:"unfinished"}:{type:"done",text:inputs.length===1?"First six":"Last two"};
  return new Response(JSON.stringify(body),{headers:{"Content-Type":"application/x-ndjson"}});
 };
 directStudy(sequence)`);
  assert.equal(run("S.notes.length===initial"), true);
  assert.equal(run("pausedStudy.finished.length"), 1);
  assert.match(items.dialog.innerHTML, /Retry generation/);
  assert.match(run("inputs[0].prompt"), /each page separately in Persian/);
  assert.doesNotMatch(run("inputs[0].prompt"), /page 7 ---/);
  await run("resumeAI()");
  assert.equal(run("inputs.length"), 3);
  assert.equal(run("inputs[1].prompt===inputs[2].prompt"), true);
  assert.match(run("inputs[2].prompt"), /page 7 ---/);
  assert.equal(run("S.notes.at(-1).body"), "First six\n\nLast two");
  assert.equal(run("S.notes.length===initial+1"), true);
});
test("Selection and language are respected for a full lesson, and cancel stops before saving", async () => {
  const { run } = studyDevice();
  run(`const section=buildJob({...options,start:2,end:3,kind:"lesson"});
 streamLesson=async(x,signal)=>{inputs.push(x);closeModal();signal.throwIfAborted();return "unused";}`);
  await run("directStudy(section)");
  assert.match(run("inputs[0].prompt"), /self-contained lesson in Persian/);
  assert.match(run("inputs[0].prompt"), /page 2 ---/);
  assert.doesNotMatch(run("inputs[0].prompt"), /page (1|4) ---/);
  assert.equal(run("pausedStudy===null && S.notes.length===initial"), true);
  assert.throws(() => run('buildJob({...options,kind:"summary",end:999})'), /valid page range/);
});
test("Hosted sessions and identity-only accounts cannot start inference", async () => {
  const { run } = studyDevice();
  await assert.rejects(run("me.plan=false;streamLesson({},new AbortController().signal,()=>{})"), /Connect/);
  await assert.rejects(
    run('me.mode="hosted";me.plan=true;streamLesson({},new AbortController().signal,()=>{})'),
    /Connect/
  );
  assert.equal(run("equalAccount('LEARNER@example.invalid','learner@example.invalid')"), true);
  assert.equal(run("equalAccount('different@example.invalid',me.email)"), false);
  assert.equal(run("equalAccount('','')"), false);
  assert.equal(
    new URL(
      begin("urn:uuid:" + randomUUID(), "http://127.0.0.1:43827/auth/callback", {
        client_id: "test",
        requestPlan: true,
      }).url
    ).searchParams.get("prompt"),
    "consent"
  );
  assert.equal(
    new URL(
      begin("urn:uuid:" + randomUUID(), "http://127.0.0.1:43827/auth/callback", { client_id: "test" }).url
    ).searchParams.has("prompt"),
    false
  );
});
test("Cloud pairing requires the opener, expected origin, matching request and explicit approval", async () => {
  const { run, items } = studyDevice();
  run(`me.mode="hosted";location.origin=libraryOrigin;
 const opener=window.opener={};const nonce=uid();pendingShare={nonce};
 const channel=new MessageChannel();
 const offer={source:opener,origin:desktopOrigin,data:{type:"folio:storage",nonce,email:me.email},ports:[channel.port1]};
 let messages=[];channel.port2.onmessage=({data})=>messages.push(data);`);
  try {
    assert.equal(run("trustedDesktopMessage(offer)"), true);
    assert.equal(run("trustedDesktopMessage({...offer,origin:'https://other.invalid'})"), false);
    assert.equal(run("trustedDesktopMessage({...offer,source:{}})"), false);
    assert.equal(run("trustedDesktopMessage({...offer,data:{...offer.data,nonce:uid()}})"), false);
    run("desktopMessage(offer)");
    assert.match(items.dialog.innerHTML, /Allow this session/);
    assert.equal(run("messages.length===0 && !sharePort && pendingShare.port===channel.port1"), true);
    for (const path of [
      "/api/me",
      "/api/logout",
      "/api/ai",
      "/api/ai/stream",
      "/api/connect",
      "/auth/callback",
      "/api/models",
      "/api/state?x=1",
    ])
      assert.equal(run(`storageRoute("${path}","POST")||storageRoute("${path}")`), false);
    assert.equal(run('storageRoute("/api/state","POST")&&storageRoute("/api/file/"+uid(),"GET")'), true);
    await run(`prev=JSON.stringify(S); request=async (path)=>{
 inputs.push(path);return Response.json(path==="/api/changes"?{rev:1}:{data:prev,rev:1});};grantDesktop()`);
    assert.equal(run("sharePort===channel.port1"), true);
    await run(`new Promise(resolve=>{channel.port2.onmessage=({data})=>{messages.push(data);if(data.type==="response")resolve()};
 channel.port2.postMessage({id:"blocked",path:"/api/ai/stream",method:"POST"});
 channel.port2.postMessage({id:"read",path:"/api/state",method:"GET"})})`);
    assert.equal(run('messages[0].type==="approved"&&messages[1].id==="read"'), true);
    assert.equal(run('inputs.join(",")'), "/api/changes,/api/state");
  } finally {
    run("channel.port1.close();channel.port2.close()");
  }
});
