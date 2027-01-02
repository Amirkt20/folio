// AI requests always originate from the signed-in, locally hosted Folio app.
// The web edition can share library storage. It never receives OAuth credentials or calls a model.
const desktopOrigin = "http://127.0.0.1:43827";
const libraryOrigin = "https://folio-study-library.lankyrhino6.chatgpt.site";
const packageURL = "https://github.com/Amirkt20/folio/raw/refs/heads/main/Folio-Study.zip";
const usageLink = () =>
  `<a href="https://chatgpt.com/#settings/Usage" target="_blank" rel="noopener noreferrer">${tr(
    "Manage usage"
  )}</a>`;
function studyConnection(connected) {
  return `<div class="notice aiNotice">${ic(connected ? "Sparkles" : "Info", 20)}<div>
 <strong>${tr(
   connected ? "Using ChatGPT plan" : me.mode === "local" ? "Connect ChatGPT" : "Folio Desktop"
 )}</strong>
 <p>${tr(
   connected
     ? "Selected pages and instructions go to OpenAI. Longer selections can use multiple requests. Your plan and credit settings apply."
     : me.mode === "local"
     ? "Sign in and allow plan usage to generate and save answers here."
     : "Use the desktop app to generate and save answers directly with your ChatGPT plan."
 )} ${connected ? usageLink() : ""}</p></div></div>`;
}
function rememberSelection() {
  try {
    const data = Object.fromEntries(new URLSearchParams(location.hash.slice(1)));
    if (
      /^[a-f0-9-]{32,36}$/.test(data.cid || "") &&
      (!data.lid || /^[a-f0-9-]{32,36}$/.test(data.lid)) &&
      kinds.some(([k]) => k === data.kind)
    ) {
      const n = Number(data.page);
      sessionStorage.setItem(
        "folio-selection",
        JSON.stringify({
          cid: data.cid,
          lid: data.lid || "",
          kind: data.kind,
          page: data.page && Number.isInteger(n) && n >= 0 && n < 5000 ? n : null,
          until: Date.now() + 900000,
        })
      );
    }
  } catch {}
}
function desktopInstructions() {
  let link = desktopOrigin + "/?desktop=1";
  if (me.mode === "hosted" && $("#form")?.elements?.kind) {
    const d = Object.fromEntries(new FormData($("#form")));
    if (d.cid)
      link +=
        "#" +
        new URLSearchParams({
          cid: d.cid,
          lid: d.lid || "",
          kind: d.kind,
          page: d.start && d.start === d.end ? String(+d.start - 1) : "",
        });
  }
  modal(
    "Folio Desktop",
    `<div class="desktopStart"><div class="desktopIcon">${ic("Sparkles", 25)}</div>
 <h3>${tr("Study with your ChatGPT plan")}</h3>
 <p>${tr(
   "Folio Desktop runs on your computer. Read explanations as they arrive and save them in the course automatically."
 )}</p>
 <ol><li>${tr(
   "Download and extract the app. With Node.js 24 or later installed, open Start-Folio.command on Mac or Start-Folio.cmd on Windows. Keep the terminal open."
 )}</li>
 <li>${tr("Select Continue with ChatGPT and approve plan usage for Folio.")}</li>
 <li>${tr("Select Open my cloud library to study the files you have here. Keep both tabs open.")}</li></ol>
 <p>${tr("If a browser blocks the connection, export a full backup here and import it in Desktop.")}</p>
 <div class="toolbar"><a class="primary" href="${packageURL}" target="_blank" rel="noopener noreferrer">${ic(
      "Download"
    )}${tr("Download Folio Desktop")}</a>
 <a class="outline" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${tr(
      "Open running app"
    )}</a></div>
 ${btn("export", "Export full backup", "Download", "textbtn")}
 </div>`,
    "wide"
  );
}
function desktopWelcome(connected = false) {
  if (me.mode !== "local") return desktopInstructions();
  const ready = !!me.plan;
  const choices = (me.accounts || [])
    .map((a, i) => btn("connect", tr("Sign in as") + " " + a.name + " · " + (i + 1), "User", "outline", a.id))
    .join("");
  modal(
    "Folio Desktop",
    `<div class="desktopStart">
 <div class="desktopIcon">${ic(ready ? "CircleCheck" : "Sparkles", 26)}</div>
 <h3>${tr(
   ready
     ? connected
       ? "You’re using your ChatGPT plan"
       : "Where would you like to study?"
     : "Study with your ChatGPT plan"
 )}</h3>
 ${me.connected ? `<strong dir="auto">${esc(me.email || me.name)}</strong>` : ""}
 <p>${tr(
   ready
     ? "Generate summaries, step-by-step lessons and practice in Folio. Your ChatGPT limits and credit settings apply."
     : "Allow Folio to use your ChatGPT plan for selected pages. No separate API billing is set up. You can review or revoke access in ChatGPT."
 )} ${usageLink()}</p>
 ${
   me.connected && !ready
     ? `<p class="red">${tr(
         "You signed in without plan access. Reconnect and allow plan usage to generate here."
       )}</p>`
     : ""
 }
 <div class="desktopActions">${
   ready
     ? btn("openCloudOnDesktop", "Open my cloud library", "Cloud", "primary") +
       btn("close", "Study on this computer", "BookOpen", "outline") +
       btn("cloudImport", "Import a backup", "Upload", "textbtn")
     : btn("connect", "Continue with ChatGPT", "", "primary", me.connected ? me.owner : "") +
       (me.retry ? btn("connect", "Retry last connection", "RefreshCw", "outline", "retry") : "") +
       (me.connected ? "" : choices) +
       btn("close", "Continue without AI", "", "textbtn")
 }
 </div>
 <small>${tr(
   ready
     ? "Local books and cloud books stay separate. Open your cloud library for the courses you uploaded online."
     : "Your local guest library stays separate after sign-in."
 )}</small>
 </div>`
  );
}

