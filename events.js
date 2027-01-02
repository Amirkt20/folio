function togglePreview() {
  const txt = $("#noteText"),
    pr = $("#preview"),
    button = $("[data-act=preview]");
  if (!txt) return;
  pr.hidden = !pr.hidden;
  txt.hidden = !pr.hidden;
  pr.innerHTML = format(txt.value);
  button.innerHTML = pr.hidden
    ? ic("Eye", 17) + " " + tr("Preview")
    : ic("PencilLine", 17) + " " + tr("Edit");
}
function wrapText(key) {
  if ($("#noteText").hidden) togglePreview();
  const t = $("#noteText"),
    { selectionStart: start, selectionEnd: end } = t,
    inner = t.value.slice(start, end),
    endKey = key.endsWith(" ") ? "" : key;
  t.setRangeText(key + inner + endKey, start, end, "end");
  t.focus();
  t.setSelectionRange(start + key.length, end + key.length);
  t.dispatchEvent(new Event("input", { bubbles: true }));
}
function upload(asNote = false) {
  if (!S.courses.length) return editCourse();
  if (!cid && !filter) {
    modal("Choose course", line("Save files to", courseSelect("")) + footer("Select files"), "", (d) => {
      closeModal();
      openFile(d.cid, asNote);
    });
  } else openFile(cid || filter, asNote);
}
function openFile(c, asNote) {
  const f = $("#files");
  f.value = "";
  f.onchange = () => importFiles([...f.files], c, asNote).catch((e) => toast(e.message));
  f.click();
}
function usePage(id) {
  const x = S.questions.find((q) => q.id === id);
  if (!x || !x.lid) return;
  const l = lecture(x.lid);
  if (l && l.pages[x.page] != null) l.page = x.page;
  active = null;
  go("reader", x.lid);
}
const actions = {
  cloud: () => cloudAccount(),
  cloudHistory: () => cloudHistory(),
  recoverCloud: (id) => recoverCloud(id),
  cloudImport: () => cloudImport(),
  linkedStudy: () => connectedStudy(),
  installCloud: () => installCloud(),
  cloudExit: () => cloudExit(),
  syncNow: async () => {
    closeModal();
    await syncCloud(true);
  },
  loadRemote: () =>
    confirmDo(
      "Open cloud copy?",
      "Unsaved edits on this device will be discarded. Export a copy first.",
      "Open cloud copy",
      () => {
        saveError = dirty = false;
        location.reload();
      }
    ),
  retry: () => location.reload(),
  close: closeModal,
  go: (id) => go(id),
  course: (id) => go("course", id),
  layout: (id) => {
    S.prefs.layout = id;
    save();
    draw();
  },
  menu: () => $("#app").classList.toggle("open"),
  pins,
  newCourse: () => editCourse(),
  editCourse,
  bookmenu: bookMenu,
  pin: (id) => {
    const c = course(id);
    c.pin = !c.pin;
    save();
    closeModal();
    draw();
  },
  deleteCourse: (id) =>
    confirmDo(
      "Delete this course?",
      me.mode === "hosted"
        ? tr(
            "This removes the course and its materials from your library. Earlier versions may remain in automatic backups."
          )
        : isFa()
        ? "همهٔ جلسه‌ها، یادداشت‌ها، کارت‌ها و تمرین‌های «" + course(id).name + "» برای همیشه حذف می‌شوند."
        : "All lectures, notes, cards and practice data in " +
          course(id).name +
          " will be permanently deleted.",
      "Delete course",
      () => deleteStuff([id], "courses")
    ),
  removeSamples: () =>
    confirmDo(
      "Remove sample courses?",
      "This also removes anything you added to those sample books. Your own courses are kept.",
      "Remove samples",
      () =>
        deleteStuff(
          S.courses.filter((c) => c.sample).map((c) => c.id),
          "courses"
        )
    ),
  loadSamples: () => {
    const a = sample();
    for (const key of groups) S[key].push(...a[key]);
    save();
    closeModal();
    go("home");
  },
  tab: (id) => {
    tab = id;
    browse = "";
    draw();
  },
  upload: () => upload(),
  importNote: () => upload(true),
  pasteLecture,
  lectureMenu,
  removeItem,
  rename: (id) =>
    modal(
      "Rename lecture",
      line("Title", input("title", lecture(id).title, "", "required maxlength=140 dir=auto")) +
        footer("Save"),
      "",
      (d) => {
        if (d.title.trim()) lecture(id).title = d.title.trim();
        save();
        closeModal();
        draw();
      }
    ),
  reader: (id, el) => {
    if (el.dataset.page !== undefined && el.dataset.page !== "") lecture(id).page = +el.dataset.page;
    readerTab = "study";
    readerMode = "page";
    zoom = 1;
    go("reader", id);
  },
  readerTab: (id) => {
    readerTab = id;
    draw();
  },
  viewMode: () => {
    readerMode = readerMode === "page" ? "text" : "page";
    draw();
  },
  next: () => movePage(lecture(lid).page + 1),
  prev: () => movePage(lecture(lid).page - 1),
  page: (id) => movePage(+id),
  smaller: () => {
    zoom = Math.max(0.6, zoom - 0.2);
    draw();
  },
  larger: () => {
    zoom = Math.min(3, zoom + 0.2);
    draw();
  },
  mark: () => {
    const l = lecture(lid);
    l.marks = toggle(l.marks, l.page);
    save();
    draw();
    toast(l.marks.includes(l.page) ? "Bookmark saved" : "Bookmark removed");
  },
  done: () => {
    const l = lecture(lid);
    l.read = toggle(l.read, l.page);
    save();
    draw();
  },
  download: async (id) => {
    const x = lecture(id) || note(id);
    const b = await fileStore(id);
    if (b) download(x.file, b);
    else toast("No original file found.");
  },
  exportCards: () => {
    const clean = (x) =>
      String(x)
        .replace(/[\r\n\t]+/g, " ")
        .replace(/^[=+@-]/, (match) => "'" + match);
    const rows = of("cards", cid || filter, browse).map((x) =>
      [x.front, x.back, course(x.cid).name.replace(/\s+/g, "_")].map(clean).join("\t")
    );
    download("Folio-cards.tsv", rows.join("\n"), "text/tab-separated-values");
  },
  studyNote: (id) => {
    const n = note(id);
    if ($("#noteText").value !== n.body) throw Error("Save edits before generating from this note.");
    tutor(n.cid, n.lid, "cards", null, id);
  },
  explainNext: (id) => {
    const x = note(id),
      l = lecture(x.lid);
    if ($("#noteText").value !== x.body) throw Error("Save changes before continuing.");
    if (!l || l.pages[x.page + 1] == null) return;
    l.page = x.page + 1;
    readerTab = "study";
    go("reader", l.id);
    tutor(l.cid, l.id, "explain", l.page);
  },
  linkedPage: (id) => {
    const x = note(id) || S.cards.find((v) => v.id === id) || S.questions.find((v) => v.id === id),
      l = lecture(x.lid);
    if (!l) return toast("This lecture is no longer available.");
    if (x.page != null && l.pages[x.page] != null) l.page = x.page;
    readerTab = "study";
    go("reader", l.id);
  },
  versions,
  restoreVersion,
  newNote: () => editNote(),
  note: (id) => {
    note(id).t = now();
    save();
    editNote(id);
  },
  wrap: wrapText,
  preview: togglePreview,
  copyNote: () => copyText($("#noteText").value),
  exportNote: () => download(($("#form").elements.title.value || "Folio") + ".md", $("#noteText").value),
  print: () => {
    if ($("#preview").hidden) togglePreview();
    window.print();
  },
  capture: () => {
    const sel = getSelection(),
      text = sel.toString().trim();
    if (!text || !$("#sheet").contains(sel.anchorNode)) return toast("Select a passage in text view first.");
    editNote("", {
      title: lecture(lid).title + (isFa() ? " · ص. " : " · p. ") + (lecture(lid).page + 1),
      body: "> " + text,
      tags: ["Highlight"],
    });
  },
  newCard: () => editPractice(true),
  newQuestion: () => editPractice(false),
  editCard: (id) => editPractice(true, id),
  editQuestion: (id) => editPractice(false, id),
  reviewAll: () => startReview(false),
  reviewDue: () => startReview(true),
  rate,
  flip: () => {
    active.show = true;
    draw();
  },
  test: () => setupExam(),
  wrong: () => setupExam(true),
  answer: (id) => {
    active.answers[active.questions[active.index].id] = Number(id);
    draw();
  },
  nextQ: () => {
    active.index++;
    draw();
  },
  prevQ: () => {
    active.index--;
    draw();
  },
  finish: () => {
    const n = active.questions.length - Object.keys(active.answers).length;
    if (n)
      confirmDo(
        "Submit exam?",
        count(n, "question") + " unanswered. Skipped questions count as incorrect.",
        "Submit exam",
        finishExam
      );
    else finishExam();
  },
  exitSession: sessionExit,
  source: usePage,
  ai: (id) =>
    tutor(
      id || cid || filter,
      browse,
      tab === "lectures"
        ? view === "cards" || view === "questions"
          ? view
          : "exam"
        : tab === "notes"
        ? "exam"
        : tab
    ),
  aiLecture: (id) => tutor(lecture(id).cid, id, "exam"),
  tutor: (k) =>
    tutor(cid, lid, k === "pages" ? "explain" : k, k === "explain" || k === "ask" ? lecture(lid).page : null),
  desktopHelp: () => desktopInstructions(),
  openCloudOnDesktop: () => openCloudOnDesktop(),
  localLibrary: () => returnLocal(),
  allowDesktop: () => grantDesktop(),
  backToDesktop: () => window.opener?.focus(),
  stopDesktop: () => stopDesktop(),
  resumeAI: () => resumeAI(),
  manual: () => makeJob("manual"),
  quick: () => makeJob("quick"),
  copyPrompt: () => copyText($("#prompt").value),
  promptFile: () => download("Folio-prompt.txt", $("#prompt").value),
  timer: timerModal,
  startTime: toggleTime,
  setTime: (id) => {
    clearInterval(timer);
    deadline = 0;
    sessionMins = +id;
    timerLeft = 60 * sessionMins;
    timerModal();
    updateClock();
  },
  resetTime: () => actions.setTime(sessionMins),
  newTask: task,
  setExam: () =>
    S.courses.length
      ? modal(
          "Choose a course",
          S.courses.map((c) => btn("editCourse", c.name, "CalendarDays", "choice", c.id)).join("")
        )
      : editCourse(),
  autoPlan,
  search,
  bell: reminders,
  settings: () => settings(),
  settingsTab: settings,
  account: () => settings("account"),
  export: fullBackup,
  restore: () => {
    const f = $("#backup");
    f.value = "";
    f.onchange = () => {
      if (f.files.length) restore(f.files[0]).catch((e) => toast(e.message));
    };
    f.click();
  },
  connect: async (id) => {
    await saving;
    if (saveError || dirty) throw Error("Export your work before switching accounts.");
    const data = await post("/api/connect", { id });
    location.assign(data.url);
  },
  logout: async () => {
    await saving;
    if (dirty || saveError) throw Error("Export your work before switching accounts.");
    const { confirmed } = await post("/api/logout", {});
    releaseStorage();
    if (!confirmed)
      alert(
        tr(
          "Signed out here. Remote revocation was not confirmed. Disconnect Folio from your ChatGPT Settings."
        )
      );
    location.replace("/");
  },
};
document.addEventListener("click", async (e) => {
  const el = e.target.closest("[data-act]");
  if (!el || el.disabled) return;
  const key = el.dataset.act;
  if (key === "allowDesktop" && !e.isTrusted) return;
  if (el.closest(".side")) $("#app").classList.remove("open");
  try {
    await actions[key]?.(el.dataset.id || "", el);
  } catch (err) {
    toast(err.message || "Try again.");
  }
});
document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.id === "courseFilter") {
    filter = t.value;
    browse = "";
    draw();
  }
  if (t.id === "lectureFilter") {
    browse = t.value;
    draw();
  }
  if (t.id === "pageInput") movePage(Number(t.value) - 1);
  if (t.dataset.task) {
    S.tasks.find((x) => x.id === t.dataset.task).done = t.checked;
    save();
    draw();
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") $("#app").classList.remove("open");
  if ($("dialog")) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    search();
    return;
  }
  if (e.target.matches("input,textarea,select")) {
    if (e.key === "Enter" && e.target.id === "pageInput") e.target.blur();
    return;
  }
  if (e.target.matches(".dropzone") && e.key === "Enter") upload();
  if (view === "reader" && e.key === (isFa() ? "ArrowLeft" : "ArrowRight")) actions.next();
  if (view === "reader" && e.key === (isFa() ? "ArrowRight" : "ArrowLeft")) actions.prev();
  if (view === "review" && active && !active.done && !active.show && e.code === "Space") {
    e.preventDefault();
    actions.flip();
  }
});
for (const event of ["dragover", "dragleave", "drop"])
  document.addEventListener(event, (e) => {
    const target = e.target.closest(".dropzone");
    if (event === "drop" || event === "dragover") e.preventDefault();
    if (!target) return;
    target.classList.toggle("drag", event === "dragover");
    if (event === "drop") importFiles([...e.dataTransfer.files]).catch((err) => toast(err.message));
  });
init();
