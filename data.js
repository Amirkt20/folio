const $ = (q, root = document) => root.querySelector(q),
  $$ = (q, root = document) => [...root.querySelectorAll(q)];
const uid = () =>
  crypto.randomUUID?.() ||
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
const esc = (x = "") =>
  String(x ?? "").replace(
    /[<>"'&]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
  );
const now = () => Date.now(),
  day = 86400000;
function localDay(d = new Date()) {
  return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
function ago(t) {
  const m = Math.floor((now() - t) / 60000);
  return tr(
    m < 1
      ? "Just now"
      : m < 60
      ? m + "m ago"
      : m < 1440
      ? Math.floor(m / 60) + "h ago"
      : m < 2880
      ? "Yesterday"
      : Math.floor(m / 1440) + "d ago"
  );
}
function dated(d) {
  return new Date(d + "T12:00:00").toLocaleDateString(isFa() ? "fa-IR-u-ca-gregory" : "en-GB", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
const groups = ["courses", "lectures", "notes", "cards", "questions", "attempts", "tasks"];
function blank() {
  return {
    courses: [],
    lectures: [],
    notes: [],
    cards: [],
    questions: [],
    attempts: [],
    tasks: [],
    prefs: {
      by: "Guest",
      ui: "en",
      language: "English",
      writing: "English",
      layout: "grid",
      minutes: 25,
      instructions: "",
      model: "",
      focus: [],
      started: true,
    },
  };
}
let S = blank(),
  me = { name: "Guest", mode: "file", accounts: [] },
  rev = 0,
  localDB = null,
  volatile = false;
const course = (id) => S.courses.find((c) => c.id === id),
  lecture = (id) => S.lectures.find((x) => x.id === id),
  note = (id) => S.notes.find((x) => x.id === id);
const of = (group, cid, lid) => S[group].filter((x) => (!cid || x.cid === cid) && (!lid || x.lid === lid));
const count = (n, unit) => n + " " + unit + (n === 1 ? "" : "s");
function sample() {
  const s = blank();
  const add = (name, code, cover, pin, chapters) => {
    const cid = uid(),
      index = s.courses.length;
    s.courses.push({ name, code, cover, pin, id: cid, sample: true, created: now() - index * day });
    chapters.forEach(([title, content, front, back, others], i) => {
      const lid = uid(),
        pages = content.split("|"),
        t =
          now() -
          60000 *
            (index === 0 && i === 2
              ? 14
              : index === 1 && i === 0
              ? 78
              : index === 2 && i === 0
              ? 162
              : 1560 + index * 480 + i * 100);
      s.lectures.push({
        id: lid,
        cid,
        title,
        pages,
        page: index === 0 && i === 2 ? 2 : 0,
        kind: "Guide",
        marks: [],
        read: [],
        t,
        sample: true,
      });
      s.cards.push({ id: uid(), cid, lid, front, back, due: 0, interval: 0, t });
      if (others)
        s.questions.push({
          id: uid(),
          cid,
          lid,
          q: front,
          options: [back, ...others],
          correct: 0,
          why: pages.at(-1),
          t,
        });
      if (i === 0 || (index === 0 && i === 2))
        s.notes.push({
          id: uid(),
          cid,
          lid,
          title: title + " · Revision",
          body:
            "## Key idea\n" +
            pages[0] +
            "\n\n## Check your understanding\n**" +
            front +
            "**\n\n" +
            back +
            "\n\n## Remember\n" +
            pages.at(-1),
          tags: ["Revision"],
          t: t - 3500000,
        });
    });
  };
  add("Machine Learning", "CS 301", 0, true, [
    [
      "Supervised Learning",
      "Supervised learning uses labeled examples to learn a mapping from features to a target. A classifier predicts a category. A regressor predicts a continuous value.|Separate the training, validation and test sets. Use the validation set to tune hyperparameters. Reserve the test set for a final check on unseen data.",
      "Which split should guide hyperparameter tuning?",
      "Validation set",
      ["Training set", "Final test set", "All labeled examples"],
    ],
    [
      "Gradient Descent",
      "Gradient descent updates parameters in the direction of steepest local decrease of the loss.|Update each weight with w ← w − η ∇L(w). The learning rate η controls the size of each step. A large value can cause oscillation or divergence.",
      "Which parameter controls the step size?",
      "Learning rate",
      ["Batch label", "Loss value", "Class count"],
    ],
    [
      "Neural Networks",
      "A neuron transforms inputs into an output using weights, a bias and an activation function. A network combines many neurons to learn a mapping from inputs to predictions.|A dense layer computes z = Wx + b. Rows of W correspond to output units. If x has three features and there are two outputs, W has shape 2 × 3.|Activation functions introduce nonlinearity. ReLU returns max(0, z). It passes positive values through unchanged and maps negative values to zero.\n\nExample\nFor z = [−2, 0, 3], the output is [0, 0, 3]. Stacking only linear layers cannot create a nonlinear decision boundary.|The forward pass computes a prediction. A loss function measures how far that prediction is from the target. Cross-entropy is a common classification loss.|Backpropagation applies the chain rule from the output layer toward earlier layers. It computes a gradient for each trainable parameter.|An optimizer uses gradients to update parameters. Repeat forward pass, loss, backpropagation and update across training batches.|When training accuracy keeps rising while validation accuracy falls, overfitting is plausible. Try early stopping, regularization or more training data.|Work through a scalar neuron. Let x = 2, w = −1, b = 3. The preactivation equals 1, so ReLU returns 1.",
      "What does ReLU return for an input of −2?",
      "0",
      ["−2", "2", "−1"],
    ],
    [
      "Evaluation Metrics",
      "Precision measures the fraction of predicted positives that are correct. Recall measures the fraction of actual positives that are detected.|Recall = TP / (TP + FN). For 12 true positives and 3 false negatives, recall is 12 / 15 = 0.8.",
      "Which metric uses false negatives in its denominator?",
      "Recall",
      ["Precision", "Specificity", "False positive rate"],
    ],
  ]);
  add("Large Scale IT", "CS 320", 1, true, [
    [
      "Scalable Architecture",
      "Vertical scaling adds power to an existing machine. Horizontal scaling adds more machines to share a workload.|Horizontal scaling benefits from stateless application servers. A load balancer can then send a new request to any healthy instance.",
      "What is an example of horizontal scaling?",
      "Adding a second server",
      ["Adding more RAM", "Installing a faster CPU", "Using a larger disk"],
    ],
    [
      "Data Consistency",
      "An atomic transaction either commits all of its changes or leaves none of them visible.|Atomicity is essential for a transfer between two accounts. A failed credit must also undo the debit.",
      "Which property gives a transaction all-or-nothing behavior?",
      "Atomicity",
      ["Isolation", "Durability", "Availability"],
    ],
    [
      "Caching Strategies",
      "A cache stores a copy of data near the consumer. A hit can reduce latency and database traffic.|A time to live bounds how long an entry stays cached before expiring. Short lifetimes can increase the miss rate.",
      "What can set the maximum lifetime of a cache entry?",
      "Time to live",
      ["Row count", "Partition key", "Thread count"],
    ],
  ]);
  add("Computer Vision", "CS 315", 2, true, [
    [
      "Optical Flow",
      "Optical flow describes apparent image motion between frames. Brightness constancy assumes a moving point keeps its brightness over a short interval.|A single edge constrains motion perpendicular to the edge. Motion parallel to it is ambiguous. This is the aperture problem.",
      "What ambiguity arises when tracking only a straight edge?",
      "The aperture problem",
      ["Overexposure", "Chromatic aberration", "Quantization"],
    ],
    [
      "Feature Detection",
      "Corners show large intensity changes in two directions. An edge changes primarily in one direction.|The Harris detector uses local image gradients. Two large eigenvalues indicate a corner.",
      "What suggests a corner in the structure tensor?",
      "Two large eigenvalues",
      ["Two small eigenvalues", "One large eigenvalue", "A flat neighborhood"],
    ],
    [
      "Event Cameras",
      "An event camera reports local changes in log brightness asynchronously.|An ON event records a sufficient increase in log brightness. An OFF event records a sufficient decrease.",
      "What triggers an ON event?",
      "A positive threshold crossing",
      ["A negative threshold crossing", "A fixed frame time", "A constant brightness"],
    ],
  ]);
  add("Linear Algebra", "MA 204", 3, false, [
    [
      "Vectors & Projections",
      "The dot product combines corresponding vector components to give a scalar.|Two nonzero vectors are orthogonal when their dot product is zero.",
      "What is the dot product of orthogonal vectors?",
      "Zero",
      ["One", "Their combined length", "Negative one"],
    ],
    [
      "Eigenvalues",
      "An eigenvector is a nonzero vector whose direction lies on the same line after a linear transformation, unless it maps to zero.|The equation Av = λv describes the eigenpair. The scalar λ is the eigenvalue.",
      "What is λ in Av = λv for a nonzero eigenvector?",
      "An eigenvalue",
      ["A basis", "A row vector", "A pivot"],
    ],
  ]);
  add("Cloud Computing", "CS 340", 4, false, [
    [
      "Cloud Service Models",
      "Infrastructure as a service provides virtual compute, storage and networking. Customers typically manage the guest operating system.|Software as a service delivers an application that the provider runs and maintains.",
      "Which model provides a complete hosted application?",
      "SaaS",
      ["IaaS", "PaaS", "Bare metal"],
    ],
    [
      "Containers",
      "Containers package an application and its dependencies. They rely on isolation mechanisms in the host operating system.|Containers on a host usually share its kernel. A virtual machine runs its own guest kernel.",
      "What typically distinguishes containers from virtual machines?",
      "A shared host kernel",
      ["A separate guest kernel", "Dedicated physical hardware", "A hardware emulator"],
    ],
    [
      "Load Balancing",
      "A load balancer distributes incoming requests across healthy targets.|Round robin cycles through available targets. A least-connections strategy selects the target with the fewest active connections.",
      "Which strategy cycles through targets in order?",
      "Round robin",
      ["Least connections", "Random choice", "Sticky sessions"],
    ],
  ]);
  return s;
}
async function request(path, options = {}) {
  if (me.mode === "hosted" && sessionEnded) throw Error("Session ended");
  if (me.cloudOwner && storageRoute(path, options.method)) return fetchStorage(path, options);
  const r = await fetch(path, {
    cache: "no-store",
    ...options,
    headers: { "X-Folio": "1", "X-Owner": me.owner || "", ...options.headers },
  });
  if (!r.ok) {
    const msg = await r.json().catch(() => ({}));
    const err = Error(msg.error || "Request failed (" + r.status + ").");
    err.status = r.status;
    if (
      me.mode === "hosted" &&
      (r.status === 401 ||
        r.status === 403 ||
        (r.status === 409 && err.message.startsWith("Account changed.")))
    )
      expireCloudSession();
    throw err;
  }
  return r;
}
const post = async (path, data, signal) =>
  (
    await request(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
      signal,
    })
  ).json();
const memFiles = new Map();
async function openDB() {
  return new Promise((ok, fail) => {
    const a = indexedDB.open(publicDemo() ? "folio-study-demo-v1" : "folio-personal-v1", 1);
    a.onupgradeneeded = () => a.result.createObjectStore("library");
    a.onsuccess = () => ok(a.result);
    a.onerror = () => fail(a.error);
  });
}
function transaction(key, val, write = false) {
  if (!localDB) {
    if (!write) return memFiles.get(key);
    if (val === undefined) memFiles.delete(key);
    else memFiles.set(key, val);
    return;
  }
  return new Promise((ok, fail) => {
    const tx = localDB.transaction("library", write ? "readwrite" : "readonly"),
      store = tx.objectStore("library"),
      q = !write ? store.get(key) : val === undefined ? store.delete(key) : store.put(val, key);
    tx.oncomplete = () => ok(q.result);
    tx.onabort = () => fail(tx.error);
    tx.onerror = () => fail(tx.error);
  });
}
async function fileStore(id, blob) {
  if (me.mode === "file") return transaction("file-" + id, blob, arguments.length > 1);
  const r = await request(
    "/api/file/" + id,
    arguments.length < 2 ? {} : blob ? { method: "PUT", body: blob } : { method: "DELETE" }
  );
  if (arguments.length < 2) return r.blob();
}
let saving = Promise.resolve(),
  saveError = false,
  dirty = false,
  prev = "",
  blocked = false;
function save() {
  if (inCloud()) return saveCloud();
  dirty = true;
  const data = JSON.stringify(S);
  saving = saving
    .then(async () => {
      if (prev === data && !saveError) {
        dirty = false;
        return;
      }
      if (blocked) return;
      if (me.mode === "file") {
        if (localDB) {
          await new Promise((ok, fail) => {
            const tx = localDB.transaction("library", "readwrite"),
              st = tx.objectStore("library"),
              q = st.get("state");
            q.onsuccess = () => {
              if ((q.result?.rev || 0) !== rev) {
                blocked = true;
                tx.abort();
                return;
              }
              st.put({ data, rev: rev + 1 }, "state");
            };
            tx.oncomplete = ok;
            tx.onabort = () =>
              fail(
                Error(
                  blocked
                    ? "This library changed in another tab. Export a backup and reload."
                    : "Storage full. Please export a backup."
                )
              );
          });
          rev++;
        }
      } else {
        const r = await post("/api/state", { rev, data, owner: me.owner });
        rev = r.rev;
      }
      prev = data;
      saveError = false;
      dirty = JSON.stringify(S) !== data;
      $("#savewarning")?.remove();
    })
    .catch((e) => {
      saveError = true;
      if (e.message.includes("changed")) blocked = true;
      warn(e.message);
    });
  return saving;
}
function warn(msg) {
  if (sessionEnded) return;
  $("#savewarning")?.remove();
  const el = document.createElement("div");
  el.id = "savewarning";
  el.textContent = tr(msg);
  document.body.appendChild(el);
}
window.addEventListener("beforeunload", (event) => {
  if (!sessionEnded && (saveError || dirty)) {
    event.preventDefault();
    event.returnValue = true;
  }
});
const publicDemo = () => location.hostname?.endsWith(".github.io") === true;
async function init() {
  try {
    let d;
    if (
      publicDemo() ||
      location.protocol === "file:" ||
      location.protocol === "blob:" ||
      location.protocol === "data:"
    ) {
      try {
        localDB = await openDB();
        d = await transaction("state");
      } catch {
        volatile = true;
      }
    } else {
      me = await (await request("/api/me")).json();
      d = await (await request("/api/state")).json();
    }
    rev = d?.rev || 0;
    prev = d?.data || "";
    S = prev ? JSON.parse(prev) : sample();
    S.prefs.ui = S.prefs.ui === "fa" ? "fa" : "en";
    if (me.mode === "hosted") {
      if (!prev) S.prefs.by = me.name;
      if (location.search.includes("lang=fa")) {
        S.prefs.ui = "fa";
        if (!location.search.includes("desktopLink=")) history.replaceState(null, "", "/");
      }
    }
    if (!prev || (me.mode === "hosted" && JSON.stringify(S) !== prev)) await save();
    if (me.mode === "hosted") {
      if (blocked && !prev) {
        const first = await (await request("/api/state")).json();
        if (first.data) setSnapshot(first);
      }
      startCloud();
    }
    draw();
    if (volatile) warn("Temporary session. Export a backup before closing this window.");
    if (location.search.includes("connected=1")) {
      history.replaceState(null, "", "/");
      if (me.mode === "local") {
        const first = me.plan && me.welcome;
        desktopWelcome(first);
        if (first) post("/api/acknowledge", { owner: me.owner }).catch(() => {});
      }
    }
    if (me.mode === "hosted") awaitDesktop();
    if (me.mode === "local" && location.search.includes("desktop=1")) {
      rememberSelection();
      history.replaceState(null, "", "/");
      desktopWelcome();
    }
    if (location.search.includes("login=failed")) {
      history.replaceState(null, "", "/");
      if (me.mode === "local") desktopWelcome();
      else settings("account");
      toast("Sign-in did not finish. Check your account and try again.");
    }
  } catch (e) {
    if (sessionEnded) return;
    if (e.status === 401) {
      location.replace("/");
      return;
    }
    $("#app").innerHTML = `<section class="empty"><h2>${tr("Folio couldn’t open your library")}</h2><p>${esc(
      e.message
    )}</p><button class="primary" data-act="retry">${tr("Try again")}</button></section>`;
  }
}
