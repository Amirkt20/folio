import fs from "node:fs";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("./", import.meta.url)));
const read = (f) => fs.readFileSync(f, "utf8");
for (const folder of ["dist/server", "dist/.openai"]) fs.mkdirSync(folder, { recursive: true });
fs.copyFileSync(".openai/hosting.json", "dist/.openai/hosting.json");
fs.mkdirSync("dist/.openai/drizzle", { recursive: true });
fs.copyFileSync("0000_library.sql", "dist/.openai/drizzle/0000_library.sql");
fs.writeFileSync(
  "dist/server/index.js",
  read("worker.js") + "\nconst FOLIO_APP=" + JSON.stringify(read("Folio.html")) + ";\n"
);
console.log("Prepared private Worker and schema.");
