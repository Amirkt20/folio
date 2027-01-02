function editCourse(id = "") {
  const old = course(id),
    variant = old?.cover ?? S.courses.length % 6;
  modal(
    old ? "Edit course" : "Add course",
    line(
      "Course name",
      input("name", old?.name, "e.g. Information Systems", "required maxlength=60 dir=auto")
    ) +
      `<div class="twos">${line("Course code", input("code", old?.code, "Optional", "maxlength=14"))}${line(
        "Exam date",
        input("exam", old?.exam, "", "type=date")
      )}</div>
 <label>${tr("Book cover")}</label><div class="swatches">${themes
        .map(
          (_, i) =>
            `<label title="${tr(artNames[i])}"><input type="radio" name="cover" value="${i}" aria-label="${tr(
              artNames[i]
            )}" ${variant === i ? "checked" : ""}>${cover({ cover: i, name: "" })}</label>`
        )
        .join("")}</div>
 <label class="check"><input type="checkbox" name="pin" ${old?.pin ? "checked" : ""}>${tr(
        "Pin to sidebar"
      )}</label>${footer(old ? "Save changes" : "Create course")}`,
    "",
    (d) => {
      if (!d.name.trim()) throw Error("Enter a course name.");
      const fields = {
        name: d.name.trim(),
        code: d.code.trim(),
        exam: d.exam,
        cover: Number(d.cover),
        pin: !!d.pin,
      };
      if (old) {
        Object.assign(old, fields);
        closeModal();
        draw();
      } else {
        const c = { ...fields, id: uid(), created: now() };
        S.courses.unshift(c);
        go("course", c.id);
      }
      save();
      toast(old ? "Course updated" : "Course created");
    }
  );
}
function bookMenu(id) {
  const c = course(id);
  modal(
    c.name,
    `<div class="choices">${btn("course", "Open course", "BookOpen", "choice", id)}${btn(
      "editCourse",
      "Edit course and exam date",
      "PencilLine",
      "choice",
      id
    )}${btn("pin", c.pin ? "Unpin from sidebar" : "Pin to sidebar", "Pin", "choice", id)}${btn(
      "ai",
      "Study with AI",
      "Sparkles",
      "choice",
      id
    )}${btn("deleteCourse", "Delete course", "Trash2", "choice red", id)}</div>`,
    "",
    null,
    true
  );
}
function pins() {
  modal(
    "Pinned courses",
    `<div class="choices">${
      S.courses
        .map(
          (c) =>
            `<label class="choice check">${dot(c)}<span class="clip">${esc(
              c.name
            )}</span><div class="grow"></div><input name="${c.id}" type="checkbox" ${
              c.pin ? "checked" : ""
            }></label>`
        )
        .join("") || tr("Add a course first.")
    }</div>${footer("Save pins")}`,
    "",
    (d) => {
      for (const c of S.courses) c.pin = !!d[c.id];
      save();
      closeModal();
      draw();
    }
  );
}
function lectureMenu(id) {
  const l = lecture(id);
  modal(
    l.title,
    `<div class="choices">${btn("reader", "Open lecture", "BookOpen", "choice", id)}${btn(
      "rename",
      "Rename",
      "Pencil",
      "choice",
      id
    )}${l.file ? btn("download", "Download original", "FileDown", "choice", id) : ""}${btn(
      "aiLecture",
      "Study with AI",
      "Sparkles",
      "choice",
      id
    )}${btn("removeItem", "Delete lecture", "Trash2", "choice red", id)}</div>`,
    "",
    null,
    true
  );
}
async function deleteStuff(ids, group) {
  const files = [...S.lectures, ...S.notes].filter(
    (x) => x.file && (ids.includes(x.id) || (group === "courses" && ids.includes(x.cid)))
  );
  for (const g of groups)
    S[g] = S[g].filter((x) => !ids.includes(x.id) && !(group === "courses" && ids.includes(x.cid)));
  if (group === "lectures")
    for (const g of ["notes", "cards", "questions"])
      for (const x of S[g])
        if (ids.includes(x.lid)) {
          x.lid = "";
          x.page = null;
        }
  await save();
  if (!saveError) for (const x of files) await fileStore(x.id, undefined);
  if (view === "reader" && !lecture(lid)) go("course", cid);
  else {
    if (!course(filter)) filter = "";
    if (!lecture(browse)) browse = "";
    draw();
  }
  toast("Removed");
}
function removeItem(id) {
  const group = groups.find((g) => S[g].some((x) => x.id === id));
  if (!group) return;
  confirmDo(
    "Delete this item?",
    me.mode === "hosted"
      ? "This removes the item from your library. Earlier versions may remain in automatic backups."
      : group === "lectures"
      ? "Its notes, questions and cards will remain in the course. The original file will be deleted."
      : "This item will be permanently removed from your library.",
    "Delete",
    () => deleteStuff([id], group)
  );
}
function search() {
  modal(
    "Search library",
    input(
      "search",
      "",
      "Search courses, pages, notes and cards",
      `autocomplete="off" type="search" aria-label="${tr("Search terms")}"`
    ) + '<div class="choices" id="results"></div>',
    "wide"
  );
  const f = $("#form").elements.search;
  f.oninput = () => {
    const text = f.value.toLowerCase().trim(),
      out = [],
      has = (s) =>
        String(s || "")
          .toLowerCase()
          .includes(text);
    function add(action, id, icon, title, sub, idx = "") {
      if (out.length < 70)
        out.push(
          `<button data-act="${action}" data-id="${id}" data-page="${idx}" type="button" class="choice">${ic(
            icon
          )}<div class="clip"><div class="clip" dir="auto">${esc(title)}</div><small class="clip">${esc(
            sub
          )}</small></div></button>`
        );
    }
    for (const c of S.courses)
      if (has(c.name) || has(c.code)) add("course", c.id, "Library", c.name, tr("Course"));
    for (const l of S.lectures)
      if (has(l.title)) add("reader", l.id, "FileText", l.title, course(l.cid).name);
    for (const n of S.notes)
      if (has(n.title) || has(n.body) || has(n.tags.join(" ")))
        add("note", n.id, "NotebookPen", n.title, tr("Note") + " · " + course(n.cid).name);
    if (text) {
      for (const c of S.cards)
        if (has(c.front) || has(c.back))
          add("editCard", c.id, "Layers", c.front, tr("Flashcard") + " · " + course(c.cid).name);
      for (const q of S.questions)
        if (has(q.q) || has(q.why)) add("editQuestion", q.id, "ClipboardList", q.q, tr("Practice question"));
      for (const l of S.lectures)
        l.pages.forEach((p, i) => {
          if (has(p))
            add(
              "reader",
              l.id,
              "Search",
              l.title + (isFa() ? " · ص. " : " · p. ") + (i + 1),
              p.slice(Math.max(0, p.toLowerCase().indexOf(text) - 28)),
              i
            );
        });
    }
    $("#results").innerHTML = out.join("") || `<p>${tr("No results found.")}</p>`;
  };
  f.oninput();
}
function planner() {
  const exams = S.courses.filter((c) => c.exam).sort((a, b) => a.exam.localeCompare(b.exam)),
    tasks = [...S.tasks].sort((a, b) => Number(a.done) - Number(b.done) || a.date.localeCompare(b.date));
  return `<div class="toolbar">${btn("newTask", "Add task", "Plus", "primary")}${btn(
    "timer",
    "Focus timer",
    "Timer",
    "outline"
  )}${btn("setExam", "Set exam date", "CalendarPlus", "outline")}</div>
 <div class="planColumns"><section class="stack"><h2>${tr("Study tasks")}</h2>${
    tasks.length
      ? `<div class="rows">${tasks
          .map(
            (x) =>
              `<div class="lrow"><label class="check fmain"><input data-task="${x.id}" type="checkbox" ${
                x.done ? "checked" : ""
              }><span class="${x.done ? "strike" : ""}" dir="auto">${esc(x.title)}<small class="${
                x.date < localDay() && !x.done ? "red" : ""
              }">${esc(course(x.cid)?.name || tr("Personal"))} · ${dated(x.date)}</small></span></label>${ib(
                "newTask",
                "Pencil",
                "Edit task",
                x.id
              )}${ib("removeItem", "Trash2", "Delete task", x.id)}</div>`
          )
          .join("")}</div>`
      : empty(
          "ListChecks",
          "Plan your next study session",
          "Add a task or create a review plan from an exam date."
        )
  }</section>
 <section class="stack"><h2>${tr("Exam dates")}</h2>${
    exams
      .map(
        (c) =>
          `<div class="panel"><div class="meta">${dot(c)}${dated(c.exam)}</div><h3 dir="auto">${esc(
            c.name
          )}</h3><div class="toolbar">${
            c.exam >= localDay()
              ? btn("autoPlan", "Create review plan", "CalendarDays", "outline", c.id)
              : `<small>${tr("Past exam")}</small>`
          }${ib("editCourse", "Pencil", "Edit exam date", c.id)}</div></div>`
      )
      .join("") || empty("CalendarDays", "No dates added", "Set an exam date to plan your revision.")
  }</section></div>`;
}
function task(id) {
  const x = S.tasks.find((t) => t.id === id);
  modal(
    x ? "Edit task" : "New task",
    line("Task", input("title", x?.title, "Review chapter 3", "dir=auto required maxlength=200")) +
      line("Course", select("cid", [["", "Personal"], ...S.courses.map((c) => [c.id, c.name])], x?.cid)) +
      line("Date", input("date", x?.date || localDay(), "", "type=date required")) +
      footer("Save task"),
    "",
    (d) => {
      if (!d.title.trim()) throw Error("Give the task a name.");
      if (x) Object.assign(x, d);
      else S.tasks.push({ ...d, id: uid(), done: false });
      save();
      closeModal();
      draw();
    }
  );
}
function autoPlan(id) {
  const c = course(id),
    ls = of("lectures", id);
  const diff = Math.round((Date.parse(c.exam) - Date.parse(localDay())) / day);
  const labels = [
    ...(ls.length ? ls.map((x) => tr("Review") + " " + x.title) : ["Review key concepts"]),
    "Practice due flashcards",
    "Take a timed mock exam",
    "Review mistakes and open questions",
  ];
  const tasks = labels
    .map((title, i) => ({
      cid: id,
      id: uid(),
      title: tr(title),
      done: false,
      date: new Date(
        Date.parse(localDay()) + Math.round((i * Math.max(diff - 1, 0)) / (labels.length - 1)) * day
      )
        .toISOString()
        .slice(0, 10),
    }))
    .filter((t) => !S.tasks.some((x) => x.cid === id && x.date === t.date && x.title === t.title));
  if (!tasks.length) return toast("This plan is already in your tasks.");
  modal(
    "Review plan",
    `<p>${esc(c.name)} · ${dated(c.exam)}</p>${tasks
      .map((t) => `<div class="flex"><span>${esc(t.title)}</span><small>${dated(t.date)}</small></div>`)
      .join("")}${footer("Add tasks")}`,
    "",
    () => {
      S.tasks.push(...tasks);
      save();
      closeModal();
      draw();
    }
  );
}
function stats() {
  const read = S.lectures.reduce((n, x) => n + x.read.length, 0),
    pages = S.lectures.reduce((n, x) => n + x.pages.length, 0);
  return `<div class="threes metrics">${[
    ["Pages studied", read + " / " + pages],
    ["Cards reviewed", S.cards.filter((x) => x.reviewed).length + " / " + S.cards.length],
    ["Focus minutes", S.prefs.focus.reduce((a, t) => a + t.mins, 0)],
  ]
    .map(([label, n]) => `<div class="panel"><div class="eyebrow">${tr(label)}</div><h2>${n}</h2></div>`)
    .join("")}</div>
 <div class="sectionHead"><h2>${tr("Course progress")}</h2></div><div class="rows">${S.courses
    .map((c) => {
      const a = of("lectures", c.id),
        r = a.reduce((n, x) => n + x.read.length, 0),
        p = a.reduce((n, x) => n + x.pages.length, 0);
      return `<button class="row" data-act="course" data-id="${c.id}">${dot(c)}<span class="fmain clip">${esc(
        c.name
      )}</span><progress max="${p || 1}" value="${r}"></progress><span>${
        p ? Math.round((r / p) * 100) : 0
      }%</span></button>`;
    })
    .join("")}</div>
 <div class="sectionHead"><h2>${tr("Exam history")}</h2></div>${
    S.attempts.length
      ? `<div class="rows">${[...S.attempts]
          .reverse()
          .map(
            (x) =>
              `<div class="row"><span class="fmain clip">${esc(
                course(x.cid)?.name || tr("Mixed exam")
              )}</span><span>${x.score} / ${x.total}</span><strong>${Math.round(
                (100 * x.score) / x.total
              )}%</strong><small>${ago(x.t)}</small></div>`
          )
          .join("")}</div>`
      : empty(
          "ClipboardCheck",
          "No exams taken yet",
          "Your scores will appear here.",
          btn("go", "Practice exams", "", "outline", "questions")
        )
  }`;
}
function clockString() {
  return timeLabel(timerLeft);
}
function updateClock() {
  for (const el of $$("#miniClock,#clock")) el.textContent = clockString();
}
function timerModal() {
  modal(
    "Focus timer",
    `<div id="clock">${clockString()}</div><div class="timerbuttons">${[15, 25, 45, 60]
      .map((n) => btn("setTime", n + " min", "", "outline", n))
      .join("")}</div><div class="timerbuttons">${btn(
      "startTime",
      deadline ? "Pause" : "Start",
      deadline ? "Pause" : "Play",
      "primary"
    )}${btn("resetTime", "Reset", "RotateCcw", "outline")}</div><small>${tr(
      "Keep Folio open while you study. Finished sessions count toward your focus minutes."
    )}</small>`
  );
}
function tickClock() {
  timerLeft = Math.max(0, Math.ceil((deadline - now()) / 1000));
  updateClock();
  if (!timerLeft) {
    clearInterval(timer);
    deadline = 0;
    S.prefs.focus.push({ mins: sessionMins, t: now() });
    save();
    timerLeft = 60 * sessionMins;
    if ($("#clock")) timerModal();
    if (view === "stats") draw();
    toast("Focus session complete. Take a short break.");
    updateClock();
  }
}
function toggleTime() {
  if (deadline) {
    clearInterval(timer);
    deadline = 0;
  } else {
    deadline = now() + timerLeft * 1000;
    timer = setInterval(tickClock, 500);
  }
  timerModal();
}
function reminders() {
  const due = S.cards.filter((x) => x.due <= now()).length,
    tasks = S.tasks.filter((t) => !t.done && t.date <= localDay());
  modal(
    "Study reminders",
    `<div class="choices">${
      due ? btn("go", count(due, "flashcard") + " due for review", "Layers", "choice", "cards") : ""
    }${
      tasks.map((t) => btn("go", t.title, "CalendarClock", "choice", "planner", "data-literal")).join("") ||
      ""
    }${!tasks.length && !due ? `<p>${tr("You’re all caught up.")}</p>` : ""}</div>${btn(
      "go",
      "View planner",
      "CalendarDays",
      "outline",
      "planner"
    )}`
  );
}
function settings(section = "prefs") {
  const p = S.prefs,
    app = me.mode === "local";
  const options =
    me.mode === "hosted"
      ? cloudSettings()
      : `<div class="accountInfo"><div class="eyebrow">ChatGPT</div><h3>${
          me.plan
            ? tr("Connected to your plan")
            : me.connected
            ? tr("Sign-in only")
            : app
            ? tr("Your personal connection")
            : tr("ChatGPT handoff")
        }</h3>
 <p>${
   me.plan
     ? tr(
         "Folio uses your ChatGPT allowance for selected pages and instructions. Your plan limits and credit settings apply."
       )
     : app
     ? tr(
         "Continue with ChatGPT and approve plan access for in-app study. No API key is needed. Each account has a separate local library. Export your guest work before switching accounts."
       )
     : tr(
         "This edition prepares a prompt for your own ChatGPT chat. To generate directly, run the personal app on your computer and choose Continue with ChatGPT. You can move your work using a backup."
       )
 }</p>
 ${
   app
     ? `<div class="stack">${
         me.connected
           ? `<strong>${esc(me.name)}</strong>${btn(
               "connect",
               "Reconnect ChatGPT",
               "RefreshCw",
               "outline",
               me.owner
             )}${btn("logout", "Sign out", "LogOut", "textbtn")}`
           : `${btn("connect", "Continue with ChatGPT", "", "primary")}${
               me.retry ? btn("connect", "Retry last connection", "RefreshCw", "outline", "retry") : ""
             }${me.accounts
               .map((a) => btn("connect", tr("Sign in as") + " " + a.name, "User", "outline", a.id))
               .join("")}`
       }</div>`
     : ""
 }
 ${
   me.plan
     ? btn(
         me.cloudOwner ? "localLibrary" : "openCloudOnDesktop",
         me.cloudOwner ? "Return to local books" : "Open my cloud library",
         "Cloud",
         "primary"
       ) +
       line(
         "Model",
         select("model", [["", "Automatic"], ...(p.model ? [[p.model, p.model]] : [])], p.model)
       ) +
       `<small id="modelHint">${tr("Checking available models…")}</small>`
     : ""
 }
 ${
   me.mode === "file"
     ? `<a class="outline" href="https://github.com/Amirkt20/folio/raw/refs/heads/main/Folio-Study.zip" target="_blank" rel="noopener noreferrer">${tr(
         "Download personal app"
       )}</a>`
     : ""
 } <a target="_blank" rel="noopener noreferrer" href="https://chatgpt.com/#settings/Usage">${tr(
          "Manage ChatGPT usage"
        )}</a>${
          me.mode === "hosted"
            ? `<p>${tr(
                "Where the private Folio plugin is available in ChatGPT, ask it to open a course and save a study set. Reload this library after it saves."
              )}</p><a target="_top" href="/signout-with-chatgpt?return_to=%2F">${tr("Sign out")}</a>`
            : ""
        }</div>`;
  modal(
    "Settings",
    `<div class="tabs">${[
      ["prefs", "Study"],
      ["account", "ChatGPT"],
      ["storage", "Library"],
    ]
      .map(([k, t]) => btn("settingsTab", t, "", section === k ? "current" : "", k))
      .join("")}</div>
 ${
   section === "account"
     ? options
     : section === "storage"
     ? `<p>${
         me.mode === "file"
           ? tr(
               "This library lives in this browser on this device. Clearing browser data or moving this file may hide it."
             )
           : inCloud()
           ? tr("Your files sync to your private account.")
           : tr("Your personal library and files are stored on this device under the current account.")
       } ${tr("Backups include your documents and study records, never login credentials.")}</p>${
         inCloud()
           ? btn("cloud", "Cloud library", "Cloud", "outline") +
             btn("cloudImport", "Import a guest library", "Upload", "outline") +
             btn("cloudHistory", "Automatic backups", "History", "outline")
           : app
           ? btn("cloudImport", "Import a backup", "Upload", "outline")
           : ""
       }${btn("export", "Export full backup", "Download", "outline")}${btn(
         "restore",
         "Restore backup",
         "Upload",
         "outline"
       )}${
         S.courses.some((c) => c.sample)
           ? btn("removeSamples", "Remove sample courses", "Trash2", "choice red")
           : btn("loadSamples", "Add sample courses", "BookOpen", "outline")
       }`
     : `${line(
         "Interface language",
         select(
           "ui",
           [
             ["en", "English"],
             ["fa", "فارسی"],
           ],
           p.ui === "fa" ? "fa" : "en",
           `id="interfaceLanguage" dir="auto"`
         )
       )}${line("Display name", input("by", p.by, "Your name", "maxlength=40 required"))}${line(
         "Explanation language",
         input("language", p.language, "English", "required")
       )}${line("Notes and questions language", input("writing", p.writing, "English", "required"))}${line(
         "Default AI instructions",
         `<textarea rows="4" name="instructions" dir="auto" placeholder="${tr(
           "How do you like to study?"
         )}">${esc(p.instructions)}</textarea>`
       )}`
 }${
      section === "storage" || (section === "account" && !me.plan)
        ? btn("close", "Done", "", "outline")
        : footer("Save settings")
    }`,
    "",
    (d) => {
      Object.assign(p, d);
      save();
      closeModal();
      draw();
      toast("Settings saved");
    }
  );
  if (section === "account" && me.plan)
    request("/api/models")
      .then((r) => r.json())
      .then((list) => {
        if ($("#modelHint")) {
          $("#form").elements.model.innerHTML =
            opt("", "Automatic", p.model) + list.map((m) => opt(m.slug, m.name, p.model)).join("");
          $("#modelHint").textContent = tr("Available for this account.");
        }
      })
      .catch((e) => {
        if ($("#modelHint")) $("#modelHint").textContent = tr(e.message);
      });
}
async function fullBackup() {
  const contents = JSON.parse(JSON.stringify(S)),
    files = {};
  modal("Exporting library", `<progress></progress><p>${tr("Preparing your materials…")}</p>`);
  try {
    for (const x of [...contents.lectures, ...contents.notes].filter((x) => x.file)) {
      const f = await fileStore(x.id);
      if (!f) throw Error("A source file is missing.");
      files[x.id] = await new Promise((ok, fail) => {
        const reader = new FileReader();
        reader.onload = () => ok(reader.result);
        reader.onerror = fail;
        reader.readAsDataURL(f);
      });
    }
    download(
      "Folio-" + localDay() + ".json",
      JSON.stringify({ folio: 1, contents, files }),
      "application/json"
    );
  } finally {
    closeModal();
  }
}
function validBackup(data) {
  if (data.folio !== 1 || !data.files || typeof data.contents?.prefs !== "object")
    throw Error("Not a Folio backup.");
  const s = data.contents,
    ids = new Set(),
    valid = (x) => typeof x === "string" && /^[a-f0-9-]{32,36}$/.test(x);
  const bad = () => {
    throw Error("Invalid data in backup.");
  };
  for (const g of groups) {
    if (!Array.isArray(s[g])) bad();
    for (const x of s[g]) {
      if (!valid(x.id) || ids.has(x.id) || (x.lid && !valid(x.lid)) || (x.cid && !valid(x.cid))) bad();
      ids.add(x.id);
      if (x.cid && !s.courses.some((c) => c.id === x.cid)) bad();
      if (["cards", "questions", "lectures", "notes"].includes(g) && !x.cid) bad();
      if (x.lid && !s.lectures.some((l) => l.id === x.lid && l.cid === x.cid)) bad();
      if (
        g === "courses" &&
        (typeof x.name !== "string" ||
          !Number.isInteger(x.cover) ||
          !themes[x.cover] ||
          (x.exam && !/^\d{4}-\d\d-\d\d$/.test(x.exam)))
      )
        bad();
      if (
        g === "lectures" &&
        (!Array.isArray(x.pages) ||
          !x.pages.every((p) => typeof p === "string") ||
          !Number.isInteger(x.page) ||
          typeof x.pages[x.page] !== "string" ||
          ![x.marks, x.read].every((l) => Array.isArray(l) && l.every(Number.isInteger)))
      )
        bad();
      if (["notes", "lectures", "tasks"].includes(g) && typeof x.title !== "string") bad();
      if (g === "tasks" && !/^\d{4}-\d\d-\d\d$/.test(x.date)) bad();
      if (
        g === "notes" &&
        (typeof x.body !== "string" ||
          !Array.isArray(x.tags) ||
          (x.history &&
            (!Array.isArray(x.history) ||
              !x.history.every((v) => typeof v.title === "string" && typeof v.body === "string"))))
      )
        bad();
      if (["notes", "cards", "questions"].includes(g) && x.page != null && !Number.isInteger(x.page)) bad();
      if (g === "cards" || g === "questions") parsePractice(JSON.stringify([x]), g);
      if (g === "attempts" && ![x.score, x.total].every(Number.isInteger)) bad();
      if (x.file && !/^data:[^,]*;base64,/.test(data.files[x.id])) bad();
    }
  }
  if (
    !Array.isArray(s.prefs.focus) ||
    !s.prefs.focus.every((t) => Number.isInteger(t.mins)) ||
    typeof s.prefs.by !== "string"
  )
    bad();
  return s;
}
async function restore(f) {
  const data = JSON.parse(await f.text()),
    newS = validBackup(data);
  confirmDo(
    "Restore this backup?",
    "This replaces the current library with " +
      count(newS.courses.length, "course") +
      " from your backup. Export current work first.",
    "Restore backup",
    async () => {
      const previous = S,
        old = [...S.lectures, ...S.notes].filter((x) => x.file),
        toSave = [...newS.lectures, ...newS.notes].filter((x) => x.file);
      const mapping = new Map();
      for (const x of toSave) {
        const b = data.files[x.id],
          id = uid();
        await fileStore(id, new Blob([Uint8Array.from(atob(b.split(",")[1]), (c) => c.charCodeAt(0))]));
        mapping.set(x.id, id);
        x.id = id;
      }
      for (const g of ["notes", "cards", "questions"])
        for (const x of newS[g]) if (mapping.has(x.lid)) x.lid = mapping.get(x.lid);
      S = newS;
      await save();
      if (saveError) {
        S = previous;
        throw Error("Backup could not be restored.");
      }
      go("home");
      for (const x of old) await fileStore(x.id, undefined);
      toast("Backup restored");
    }
  );
}
