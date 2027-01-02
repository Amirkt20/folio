import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
process.chdir(fileURLToPath(new URL("./", import.meta.url)));
const read = (f) => fs.readFileSync(f, "utf8");
const manifest = JSON.parse(read(".openai/hosting.json"));
if (!manifest.d1 || !manifest.r2 || !manifest.project_id?.startsWith("appgprj_"))
  throw Error("Configure the Sites project first.");
const css = ["main", "study", "responsive", "rtl", "cloud"]
  .map((x) => read(x + ".css"))
  .join("\n")
  .replace("LAKE", "/lake.jpg")
  .replace("BOOKS", "/books.jpg");
const js = ["data", "i18n", "ui", "reader", "study", "ai", "tools", "cloud", "desktop", "events"]
  .map((x) => read(x + ".js"))
  .join("\n");
new Function(js);
const head =
  '<link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icon-192.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Folio">';
const app = read("base.html")
  .replace("</head>", head + "</head>")
  .replace("/*STYLE*/", () => css)
  .replace("/*ICONS*/{}", () => read("icons.json"))
  .replace("/*PDF*/", "")
  .replace("/*WORKER*/", "")
  .replace("/*APP*/", () => js.replace(/<\/script/gi, "<\\/script"));
const auth = read("login.html").replace("</head>", head + "</head>");
const hash = (html) =>
  createHash("sha256").update(html.split("<script>")[1].split("</script>")[0]).digest("base64");
const assets = {};
for (const [f, type] of Object.entries({
  "lake.jpg": "image/jpeg",
  "books.jpg": "image/jpeg",
  "pdf.min.mjs": "text/javascript",
  "pdf.worker.min.mjs": "text/javascript",
  "icon-192.png": "image/png",
  "icon-512.png": "image/png",
  "manifest.webmanifest": "application/manifest+json",
  "sw.js": "text/javascript",
}))
  assets["/" + f] = [type, fs.readFileSync(f).toString("base64")];
for (const folder of ["dist/server", "dist/.openai"]) fs.mkdirSync(folder, { recursive: true });
fs.copyFileSync(".openai/hosting.json", "dist/.openai/hosting.json");
fs.mkdirSync("dist/.openai/drizzle", { recursive: true });
for(const name of ["0000_library.sql", "0001_cloud.sql"]) fs.copyFileSync(name,"dist/.openai/drizzle/"+name);
const constants = {
  FOLIO_APP: app,
  LOGIN_PAGE: auth,
  APP_HASH: hash(app),
  LOGIN_HASH: hash(auth),
  FOLIO_ASSETS: assets,
};
fs.writeFileSync(
  "dist/server/index.js",
  read("worker.js") +
    "\n" +
    Object.entries(constants)
      .map(([k, v]) => "const " + k + "=" + JSON.stringify(v) + ";")
      .join("\n")
);
console.log("Prepared Folio Cloud", Buffer.byteLength(app), "bytes of app shell");
