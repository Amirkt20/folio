let active = null,
  quizClock,
  editDraft;
const shuffle = (list) => {
  let a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    let j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
function noteLine(x) {
  return `<button class="noteCard" data-act="note" data-id="${x.id}"><div class="meta">${ic(
    "NotebookPen",
    16
  )}<span class="clip">${esc(lecture(x.lid)?.title || course(x.cid)?.name)}${
    x.page != null ? (isFa() ? " · ص. " : " · p. ") + (x.page + 1) : ""
  }</span>${x.pin ? ic("Pin", 15) : ""}</div><h3 dir="auto">${esc(
    x.title
  )}</h3><span dir="auto" class="excerpt">${esc(
    x.body.replace(/[#*]/g, "").slice(0, 200)
  )}</span><div class="meta">${esc(x.tags?.join(" · ") || tr("Note"))}<div class="grow"></div>${ago(
    x.t
  )}</div></button>`;
}
function collection(group, c) {
  if (!S.courses.length)
    return empty(
      "BookOpen",
      "Create a course first",
      "Every study item belongs on your shelf.",
      btn("newCourse", "Add course", "Plus", "primary")
    );
  const notes = group === "notes",
    cards = group === "cards",
    all = of(group, c, browse),
    current = cid || filter;
  const due = all.filter((x) => x.due <= now()).length;
  const fil = `<div class="toolbar">${
    !cid ? courseSelect(c, true, `aria-label="${tr("Choose course")}" id="courseFilter"`) : ""
  }${
    c
      ? lectureSelect(c, browse, "All lectures", `aria-label="${tr("Choose lecture")}" id="lectureFilter"`)
      : ""
  }<div class="grow"></div>
 ${
   notes
     ? btn("importNote", "Upload note", "Upload", "outline")
     : cards && all.length
     ? ib("exportCards", "Download", "Export cards for Anki")
     : ""
 }${btn("ai", "Generate", "Sparkles", "outline", current)}${btn(
    notes ? "newNote" : cards ? "newCard" : "newQuestion",
    notes ? "New note" : cards ? "New card" : "Add question",
    "Plus",
    "primary"
  )}</div>`;
  if (!all.length)
    return (
      fil +
      empty(
        notes ? "NotebookPen" : cards ? "Layers" : "ClipboardList",
        notes ? "Your notebook is empty" : cards ? "No flashcards yet" : "No exam questions yet",
        "Add your own or generate a set from lecture materials."
      )
    );
  if (notes)
    return (
      fil +
      `<div class="noteGrid">${all
        .sort((a, b) => Number(!!b.pin) - Number(!!a.pin) || b.t - a.t)
        .map(noteLine)
        .join("")}</div>`
    );
  const mistakes = all.filter((x) => x.wrong).length;
  return (
    fil +
    `<div class="studyBar"><div><div class="eyebrow">${tr(
      cards ? "Spaced repetition" : "Question bank"
    )}</div><h2>${cards ? tr(due + " due for review") : uiCount(all.length, "question")}</h2><p>${tr(
      cards ? count(all.length, "card") + " in this selection" : count(mistakes, "mistake") + " to revisit"
    )}</p></div><div class="grow"></div>
 ${
   cards
     ? btn("reviewAll", "Study all", "Shuffle", "outline") +
       btn("reviewDue", "Review due", "Layers", "primary", "", "" + (!due ? "disabled" : ""))
     : btn("wrong", "Retry mistakes", "RotateCcw", "outline", "", "" + (!mistakes ? "disabled" : "")) +
       btn("test", "Start exam", "Play", "primary")
 }</div>
 <div class="rows">${all
   .map(
     (x) =>
       `<div class="lrow"><button data-act="${cards ? "editCard" : "editQuestion"}" data-id="${
         x.id
       }"><i class="fileicon notefile">${ic(
         cards ? "Layers" : "ListChecks"
       )}</i><div class="fmain"><span dir="auto">${esc(cards ? x.front : x.q)}</span><small>${esc(
         course(x.cid).name
       )}${x.lid ? " · " + esc(lecture(x.lid)?.title) : ""}${
         x.page != null ? (isFa() ? " · ص. " : " · p. ") + (x.page + 1) : ""
       }</small></div></button><span class="pill ${x.wrong ? "bad" : ""}">${tr(
         cards
           ? x.due <= now()
             ? "Due now"
             : dated(localDay(new Date(x.due)))
           : x.wrong
           ? "Review"
           : x.tried
           ? "Correct"
           : "New"
       )}</span>${x.lid ? ib("linkedPage", "BookOpen", "Open source", x.id) : ""}${ib(
         "removeItem",
         "Trash2",
         "Delete",
         x.id
       )}</div>`
   )
   .join("")}</div>`
  );
}
function editNote(id = "", draft = {}) {
  if (!S.courses.length) return editCourse();
  const original = note(id),
    item = original || {
      cid: cid || filter || S.courses[0].id,
      lid: lid || browse,
      page: lid ? lecture(lid).page : null,
      title: "",
      body: "",
      tags: [],
      ...draft,
    };
  editDraft = item;
  const draftKey =
    "folio-draft-" +
    (me.owner || "file") +
    "-" +
    (id || item.cid + "-" + item.lid + "-" + (item.page ?? "course"));
  modal(
    original ? "Edit note" : "New note",
    `<div class="twos">${line("Course", courseSelect(item.cid))}${line(
      "Lecture",
      lectureSelect(item.cid, item.lid, "Course note")
    )}</div>
 ${input(
   "title",
   item.title,
   "Note title",
   `class="noteTitle" required maxlength=200 dir=auto aria-label="${tr("Note title")}"`
 )}
 <div class="editorTools">${ib("wrap", "Bold", "Bold", "**")}${ib("wrap", "Italic", "Italic", "*")}${ib(
      "wrap",
      "Heading2",
      "Heading",
      "## "
    )}${ib("wrap", "List", "List", "- ")}${ib("wrap", "Quote", "Quote", "> ")}<div class="grow"></div>${btn(
      "preview",
      "Preview",
      "Eye",
      "textbtn"
    )}${ib("copyNote", "Copy", "Copy note")}${ib("exportNote", "Download", "Download Markdown")}${ib(
      "print",
      "Printer",
      "Print or save PDF"
    )}${original?.history?.length ? ib("versions", "History", "Version history", id) : ""}</div>
 <textarea name="body" id="noteText" dir="auto" rows="10" aria-label="${tr("Note")}" placeholder="${tr(
      "Write here. Use Markdown for headings, bold text and lists."
    )}">${esc(item.body)}</textarea><article id="preview" hidden></article>
 ${
   original
     ? '<div class="toolbar">' +
       btn("studyNote", "Study this note", "Sparkles", "textbtn", id) +
       (original.lid && original.page != null && lecture(original.lid)?.pages[original.page + 1] != null
         ? btn("explainNext", "Explain next page", "BookOpenText", "textbtn", id)
         : "") +
       "</div>"
     : ""
 }
 <div class="twos">${line("Tags", input("tags", item.tags.join(", "), "exam, week 2"))}${line(
      "Linked page",
      input("page", item.page != null ? item.page + 1 : "", "Optional", "type=number min=1")
    )}</div>
 <div class="toolbar"><label class="check"><input type="checkbox" name="pin" ${
   item.pin ? "checked" : ""
 }>${tr("Pin note")}</label><div class="grow"></div>${
      original?.lid ? btn("linkedPage", "Open source", "BookOpen", "textbtn", id) : ""
    }${original?.file ? btn("download", "Original file", "Paperclip", "textbtn", id) : ""}${
      original ? ib("removeItem", "Trash2", "Delete note", id, "red") : ""
    }${btn("close", "Cancel", "", "outline")}<button class="primary" type="submit">${tr(
      "Save note"
    )}</button></div>`,
    "editor",
    async (d) => {
      if (!d.title.trim()) throw Error("Enter a title.");
      if (d.page && (!d.lid || d.page > lecture(d.lid).pages.length))
        throw Error("Choose a lecture and a page within it.");
      const fields = {
        cid: d.cid,
        lid: d.lid,
        page: d.page ? Number(d.page) - 1 : null,
        title: d.title.trim(),
        body: d.body,
        pin: !!d.pin,
        tags: d.tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        t: now(),
      };
      if (original) {
        if (original.body !== fields.body || original.title !== fields.title) {
          original.history = [
            { body: original.body, title: original.title, t: original.updated || original.t },
            ...(original.history || []),
          ].slice(0, 8);
        }
        Object.assign(original, fields, { updated: now() });
      } else S.notes.push({ ...fields, id: uid() });
      await save();
      if (saveError) throw Error("Save failed. Download the note before closing.");
      try {
        sessionStorage.removeItem(draftKey);
      } catch {}
      closeModal();
      draw();
      toast("Note saved");
    }
  );
  linkSelectors();

  $("#form").elements.body.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "s") {
      e.preventDefault();
      $("#form").requestSubmit();
    }
  });
  const savedDraft = sessionDraft(draftKey);
  if (!draft.body && savedDraft?.cid === item.cid && savedDraft.body && savedDraft.body !== item.body) {
    const el = document.createElement("button");
    el.className = "textbtn";
    el.type = "button";
    el.textContent = tr("Recover unsaved draft");
    el.onclick = () => {
      $("#noteText").value = savedDraft.body;
      $("#form").elements.title.value = savedDraft.title;
      el.remove();
      if ($("#noteText").hidden) togglePreview();
    };
    $("#noteText").before(el);
  }
  $("#form").oninput = () => {
    const f = $("#form").elements;
    try {
      sessionStorage.setItem(
        draftKey,
        JSON.stringify({ cid: f.cid.value, title: f.title.value, body: f.body.value })
      );
    } catch {}
  };
}
function sessionDraft(key) {
  try {
    return JSON.parse(sessionStorage.getItem(key));
  } catch {
    return null;
  }
}
function versions(id) {
  const x = note(id),
    list = x.history || [];
  modal(
    "Version history",
    list
      .map(
        (v, i) =>
          "<details><summary>" +
          esc(v.title) +
          " · " +
          esc(new Date(v.t).toLocaleString()) +
          "</summary>" +
          format(v.body) +
          btn("restoreVersion", "Restore this version", "RotateCcw", "outline", i) +
          "</details>"
      )
      .join("") + btn("note", "Back to note", "NotebookPen", "outline", id),
    "wide"
  );
}
function restoreVersion(i) {
  const n = editDraft,
    v = n.history[+i];
  n.history = [{ body: n.body, title: n.title, t: n.updated || n.t }, ...n.history].slice(0, 8);
  Object.assign(n, { body: v.body, title: v.title, t: now(), updated: now() });
  save();
  draw();
  editNote(n.id);
  toast("Version restored");
}
function linkSelectors() {
  const f = $("#form").elements;
  f.cid.onchange = () => {
    f.lid.innerHTML =
      opt("", "Whole course", "") +
      of("lectures", f.cid.value)
        .map((l) => opt(l.id, l.title, ""))
        .join("");
    if (f.page) f.page.value = "";
  };
  f.lid.onchange = () => {
    if (f.page) f.page.value = "";
  };
}
function editPractice(isCard, id = "") {
  if (!S.courses.length) return editCourse();
  const group = isCard ? "cards" : "questions",
    old = S[group].find((x) => x.id === id),
    c = old?.cid || cid || filter || S.courses[0].id;
  modal(
    (old ? "Edit " : "New ") + (isCard ? "flashcard" : "question"),
    `<div class="twos">${line("Course", courseSelect(c))}${line(
      "Lecture",
      lectureSelect(c, old?.lid || lid || browse)
    )}</div>
 ${line(
   isCard ? "Front" : "Question",
   `<textarea name="q" dir="auto" required rows=3>${esc(old?.front || old?.q)}</textarea>`
 )}
 ${
   isCard
     ? line("Back", `<textarea name="answer" dir="auto" required rows=4>${esc(old?.back)}</textarea>`)
     : `<div class="twos">${[0, 1, 2, 3]
         .map((i) =>
           line(
             "Choice " + (i + 1),
             input("a" + i, old?.options[i] || "", "", i < 2 ? "required dir=auto" : "dir=auto")
           )
         )
         .join("")}</div>${line(
         "Correct choice",
         select("correct", ["1", "2", "3", "4"], String((old?.correct || 0) + 1))
       )}${line("Explanation", input("why", old?.why, "Optional"))}`
 }${footer("Save")}`,
    "wide",
    (d) => {
      let x = { cid: d.cid, lid: d.lid, t: now() };
      if (!d.q.trim()) throw Error("Write a question.");
      if (isCard) {
        if (!d.answer.trim()) throw Error("Add an answer.");
        Object.assign(x, { front: d.q, back: d.answer });
      } else {
        let a = [d.a0, d.a1, d.a2, d.a3].map((s) => s.trim()),
          answer = a[d.correct - 1];
        a = a.filter(Boolean);
        if (a.length < 2 || new Set(a).size !== a.length || !answer)
          throw Error("Use different answers and select a filled choice.");
        Object.assign(x, { q: d.q, options: a, correct: a.indexOf(answer), why: d.why });
      }
      if (old) Object.assign(old, x);
      else S[group].push({ ...x, id: uid(), due: 0, interval: 0 });
      save();
      closeModal();
      draw();
    }
  );
  linkSelectors();
}
function startReview(onlyDue) {
  let ids = of("cards", cid || filter, browse)
    .filter((x) => !onlyDue || x.due <= now())
    .sort((a, b) => a.due - b.due)
    .map((x) => x.id);
  if (!ids.length) return toast("No cards due.");
  active = { ids, total: ids.length, seen: 0, show: false, origin: cid || filter, from: view, done: false };
  view = "review";
  draw();
  window.scrollTo(0, 0);
}
function rate(score) {
  const x = S.cards.find((x) => x.id === active.ids[0]);
  if (!x || !active.show) return;
  x.interval =
    score === "again"
      ? 0
      : score === "hard"
      ? Math.max(1, Math.round(x.interval * 1.3))
      : score === "good"
      ? Math.max(2, Math.round(x.interval * 2.35))
      : Math.max(4, Math.round(x.interval * 3.2));
  x.due = now() + (x.interval ? x.interval * day : 600000);
  x.reviewed = now();
  active.ids.shift();
  active.seen++;
  if (!active.ids.length) active.done = true;
  active.show = false;
  save();
  draw();
}
const timeLabel = (secs) =>
  String(Math.floor(secs / 60)).padStart(2, "0") + ":" + String(secs % 60).padStart(2, "0");
