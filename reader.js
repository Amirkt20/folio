let pdfLib,
  pdfPromise,
  pdfKey = "",
  pdfDoc,
  zoom = 1,
  readerTab = "study",
  readerMode = "page";
function toURL(src, mime = "text/javascript") {
  return URL.createObjectURL(new Blob([Uint8Array.from(atob(src), (v) => v.charCodeAt(0))], { type: mime }));
}
async function pdfAPI() {
  if (!pdfPromise)
    pdfPromise = (async () => {
      pdfLib = await import(pdfSource ? toURL(pdfSource) : "./pdf.min.mjs");
      pdfLib.GlobalWorkerOptions.workerSrc = workerSource
        ? toURL(workerSource)
        : new URL("pdf.worker.min.mjs", document.baseURI).href;
      return pdfLib;
    })();
  return pdfPromise;
}
async function loadPDF(file) {
  const lib = await pdfAPI();
  return lib.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    isEvalSupported: false,
    useSystemFonts: true,
    useWasm: false,
    stopAtErrors: false,
  }).promise;
}
async function getPDF(id) {
  if (pdfKey === id && pdfDoc) return pdfDoc;
  const f = await fileStore(id);
  if (!f) throw Error("Original PDF is unavailable on this device.");
  if (pdfDoc) await pdfDoc.destroy();
  pdfDoc = await loadPDF(f);
  pdfKey = id;
  return pdfDoc;
}
async function textPDF(f) {
  const doc = await loadPDF(f),
    list = [];
  if (doc.numPages > 5000) {
    await doc.destroy();
    throw Error("Split PDFs longer than 5,000 pages.");
  }
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      const p = await doc.getPage(i),
        a = await p.getTextContent();
      let t = "";
      for (const v of a.items) {
        if (v.str != null) t += v.str + (v.hasEOL ? "\n" : " ");
      }
      list.push(t.trim());
      p.cleanup();
      if ($("#importStatus"))
        $("#importStatus").textContent = tr("Reading page " + i + " of " + doc.numPages);
    }
  } finally {
    await doc.destroy();
  }
  return list;
}
function asPages(s) {
  const result = [];
  for (let part of s.replace(/\r/g, "").split(/\f|\n---+\s*\n/)) {
    part = part.trim();
    while (part.length > 3300) {
      const boundary = part.lastIndexOf(" ", 3200),
        split = boundary >= 2000 ? boundary : 3200;
      result.push(part.slice(0, split));
      part = part.slice(split).trim();
    }
    if (part) result.push(part);
  }
  return result;
}
async function office(file, type) {
  const data = await file.arrayBuffer(),
    dv = new DataView(data),
    dec = new TextDecoder(),
    u16 = (p) => dv.getUint16(p, true),
    u32 = (p) => dv.getUint32(p, true);
  let pos = data.byteLength - 22;
  while (pos >= 0 && pos > data.byteLength - 65560 && u32(pos) !== 0x06054b50) pos--;
  if (pos < 0 || u32(pos) !== 0x06054b50) throw Error("Unreadable or protected Office document.");
  const total = u16(pos + 10),
    entries = [];
  pos = u32(pos + 16);
  for (let i = 0; i < total; i++) {
    if (u32(pos) !== 0x02014b50) throw Error("Invalid document structure.");
    const name = dec.decode(data.slice(pos + 46, pos + 46 + u16(pos + 28))),
      slide = /^ppt\/slides\/slide(\d+)\.xml$/.exec(name);
    if (type === "PPTX" ? slide : name === "word/document.xml") {
      let offset = u32(pos + 42);
      const start = offset + 30 + u16(offset + 26) + u16(offset + 28);
      entries.push({ idx: Number(slide?.[1] || 0), start, size: u32(pos + 20), method: u16(pos + 10) });
    }
    pos += 46 + u16(pos + 28) + u16(pos + 30) + u16(pos + 32);
  }
  let pages = [],
    bytes = 0;
  for (const z of entries.sort((a, b) => a.idx - b.idx)) {
    let stream = new Blob([data.slice(z.start, z.start + z.size)]).stream();
    if (z.method === 8) stream = stream.pipeThrough(new DecompressionStream("deflate-raw"));
    else if (z.method !== 0) throw Error("Unsupported Office compression.");
    let chunks = [];
    for await (const chunk of stream) {
      bytes += chunk.length;
      if (bytes > 40000000) throw Error("This document contains too much text. Export a smaller PDF.");
      chunks.push(chunk);
    }
    const xml = new DOMParser().parseFromString(await new Blob(chunks).text(), "application/xml");
    if (xml.querySelector("parsererror")) throw Error("Could not read the Office text.");
    pages.push(
      [...xml.getElementsByTagNameNS("*", "p")]
        .map((p) => [...p.getElementsByTagNameNS("*", "t")].map((x) => x.textContent).join(""))
        .join("\n")
        .trim()
    );
  }
  if (!pages.some(Boolean)) throw Error("No readable text. Export slides as PDF to retain images.");
  return type === "DOCX" ? asPages(pages[0]) : pages;
}
async function parseFile(f) {
  if (f.size > 100 * 1024 * 1024) throw Error("Split files larger than 100 MB before importing.");
  const kind = f.name.split(".").pop().toUpperCase(),
    title = f.name.replace(/\.[^.]+$/, "") || "Untitled";
  let pages;
  if (kind === "PDF") pages = await textPDF(f);
  else if (["DOCX", "PPTX"].includes(kind)) pages = await office(f, kind);
  else if (["MD", "TXT"].includes(kind)) pages = asPages(await f.text());
  else if (["PNG", "JPG", "JPEG", "WEBP"].includes(kind)) pages = [""];
  else throw Error("Unsupported format. Use a PDF, PPTX, DOCX, Markdown, plain text or image.");
  if (!pages.length) throw Error("The file is empty.");
  return { pages, kind, title };
}
async function importFiles(files, courseId = cid, asNote = false) {
  if (!files.length || !course(courseId)) return;
  let successes = 0,
    problems = [];
  for (const file of files) {
    modal(
      "Adding materials",
      `<p class="clip">${esc(file.name)}</p><progress></progress><p id="importStatus">${tr(
        "Reading document…"
      )}</p>`
    );
    try {
      const { pages, kind, title } = await parseFile(file),
        id = uid();
      if (asNote && !pages.some(Boolean))
        throw Error("Import scanned pages as a lecture and use the visual tutor.");
      await fileStore(id, file);
      if (asNote)
        S.notes.push({
          id,
          cid: courseId,
          lid: "",
          title,
          tags: ["Imported"],
          body: pages
            .map((p, i) => (pages.length > 1 ? "## " + tr("Page") + " " + (i + 1) + "\n" : "") + p)
            .join("\n\n"),
          file: file.name,
          kind,
          t: now(),
        });
      else
        S.lectures.push({
          id,
          cid: courseId,
          title,
          pages,
          page: 0,
          kind,
          file: file.name,
          marks: [],
          read: [],
          t: now(),
        });
      await save();
      if (saveError)
        throw Error("Your file could not be synced. Export your edits and check your connection.");
      successes++;
    } catch (e) {
      problems.push(file.name + " — " + tr(e.message));
    }
  }
  closeModal();
  go("course", courseId, asNote ? "notes" : "lectures");
  if (problems.length)
    modal(
      "Import summary",
      `<p>${tr(successes + " added")}</p>${problems
        .map((x) => '<p class="red">' + esc(x) + "</p>")
        .join("")}${btn("close", "Done", "", "primary")}`
    );
  else toast(count(successes, "file") + " added");
}
function pasteLecture() {
  modal(
    "Add text lecture",
    line("Lecture title", input("title", "", "Lecture title", "required maxlength=140")) +
      line(
        "Content",
        `<textarea dir="auto" rows="10" name="body" placeholder="${tr(
          "Separate pages with a line containing ---"
        )}" required></textarea>`
      ) +
      footer("Add lecture"),
    "wide",
    (d) => {
      let pages = asPages(d.body);
      if (!d.title.trim() || !pages.length) throw Error("Add a title and content.");
      S.lectures.push({
        id: uid(),
        cid,
        title: d.title.trim(),
        pages,
        page: 0,
        kind: "Text",
        marks: [],
        read: [],
        t: now(),
      });
      save();
      closeModal();
      draw();
    }
  );
}
function isImage(l) {
  return ["PNG", "JPG", "JPEG", "WEBP"].includes(l.kind);
}
async function visual(l, i, canvas, scale = 1) {
  if (l.kind === "PDF") {
    const pdf = await getPDF(l.id);
    const p = await pdf.getPage(i + 1);
    const v = p.getViewport({ scale: 1 }),
      target = Math.min(2400, Math.floor(1350 * scale)),
      view = p.getViewport({ scale: Math.min(target / v.width, 3300 / v.height) });
    canvas.width = Math.ceil(view.width);
    canvas.height = Math.ceil(view.height);
    await p.render({ canvas, canvasContext: canvas.getContext("2d"), viewport: view }).promise;
  } else {
    const img = await createImageBitmap(await fileStore(l.id)),
      z = Math.min(1, 1800 / Math.max(img.height, img.width));
    canvas.width = img.width * z;
    canvas.height = img.height * z;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    img.close();
  }
}
function reader() {
  const l = lecture(lid),
    c = course(cid),
    visualPage = isImage(l) || l.kind === "PDF",
    pos = l.page,
    done = l.read.includes(pos);
  const saved = of("notes", cid, lid).sort((a, b) => b.t - a.t);
  return `<div class="readerHeader"><button class="brand" data-act="go" data-id="home" aria-label="${tr(
    "Folio library"
  )}">${logo}Folio</button><button class="back clip" data-act="course" data-id="${cid}">${ic(
    "LibraryBig"
  )}<span class="clip">${esc(c.name)}</span></button>${ic(
    "ChevronRight",
    15
  )}<span class="clip" dir="auto">${esc(l.title)}</span><div class="grow"></div>${ib(
    "timer",
    "Timer",
    "Focus timer"
  )}${ib("lectureMenu", "Ellipsis", "Lecture options", lid)}</div>
 <div class="readerGrid"><section class="viewer">
 <div class="pageTools">${ib("prev", "ChevronLeft", "Previous page", "", "", 21, pos === 0 ? "disabled" : "")}
 <span><input id="pageInput" type="number" min="1" max="${l.pages.length}" value="${
    pos + 1
  }" aria-label="${tr("Page")}"> / ${l.pages.length}</span>${ib(
    "next",
    "ChevronRight",
    "Next page",
    "",
    "",
    21,
    pos + 1 === l.pages.length ? "disabled" : ""
  )}
 <div class="grow"></div>${
   visualPage && l.pages[pos]
     ? ib("viewMode", readerMode === "page" ? "AlignLeft" : "Image", "Switch page or text")
     : ""
 }${ib("smaller", "ZoomOut", "Zoom out")}${ib("larger", "ZoomIn", "Zoom in")}${ib(
    "mark",
    "Bookmark",
    "Bookmark page",
    "",
    l.marks.includes(pos) ? "marked" : ""
  )}</div>
 <div class="paperArea"><div id="sheet" style="width:${100 * zoom}%;font-size:${zoom}rem">${
    visualPage && (readerMode === "page" || !l.pages[pos])
      ? `<canvas id="pageCanvas" aria-label="${tr("Lecture page")}"></canvas>`
      : `<article class="paper"><div class="eyebrow">${esc(c.code || tr("Lecture"))} &nbsp; / &nbsp; ${
          pos + 1
        }</div><h2 dir="auto">${esc(l.title)}</h2>${format(l.pages[pos])}</article>`
  }</div></div>
 <div class="pageTools lower">${btn(
   "done",
   done ? "Studied" : "Mark studied",
   done ? "CircleCheck" : "Circle",
   done ? "marked textbtn" : "textbtn"
 )}<progress value="${l.read.length}" max="${l.pages.length}"></progress><span>${l.read.length} / ${
    l.pages.length
  }</span></div></section>
 <section class="tutor"><nav class="tabs">${[
   ["study", "Study"],
   ["notes", "Notes"],
   ["pages", "Pages"],
 ]
   .map(([key, title]) => btn("readerTab", title, "", readerTab === key ? "current" : "", key))
   .join("")}</nav>
 ${
   readerTab === "pages"
     ? `<div class="choices">${l.pages
         .map(
           (p, i) =>
             `<button class="choice" data-act="page" data-id="${i}">${ic(
               l.marks.includes(i) ? "Bookmark" : l.read.includes(i) ? "CircleCheck" : "FileText"
             )}<span class="clip">${i + 1}. ${esc(p.slice(0, 80) || tr("Image"))}</span></button>`
         )
         .join("")}</div>`
     : readerTab === "notes"
     ? `${btn("newNote", "Add page note", "Plus", "primary")}${
         saved.map((x) => noteLine(x)).join("") || `<p>${tr("No notes for this lecture yet.")}</p>`
       }`
     : `<h2>${tr("Study this page")}</h2><p>${
         l.pages[pos]
           ? tr("Get an explanation or test what you remember.")
           : tr("This page is an image. Folio will include it for visual explanations.")
       }</p>
 ${btn("tutor", "Explain page " + (pos + 1), "Sparkles", "primary", "explain")}
 <div class="choices">${btn("tutor", "Summarize lecture", "FileText", "choice", "summary")}${btn(
         "tutor",
         "Teach the full lecture",
         "BookOpenText",
         "choice",
         "lesson"
       )}${btn("tutor", "Explain every page", "Layers", "choice", "pages")}${btn(
         "tutor",
         "Ask a question",
         "MessageCircle",
         "choice",
         "ask"
       )}${btn("tutor", "Make exam notes", "NotebookPen", "choice", "exam")}${btn(
         "tutor",
         "Make full notes",
         "BookOpen",
         "choice",
         "full"
       )}${btn("tutor", "Create flashcards", "Layers", "choice", "cards")}${btn(
         "tutor",
         "Generate exam questions",
         "ClipboardList",
         "choice",
         "questions"
       )}</div>
 <div class="flex"><h3>${tr("Page notes")}</h3>${ib("newNote", "Plus", "New page note")}</div>${
         saved
           .filter((x) => x.page === pos)
           .map(noteLine)
           .join("") || btn("newNote", "Write a page note", "PencilLine", "outline")
       }${btn("capture", "Save selected text", "Highlighter", "textbtn")}`
 }</section></div>`;
}
async function paintPage() {
  const canvas = $("#pageCanvas");
  if (!canvas) return;
  try {
    await visual(lecture(lid), lecture(lid).page, canvas, zoom);
  } catch {
    if (canvas.isConnected)
      canvas.outerHTML =
        `<div class="paper"><p>${tr(
          "Page rendering failed. Use the text view or download the original."
        )}</p>` +
        btn("download", "Original file", "Download", "outline", lid) +
        "</div>";
  }
}
function movePage(n) {
  const l = lecture(lid);
  if (!Number.isInteger(n) || n < 0 || n >= l.pages.length) {
    $("#pageInput").value = l.page + 1;
    return;
  }
  l.page = n;
  l.t = now();
  save();
  draw();
}
const toggle = (array, value) =>
  array.includes(value) ? array.filter((x) => x !== value) : [...array, value];
