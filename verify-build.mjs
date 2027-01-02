// Load only the local release bundle. No browser cookies or external requests.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { strict as check } from "node:assert";
import vm from "node:vm";
const { default: worker } = await import(pathToFileURL(resolve("dist/server/index.js")));
const base = "https://study.invalid";
const get = (path, account = false) =>
  worker.fetch(
    new Request(base + path, { headers: account ? { "oai-authenticated-user-id": "qa-user" } : {} }),
    {}
  );
for (const account of [false, true]) {
  const response = await get("/", account);
  check.equal(response.status, 200);
  const page = await response.text();
  check.match(response.headers.get("cache-control"), /no-store/);
  const script = page.split("<script>")[1].split("</script>")[0];
  const hash = createHash("sha256").update(script.replace(/\r\n?/g, "\n")).digest("base64");
  check.ok(response.headers.get("content-security-policy").includes("'sha256-" + hash + "'"));
  new vm.Script(script);
  if (!account) {
    check.ok(page.includes('href="/signin-with-chatgpt?return_to=%2F"'));
    check.ok(page.includes('target="_top"'));
    check.ok(!page.includes("Neural Networks"));
    check.match(page, /فارسی/);
  } else {
    check.match(page, /Neural Networks/);
    check.match(page, /cloudExit/);
    check.match(page, /\/manifest.webmanifest/);
    check.doesNotMatch(page, /\/\*(?:LAKE|BOOKS|WORKER|PDF|ICONS|APP)\*\//);
  }
}
for (const f of [
  "icon-192.png",
  "icon-512.png",
  "sw.js",
  "books.jpg",
  "lake.jpg",
  "manifest.webmanifest",
  "pdf.min.mjs",
  "pdf.worker.min.mjs",
]) {
  const r = await get("/" + f);
  check.equal(r.status, 200);
  check.deepEqual(Buffer.from(await r.arrayBuffer()), readFileSync((process.argv[2] || "./") + f));
}
for (const request of [
  "/api/me",
  "/api/state",
  "/api/history",
  "/api/changes",
  "/api/file/" + crypto.randomUUID(),
]) {
  check.equal((await get(request)).status, 401);
}
check.equal((await get("/api/state", true)).status, 403);
console.log(
  "Release bundle checked. Login, authenticated shell, both scripts and CSP hashes, 8 assets, 6 access guards passed."
);