function setupExam(wrong = false) {
  const bank = of("questions", cid || filter, browse).filter((x) => !wrong || x.wrong);
  if (!bank.length) return toast("No questions in this selection.");
  modal(
    wrong ? "Retry mistakes" : "Start practice exam",
    `<p>${tr(
      count(bank.length, "question") + " available. Answers and explanations appear after submission."
    )}</p><div class="twos">${line(
      "Questions",
      input("number", Math.min(10, bank.length), "", "type=number required min=1 max=" + bank.length)
    )}${line(
      "Minutes (0 for untimed)",
      input("mins", 0, "", "type=number min=0 max=300 required")
    )}</div><label class="check"><input type="checkbox" name="mix" checked>${tr(
      "Shuffle questions and answers"
    )}</label>${footer("Start exam")}`,
    "",
    (d) => {
      const questions = (d.mix ? shuffle(bank) : bank).slice(0, Number(d.number)).map((x) => ({
        ...x,
        order: d.mix ? shuffle(x.options.map((_, i) => i)) : x.options.map((_, i) => i),
      }));
      active = {
        questions,
        index: 0,
        answers: {},
        until: Number(d.mins) ? now() + 60000 * d.mins : null,
        origin: cid || filter,
        from: view,
        done: false,
      };
      closeModal();
      view = "quiz";
      draw();
      window.scrollTo(0, 0);
      clearInterval(quizClock);
      if (active.until)
        quizClock = setInterval(() => {
          if (view !== "quiz" || !active || active.done) return clearInterval(quizClock);
          const left = Math.max(0, Math.ceil((active.until - now()) / 1000));
          if ($("#examClock")) $("#examClock").textContent = timeLabel(left);
          if (!left) finishExam();
        }, 400);
    }
  );
}
function finishExam() {
  if (!active || active.done) return;
  clearInterval(quizClock);
  active.done = true;
  active.score = 0;
  closeModal();
  for (const x of active.questions) {
    const o = S.questions.find((q) => q.id === x.id);
    o.tried = true;
    o.wrong = x.correct !== active.answers[x.id];
    if (!o.wrong) active.score++;
  }
  S.attempts.push({
    id: uid(),
    cid: active.origin,
    score: active.score,
    total: active.questions.length,
    t: now(),
  });
  save();
  draw();
  window.scrollTo(0, 0);
}
function sessionView() {
  const review = view === "review",
    a = active;
  let content;
  if (a.done) {
    content =
      `<div class="endScore">${ic("Trophy", 34)}<h1>${
        review
          ? tr(count(a.seen, "card") + " reviewed")
          : a.score +
            " / " +
            a.questions.length +
            " · " +
            Math.round((100 * a.score) / a.questions.length) +
            "%"
      }</h1>${btn(
        "exitSession",
        review ? "Back to flashcards" : "Back to practice",
        "",
        "primary"
      )}</div>` +
      (review
        ? ""
        : a.questions
            .map(
              (x, i) =>
                `<div class="panel"><div class="meta">${ic(
                  a.answers[x.id] === x.correct ? "CircleCheck" : "CircleX"
                )} ${tr("Question " + (i + 1))}</div><h3 dir="auto">${esc(x.q)}</h3><p dir="auto">${tr(
                  "Your answer"
                )} · ${esc(x.options[a.answers[x.id]] || tr("Skipped"))}</p><strong dir="auto">${tr(
                  "Correct"
                )} · ${esc(x.options[x.correct])}</strong>${format(x.why || "")}${
                  x.lid ? btn("source", "Review source", "BookOpen", "textbtn", x.id) : ""
                }</div>`
            )
            .join(""));
  } else if (review) {
    const card = S.cards.find((x) => x.id === a.ids[0]);
    content = `<div class="flex"><span>${tr("Card " + (a.seen + 1) + " of " + a.total)}</span><span>${esc(
      course(card.cid).name
    )}</span></div><progress max="${a.total}" value="${
      a.seen
    }"></progress><article class="flash"><div class="eyebrow">${tr("Recall")}</div><h2 dir="auto">${esc(
      card.front
    )}</h2>${a.show ? format(card.back) : btn("flip", "Show answer", "Eye", "outline")}</article>${
      a.show
        ? `<div class="grade">${["again", "hard", "good", "easy"]
            .map((s, i) =>
              btn(
                "rate",
                ["Again · 10m", "Hard", "Good", "Easy"][i],
                "",
                i === 2 ? "primary" : "outline",
                s
              )
            )
            .join("")}</div>`
        : ""
    }`;
  } else {
    const x = a.questions[a.index];
    content = `<div class="flex"><span>${tr(
      "Question " + (a.index + 1) + " of " + a.questions.length
    )}</span><span id="examClock">${
      a.until ? timeLabel(Math.max(0, Math.ceil((a.until - now()) / 1000))) : tr("Untimed")
    }</span></div><progress max="${a.questions.length}" value="${Object.keys(a.answers).length}"></progress>
  <div class="panel"><h2 dir="auto">${esc(x.q)}</h2>${x.order
      .map(
        (o, i) =>
          `<button data-act="answer" data-id="${o}" aria-pressed="${a.answers[x.id] === o}" class="answer ${
            a.answers[x.id] === o ? "chosen" : ""
          }"><span>${"ABCD"[i]}</span><bdi>${esc(x.options[o])}</bdi></button>`
      )
      .join("")}</div>
  <div class="flex">${btn("prevQ", "Previous", "", "outline", "", "" + (!a.index ? "disabled" : ""))}${
      a.index + 1 === a.questions.length
        ? btn("finish", "Submit exam", "Check", "primary")
        : btn("nextQ", "Next question", "", "primary")
    }</div>`;
  }
  return `<div class="session"><div class="flex"><h2>${tr(
    review ? "Flashcards" : "Practice exam"
  )}</h2>${ib("exitSession", "X", "End session")}</div>${content}</div>`;
}
function sessionExit() {
  const c = active.origin,
    g = view === "review" ? "cards" : "questions";
  let fn = () => {
    clearInterval(quizClock);
    active = null;
    if (cid) go("course", cid, g);
    else {
      go(g);
      filter = c;
      draw();
    }
  };
  if (!active.done)
    confirmDo(
      "Leave this session?",
      "Your graded cards will stay saved. Unfinished exam answers will be lost.",
      "Leave",
      fn
    );
  else fn();
}