async function streamLesson(input, signal, onText) {
  if (me.mode !== "local" || !me.plan) throw Error("Connect your ChatGPT plan first.");
  const response = await request("/api/ai/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...input, owner: me.owner }),
    signal,
  });
  if (!response.body || !response.headers.get("content-type")?.startsWith("application/x-ndjson"))
    throw Error("Restart Folio Desktop to use direct generation.");
  const reader = response.body.getReader(),
    decoder = new TextDecoder();
  let buffer = "",
    complete = null;
  function receive(line) {
    if (!line.trim()) return;
    const event = JSON.parse(line);
    if (event.type === "error") throw Error(event.error || "Generation stopped before completion.");
    if (event.type === "text" && typeof event.delta === "string") onText(event.delta);
    if (event.type === "done" && typeof event.text === "string") complete = event.text;
  }
  try {
    for (;;) {
      signal.throwIfAborted();
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      let i;
      while ((i = buffer.indexOf("\n")) >= 0) {
        receive(buffer.slice(0, i));
        buffer = buffer.slice(i + 1);
      }
      if (done) {
        receive(buffer);
        break;
      }
    }
  } finally {
    reader.releaseLock();
  }
  if (!complete?.trim()) throw Error("Generation stopped before completion.");
  return complete;
}
let pausedStudy = null;
function resumeAI() {
  const saved = pausedStudy;
  if (!saved || saved.owner !== me.owner || saved.cloud !== me.cloudOwner)
    throw Error("The study session has ended.");
  return directStudy(saved.job, saved.finished);
}
function pauseStudy(job, finished, error) {
  pausedStudy = { job, finished, owner: me.owner, cloud: me.cloudOwner };
  const quota = /limit|usage/i.test(error.message);
  modal(
    "Study paused",
    `<p class="red" role="alert">${esc(tr(error.message))}</p>
 ${
   finished.length
     ? `<p>${tr(
         "Completed sections are kept while this window is open. Retry to continue at the unfinished section."
       )}</p>`
     : ""
 }
 <div class="toolbar">${quota ? usageLink() : ""}${btn(
      "account",
      "ChatGPT settings",
      "Settings",
      "outline"
    )}${btn("resumeAI", "Retry generation", "RefreshCw", "primary")}</div>`
  );
  cleanDialog = () => {
    pausedStudy = null;
  };
}
async function directStudy(job, finished = []) {
  if (me.mode !== "local" || !me.plan) return desktopWelcome();
  if (me.cloudOwner && (!cloudPort || cloudTab?.closed)) return cloudAccount();
  if (dirty || saveError || blocked) {
    await saving;
    if (dirty || saveError || blocked) throw Error("Sync your library first.");
  }
  const controller = new AbortController(),
    { signal } = controller;
  pausedStudy = null;
  let done = finished.length,
    pending = "",
    renderFrame = 0;
  modal(
    aiLabel(job.d.kind),
    `<div class="studyLive">
 <div class="liveMeta"><div class="desktopIcon">${ic("Sparkles", 20)}</div><div><strong>${tr(
      "Using ChatGPT plan"
    )}</strong>
 <small id="aiMessage" role="status">${tr("Preparing the selected material…")}</small></div></div>
 <progress id="aiProgress" max="${job.chunks.length}" value="${done}"></progress>
 <article id="liveAnswer" aria-busy="true" tabindex="0" dir="auto">${tr("Reading your selection…")}</article>
 <div class="liveFooter">${usageLink()}${btn("close", "Cancel generation", "", "outline")}</div></div>`,
    "wide"
  );
  const article = $("#liveAnswer"),
    msg = $("#aiMessage"),
    progress = $("#aiProgress");
  const stop = () => {
    controller.abort();
    if (renderFrame) cancelAnimationFrame(renderFrame);
  };
  cleanDialog = stop;
  const render = () => {
    renderFrame = 0;
    if (signal.aborted || !article) return;
    const follow = article.scrollHeight - article.clientHeight - article.scrollTop < 65;
    if (!job.fmt) article.textContent = pending;
    if (follow) article.scrollTop = article.scrollHeight;
  };
  let savingResult = false;
  try {
    for (const list of job.chunks.slice(done)) {
      signal.throwIfAborted();
      pending = "";
      const p = list[0],
        last = list.at(-1),
        range =
          p.l && p.l === last.l
            ? " · " + tr("Page") + " " + (p.i + 1) + (last.i !== p.i ? "–" + (last.i + 1) : "")
            : "";
      msg.textContent = tr("Part " + (done + 1) + " of " + job.chunks.length) + range;
      article.textContent = job.fmt ? tr("Building your practice set…") : tr("Reading your selection…");
      const images = [];
      for (const p of list.filter((x) => x.image)) {
        signal.throwIfAborted();
        const canvas = document.createElement("canvas");
        await visual(lecture(p.l), p.i, canvas);
        images.push({ page: p.title + " · " + (p.i + 1), data: canvas.toDataURL("image/jpeg", 0.84) });
        canvas.width = canvas.height = 0;
      }
      signal.throwIfAborted();
      const n = Math.floor(job.count / job.chunks.length) + (done < job.count % job.chunks.length ? 1 : 0);
      const answer = await streamLesson(
        { prompt: job.prompt(list, n), images, model: S.prefs.model || "" },
        signal,
        (delta) => {
          pending += delta;
          if (!renderFrame && !job.fmt) renderFrame = requestAnimationFrame(render);
        }
      );
      signal.throwIfAborted();
      if (renderFrame) {
        cancelAnimationFrame(renderFrame);
        renderFrame = 0;
      }
      if (job.fmt) {
        try {
          parsePractice(answer, job.d.kind);
        } catch {
          throw Error("The practice set was incomplete. Retry this section.");
        }
      } else {
        pending = answer;
        render();
      }
      finished.push(answer);
      progress.value = ++done;
    }
    signal.throwIfAborted();
    const result = job.fmt
      ? JSON.stringify(finished.flatMap((text) => parsePractice(text, job.d.kind)).slice(0, job.count))
      : finished.join("\n\n");
    savingResult = true;
    msg.textContent = tr("Saving to your course…");
    article.setAttribute("aria-busy", "false");
    cleanDialog = null;
    await storeResult(job, result);
  } catch (e) {
    if (signal.aborted || sessionEnded) return;
    if (renderFrame) cancelAnimationFrame(renderFrame);
    cleanDialog = null;
    if (savingResult) {
      modal(
        "Unsaved changes",
        `<p>${esc(tr(e.message))}</p><p>${tr(
          "Your result is still in this library. Export a backup before closing."
        )}</p>${btn("export", "Export full backup", "Download", "primary")}`
      );
    } else pauseStudy(job, finished, e);
  }
}

