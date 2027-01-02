let view = "home",
  cid = "",
  lid = "",
  tab = "lectures",
  filter = "",
  browse = "",
  timer;
let timerLeft = 1500,
  deadline = 0,
  sessionMins = 25;
const themes = ["#223d5b", "#ab5036", "#27584a", "#64466a", "#24647a", "#af7a34"];
const titles = {
  home: "My library",
  notes: "My notes",
  cards: "Flashcards",
  questions: "Practice exams",
  planner: "Study planner",
  activity: "Recently opened",
  stats: "Progress",
  reader: "Reader",
  quiz: "Practice exam",
  review: "Flashcards",
};
const nav = [
  ["home", "LibraryBig", "My library"],
  ["notes", "NotebookPen", "My notes"],
  ["cards", "Layers", "Flashcards"],
  ["questions", "ClipboardList", "Practice exams"],
  ["planner", "CalendarDays", "Study planner"],
  ["stats", "ChartNoAxesCombined", "Progress"],
];
const artNames = ["Network", "Aqueduct", "Optics", "Geometry", "Clouds", "Astronomy"];
function ic(name, n = 19, extra = "") {
  return `<svg focusable="false" aria-hidden="true" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="icon ${extra} ${
    name.startsWith("Chevron") ? "chevron" : ""
  }">${icons[name] || icons.Circle}</svg>`;
}
function btn(act, label, icon = "", cls = "", id = "", attr = "") {
  return `<button type="button" class="${cls}" data-act="${act}" data-id="${esc(id)}" ${attr}>${
    icon ? ic(icon, 18) : ""
  }${esc(attr.includes("data-literal") ? label : tr(label))}</button>`;
}
function ib(act, icon, hint, id = "", cls = "", size = 19, attr = "") {
  return `<button type="button" class="ib ${cls}" data-act="${act}" data-id="${esc(id)}" title="${esc(
    tr(hint)
  )}" aria-label="${esc(tr(hint))}" ${attr}>${ic(icon, size)}</button>`;
}
function opt(value, label, selected) {
  return `<option value="${esc(value)}" ${value === selected ? "selected" : ""}>${esc(
    isFa() && value && /^(?:[a-f\d]{32}|[a-f\d-]{36})$/i.test(value) ? label : tr(label)
  )}</option>`;
}
function line(name, v) {
  return `<label>${esc(tr(name))}${v}</label>`;
}
function input(name, value = "", placeholder = "", other = "") {
  return `<input name="${name}" placeholder="${esc(tr(placeholder))}" value="${esc(value)}" ${other}>`;
}
function select(name, choices, value, other = "") {
  return `<select name="${name}" ${other}>${choices
    .map((x) => (typeof x === "string" ? opt(x, x, value) : opt(...x, value)))
    .join("")}</select>`;
}
function courseSelect(value, all = false, extra = "") {
  return select(
    "cid",
    [...(all ? [["", "All courses"]] : []), ...S.courses.map((c) => [c.id, c.name])],
    value,
    extra
  );
}
function lectureSelect(c, l, label = "Whole course", extra = "") {
  return select("lid", [["", label], ...of("lectures", c).map((l) => [l.id, l.title])], l, extra);
}
function dot(c) {
  return `<i class="dot" style="--col:${themes[c?.cover] || themes[0]}"></i>`;
}
function empty(icon, title, detail = "", action = "") {
  return `<div class="empty">${ic(icon, 31)}<h3>${esc(tr(title))}</h3>${
    detail ? `<p>${esc(tr(detail))}</p>` : ""
  }${action}</div>`;
}
function toast(msg) {
  if (sessionEnded) return;
  const e = $("#toast");
  ($("dialog") || document.body).append(e);
  clearTimeout(toast.id);
  e.textContent = tr(msg);
  e.classList.add("visible");
  toast.id = setTimeout(() => e.classList.remove("visible"), 3800);
}
let oldFocus, cleanDialog;
function modal(title, body, wide = "", handler = null, literal = false) {
  if (sessionEnded) return;
  if (!$("#overlay dialog")) oldFocus = document.activeElement;
  if (cleanDialog) {
    cleanDialog();
    cleanDialog = null;
  }
  if ($("#toast")) document.body.append($("#toast"));
  $(
    "#overlay"
  ).innerHTML = `<dialog class="${wide}" aria-labelledby="modalTitle"><header><h2 id="modalTitle">${esc(
    literal ? title : tr(title)
  )}</h2>${ib("close", "X", "Close")}</header><form id="form">${body}</form></dialog>`;
  const d = $("dialog");
  d.showModal();
  document.body.classList.add("locked");
  d.oncancel = (e) => {
    e.preventDefault();
    closeModal();
  };
  d.onclick = (e) => {
    if (e.target === d && e.clientX !== 0) {
      const r = d.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        closeModal();
    }
  };
  $("#form").onsubmit = async (e) => {
    e.preventDefault();
    const button = e.submitter;
    if (button) button.disabled = true;
    try {
      if (handler) await handler(Object.fromEntries(new FormData(e.target)), e.target);
    } catch (err) {
      toast(err.message);
    } finally {
      if (button) button.disabled = false;
    }
  };
  d.querySelector(
    "input:not([type=hidden]):not([type=radio]):not([type=checkbox]):not([type=date]),textarea"
  )?.focus();
}
function closeModal() {
  if (cleanDialog) {
    cleanDialog();
    cleanDialog = null;
  }
  if ($("#toast")) document.body.append($("#toast"));
  $("#overlay").innerHTML = "";
  document.body.classList.remove("locked");
  oldFocus?.focus?.({ preventScroll: true });
  oldFocus = null;
}
const footer = (submit, cancel = "Cancel", danger = false) =>
  `<footer>${btn("close", cancel, "", "outline")}<button class="${
    danger ? "danger" : "primary"
  }" type="submit">${esc(tr(submit))}</button></footer>`;
