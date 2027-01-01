import http from "node:http";
import fs from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import {
  begin,
  callback,
  exchange,
  refresh,
  models,
  generate,
  planGranted,
  revoke,
  random,
  digest,
} from "./plan.mjs";

export function makeLocal(root, origin, html) {
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path.join(root, "folio.sqlite"));
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS profiles(id TEXT PRIMARY KEY, client TEXT, subject TEXT, name TEXT, email TEXT);
 CREATE TABLE IF NOT EXISTS libraries(owner TEXT PRIMARY KEY, revision INTEGER, content TEXT);
 CREATE TABLE IF NOT EXISTS blobs(owner TEXT, id TEXT, body BLOB, PRIMARY KEY(owner,id));
 CREATE TABLE IF NOT EXISTS data(k TEXT PRIMARY KEY,v TEXT);
 CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, guest TEXT, owner TEXT, expiration INTEGER);`);
  const get = (sql, ...args) => db.prepare(sql).get(...args),
    run = (sql, ...args) => db.prepare(sql).run(...args);
  const host = get("SELECT v FROM data WHERE k='host'")?.v || "urn:uuid:" + randomUUID();
  run("INSERT OR IGNORE INTO data VALUES ('host',?)", host);
  const pending = new Map(),
    locks = new Map();
  function profile(owner) {
    return get("SELECT * FROM profiles WHERE id=?", owner);
  }
  function locked(owner, fn) {
    const next = (locks.get(owner) || Promise.resolve()).catch(() => {}).then(fn);
    locks.set(owner, next);
    const clear = () => {
      if (locks.get(owner) === next) locks.delete(owner);
    };
    next.then(clear, clear);
    return next;
  }
  const secret = (owner) => path.join(root, "token-" + digest(owner) + ".json");
  function readToken(owner) {
    const file = secret(owner);
    return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
  }
  function persist(owner, obj) {
    const file = secret(owner),
      tmp = file + "." + random();
    fs.writeFileSync(tmp, JSON.stringify(obj), { mode: 0o600, flag: "wx" });
    fs.renameSync(tmp, file);
  }
  async function current(owner) {
    let t = readToken(owner);
    if (!planGranted(t)) throw Error("Connect your ChatGPT plan first.");
    if (t.expires < Date.now() + 90000) {
      t = await refresh(t);
      persist(owner, t);
    }
    return t;
  }
  function session(sid) {
    const old = sid && get("SELECT * FROM sessions WHERE id=? AND expiration>?", digest(sid), Date.now());
    if (old) return old;
  }
  function issue(res, guest = "guest-" + random(), owner = guest) {
    const sid = random();
    run("DELETE FROM sessions WHERE expiration<?", Date.now());
    run("INSERT INTO sessions VALUES (?,?,?,?)", digest(sid), guest, owner, Date.now() + 2592000000);
    res.setHeader(
      "Set-Cookie",
      "folio_session=" + sid + "; HttpOnly; Path=/; SameSite=Lax; Max-Age=2592000"
    );
    return session(sid);
  }
  const controller = async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; worker-src blob:; connect-src 'self' blob:; font-src blob: data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
    );
    const reply = (status, data) => {
      res.statusCode = status;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(data));
    };
    const redirect = (dest) => {
      res.writeHead(303, { Location: dest });
      res.end();
    };
    try {
      if (
        req.headers.host !== new URL(origin).host ||
        (req.headers.origin && req.headers.origin !== origin)
      )
        return reply(403, { error: "This app runs on the current device only." });
      const url = new URL(req.url, origin),
        p = url.pathname,
        m = req.method;
      if (url.origin !== origin) return reply(400, {});
      let s = session(/(?:^|; *)folio_session=([A-Za-z0-9_-]+)/.exec(req.headers.cookie || "")?.[1]);
      if (m === "GET" && p === "/") {
        if (!s) s = issue(res);
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.end(html);
        return;
      }
      if (!s) return reply(401, { error: "Reopen the library to start a new session." });
      const owner = s.owner;
      if (p === "/auth/callback" && m === "GET") {
        try {
          const tx = pending.get(s.id);
          if (!tx) throw Error("Missing attempt.");
          const { client, code } = callback(tx, url.searchParams);
          pending.delete(s.id);
          run("INSERT OR REPLACE INTO data VALUES (?,?)", "retry:" + s.id, client);
          const t = await exchange(tx, client, code),
            id = digest(JSON.stringify([client, t.subject]));
          persist(id, t);
          run("INSERT OR REPLACE INTO profiles VALUES (?,?,?,?,?)", id, client, t.subject, t.name, t.email);
          run("DELETE FROM data WHERE k=?", "retry:" + s.id);
          run("DELETE FROM sessions WHERE id=?", s.id);
          issue(res, s.guest, id);
          return redirect("/?connected=1");
        } catch {
          return redirect("/?login=failed");
        }
      }
      if (req.headers["x-folio"] !== "1" || req.headers["sec-fetch-site"] === "cross-site")
        return reply(403, { error: "Open the local Folio window." });
      async function bytes(limit) {
        let size = 0,
          chunks = [];
        for await (const chunk of req) {
          size += chunk.length;
          if (size > limit) throw Error("Request too large.");
          chunks.push(chunk);
        }
        return Buffer.concat(chunks);
      }
      const json = async () => JSON.parse((await bytes(64 * 1024 * 1024)).toString());
      if (p === "/api/me" && m === "GET") {
        const a = profile(owner),
          accounts = db.prepare("SELECT id,name FROM profiles ORDER BY name").all();
        const retry = !!get("SELECT v FROM data WHERE k=?", "retry:" + s.id);
        return reply(200, {
          mode: "local",
          owner,
          accounts,
          retry,
          name: a?.name || "Guest",
          plan: !!planGranted(readToken(owner)),
          connected: !!a,
        });
      }
      if (p === "/api/connect" && m === "POST") {
        const { id } = await json(),
          account =
            id === "retry"
              ? { client_id: get("SELECT v FROM data WHERE k=?", "retry:" + s.id)?.v }
              : id
              ? profile(id)
              : null;
        if (id && !account) return reply(404, { error: "Account not found." });
        const tx = begin(
          host,
          origin + "/auth/callback",
          account ? { ...account, client_id: account.client || account.client_id } : null
        );
        pending.set(s.id, tx);
        return reply(200, { url: tx.url });
      }
      if (p === "/api/logout" && m === "POST") {
        const confirmed = await locked(owner, async () => {
          const t = readToken(owner),
            ok = await revoke(t);
          fs.rmSync(secret(owner), { force: true });
          return ok;
        });
        run("DELETE FROM sessions WHERE owner=?", owner);
        issue(res, s.guest);
        return reply(200, { confirmed });
      }
      if (p === "/api/state" && m === "GET") {
        if (req.headers["x-owner"] !== owner)
          return reply(409, { error: "Account changed. Reload this window." });
        const state = get("SELECT content data,revision rev FROM libraries WHERE owner=?", owner);
        return reply(200, state || { data: null, rev: 0 });
      }
      if (p === "/api/state" && m === "POST") {
        const input = await json();
        if (
          input.owner !== owner ||
          !Number.isSafeInteger(input.rev) ||
          typeof input.data !== "string" ||
          !Array.isArray(JSON.parse(input.data)?.courses)
        )
          return reply(409, { error: "Account changed. Reload this window." });
        const ok =
          input.rev === 0
            ? run("INSERT OR IGNORE INTO libraries VALUES (?,?,?)", owner, 1, input.data)
            : run(
                "UPDATE libraries SET content=?,revision=revision+1 WHERE owner=? AND revision=?",
                input.data,
                owner,
                input.rev
              );
        return ok.changes
          ? reply(200, { rev: input.rev + 1 })
          : reply(409, { error: "Library changed in another window. Export a copy and reload." });
      }
      if (/^\/api\/file\/[a-f0-9-]{32,36}$/.test(p)) {
        const id = p.split("/").pop();
        if (req.headers["x-owner"] !== owner)
          return reply(409, { error: "Account changed. Reload this window." });
        if (m === "PUT") {
          const buffer = await bytes(100 * 1024 * 1024);
          run("INSERT OR REPLACE INTO blobs VALUES (?,?,?)", owner, id, buffer);
          return reply(200, { ok: true });
        }
        if (m === "DELETE") {
          run("DELETE FROM blobs WHERE owner=? AND id=?", owner, id);
          return reply(200, { ok: true });
        }
        if (m === "GET") {
          const x = get("SELECT body FROM blobs WHERE owner=? AND id=?", owner, id);
          if (!x) return reply(404, { error: "Source file is missing." });
          res.setHeader("Content-Type", "application/octet-stream");
          res.setHeader("Content-Disposition", "attachment");
          return res.end(Buffer.from(x.body));
        }
      }
      if (m === "GET" && p === "/api/models")
        return reply(200, await locked(owner, async () => models(await current(owner))));
      if (m === "POST" && p === "/api/ai") {
        const job = await json();
        if (job.owner !== owner) return reply(409, { error: "Account changed. Reload before generating." });
        const control = new AbortController();
        res.once("close", () => {
          if (!res.writableEnded) control.abort();
        });
        const text = await locked(owner, async () => generate(await current(owner), job, control.signal));
        return reply(200, { text });
      }
      reply(404, { error: "Unknown command." });
    } catch (err) {
      const safe =
        /^(Connect your|Your session|ChatGPT|Plan access|Select|Sign in|Reconnect|Generation|Request too|Invalid page|Sign-in)/.test(
          err.message
        );
      if (!res.headersSent)
        reply(400, {
          error: safe
            ? err.message
            : "Could not finish the request. Check the connection or available storage.",
        });
    }
  };
  return { controller, close: () => db.close() };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.umask(0o077);
  const port = Number(process.env.FOLIO_PORT || 43827),
    origin = "http://127.0.0.1:" + port;
  const app = makeLocal(
    path.join(homedir(), ".folio-personal"),
    origin,
    fs.readFileSync(new URL("./Folio.html", import.meta.url))
  );
  const server = http.createServer(app.controller);
  server.on("error", (e) => {
    console.error(
      e.code === "EADDRINUSE"
        ? "Port in use. If Folio is already running, return to its browser tab."
        : "Could not start Folio: " + e.code
    );
    process.exitCode = 1;
    app.close();
  });
  server.listen(port, "127.0.0.1", () => {
    console.log(
      "Folio is ready at " + origin + "\nKeep this window open while studying. Press Ctrl+C to stop."
    );
    if (!process.argv.includes("--no-open")) {
      const [cmd, ...args] =
        process.platform === "darwin"
          ? ["open", origin]
          : process.platform === "win32"
          ? ["rundll32", "url.dll,FileProtocolHandler", origin]
          : ["xdg-open", origin];
      spawn(cmd, args, { stdio: "ignore" })
        .on("error", () => console.log("Open the address above in a browser."))
        .unref();
    }
  });
}