// Users may opt into shared storage for just this session. The signed-in cloud tab
// serves only the allowlisted library routes. There is no remote-to-local command route.
let cloudTab,
  cloudPort,
  cloudRequestId = "",
  sharePort,
  pendingShare,
  linkWatcher;
const storageRequests = new Map();
const inCloud = () => me.mode === "hosted" || !!me.cloudOwner;
function storageRoute(path, method = "GET") {
  if (typeof path !== "string") return false;
  if (/^\/api\/file\/[a-f0-9-]{32,36}$/.test(path)) return ["GET", "PUT", "DELETE"].includes(method);
  if (path === "/api/state") return method === "GET" || method === "POST";
  return (
    (method === "GET" && ["/api/changes", "/api/history"].includes(path)) ||
    (method === "POST" && path === "/api/restore")
  );
}
function sessionLinkError() {
  return Error("Cloud tab disconnected. Reopen your cloud library to continue.");
}
function releaseStorage(notify = true) {
  clearInterval(linkWatcher);
  if (cloudPort) {
    if (notify) cloudPort.postMessage({ type: "end" });
    cloudPort.close();
  }
  cloudPort = null;
  cloudRequestId = "";
  for (const { reject, timer } of storageRequests.values()) {
    clearTimeout(timer);
    reject(sessionLinkError());
  }
  storageRequests.clear();
  if (me.cloudOwner) {
    cloudHint = "Sync paused";
    statusChanged();
  }
}
function fetchStorage(path, opts = {}) {
  const method = opts.method || "GET";
  if (!storageRoute(path, method) || !cloudPort || cloudTab?.closed)
    return Promise.reject(sessionLinkError());
  const id = uid();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      storageRequests.delete(id);
      reject(sessionLinkError());
    }, 120000);
    storageRequests.set(id, { resolve, reject, timer });
    try {
      cloudPort.postMessage({ id, path, method, body: opts.body });
    } catch (e) {
      clearTimeout(timer);
      storageRequests.delete(id);
      reject(e);
    }
  });
}
function storageReply({ data: x }) {
  if (x?.type === "end") {
    releaseStorage(false);
    if (x.signedOut && me.cloudOwner) expireCloudSession("/");
    else if (me.cloudOwner) toast("Cloud tab disconnected. Reopen your cloud library to continue.");
    return;
  }
  if (x?.type !== "response") return;
  const rec = storageRequests.get(x.id);
  if (!rec) return;
  clearTimeout(rec.timer);
  storageRequests.delete(x.id);
  if (x.error) {
    const err = Error(x.error);
    err.status = x.status;
    rec.reject(err);
    if (x.status === 401 || x.status === 403 || x.error.startsWith("Account changed."))
      expireCloudSession("/");
  } else rec.resolve(new Response(x.payload, { headers: { "Content-Type": x.mime } }));
}
function openCloudOnDesktop() {
  if (me.mode !== "local" || !me.plan) return desktopWelcome();
  if (location.origin !== desktopOrigin) throw Error("Launch Folio Desktop on its default port.");
  if (!me.email) throw Error("Sign in with the same email in both Folio tabs.");
  if (!me.cloudOwner && (dirty || saveError || blocked || active || savingCount))
    throw Error("Sync your library first.");
  if (cloudPort && !cloudTab?.closed) return cloudAccount();
  releaseStorage();
  cloudRequestId = uid();
  const pending = cloudRequestId;
  cloudTab = window.open(libraryOrigin + "/?desktopLink=" + encodeURIComponent(pending), "_blank");
  if (!cloudTab) {
    releaseStorage();
    throw Error("Allow pop-ups to connect your cloud library.");
  }
  modal(
    "Open my cloud library",
    `<p>${tr(
      "In the cloud tab, sign in with the same account and select Allow this session. Keep both tabs open."
    )}</p>
 <p>${tr("If a browser blocks the connection, export a full backup here and import it in Desktop.")}</p>
 <footer>${btn("close", "Cancel", "", "textbtn")}${btn(
      "openCloudOnDesktop",
      "Try again",
      "RefreshCw",
      "outline"
    )}</footer>`
  );
  cleanDialog = () => {
    if (pending === cloudRequestId) releaseStorage();
  };
  const expires = Date.now() + 600000;
  linkWatcher = setInterval(() => {
    if (!cloudTab || cloudTab.closed || (cloudRequestId && Date.now() > expires)) {
      const waiting = !!cloudRequestId;
      releaseStorage();
      if (waiting) closeModal();
      toast("Cloud tab disconnected. Reopen your cloud library to continue.");
    }
  }, 2000);
}
function awaitDesktop() {
  if (me.mode !== "hosted" || !location.search.includes("desktopLink=")) return;
  const nonce = new URLSearchParams(location.search).get("desktopLink");
  history.replaceState(null, "", "/");
  if (location.origin !== libraryOrigin || !/^[0-9a-f-]{36}$/.test(nonce || "")) return;
  if (!window.opener) return transferFallback();
  window.opener.postMessage({ type: "folio:ready", nonce }, desktopOrigin);
  const fallback = setTimeout(() => {
    if (pendingShare?.nonce === nonce && !sharePort && !sessionEnded) {
      pendingShare = null;
      transferFallback();
    }
  }, 8000);
  pendingShare = { nonce, fallback };
}
function transferFallback() {
  modal(
    "Folio Desktop",
    `<p>${tr(
      "This browser separated the two tabs. Reopen your cloud library from Desktop after signing in, or export a backup to import there."
    )}</p>${btn("export", "Export full backup", "Download", "primary")}`
  );
}
function equalAccount(email, other) {
  return (
    typeof email === "string" &&
    typeof other === "string" &&
    !!email.trim() &&
    email.trim().toLowerCase() === other.trim().toLowerCase()
  );
}
function trustedDesktopMessage(e) {
  if (sessionEnded || !e.data || !e.source) return false;
  if (me.mode === "local")
    return (
      me.plan &&
      location.origin === desktopOrigin &&
      e.origin === libraryOrigin &&
      e.source === cloudTab &&
      !!cloudRequestId &&
      e.data.nonce === cloudRequestId &&
      e.data.type === "folio:ready"
    );
  return (
    me.mode === "hosted" &&
    location.origin === libraryOrigin &&
    e.origin === desktopOrigin &&
    e.source === window.opener &&
    !!pendingShare?.nonce &&
    e.data.nonce === pendingShare.nonce &&
    e.data.type === "folio:storage" &&
    e.ports?.length === 1
  );
}
function desktopMessage(e) {
  if (!trustedDesktopMessage(e)) return;
  if (me.mode === "local") {
    const { port1, port2 } = new MessageChannel();
    const nonce = cloudRequestId;
    cloudPort = port1;
    port1.onmessage = async ({ data: x }) => {
      if (cloudPort !== port1 || cloudRequestId !== nonce || sessionEnded) return;
      if (
        x?.type !== "approved" ||
        typeof x.owner !== "string" ||
        !/^[a-f0-9]{64}$/.test(x.owner) ||
        (me.cloudOwner && x.owner !== me.cloudOwner)
      ) {
        releaseStorage();
        closeModal();
        return toast(
          x?.type === "mismatch" ? "Sign in with the same email in both Folio tabs." : "Connection declined."
        );
      }
      cloudRequestId = "";
      cleanDialog = null;
      port1.onmessage = storageReply;
      try {
        const res = await fetchStorage("/api/state");
        const next = await res.json();
        if (cloudPort !== port1 || sessionEnded) return;
        if (!next.data) throw Error("Open your cloud library once before connecting.");
        if (me.cloudOwner) {
          closeModal();
          await syncCloud(true);
          return;
        }
        await saving;
        if (dirty || saveError || blocked || active || savingCount) throw Error("Sync your library first.");
        me.cloudOwner = x.owner;
        setSnapshot(next);
        startCloud();
        go("home");
        toast("Cloud library connected.");
        let resume;
        try {
          resume = JSON.parse(sessionStorage.getItem("folio-selection"));
          sessionStorage.removeItem("folio-selection");
        } catch {}
        if (
          resume &&
          resume.until > Date.now() &&
          course(resume.cid) &&
          (!resume.lid || lecture(resume.lid)?.cid === resume.cid)
        ) {
          go("course", resume.cid);
          if (kinds.some(([k]) => k === resume.kind)) tutor(resume.cid, resume.lid, resume.kind, resume.page);
        }
      } catch (err) {
        releaseStorage();
        closeModal();
        toast(err.message);
      }
    };
    e.source.postMessage({ type: "folio:storage", nonce, email: me.email }, libraryOrigin, [port2]);
    return;
  }
  clearTimeout(pendingShare.fallback);
  const port = e.ports[0];
  pendingShare = null;
  if (!equalAccount(me.email, e.data.email)) {
    port.postMessage({ type: "mismatch" });
    port.close();
    modal(
      "Folio Desktop",
      `<p>${tr("Sign in with the same email in both Folio tabs.")}</p>${btn(
        "cloud",
        "Cloud library",
        "Cloud",
        "outline"
      )}`
    );
    return;
  }
  pendingShare = { port };
  modal(
    "Connect Folio Desktop",
    `<div class="desktopStart"><div class="desktopIcon">${ic("Cloud", 25)}</div>
 <strong dir="auto">${esc(me.email)}</strong><p>${tr(
      "Allow Folio Desktop on this computer to read and update this library through this tab? Only approve if you opened it from Folio Desktop."
    )}</p>
 <small dir="ltr">${desktopOrigin}</small><footer>${btn("close", "Cancel", "", "outline")}${btn(
      "allowDesktop",
      "Allow this session",
      "Check",
      "primary"
    )}</footer></div>`
  );
  cleanDialog = () => {
    port.postMessage({ type: "declined" });
    port.close();
    pendingShare = null;
  };
}
async function grantDesktop() {
  if (me.mode !== "hosted" || !pendingShare?.port || sessionEnded || pendingShare.approving) return;
  const attempt = pendingShare;
  attempt.approving = true;
  try {
    await saving;
    if (dirty || blocked || saveError || !prev) throw Error("Sync your library first.");
    await request("/api/changes");
  } catch (e) {
    attempt.approving = false;
    throw e;
  }
  if (pendingShare !== attempt || sessionEnded) return;
  const port = pendingShare.port;
  pendingShare = null;
  cleanDialog = null;
  sharePort = port;
  const owner = me.owner;
  port.onmessage = async ({ data: x }) => {
    if (sharePort !== port || owner !== me.owner || sessionEnded) return;
    if (x?.type === "end") {
      stopDesktop(false);
      return;
    }
    if (!x || typeof x.id !== "string" || !storageRoute(x.path, x.method)) return;
    try {
      const options = { method: x.method };
      if (x.method === "POST") {
        if (typeof x.body !== "string") throw Error("Invalid library data.");
        options.body = x.body;
        options.headers = { "Content-Type": "application/json" };
      } else if (x.method === "PUT") {
        if (!(x.body instanceof Blob)) throw Error("Invalid library data.");
        options.body = x.body;
      }
      const res = await request(x.path, options);
      const payload = await res.arrayBuffer();
      if (sharePort === port && !sessionEnded && owner === me.owner)
        port.postMessage(
          {
            id: x.id,
            type: "response",
            mime: res.headers.get("content-type") || "application/octet-stream",
            payload,
          },
          [payload]
        );
    } catch (err) {
      if (sharePort === port)
        port.postMessage({ id: x.id, type: "response", error: err.message, status: err.status });
    }
  };
  port.postMessage({ type: "approved", owner });
  modal(
    "Folio Desktop",
    `<div class="desktopStart"><div class="desktopIcon">${ic("CircleCheck", 24)}</div><h3>${tr(
      "Cloud library connected."
    )}</h3>
 <p>${tr(
   "Return to Folio Desktop to study. Keep this tab open for sync. Closing it disconnects Desktop."
 )}</p>
 <div class="toolbar">${btn("stopDesktop", "Disconnect", "LogOut", "outline")}${btn(
      "backToDesktop",
      "Return to Desktop",
      "BookOpen",
      "primary"
    )}</div></div>`
  );
  cleanDialog = () => stopDesktop(false);
  try {
    window.opener?.focus();
  } catch {}
}
function stopDesktop(dismiss = true, signedOut = false) {
  if (!sharePort) return;
  const port = sharePort;
  sharePort = null;
  port.postMessage({ type: "end", signedOut });
  port.close();
  if (dismiss) closeModal();
  if (!signedOut && !sessionEnded) syncCloud();
}
async function returnLocal() {
  await saving;
  if (dirty || saveError || blocked) throw Error("Sync your library first.");
  releaseStorage();
  location.replace("/");
}
if (typeof window !== "undefined") {
  window.addEventListener("message", desktopMessage);
  window.addEventListener("pagehide", () => {
    stopDesktop(false);
    releaseStorage();
  });
}
