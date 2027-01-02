import fs from "node:fs";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("./", import.meta.url)));
const read = (f) => fs.readFileSync(f, "utf8");
const encoded = (f) => fs.readFileSync(f).toString("base64");
const css = ["main", "study", "responsive", "rtl", "cloud"].map((name) => read(name + ".css")).join("\n");
const js = ["data", "i18n", "ui", "reader", "study", "ai", "tools", "cloud", "desktop", "events"]
  .map((name) => read(name + ".js"))
  .join("\n");
new Function(js);
function build(portable) {
  // Pages can cache the artwork and load the PDF engine on demand.
  const image = (f) => (portable ? "data:image/png;base64," + encoded(f) : f.replace(".png", ".jpg"));
  const styles = css.replace("LAKE", () => image("lake.png")).replace("BOOKS", () => image("books.png"));
  const app = read("base.html")
    .replace("/*STYLE*/", () => styles)
    .replace("/*ICONS*/{}", () => read("icons.json"))
    .replace("/*PDF*/", () => (portable ? encoded("pdf.min.mjs") : ""))
    .replace("/*WORKER*/", () => (portable ? encoded("pdf.worker.min.mjs") : ""))
    .replace("/*APP*/", () => js.replace(/<\/script/gi, "<\\/script"));
  const filename = portable ? "Folio.html" : "index.html";
  fs.writeFileSync(filename, app);
  console.log(filename, (Buffer.byteLength(app) / 1048576).toFixed(2), "MiB");
}
build(true);
build(false);