function format(s) {
  return (
    '<div class="rich">' +
    s
      .split(/\n/)
      .map((line) => {
        const head = line.match(/^(#{1,4})\s+/),
          tag = head ? (head[1].length < 2 ? "h2" : "h3") : "p";
        let text = esc(line.replace(/^#{1,4}\s+/, ""))
          .replace(/^\s*[-*]\s+/, "• ")
          .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
          .replace(/\*([^*]+)\*/g, "<em>$1</em>")
          .replace(/`(.+?)`/g, "<code>$1</code>")
          .replace(/^&gt; /, "▏ ");
        return line.trim() ? `<${tag} dir="auto">${text}</${tag}>` : '<div class="pbreak"></div>';
      })
      .join("") +
    "</div>"
  );
}
function download(name, data, type = "text/plain") {
  const link = document.createElement("a");
  link.download = name.replace(/[/\\:*?"<>|]/g, "-");
  link.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
async function copyText(s) {
  try {
    await navigator.clipboard.writeText(s);
  } catch {
    const a = document.createElement("textarea");
    a.value = s;
    ($("dialog") || document.body).append(a);
    a.select();
    const ok = document.execCommand("copy");
    a.remove();
    if (!ok) throw Error("Choose the text and copy it manually.");
  }
  toast("Copied");
}