function confirmDo(title, msg, label, fn) {
  modal(title, `<p>${esc(tr(msg))}</p>${footer(label, "Cancel", true)}`, "", async () => {
    closeModal();
    await fn();
  });
}
function go(next, id = "", section = "lectures") {
  if (["quiz", "review"].includes(view) && next !== view && active && !active.done) {
    confirmDo(
      "Leave this session?",
      "Completed card reviews are saved. Unfinished exam answers will be discarded.",
      "Leave",
      () => {
        active = null;
        go(next, id, section);
      }
    );
    return;
  }
  closeModal();
  view = next;
  tab = section;
  filter = "";
  browse = "";
  cid = next === "course" ? id : next === "reader" ? lecture(id)?.cid || "" : "";
  lid = next === "reader" ? id : "";
  if (lid) {
    lecture(lid).t = now();
    save();
  }
  draw();
  window.scrollTo(0, 0);
}
const logo = `<svg aria-hidden="true" viewBox="0 0 42 38" width="41" height="38" fill="currentColor"><path d="M20 33C15 26 10 23 1 22V7C9 8 15 13 20 20ZM22 33C27 26 32 23 41 22V7C33 8 27 13 22 20Z"/><path d="M21 18C17 12 13 10 8 7V2C15 4 19 8 21 13C23 8 27 4 34 2V7C29 10 25 12 21 18Z" opacity=".7"/><path d="M1 25Q13 26 20 36Q10 30 1 30M41 25Q29 26 22 36Q32 30 41 30"/></svg>`;
function sidebar() {
  const pinned = S.courses.filter((x) => x.pin);
  return `<div class="veil" data-act="menu"></div><aside class="side"><button class="brand" data-act="go" data-id="home">${logo}Folio</button>
 <nav aria-label="${tr("Main")}">${nav
    .map(([key, i, l]) =>
      btn(
        "go",
        l,
        i,
        "navitem " +
          (key ===
          ({ course: "home", activity: "home", reader: "home", quiz: "questions", review: "cards" }[view] ||
            view)
            ? "selected"
            : ""),
        key
      )
    )
    .join("")}
 </nav><div class="shelfnav"><div class="eyebrow flex">${tr("Pinned courses")}${ib(
    "pins",
    "Settings",
    "Manage pins",
    "",
    "",
    15
  )}</div>
 ${
   pinned
     .map(
       (c) =>
         `<button data-act="course" data-id="${c.id}" class="pinrow ${c.id === cid ? "here" : ""}">${dot(
           c
         )}<span class="clip" dir="auto">${esc(c.name)}</span></button>`
     )
     .join("") || btn("pins", "Pin a course", "Pin", "navitem")
 }</div>
 <div class="bottom">${
   me.mode === "local" && me.plan
     ? btn(
         me.cloudOwner ? "cloud" : "openCloudOnDesktop",
         me.cloudOwner ? "Cloud library" : "Open my cloud library",
         "Cloud",
         "navitem"
       )
     : publicDemo()
     ? `<a href="https://folio-study-library.lankyrhino6.chatgpt.site/" class="navitem" target="_blank" rel="noopener noreferrer">${ic(
         "Cloud",
         20
       )}${tr("Open cloud library")}</a>`
     : ""
 }<button data-act="timer" class="timer"><span>${ic("Timer", 20)} ${tr(
    "Focus timer"
  )}</span><strong id="miniClock">${clockString()}</strong></button>
 ${btn(
   "account",
   me.plan ? "ChatGPT connected" : me.mode === "local" ? "Connect ChatGPT" : "Use ChatGPT",
   "Sparkles",
   "navitem connect"
 )}
 ${btn("settings", "Settings", "Settings", "navitem")}</div></aside>`;
}
function mainHeader(title) {
  const name =
    me.mode === "hosted" && S.prefs.by && S.prefs.by !== "Guest"
      ? S.prefs.by
      : me.name && me.name !== "Guest"
      ? me.name
      : S.prefs.by;
  const initials = name
    .split(/[\s@.]+/)
    .slice(0, 2)
    .map((p) => p.charAt(0))
    .join("")
    .toUpperCase();
  const due = S.cards.some((c) => c.due <= now()) || S.tasks.some((t) => !t.done && t.date <= localDay());
  return `<div class="mast">${ib("menu", "Menu", "Menu", "", "mobile")}<h1 dir="auto" class="clip">${esc(
    title
  )}</h1>
 <div class="tools">${inCloud() ? cloudMark() : ""}<button class="search" data-act="search" aria-label="${tr(
    "Search library"
  )}">${ic("Search", 18)}<span>${tr("Search library")}</span><kbd>⌘ K</kbd></button>
 ${ib("bell", "Bell", "Review reminders", "", due ? "indicator" : "", 21)}
 <button aria-label="${tr("Your profile")}" class="avatar" data-act="${
    inCloud() ? "cloud" : "settings"
  }" title="${esc(name)}">${name === "Guest" ? ic("User", 21) : esc(initials)}</button></div></div>`;
}
function draw() {
  if (sessionEnded) return;
  applyLocale();
  if (cid && !course(cid)) {
    cid = "";
    view = "home";
  }
  const c = course(cid),
    title = view === "course" ? c.name : tr(titles[view] || "My library");
  document.title = title + " · Folio";
  let body;
  if (view === "home") body = home();
  else if (view === "course") body = bookView(c);
  else if (view === "reader") body = reader();
  else if (view === "activity") body = recent(10000);
  else if (view === "planner") body = planner();
  else if (view === "stats") body = stats();
  else if (view === "review" || view === "quiz") body = sessionView();
  else body = collection(view, filter);
  const focused = view === "reader" || view === "quiz" || view === "review";
  $("#app").innerHTML = `${focused ? "" : sidebar()}<main id="main" class="${focused ? "focused" : ""}">${
    focused ? "" : mainHeader(title)
  }${body}</main>`;
  if (view === "reader") paintPage().catch((e) => toast(e.message));
  if ($("#miniClock")) updateClock();
}
function cover(c, small = "") {
  const words = c.name.trim().split(/\s+/),
    max = Math.max(...words.map((w) => w.length)),
    sz = Math.max(7, Math.min(13.5, 145 / max, c.name.length > 34 ? 8 : c.name.length > 21 ? 10.7 : 13.5));
  return `<div aria-hidden="true" class="cover cover${c.cover} ${small}" style="--col:${
    themes[c.cover]
  };--size:${sz}cqw"><div class="jacket"><div class="binding"></div><div class="coverTitle" dir="auto">${esc(
    c.name
  )}</div>${c.code ? `<span class="coverCode">${esc(c.code)}</span>` : ""}</div></div>`;
}
function recentItems() {
  return [
    ...S.lectures.map((l) => ({ ...l, what: "reader" })),
    ...S.notes.map((n) => ({ ...n, what: "note" })),
  ].sort((a, b) => b.t - a.t);
}
function home() {
  const last = [...S.lectures].sort((a, b) => b.t - a.t)[0],
    c = course(last?.cid),
    ls = c ? of("lectures", c.id) : [],
    grid = S.prefs.layout === "grid";
  return `<section class="hero ${last ? "" : "fresh"}"><div class="heroContent"><div class="eyebrow">${ic(
    last ? "BookOpen" : "Library",
    17
  )}${tr(last ? "Continue studying" : "Your study space")}</div>
 <h2 class="clip" dir="auto">${esc(last ? last.title : tr("Your first course"))}</h2>
 <div class="subline">${
   last
     ? `<span class="clip" dir="auto">${esc(c.name)}</span><b>·</b>${tr(
         "Lecture " + (ls.findIndex((x) => x.id === last.id) + 1)
       )}<b>·</b>${tr("Page " + (last.page + 1) + " of " + last.pages.length)}`
     : tr("Keep lectures, notes and practice in one place.")
 }</div>
 ${
   last
     ? btn("reader", "Resume studying", "BookOpen", "primary", last.id)
     : c || S.courses.length
     ? btn("course", "Open course", "BookOpen", "primary", S.courses[0].id)
     : btn("newCourse", "Create course", "Plus", "primary")
 }</div></section>
 <div class="sectionHead"><h2>${tr("My courses")} <small>${
    isFa() ? digits(S.courses.length) : S.courses.length
  }</small></h2><div class="grow"></div>
 <div class="seg">${ib("layout", "LayoutGrid", "Grid view", "grid", grid ? "active" : "", 17)}${ib(
    "layout",
    "List",
    "List view",
    "list",
    !grid ? "active" : "",
    19
  )}</div>${btn("newCourse", "Add course", "Plus", "primary")}</div>
 <div class="${grid ? "books" : "rows"}">${S.courses
    .map(
      (c) =>
        `<div class="book"><button class="bookbutton" aria-label="${tr("Open")} ${esc(
          c.name
        )}" data-act="course" data-id="${c.id}">${cover(c)}${
          !grid ? `<strong dir="auto">${esc(c.name)}</strong>` : ""
        }<span class="bookmeta">${uiCount(of("lectures", c.id).length, "lecture")} <b>·</b> ${uiCount(
          of("notes", c.id).length,
          "note"
        )}</span></button>${ib("bookmenu", "Ellipsis", tr("Manage") + " " + c.name, c.id, "more")}</div>`
    )
    .join("")}</div>
 ${recent(4)}${
    S.courses.some((c) => c.sample)
      ? `<div class="samplebox">${ic("Info", 17)} <span>${tr(
          "Sample courses are included so you can explore."
        )}</span>${btn("removeSamples", "Remove samples", "", "textbtn")}</div>`
      : ""
  }`;
}
function recent(limit) {
  let a = recentItems().slice(0, limit);
  if (!a.length) return "";
  return `${
    limit === 4
      ? `<div class="sectionHead recentHead"><h2>${tr("Recently opened")}</h2>${btn(
          "go",
          "View all",
          "",
          "textbtn",
          "activity"
        )}</div>`
      : ""
  }<div class="rows">${a.map(row).join("")}</div>`;
}
function row(x) {
  const c = course(x.cid),
    isNote = x.what === "note";
  return `<button data-act="${isNote ? "note" : "reader"}" data-id="${x.id}" class="row"><i class="fileicon ${
    isNote ? "notefile" : ""
  }">${ic(
    isNote
      ? "NotebookPen"
      : x.kind === "PDF"
      ? "FileText"
      : x.kind === "PPTX"
      ? "Presentation"
      : "BookOpenText",
    19
  )}</i><span class="fmain clip" dir="auto">${esc(x.title)}</span><span class="fsub clip">${dot(c)}${esc(
    c.name
  )}</span><span class="fmore">${
    isNote ? tr("Note") : uiCount(x.pages.length, "page")
  }</span><span class="ftime">${ago(x.t)}</span>${ic("ChevronRight", 16)}</button>`;
}
function bookView(c) {
  const items = of("lectures", cid),
    pages = items.reduce((n, x) => n + x.pages.length, 0),
    read = items.reduce((n, x) => n + x.read.length, 0);
  return `<div class="toolbar">${btn(
    "go",
    "Library",
    "LibraryBig",
    "textbtn",
    "home"
  )}<span>/</span><span>${tr("Course")}</span><div class="grow"></div>${ib(
    "pin",
    "Pin",
    c.pin ? "Unpin course" : "Pin course",
    cid,
    c.pin ? "marked" : ""
  )}${ib("bookmenu", "Ellipsis", "Course options", cid)}</div>
 <div class="courseInfo">${cover(c, "small")}<div><div class="eyebrow">${esc(
    c.code || tr("Course overview")
  )}</div><h2 dir="auto">${esc(c.name)}</h2><p>${tr(read + " of " + pages + " pages studied")}${
    c.exam ? " · " + tr("Exam") + " " + dated(c.exam) : ""
  }</p><progress value="${read}" max="${
    pages || 1
  }"></progress></div><div class="grow"></div><div class="stack">${btn(
    "upload",
    "Upload files",
    "Upload",
    "primary"
  )}${btn("ai", "Study with AI", "Sparkles", "outline", cid)}</div></div>
 <nav class="tabs">${[
   ["lectures", "Lectures"],
   ["notes", "Notes"],
   ["cards", "Flashcards"],
   ["questions", "Practice exams"],
 ]
   .map(([key, title]) =>
     btn(
       "tab",
       tr(title) + "  " + (isFa() ? digits(of(key, cid).length) : of(key, cid).length),
       "",
       tab === key ? "current" : "",
       key
     )
   )
   .join("")}</nav>
 ${
   tab === "lectures"
     ? `<div class="dropzone" data-act="upload" role="button" tabindex="0">${ic(
         "CloudUpload",
         27
       )}<div><strong>${tr("Drop lectures here or choose files")}</strong><small>${tr(
         "PDF, PPTX, DOCX, Markdown, text or images"
       )}</small></div></div>
 <div class="rows">${items
   .map(
     (l, i) =>
       `<div class="lrow"><button data-act="reader" data-id="${l.id}"><i class="fileicon">${ic(
         l.kind === "PPTX" ? "Presentation" : "FileText"
       )}</i><div class="fmain"><span class="clip" dir="auto">${esc(l.title)}</span><small>${tr(
         "Lecture " + (i + 1)
       )} · ${esc(tr(l.kind))} · ${uiCount(l.pages.length, "page")} · ${tr(
         l.read.length + " studied"
       )}</small></div></button>${l.marks.length ? ic("Bookmark", 17) : ""}${ib(
         "aiLecture",
         "Sparkles",
         "Study lecture",
         l.id
       )}${ib("lectureMenu", "Ellipsis", "Lecture options", l.id)}</div>`
   )
   .join("")}</div>
 <div class="toolbar footline">${btn("pasteLecture", "Add text lecture", "Plus", "textbtn")}${btn(
         "newNote",
         "Write a note",
         "SquarePen",
         "textbtn"
       )}</div>`
     : collection(tab, cid)
 }`;
}
