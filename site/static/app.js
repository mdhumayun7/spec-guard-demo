// Spec-Guard demo interface. Plain ES module, no external code. Every number shown comes from the
// service's JSON API, which reads archived result files (deploy/results.py, deploy/replay.py) or the
// record of a live run (deploy/pipeline.py).

import { $, $$, NS, reduced, h, esc, f2, sg, pct, STATIC, sget, normq, selKey, api, rcImg, orImg, pyHtml } from "./ui.js";
import { strip } from "./arch.js";
import { mountChallenge, mountFails, mountRelated, startTour } from "./extras.js";
import { mountPhoto } from "./photo.js";
import { mountPlay } from "./play.js";
import { mountGuide } from "./guide.js";
import { mountOffline } from "./offline.js";
import { data as simData } from "./sim.js";

const S = { health: null, version: null, summary: null, examples: [], inited: {} };

/* ------------------------------------------------------------------ theme, tooltip */
function initPresent() {
  let on = false;
  try { on = localStorage.getItem("sg-present") === "1"; } catch { /* storage blocked */ }
  const b = $("#present");
  const set = v => { document.documentElement.classList.toggle("present", v); b.setAttribute("aria-pressed", String(v)); try { localStorage.setItem("sg-present", v ? "1" : "0"); } catch { /* blocked */ } };
  set(on);
  b.addEventListener("click", () => set(!document.documentElement.classList.contains("present")));
}
function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem("sg-theme"); } catch { /* storage blocked */ }
  if (saved) document.documentElement.dataset.theme = saved;
  $("#theme").addEventListener("click", () => {
    const dark = document.documentElement.dataset.theme
      ? document.documentElement.dataset.theme === "dark"
      : matchMedia("(prefers-color-scheme: dark)").matches;
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("sg-theme", next); } catch { /* storage blocked */ }
  });
}
const tip = {
  el: null,
  show(html, ev) { this.el ||= $("#tip"); this.el.innerHTML = html; this.el.classList.add("on"); this.move(ev); },
  move(ev) {
    if (!this.el) return;
    const w = this.el.offsetWidth, x = Math.min(ev.clientX + 14, innerWidth - w - 8);
    this.el.style.left = x + "px"; this.el.style.top = (ev.clientY + 16) + "px";
  },
  hide() { this.el && this.el.classList.remove("on"); }
};
function hover(node, html) {
  node.addEventListener("pointerenter", e => tip.show(html, e));
  node.addEventListener("pointermove", e => tip.move(e));
  node.addEventListener("pointerleave", () => tip.hide());
}

/* ------------------------------------------------------------------ code highlighting */
function codeBlock(title, src, note) {
  const pre = h("pre", { class: "code", html: pyHtml(src || "(no program)") });
  const btn = h("button", { class: "linkbtn", type: "button" }, "Copy");
  btn.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(src || ""); btn.textContent = "Copied"; } catch { btn.textContent = "Copy not allowed"; }
    setTimeout(() => (btn.textContent = "Copy"), 1500);
  });
  return h("div", {}, h("div", { class: "code-head" }, h("div", {}, h("h3", {}, title), note ? h("div", { class: "small muted" }, note) : null), btn), pre);
}

/* ------------------------------------------------------------------ the numbered blocks of the two figures, for one run */
// r: a live or recorded run, an archived row with the same fields, or nothing (idle or running)
function railRouter(r, busy) {
  if (!r) return strip(h, "router", busy ? Object.fromEntries(["in", "norm", "parse", "check"].map(k => [k, "busy"])) : {});
  const T = r.route === "T", n = (r.program || "").trim().split("\n").length, k = (r.answer_boxes || r.router_boxes || []).length;
  return strip(h, "router", { in: "on", norm: "on", parse: r.template === null ? "bad" : "on", check: T ? "on" : "bad", T: T ? "on" : "off", P: T ? "off" : "on", api: "on", out: "on" },
    { check: T ? "yes" : "no", [r.route]: `${n} lines`, api: r.trace ? `${r.trace.length} call${r.trace.length === 1 ? "" : "s"}` : "", out: k ? `${k} box${k === 1 ? "" : "es"}` : "empty" });
}
function railGuard(r, busy) {
  if (!r) return strip(h, "guard", busy ? Object.fromEntries(["in", "spec", "llm"].map(k => [k, "busy"])) : {});
  const g1 = r.spec_guard["G1 output contract"], f1 = g1 && g1.fires, bad = r.routed ? "bad" : "on";
  return strip(h, "guard", { in: "on", spec: "on", llm: "on", prog: "on", g1: f1 ? "bad" : "on", run: f1 ? "off" : "on", chk: f1 ? "off" : bad, b0: r.routed ? "on" : "off", out: "on" },
    { spec: r.condition.toUpperCase(), llm: S.version.coders[r.writer], g1: g1 ? (f1 ? "fails" : "passes") : "", chk: f1 ? "" : r.routed ? "a check fails" : "both pass", out: r.routed ? "from the detector" : "from the program" });
}

/* ------------------------------------------------------------------ image stage with box layers */
function stage({ W, H, src, gt = [], sgBoxes = [], vl = [], vlOn = true, labels = {}, extra = [] }) {
  const wrap = h("div", { class: "stage", style: `aspect-ratio:${W}/${H};max-width:min(100%, calc(64vh * ${W} / ${H}))` });
  const inner = h("div", { class: "zoom" });
  if (src) {
    const img = h("img", { src, alt: "", draggable: "false" });
    img.addEventListener("error", () => { img.remove(); inner.prepend(h("div", { class: "empty" }, "This picture is not stored here. The boxes are drawn at their true positions.")); });
    inner.append(img);
  } else inner.append(h("div", { class: "empty" }, "This picture is not stored here. The boxes are drawn at their true positions."));
  const fs = Math.max(W, H) / 40;
  const ov = h("svg", { class: "ov", viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "none", "aria-hidden": "true" });
  const layer = (cls, boxes, name, perBox) => {
    const g = h("g", { class: cls });
    boxes.forEach((b, i) => {
      const [x0, y0, x1, y1] = b;
      if (cls === "gt") g.append(h("rect", { class: "halo", x: x0, y: y0, width: x1 - x0, height: y1 - y0 }));
      g.append(h("rect", { class: "box", x: x0, y: y0, width: Math.max(1, x1 - x0), height: Math.max(1, y1 - y0) }));
      const label = perBox ? perBox[i] : boxes.length > 1 ? `${name} ${i + 1}` : name;
      const t = h("text", { x: x0 + 2 }, label); t._x = x0 + 2;
      t._place = f => { t.setAttribute("y", cls === "gt" ? Math.min(H - 4, y1 + f * 1.05) : (cls === "vl" || cls === "b0") ? Math.min(H - 4, y1 - f * .35) : Math.max(f, y0 - f * .35));
        t.style.fontSize = `${f}px`; t.style.strokeWidth = `${f / 5}px`; };
      t._place(fs);
      g.append(t);
    });
    return g;
  };
  // labels: a label that would cover another one moves to the next free line above or below its box
  const spread = f => {
    const used = [];
    $$("text", ov).forEach(t => {
      if (t.closest(".hide")) return;
      const w = t.textContent.length * f * .56, x = +t.getAttribute("x"); let y = +t.getAttribute("y"), k = 0;
      const hits = v => used.some(u => x < u[0] + u[2] && x + w > u[0] && Math.abs(v - u[1]) < f * 1.05), base = y;
      while (hits(y) && k < 12) { k++; y = base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * f * 1.12; if (y < f || y > H - 2) continue; }
      y = Math.min(H - f * .3, Math.max(f, y)); t.setAttribute("y", y); if (x + w > W) { t.setAttribute("x", Math.max(2, W - w - 2)); }
      used.push([+t.getAttribute("x"), y, w]);
    });
  };
  const layers = [];
  if (gt.length) layers.push(["gt", gt, labels.gt || "Benchmark’s box"]);
  if (vl.length || labels.forceVl) layers.push(["vl", vl, labels.vl || "Qwen3-VL-8B"]);
  for (const x of extra) layers.push([x.cls, (x.boxes || []).filter(Boolean), x.name, x.off, x.labels]);
  if (!labels.noSg) layers.push(["sg", sgBoxes, labels.sg || "Spec-Guard"]);
  const groups = {};
  for (const [cls, boxes, name, , perBox] of layers) { groups[cls] = layer(cls, boxes, name, perBox); ov.append(groups[cls]); }
  inner.append(ov); spread(fs);
  wrap.append(inner);
  // on a narrow screen the labels would shrink with the picture; keep them readable
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => {
    const w = wrap.clientWidth, f = w ? Math.max(fs, 11.5 * W / w) : fs; if (!w || ov._f && ov.style.getPropertyValue("--z") > 1 || Math.abs(f - (ov._f || fs)) < .5) return;
    ov._f = f; $$("text", ov).forEach(t => { t._f = f; t.setAttribute("x", t._x); t._place(f); }); spread(f);
  }).observe(wrap);
  const toggles = h("div", { class: "layers", role: "group", "aria-label": "Show or hide boxes" });
  for (const [cls, boxes, name, off] of [...layers].reverse()) {
    const b = h("button", { type: "button", class: `layer ${cls}`, "aria-pressed": "true" }, h("i"), `${name} (${boxes.length})`);
    if ((cls === "vl" && !vlOn) || off) { b.setAttribute("aria-pressed", "false"); groups[cls].classList.add("hide"); }
    b.addEventListener("click", () => {
      const onNow = b.getAttribute("aria-pressed") === "true";
      b.setAttribute("aria-pressed", String(!onNow)); groups[cls].classList.toggle("hide", onNow); $$("text", ov).forEach(t => t._place(t._f || fs)); spread(ov._f || fs);
    });
    toggles.append(b);
  }
  const dl = h("button", { type: "button", class: "layer act", "aria-pressed": "false", title: "Save the image with the boxes that are switched on" }, "Save the picture");
  dl.addEventListener("click", () => {
    const img = $("img", wrap);
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d");
    if (img && img.complete && img.naturalWidth) g.drawImage(img, 0, 0, W, H); else { g.fillStyle = "#eaeff2"; g.fillRect(0, 0, W, H); }
    const cs = getComputedStyle(document.documentElement);
    const col = { gt: cs.getPropertyValue("--gt"), sg: cs.getPropertyValue("--t"), vl: cs.getPropertyValue("--vlm"), pg: cs.getPropertyValue("--p"), b0: cs.getPropertyValue("--ink-2"), cand: cs.getPropertyValue("--warn") };
    const lw = Math.max(2, Math.round(Math.max(W, H) / 300));
    g.font = `600 ${Math.round(fs)}px sans-serif`;
    for (const [cls, boxes, name, , perBox] of layers) {
      if (groups[cls].classList.contains("hide")) continue;
      g.strokeStyle = g.fillStyle = (col[cls] || "#000").trim(); g.lineWidth = lw;
      g.setLineDash(cls === "gt" ? [lw * 3, lw * 2] : cls === "b0" || cls === "cand" ? [lw, lw * 2] : []);
      boxes.forEach((b, i) => { g.strokeRect(b[0], b[1], b[2] - b[0], b[3] - b[1]); g.fillText(perBox ? perBox[i] : name, b[0] + 2, Math.max(fs, b[1] - fs * .3)); });
    }
    try { const a = document.createElement("a"); a.download = "specguard_answer.png"; a.href = c.toDataURL("image/png"); a.click(); }
    catch { liveError("The browser blocked saving this picture."); }
  });
  toggles.append(dl);
  const all = layers.flatMap(l => l[1]);
  if (!all.length) toggles.append(h("span", { class: "small muted" }, "No boxes in this answer."));
  else {
    const x0 = Math.min(...all.map(b => b[0])), y0 = Math.min(...all.map(b => b[1])), x1 = Math.max(...all.map(b => b[2])), y1 = Math.max(...all.map(b => b[3]));
    const k = Math.min(4, 0.6 * Math.min(W / Math.max(8, x1 - x0), H / Math.max(8, y1 - y0)));
    if (k > 1.4) {
      const z = h("button", { type: "button", class: "layer act", "aria-pressed": "false" }, "Zoom to the boxes");
      z.addEventListener("click", () => {
        const onNow = z.getAttribute("aria-pressed") === "true";
        z.setAttribute("aria-pressed", String(!onNow));
        const scaleText = q => { ov._f = fs / q; $$("text", ov).forEach(t => { t._f = fs / q; t.setAttribute("x", t._x); t._place(fs / q); }); spread(fs / q); ov.style.setProperty("--z", q); };
        if (onNow) { inner.style.transform = ""; scaleText(1); return; }
        scaleText(k);
        const cx = (x0 + x1) / 2 / W, cy = (y0 + y1) / 2 / H;
        const tx = Math.min(0, Math.max(1 - k, 0.5 - cx * k)), ty = Math.min(0, Math.max(1 - k, 0.5 - cy * k));
        inner.style.transform = `translate(${(100 * tx).toFixed(2)}%, ${(100 * ty).toFixed(2)}%) scale(${k.toFixed(3)})`;
      });
      toggles.append(z);
    }
  }
  return h("div", {}, wrap, toggles);
}

/* ------------------------------------------------------------------ section links under the page heading, the tour */
function subnav(id, view, items) {
  const box = $(id); if (!box || box.firstChild) return;
  const links = items.map(([k, t]) => h("a", { href: `#${view}?at=${k}`, onclick: e => { if (location.hash === `#${view}?at=${k}`) { e.preventDefault(); goTo(k); } } }, t));
  box.append(h("nav", { class: "subnav", "aria-label": "On this page" }, ...links));
  const els = items.map(([k]) => document.getElementById(k)), mark = () => {
    if (!$(`#v-${view}`).classList.contains("on")) return;
    const y = 150, last = scrollY + innerHeight >= document.documentElement.scrollHeight - 4; let on = -1;
    els.forEach((e, i) => { if (e && e.getBoundingClientRect().top <= y) on = i; }); if (last) on = els.length - 1; if (on < 0) on = 0;
    links.forEach((a, i) => a.setAttribute("aria-current", i === on ? "true" : "false"));
  };
  addEventListener("scroll", mark, { passive: true }); mark();
}
/* tables and figures that scroll sideways can be reached and scrolled with the keyboard */
const reach = () => $$(".view.on .scroll, .view.on .sch-wrap, .view.on pre.code").forEach(e => { if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1) { e.tabIndex = 0; if (!e.hasAttribute("role") && e.tagName !== "PRE") { e.setAttribute("role", "region"); e.setAttribute("aria-label", "Scrolls sideways"); } } });
const goTo = id => {
  const el = document.getElementById(id), go = () => el.scrollIntoView({ block: "start" }); if (!el) return;
  requestAnimationFrame(go);
  // What stands above may still grow while fonts and data arrive; go there once more unless the visitor has moved on.
  const ev = ["wheel", "touchstart", "pointerdown", "keydown"], off = () => { clearTimeout(t); ev.forEach(e => removeEventListener(e, off)); }, t = setTimeout(() => { off(); if (el.offsetParent) go(); }, 700);
  ev.forEach(e => addEventListener(e, off, { passive: true }));
};
function initShell() {
  const bar = $("header.bar"), set = () => document.documentElement.style.setProperty("--bar", `${bar.offsetHeight}px`);
  set(); new ResizeObserver(set).observe(bar);
  document.addEventListener("click", e => { if (e.target.closest("[data-tour]")) startTour(simEnv(), () => HOW); });
}

/* ------------------------------------------------------------------ status, routing */
async function loadHealth() {
  try {
    S.health = await api("/health");
    const st = $("#status"), m = S.health.mode;
    const txt = m === "live" ? `Live on ${S.health.gpu ? S.health.gpu.name : "GPU"}` : S.health.static || m === "offline" ? "Archived runs" : "Interface test: models mocked";
    st.innerHTML = `<span class="dot ${m === "live" ? "live" : "off"}"></span><span class="txt">${esc(txt)}${S.health.busy ? ", running a query" : ""}</span>`;
    st.title = S.health.static ? "This public page has no GPU. It shows archived test runs and recorded live runs." : `Code ${S.health.commit}, started ${S.health.started}`;
    $("#foot-ver").textContent = S.health.static ? `Version ${S.health.commit}` : `Version ${S.health.commit}, started ${S.health.started}`;
  } catch {
    $("#status").innerHTML = `<span class="dot"></span><span class="txt">Service not reachable</span>`;
  }
}

const VIEWS = ["overview", "guide", "how", "live", "explorer", "findings", "results", "models", "about"];
const TITLES = { overview: "Spec-Guard: visual programs you can check", guide: "Site guide", how: "How it works", live: "Live demo", explorer: "Test set explorer", findings: "Findings", results: "Results", models: "Models", about: "About" };
let HOW = null, PHOTO = null, PLAY = null;
async function route() {
  let raw = location.hash.slice(1) || "overview";
  if (raw === "main") { $("#main").focus(); return; }
  if (raw.startsWith("architecture")) raw = "how?at=parts";     // links made before December 2026
  const [view, qs] = raw.split("?");
  const v = VIEWS.includes(view) ? view : "overview";
  for (const x of VIEWS) $(`#v-${x}`).classList.toggle("on", x === v);
  $$("nav.tabs a").forEach(a => { const on = a.getAttribute("href") === `#${v}`; a.setAttribute("aria-current", on ? "page" : "false"); if (on && a.parentNode.scrollWidth > a.parentNode.clientWidth) a.parentNode.scrollLeft = a.offsetLeft - 40; });
  document.title = v === "overview" ? TITLES.overview : `${TITLES[v]} | Spec-Guard`;
  const params = new URLSearchParams(qs || "");
  if (v !== "how") { if (HOW) HOW.stop(); $$("#how-films video").forEach(x => x.pause()); }
  if (v !== "live" && PHOTO) { PHOTO.stop(); PLAY.stop(); }
  const done = ({ overview: initOverview, guide: initGuide, how: () => initHow(params), findings: initFindings, live: () => initLive(params), explorer: () => initExplorer(params), results: initResults, models: initModels, about: initAbout })[v]();
  const at = params.get("at");
  Promise.resolve(done).then(() => setTimeout(reach, 900)).catch(() => {});
  if (at) { await done; if (location.hash.slice(1) === raw || raw.startsWith("how?at=parts")) goTo(at); }
  else if (!(v === "explorer" && (params.get("row") || params.get("i")))) scrollTo({ top: 0 });
}

/* ------------------------------------------------------------------ overview */
async function initOverview() {
  if (S.inited.overview) return;
  S.inited.overview = true;
  overviewRun().catch(() => { $("#ov-run").hidden = true; });
  const card = $("#ov-demo");
  card.append(h("p", { class: "muted small" }, "Loading an example from the test set"));
  try {
    const [sum, list] = await Promise.all([S.summary || api("/api/summary"), api("/api/rows?category=ordinal&variant=P4&outcome=router_right_vlm_wrong&limit=200")]);
    S.summary = sum;
    renderEvidence(sum);
    if (sum.by_model && !$("#ov-models")) {
      $("#ov-lead").parentNode.append(h("div", { id: "ov-models", class: "ovm" },
        h("h2", { class: "sec-h" }, "Every model in the work"), h("p", { class: "sec-p" }, "Ten released models, all used as they are. Three write programs, one is the comparison, and the others see the picture for the programs."),
        h("div", { class: "chips" }, ...sum.by_model.models.map(m => h("a", { class: "chip", href: "#models" }, h("b", {}, m.name), h("span", {}, m.family)))),
        h("a", { class: "linkbtn", href: "#results" }, "See the best result of every model")));
    }
    const pick = list.rows.find(r => r.f1_c5g < 1) || list.rows[0];
    if (!pick) { card.textContent = ""; return; }
    const r = await api(`/api/rows/${encodeURIComponent(pick.id)}`);
    card.textContent = "";
    card.append(
      h("p", { class: "small muted" }, "A reworded counting question from the OpenRef test set"),
      h("p", { class: "q" }, `“${r.expression}”`),
      h("code", { class: "line" }, r.normalised || ""),
      railRouter(r),
      stage({ W: r.width, H: r.height, src: r.has_image ? orImg(r) : null, gt: r.gt, sgBoxes: r.router_boxes, vl: r.s1_boxes, labels: { sg: "Router" } }),
      h("div", { class: "scores" },
        h("div", { class: "t" }, h("b", { class: "num" }, f2(r.f1_router)), h("span", {}, `Decidable router, route ${r.route}`)),
        h("div", { class: "p" }, h("b", { class: "num" }, f2(r.f1_c5g)), h("span", {}, "Generated program alone")),
        h("div", { class: "v" }, h("b", { class: "num" }, f2(r.f1_s1)), h("span", {}, "Qwen3-VL-8B"))),
      h("p", { class: "small muted" }, "F1 at IoU 0.5 for this question. It was chosen by a fixed rule: the first one that the router gets right and both others get wrong. ",
        h("a", { href: `#explorer?row=${encodeURIComponent(r.id)}` }, "Open it in the explorer"), ", or see ", h("a", { href: "#findings?at=fx-fail" }, "where the router goes wrong"), ".")
    );
  } catch (e) { card.textContent = e.message; }
}
/* The two figures with one archived question each, running in a loop while they are on screen. */
const simEnv = () => ({ h, $, $$, f2, pyHtml, api, orImg, rcImg, reduced, summary: async () => S.summary || (S.summary = await api("/api/summary")) });
async function overviewRun() {
  const box = $("#ov-run"), { createPlayer } = await import(new URL("sim.js", import.meta.url));
  const Q = { router: { sys: "router", id: "test:ordinal:00026#P4" }, guard: { sys: "guard", split: "refcoco_testB", index: 2 } }, hidden = h("div"), cap = h("div", { class: "runs-c" }), q = h("p", { class: "runs-q" }), stop = h("button", { type: "button", class: "btn sm" }, "Pause");
  const pl = createPlayer(hidden, simEnv(), { film: true, follow: true, arrive: .42 }), seg = segCtl("System", [["router", "A. Decidable router"], ["guard", "B. Spec-Guard"]], "guard", v => pick(v));
  box.replaceChildren(h("div", { class: "runs-h" }, q, h("div", { style: "display:flex;gap:8px" }, seg, stop)), pl.board, cap);
  pl.board.addEventListener("click", () => { location.hash = `#how?sys=${sys}`; }); pl.board.title = "Open this run in the simulator";
  let sys = "guard", on = false, paused = reduced, t = 0, last = 0;
  pl.P.onstep = (i, s) => cap.replaceChildren(h("span", { class: `bdg ${s.node === "api" ? "api" : `c${s.n}`}` }, s.node === "api" ? "API" : s.n), h("p", {}, h("b", {}, s.title, ". "), s.plain), h("a", { class: "btn sm", href: `#how?sys=${sys}` }, "Open the simulator"));
  const label = () => (stop.textContent = paused ? "Play" : "Pause");
  async function pick(v) { sys = v; cap.className = `runs-c ${v}`; await pl.load(Q[v]); pl.P.steps.forEach(s => (s.dur = s.node === "api" || s.id === "in" ? 3 : 3.6)); pl.P.total = pl.P.steps.reduce((a, s) => a + s.dur, 0); q.textContent = `“${pl.P.cs.expression}”`; t = reduced ? pl.P.total - .01 : 0; pl.render(t); }
  const tick = now => { if (!on || paused) return; t += Math.min(.1, (now - last) / 1000); last = now; if (t > pl.P.total + 3) t = 0; pl.render(Math.min(t, pl.P.total - .005)); requestAnimationFrame(tick); };
  const start = () => { if (on && !paused) { last = performance.now(); requestAnimationFrame(tick); } };
  stop.addEventListener("click", () => { paused = !paused; label(); start(); }); label();
  await pick("guard");
  new IntersectionObserver(es => { const was = on; on = es.at(-1).isIntersecting; if (on && !was) start(); }, { threshold: .15 }).observe(pl.board);
}
function renderEvidence(sum) {
  const hd = sum.headline; if (!hd) return;
  if (!$("#ov-lead").firstChild) $("#ov-lead").append(leadChart(sum));
  const rcs = (sum.refcoco && sum.refcoco.specguard || []).filter(x => x.exp === "E24" && x.generator.endsWith("Lite, C5"));
  if (rcs.length && !$("#ov-rc")) {
    $("#ov-lead").after(h("div", { class: "panel pad", id: "ov-rc" },
      h("div", {}, h("h3", { class: "big-h" }, "On RefCOCO, Spec-Guard decides when to trust the program"),
        h("p", { class: "muted", style: "margin-top:8px" }, "For sentences that name one object, the static check, the whole-picture check (G4) and a property test look at every program and its answer. A rejected answer is replaced by the detector’s box. ",
          "On RefCOCO testB the detector alone is still ahead; on RefCOCO+ testB the two are level. ",
          h("a", { href: "#explorer?ds=refcoco" }, "Browse every RefCOCO question"), ".")),
      h("table", { class: "tbl" }, h("thead", {}, h("tr", {}, ...["Accuracy, confirmation split (E24)", "Program alone", "Spec-Guard", "Detector only"].map((x, i) => h("th", { class: i ? "n" : "" }, x)))),
        h("tbody", {}, ...rcs.map(r => h("tr", {}, h("td", {}, r.split), h("td", { class: "n" }, f2(r.program)), h("td", { class: "n" }, f2(r.both)), h("td", { class: "n" }, f2(r.b0))))))));
  }
}

/* One line per kind of question: this work against Qwen3-VL-8B, same rows, every value from the archived JSON. */
function leadChart(sum) {
  const bt = sum.by_type, val = (n, g) => bt.series.find(s => s.name.startsWith(n)).values[g], P = sum.phase2b || {}, g = P.grefcoco && P.grefcoco.testA.scores, adv = P.refadv && P.refadv.scores;
  const e23 = (sum.refcoco.specguard || []).find(x => x.exp === "E23" && /RefCOCO testA/.test(x.split)), main = sum.refcoco.main.find(x => x.split === "RefCOCO testA");
  const rows = [
    ["Counting, reworded", "the fifth peach from the top of the sixth column", val("Router", "para"), val("Qwen3", "para"), "F1, OpenRef paraphrases (E28)"],
    ["Counting, fixed wording", "from left {sixth} column from top {fifth} peach", val("Router", "ordinal"), val("Qwen3", "ordinal"), "F1, OpenRef ordinal (E28)"],
    ["Every match", "bus", val("Router", "multi"), val("Qwen3", "multi"), "F1, OpenRef multi-target (E28)"],
    g && ["Nothing there", "an object that is not in the picture", g.router.none.exact_set, g.vlm_e.none.exact_set, "no-target accuracy, gRefCOCO testA (E30, E33); Qwen3-VL-8B was told it may answer “nothing”"],
    P.natural && ["Counting, written by people", "lady in black fourth from left", P.natural.vlm.refcoco_testA.router, P.natural.vlm.refcoco_testA.qwen3vl, `accuracy, the ${P.natural.vlm.refcoco_testA.n} counting sentences of RefCOCO testA (E38)`],
    ["One object, OpenRef", "brown car", val("Router", "single"), val("Qwen3", "single"), "F1, OpenRef single-target (E28)"],
    adv && ["One object among look-alikes", "adversarial sentences", adv.specguard.all["acc@0.5"], adv.qwen3vl.all["acc@0.5"], "accuracy, Ref-Adv-s (E31)"],
    e23 && main && ["One object, RefCOCO", "man on right", e23.both, main.qwen3vl, "accuracy, RefCOCO testA (E23, E9)"]].filter(Boolean);
  const W = 1180, L = 330, R = 60, rh = 52, X = v => L + (W - L - R) * v / 100, H = rows.length * rh + 40, wins = rows.filter(r => r[2] > r[3]).length;
  const svg = h("svg", { class: "ch lead-chart", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": rows.map(r => `${r[0]}: this work ${f2(r[2], 1)}, Qwen3-VL-8B ${f2(r[3], 1)}`).join("; ") });
  for (const t of [0, 25, 50, 75, 100]) svg.append(h("line", { class: "gl", x1: X(t), x2: X(t), y1: 0, y2: rows.length * rh + 6 }), h("text", { x: X(t), y: rows.length * rh + 26, "text-anchor": "middle" }, t));
  svg.append(h("line", { x1: 0, x2: W, y1: wins * rh, y2: wins * rh, style: "stroke:var(--ink-3);stroke-dasharray:4 5" }));
  rows.forEach(([n, ex, a, b, m], i) => {
    const y = i * rh + rh / 2, lo = Math.min(a, b), hi = Math.max(a, b), aL = a < b;
    const row = h("g", { class: "m" }, h("text", { class: "lab", x: 0, y: y - 3, style: "font-weight:600" }, n), h("text", { x: 0, y: y + 15 }, ex),
      h("line", { x1: X(lo), x2: X(hi), y1: y, y2: y, style: `stroke:${a > b ? "var(--t)" : "var(--vlm)"};stroke-width:4;opacity:.35` }),
      h("circle", { class: "mark", cx: X(b), cy: y, r: 8, style: "fill:var(--vlm);stroke:var(--surface);stroke-width:2" }), h("circle", { class: "mark", cx: X(a), cy: y, r: 8, style: "fill:var(--t);stroke:var(--surface);stroke-width:2" }),
      h("text", { class: "val", x: X(a) + (aL ? -14 : 14), y: y + 5, "text-anchor": aL ? "end" : "start", style: "font-weight:600;font-size:14px" }, f2(a, 1)), h("text", { class: "val", x: X(b) + (aL ? 14 : -14), y: y + 5, "text-anchor": aL ? "start" : "end", style: "font-size:14px" }, f2(b, 1)),
      h("rect", { class: "hit", x: 0, y: y - rh / 2, width: W, height: rh }));
    hover(row, `<b>${esc(n)}</b><br>This work ${f2(a)}<br>Qwen3-VL-8B ${f2(b)}<br>${esc(m)}`);
    svg.append(row);
  });
  // the same rows for a narrow screen: the label sits above its line
  const nW = 340, nh = 66, nX = v => 4 + (nW - 8) * v / 100, small = h("svg", { class: "ch lead-chart", viewBox: `0 0 ${nW} ${rows.length * nh + 24}`, "aria-hidden": "true" });
  for (const t of [0, 25, 50, 75, 100]) small.append(h("line", { class: "gl", x1: nX(t), x2: nX(t), y1: 0, y2: rows.length * nh }), h("text", { x: nX(t), y: rows.length * nh + 18, "text-anchor": t === 0 ? "start" : t === 100 ? "end" : "middle" }, t));
  small.append(h("line", { x1: 0, x2: nW, y1: wins * nh, y2: wins * nh, style: "stroke:var(--ink-3);stroke-dasharray:4 5" }));
  rows.forEach(([n, , a, b], i) => { const y = i * nh + 46, c = a > b ? "var(--t)" : "var(--vlm)", aL = a < b, tx = v => nX(v);
    small.append(h("text", { class: "lab", x: 4, y: i * nh + 20, style: "font-weight:600;font-size:14px" }, n), h("line", { x1: nX(Math.min(a, b)), x2: nX(Math.max(a, b)), y1: y, y2: y, style: `stroke:${c};stroke-width:4;opacity:.35` }),
      h("circle", { cx: tx(b), cy: y, r: 7, style: "fill:var(--vlm)" }), h("circle", { cx: tx(a), cy: y, r: 7, style: "fill:var(--t)" }),
      h("text", { class: "val", x: tx(a) + (aL ? -11 : 11), y: y + 5, "text-anchor": aL ? "end" : "start", style: "font-weight:600;font-size:13px" }, f2(a, 1)), h("text", { class: "val", x: tx(b) + (aL ? (b > 90 ? -11 : 11) : -11), y: y + (aL && b > 90 ? -9 : 5), "text-anchor": aL && b <= 90 ? "start" : "end", style: "font-size:13px" }, f2(b, 1))); });
  return h("div", {}, legendRow([{ name: "This work: the router, or Spec-Guard on the last two lines", color: "var(--t)" }, { name: "Qwen3-VL-8B, asked directly", color: "var(--vlm)" }]),
    h("div", { class: "only-wide" }, svg), h("div", { class: "only-narrow" }, small),
    h("p", { class: "note" }, "Scores out of 100 on the same rows for both systems; the measure differs per line and is named when you point at it. Above the dashed line this work is ahead, below it Qwen3-VL-8B is. ",
      `On all ${sum.headline.n_all.toLocaleString("en")} OpenRef questions together the difference is ${sg(sum.headline.router_minus_s1_all.diff)} points (95% interval ${sg(sum.headline.router_minus_s1_all.ci95[0])} to ${sg(sum.headline.router_minus_s1_all.ci95[1])}). `,
      P.natural ? `The lead on counting belongs to the wording of OpenRef: on ${P.natural.n} counting sentences written by people for RefCOCO and RefCOCOg the router is right on ${f2(P.natural.acc.router, 1)}%, below the detector alone (${f2(P.natural.acc.b0, 1)}%). ` : "",
      P.absence ? `A crashed program also says nothing; without those rows “nothing there” is ${f2(P.absence.testA.no_target_acc_errors_excluded, 1)}. ` : "", h("a", { href: "#results" }, "Intervals and every other system are on the Results page"), "."));
}

/* ------------------------------------------------------------------ live */
const L = { sel: null, runs: [], timer: null, mode: "openref" };
const MODE_NOTE = {
  openref: "For counting questions, for every match, and for things that may not be there. The answer is a set of boxes and may be empty (registered in E28).",
  refcoco: "For sentences that point to one object. The program and its answer are checked; if a check fails, the detector answers. Always one box (registered in E24)."
};
/* ------------------------------------------------------------------ site guide */
function initGuide() {
  if (S.inited.guide) return;
  S.inited.guide = true;
  subnav("#nav-guide", "guide", [["g-start", "Where to start"], ["g-map", "Map"], ["g-test", "What you can test"], ["g-who", "Which part does what"], ["g-read", "What the marks mean"]]);
  mountGuide($("#guide-b"), simEnv(), () => startTour(simEnv(), () => HOW));
}

/** Links into the playground: s holds a scene, do names a picture, a challenge or the guessing game, tab one of the panels. */
function openPlay(p) {
  if (!p || p.get("at") !== "play") return;
  if (p.has("s")) PLAY.open(p.get("s")); else if (p.has("do")) PLAY.start(p.get("do"));
  if (p.has("tab")) PLAY.tab(p.get("tab"));
}
async function initLive(params) {
  if (PLAY) openPlay(params);
  if (S.inited.live) return;
  S.inited.live = true;
  subnav("#nav-live", "live", [["run-q", "Run a query"], ["play", "Playground"], ["photo", "A picture of your own"], ["challenge", "You against the systems"]]);
  PLAY = mountPlay($("#play-b"), simEnv());
  openPlay(params);
  mountChallenge($("#chl"), simEnv());
  PHOTO = mountPhoto($("#photo-b"), simEnv(), p => { PLAY.photo(p); goTo("play"); });
  const off = S.health && S.health.mode === "offline";
  L.rec = STATIC ? await sget("data/recorded.json").catch(() => null) : null;
  L.replay = !!(L.rec && Object.keys(L.rec.runs).length);
  if (L.replay) {
    const n = Object.keys(L.rec.runs).length, gpu = typeof L.rec.service.gpu === "string" ? L.rec.service.gpu : L.rec.service.gpu.name;
    $("#live-lead").textContent = `Pick a picture and a sentence and see every stage of the run. This public page has no GPU: it replays ${n} runs of the live service, recorded on ${L.rec.recorded_at.slice(0, 10)} (${gpu}, version ${L.rec.service.commit}) and shown unchanged.`;
    // the replay ignores the settings, so they show what was recorded and cannot be changed
    $$("#opt-writer, #opt-cond, #opt-pt, #opt-vlm, #opt-fb").forEach(x => { x.disabled = true; });
    $("#run").before(h("p", { class: "small muted live-set" }, "The settings above are those of the recorded runs. Changing them needs the live service."));
    $("#drop-inner").replaceChildren("Choose one of the pictures below", h("br"), h("span", { class: "small muted" }, "A picture of your own: further down this page"));
  } else if (off) {
    $("#live-off").append(h("div", { class: "notice", style: "margin-bottom:20px" },
      h("b", {}, "No GPU is attached, so live queries are switched off. "),
      "The simulator, the explorer and the results work without one. ",
      h("a", { href: "#explorer" }, "Open the explorer")));
    $("#run").disabled = true;
  }
  const vlmOk = S.health && S.health.vlm;
  if (!L.replay) $("#opt-vlm").disabled = !vlmOk;
  if (!vlmOk && !L.replay) $("#vlm-note").textContent = "Not loaded in this session. Start the service with --with-vlm to enable it.";
  S.version = S.version || await api("/api/version");
  const loaded = new Set(S.version.coders_loaded || []);
  $("#opt-writer").replaceChildren(...Object.entries(S.version.coders).map(([k, v]) =>
    h("option", { value: k, disabled: loaded.has(k) ? null : true }, loaded.has(k) ? v : `${v} (not loaded)`)));
  if (!loaded.has("deepseek") && !L.replay) $("#pt-note").textContent = "Needs DeepSeek-Coder-V2-Lite, which is not loaded in this session. Without it only G4 applies (E21).";
  $$("#live-mode button").forEach(b => b.addEventListener("click", () => setMode(b.dataset.v)));
  try { S.examples = await api("/api/examples"); } catch { S.examples = { openref: [], refcoco: [] }; }
  setMode("openref");
  const drop = $("#drop"), file = $("#file");
  drop.addEventListener("click", () => file.click());
  drop.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); file.click(); } });
  file.addEventListener("change", () => file.files[0] && useFile(file.files[0]));
  drop.addEventListener("dragover", e => { e.preventDefault(); drop.classList.add("over"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("over"));
  drop.addEventListener("drop", e => { e.preventDefault(); drop.classList.remove("over"); const f = e.dataTransfer.files[0]; if (f) useFile(f); });
  document.addEventListener("paste", e => {
    if (!$("#v-live").classList.contains("on")) return;
    const f = [...(e.clipboardData?.files || [])].find(x => x.type.startsWith("image/")); if (f) useFile(f);
  });
  $("#query").addEventListener("input", qcount);
  $("#query").addEventListener("keydown", e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $("#live-form").requestSubmit(); } });
  $("#live-form").addEventListener("submit", e => { e.preventDefault(); runLive(); });
  $("#runall").addEventListener("click", runAll);
  if (L.replay) $("#examples .ex")?.click();
  if (off && !L.replay) $("#runall").disabled = true;
}
const CAT = { ordinal: "Counting", multi: "Every match", single: "One object" };
const KIND_N = { "ordinal, template phrasing": "Counting, fixed wording", "ordinal, paraphrase": "Counting, reworded", "multi-target": "Every match", "single-target": "One object" };
const SUGG = {
  openref: ["the third person from the left", "the first person from the right", "person", "the second bottle from the left in the top row", "the topmost apple of the first column from the left"],
  refcoco: ["man holding the framed photo", "bouquet of flowers", "person on the far left", "the man in the middle", "framed certificate on the wall"]
};
function renderSugg() {
  const recq = L.replay ? (L.rec.queries[selKey(L.sel)] || {})[L.mode] : null;
  const list = L.replay ? (recq || []) : SUGG[L.mode];
  $("#sugg").replaceChildren(h("span", { class: "small muted" }, L.replay ? (recq ? `Recorded for this picture (${list.length}):` : "Choose a picture to see its recorded sentences.") : "Try:"), ...list.map(q =>
    h("button", { type: "button", class: "sg-chip", onclick: () => { $("#query").value = q; qcount(); if (L.replay) $("#live-form").requestSubmit(); else $("#query").focus(); } }, q)));
}
function setMode(m) {
  L.mode = m;
  $$("#live-mode button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === m)));
  $("#mode-note").textContent = MODE_NOTE[m];
  renderSugg();
  $("#cond-wrap").hidden = m !== "refcoco";
  $("#pt-wrap").hidden = m !== "refcoco";
  $("#fb-wrap").hidden = m !== "openref";
  const loaded = new Set(S.version.coders_loaded || []);
  const want = m === "openref" ? "qwen" : (loaded.has("deepseek") ? "deepseek" : "qwen");
  $("#opt-writer").value = want;
  if (L.replay) { $("#opt-vlm").checked = m === "refcoco"; $("#vlm-note").textContent = m === "refcoco" ? "Its answer is part of the recorded runs." : "Not part of the recorded router runs. Compare all systems shows it."; }
  $("#query").placeholder = m === "openref" ? "the topmost peach of the fifth column from the left" : "man in the red shirt on the left";
  const box = $("#examples"); box.replaceChildren();
  const list = [...(m === "openref" ? S.examples.openref : S.examples.refcoco),
    ...(S.examples.recorded || []).map(x => ({ ...x, recorded: true, has_image: true, note: x.title,
      expression: ((L.rec && L.rec.queries[x.key]) || {})[m]?.[0] || "" }))];
  for (const ex of list) {
    const src = ex.recorded ? ex.static_img : m === "openref" ? orImg(ex) : rcImg(ex, ex.split, ex.index);
    const img = ex.has_image ? h("img", { src, alt: "" }) : h("span", { class: "ph" });
    const b = h("button", { type: "button", class: "ex", "aria-pressed": "false", "data-key": ex.recorded ? ex.key : m === "openref" ? ex.id : `${ex.split}:${ex.index}` }, img, h("span", { class: "ext" }, h("b", {}, KIND_N[ex.note] || ex.note || CAT[ex.category] || ex.category), h("span", {}, ex.expression)));
    if (!ex.has_image) { b.disabled = true; b.title = "This picture is not stored here"; }
    b.addEventListener("click", () => {
      $$(".ex").forEach(x => x.setAttribute("aria-pressed", "false")); b.setAttribute("aria-pressed", "true");
      L.sel = ex.recorded ? { kind: "recorded", key: ex.key, src } : m === "openref" ? { kind: "example", id: ex.id, src } : { kind: "rcexample", split: ex.split, index: ex.index, src };
      $("#query").value = ex.expression; qcount(); showThumb(src); renderSugg();
    });
    box.append(b);
  }
  renderLiveIdle();
}
function qcount() { $("#qcount").textContent = `${$("#query").value.length} / 200`; }
function showThumb(src) {
  $("#drop-inner").replaceChildren(h("img", { class: "thumb", src, alt: "Selected picture" }), h("span", { class: "small" }, L.replay ? "Selected" : "Click or drop to replace"));
}
async function useFile(f) {
  if (!f.type.startsWith("image/") && !/\.(jfif|jpe?g|png|webp)$/i.test(f.name)) { liveError("Choose a JPEG or PNG picture."); return; }
  liveError("");
  $$(".ex").forEach(x => x.setAttribute("aria-pressed", "false"));
  const src = URL.createObjectURL(f);
  L.sel = { kind: "file", file: f, src };
  if (L.replay) {
    // On the public page an upload can be replayed only if it is the same file as a recorded photograph.
    let hit = null;
    try {
      const hex = [...new Uint8Array(await crypto.subtle.digest("SHA-256", await f.arrayBuffer()))].map(b => b.toString(16).padStart(2, "0")).join("");
      hit = (S.examples.recorded || []).find(x => x.sha256 === hex);
    } catch { /* no Web Crypto (plain http): treated as a new image */ }
    if (hit) {
      L.sel = { kind: "recorded", key: hit.key, src };
      $$(".ex").forEach(x => { if (x.dataset.key === hit.key) x.setAttribute("aria-pressed", "true"); });
      $("#query").value = ((L.rec.queries[hit.key] || {})[L.mode] || [""])[0]; qcount();
    } else {
      liveError("This picture was not recorded, so this public page cannot answer for it. Choose one of the pictures above. A new picture needs the live service.");
    }
  }
  showThumb(src); renderSugg();
}
function liveError(msg) { $("#live-err").replaceChildren(msg ? h("div", { class: "notice err" }, msg) : ""); }
function renderLiveIdle() {
  $("#live-rail").replaceChildren(L.mode === "openref" ? railRouter() : railGuard());
  if (L.replay) {
    // the public page: everything that was recorded for this system, one press away
    const items = $$("#examples .ex").map(b => ({ b, img: $("img", b), key: b.dataset.key })).filter(x => x.key && (L.rec.queries[x.key] || {})[L.mode]);
    $("#live-body").replaceChildren(h("h2", { class: "p-h" }, "Recorded runs"), h("p", { class: "muted", style: "margin:4px 0 14px" }, "Press a sentence to see its run: the answer, the program that ran, every check and every time."),
      h("div", { class: "recs" }, ...items.map(x => h("div", { class: "rec" }, h("img", { src: x.img ? x.img.src : "", alt: "" }), h("div", { class: "sugg" }, ...L.rec.queries[x.key][L.mode].map(q => h("button", { type: "button", class: "sg-chip", onclick: () => { x.b.click(); $("#query").value = q; qcount(); $("#live-form").requestSubmit(); } }, q)))))));
    return;
  }
  $("#live-body").replaceChildren(h("div", { class: "placeholder" }, h("div", {},
    h("h2", { class: "p-h" }, "No query yet"),
    h("p", { style: "margin-top:6px" }, "Choose an example on the left, or upload a picture and type a sentence. The answer, the program that ran and every check appear here."))));
}
/* On the public page a sentence that was not recorded cannot be answered; say what can be done instead. */
function unrecorded(q) {
  const key = selKey(L.sel), list = (L.rec.queries[key] || {})[L.mode] || [];
  if (list.some(x => normq(x) === normq(q))) return false;
  const sim = L.sel.kind === "example" && /^test:ordinal/.test(L.sel.id);
  $("#live-err").replaceChildren(h("div", { class: "notice" }, h("b", {}, "This sentence was not recorded for this picture. "), "A new sentence needs the live service. ",
    sim ? ["You can still ask a counting question of your own about this picture: ", h("a", { href: `#how?sys=router&row=${encodeURIComponent(L.sel.id)}&at=own` }, "write it in the simulator"), ", where it is answered in your browser."] : "Choose one of the recorded sentences under the text field."));
  return true;
}
async function runLive() {
  liveError("");
  const q = $("#query").value.trim();
  if (!L.sel) return liveError("Choose a picture first.");
  if (!q) return liveError("Type a sentence.");
  if (L.replay && unrecorded(q)) return;
  const fd = new FormData();
  fd.append("query", q);
  fd.append("mode", L.mode);
  fd.append("writer", $("#opt-writer").value);
  if (L.sel.kind === "example") fd.append("example_id", L.sel.id);
  else if (L.sel.kind === "rcexample") { fd.append("example_split", L.sel.split); fd.append("example_index", L.sel.index); }
  else if (L.sel.kind === "recorded") fd.append("recorded", L.sel.key);
  else fd.append("image", L.sel.file);
  fd.append("vlm", $("#opt-vlm").checked ? "true" : "false");
  fd.append("fallback", $("#opt-fb").checked ? "true" : "false");
  fd.append("condition", $("#opt-cond").value);
  fd.append("proptest", $("#opt-pt").checked ? "true" : "false");
  const btn = $("#run"); btn.disabled = true;
  const t0 = performance.now();
  $("#live-rail").replaceChildren(L.mode === "openref" ? railRouter(null, true) : railGuard(null, true));
  const counter = h("span", { class: "num" }, "0.0 s");
  $("#live-body").replaceChildren(h("div", { class: "placeholder" }, h("div", {}, h("span", { class: "spin" }), L.replay ? " Replaying the recorded run " : " Running on the GPU ", counter)));
  L.timer = setInterval(() => (counter.textContent = ((performance.now() - t0) / 1000).toFixed(1) + " s"), 100);
  try {
    const rec = await api("/api/run", { method: "POST", body: fd });
    const run = { rec, src: L.sel.src, query: q, at: new Date() };
    L.runs.unshift(run);
    renderRun(run, true);
    renderHistory();
  } catch (e) {
    liveError(e.message); renderLiveIdle();
  } finally {
    clearInterval(L.timer); btn.disabled = S.health && S.health.mode === "offline" && !L.replay; loadHealth();
  }
}
function formFor(mode, q, extra = {}) {
  const fd = new FormData();
  fd.append("query", q); fd.append("mode", mode);
  if (L.sel.kind === "example") fd.append("example_id", L.sel.id);
  else if (L.sel.kind === "rcexample") { fd.append("example_split", L.sel.split); fd.append("example_index", L.sel.index); }
  else if (L.sel.kind === "recorded") fd.append("recorded", L.sel.key);
  else fd.append("image", L.sel.file);
  for (const [k, v] of Object.entries(extra)) fd.append(k, v);
  return fd;
}
async function runAll() {
  liveError("");
  const q = $("#query").value.trim();
  if (!L.sel) return liveError("Choose a picture first.");
  if (!q) return liveError("Type a sentence.");
  if (L.replay && unrecorded(q)) return;
  const loaded = new Set(S.version.coders_loaded || []);
  const vlm = !!(S.health && S.health.vlm);
  const plan = [
    { key: "or", title: "A. Decidable router", mode: "openref", extra: { writer: "qwen" } },
    { key: "rc", title: "B. Spec-Guard", mode: "refcoco", extra: { writer: loaded.has("deepseek") ? "deepseek" : "qwen", condition: "c5", proptest: "true", vlm: vlm ? "true" : "false" } }
  ];
  $("#run").disabled = $("#runall").disabled = true;
  const cards = {};
  const grid = h("div", { class: "cmpgrid" });
  for (const p of plan) { cards[p.key] = h("div", { class: "cmpcard" }, h("h3", {}, p.title), h("div", { class: "placeholder", style: "min-height:200px" }, h("div", {}, h("span", { class: "spin" }), " waiting"))); grid.append(cards[p.key]); }
  if (vlm) { cards.vl = h("div", { class: "cmpcard" }, h("h3", {}, "Qwen3-VL-8B, asked directly"), h("div", { class: "placeholder", style: "min-height:200px" }, "comes with the Spec-Guard run")); grid.append(cards.vl); }
  $("#live-rail").replaceChildren();
  $("#live-body").replaceChildren(h("h2", { class: "qecho" }, `\u201c${q}\u201d`), h("p", { class: "small muted", style: "margin-bottom:12px" }, L.replay ? "The same picture and sentence through every system, from the recorded runs." : "The same picture and sentence through every system loaded in this session."), grid);
  const src = L.sel.src;
  try {
    for (const p of plan) {
      $(".placeholder", cards[p.key]).replaceChildren(h("div", {}, h("span", { class: "spin" }), L.replay ? " replaying" : " running on the GPU"));
      const rec = await api("/api/run", { method: "POST", body: formFor(p.mode, q, p.extra) });
      const run = { rec, src, query: q, at: new Date() };
      L.runs.unshift(run);
      const [W, H] = rec.image_size;
      const fired = Object.entries(rec.spec_guard).filter(([k, v]) => v.fires && !k.startsWith("G2")).length;      // G2 is recorded only
      const verdict = rec.mode === "refcoco" ? (rec.routed ? "Fell back to the detector" : "Program answer kept") : `Route ${rec.route}, ${rec.answer_boxes.length} box${rec.answer_boxes.length === 1 ? "" : "es"}`;
      cards[p.key].replaceChildren(h("h3", {}, p.title),
        h("div", { class: "cmpmeta" }, rec.mode === "refcoco" ? h("span", { class: `tag ${fired ? "warn" : "ok"}` }, fired ? `${fired} check${fired > 1 ? "s" : ""} failed` : "checks pass") : h("span", { class: `tag ${rec.route === "T" ? "t" : "p"}` }, rec.route === "T" ? "decidable check: yes" : "decidable check: no"), h("span", { class: "small" }, verdict), h("span", { class: "small muted num" }, `${(rec.total_ms / 1000).toFixed(1)} s`)),
        stage({ W, H, src, gt: rec.example ? rec.example.gt : [], sgBoxes: rec.answer_boxes, labels: { sg: p.key === "or" ? "Router" : "Spec-Guard" } }),
        h("button", { type: "button", class: "linkbtn", onclick: () => renderRun(run, false) }, "Open the full record"));
      if (p.key === "rc" && cards.vl) {
        cards.vl.replaceChildren(h("h3", {}, "Qwen3-VL-8B, asked directly"),
          h("div", { class: "cmpmeta" }, h("span", { class: "tag vlm" }, "no program, no checks"), h("span", { class: "small muted num" }, rec.stages_ms.vlm ? `${(rec.stages_ms.vlm / 1000).toFixed(1)} s` : "")),
          stage({ W, H, src, gt: rec.example ? rec.example.gt : [], sgBoxes: [], vl: (rec.vlm || {}).boxes || [], labels: { noSg: true, forceVl: true } }));
      }
    }
    renderHistory();
  } catch (e) { liveError(e.message); }
  finally { $("#run").disabled = $("#runall").disabled = S.health && S.health.mode === "offline" && !L.replay; loadHealth(); }
}
function renderHistory() {
  $("#hist-wrap").hidden = L.runs.length < 2;
  $("#history").replaceChildren(...L.runs.map(r => {
    const b = h("button", { type: "button" }, h("span", {}, r.query.length > 44 ? r.query.slice(0, 42) + "…" : r.query),
      h("span", {}, `${r.rec.mode === "refcoco" ? "Spec-Guard" : "Router"}, ${(r.rec.total_ms / 1000).toFixed(1)} s`));
    b.addEventListener("click", () => renderRun(r, false));
    return b;
  }));
}
const recTag = r => r._recorded ? h("span", { class: "tag", title: `Answer of the live service, recorded ${r._recorded.at} on ${r._recorded.gpu}, code ${r._recorded.commit}` }, `Recorded run, ${r._recorded.at.slice(0, 10)}`) : null;
function renderRun(run, animate) {
  const r = run.rec;
  if (r.mode === "refcoco") return renderRunRefcoco(run, animate);
  const fired = Object.entries(r.spec_guard).filter(([, v]) => v.fires).map(([k]) => k.split(" ")[0]);
  $("#live-rail").replaceChildren(railRouter(r));
  const [W, H] = r.image_size;
  const head = h("div", { class: "result-head" },
    h("span", { class: "big" }, `${r.answer_boxes.length} ${r.answer_boxes.length === 1 ? "box" : "boxes"}`),
    h("span", { class: `tag ${r.route === "T" ? "t" : "p"}` }, r.route === "T" ? "Route T: template program" : "Route P: generated program"),
    fired.length ? h("span", { class: "tag warn", title: "The router records these checks and does not act on them" }, `Recorded checks: ${fired.join(", ")} fail${fired.length > 1 ? "" : "s"}`) : h("span", { class: "tag ok" }, "Recorded checks pass"),
    r.fallback_used ? h("span", { class: "tag warn" }, "Fallback answer") : null,
    recTag(r),
    h("span", { class: "stat" }, "Total ", h("b", { class: "num" }, `${(r.total_ms / 1000).toFixed(2)} s`)),
    h("span", { class: "stat" }, "Peak GPU ", h("b", { class: "num" }, r.peak_gpu_mib ? `${r.peak_gpu_mib.toLocaleString("en")} MiB` : "n/a")));
  const st = stage({ W, H, src: run.src, gt: r.example ? r.example.gt : [], sgBoxes: r.answer_boxes, vl: r.vlm ? r.vlm.boxes : [],
    labels: { forceVl: !!r.vlm, sg: "Router" } });
  const tabs = [
    ["Checks", () => checksPanel(r)],
    ["Program", () => codeBlock("Program that ran", r.program, r.program_source)],
    ["Timing", () => timingPanel(r)],
    ["Perception calls", () => tracePanel(r)],
    ["Record", () => recordPanel(r)]
  ];
  $("#live-body").replaceChildren(...[h("h2", { class: "qecho" }, `“${r.query}”`), head, explainOpenref(r), st, tabset(tabs)].filter(Boolean));
}
function explainOpenref(r) {
  // A plain-language reading of the record: what went wrong, and the one-click next step.
  const empty = r.trace.filter(t => t.call === "find" && t.n_out === 0).map(t => `find("${t.argument}")`);
  const whole = Object.values(r.spec_guard).some(v => v.fires && /whole image/.test(v.reason));
  const g2 = r.spec_guard["G2 query preservation in find()"];
  let msg = null;
  if (whole && empty.length) msg = `${empty.join(", ")} found nothing above the detector threshold (${S.version.tau}), so the program returned the whole picture instead of an object. G4 catches this. The router records this check and does not act on it; Spec-Guard would answer with the detector’s box instead.`;
  else if (whole) msg = "The program returned the whole picture. G4 catches this. The router records this check and does not act on it; Spec-Guard would answer with the detector’s box instead.";
  else if (!r.answer_boxes.length) msg = "The program returned no box, so the router says “nothing here”. Spec-Guard always returns one box: the detector’s, when a check fails.";
  if (!msg) return null;
  const again = (fn) => () => { fn(); $("#live-form").requestSubmit(); };
  return h("div", { class: "decision fb" },
    h("b", {}, "What happened. "), msg,
    g2 && g2.fires ? h("div", { class: "small", style: "margin-top:6px" }, `G2 also fails (${g2.reason}): some words of the sentence never reached a find() call. G2 is recorded only.`) : null,
    h("div", { style: "display:flex;gap:10px;flex-wrap:wrap;margin-top:10px" },
      h("button", { type: "button", class: "btn", onclick: again(() => { const q = $("#query").value; setMode("refcoco"); $("#query").value = q; qcount(); }) }, "Run it with Spec-Guard"),
      L.replay ? null : h("button", { type: "button", class: "btn", onclick: again(() => { $("#opt-fb").checked = true; }) }, "Run again with the fallback")));
}
function renderRunRefcoco(run, animate) {
  const r = run.rec;
  const fired = Object.entries(r.spec_guard).filter(([, v]) => v.fires).map(([k]) => k.split(" (")[0]);
  $("#live-rail").replaceChildren(railGuard(r));
  const [W, H] = r.image_size;
  const head = h("div", { class: "result-head" },
    h("span", { class: "big" }, r.routed ? "Detector answer" : "Program answer"),
    h("span", { class: `tag ${r.routed ? "warn" : "ok"}` }, r.routed ? "Spec-Guard fell back" : "Spec-Guard accepted the program"),
    h("span", { class: "tag p" }, `${S.version.coders[r.writer]}, ${r.condition.toUpperCase()}`),
    recTag(r),
    h("span", { class: "stat" }, "Total ", h("b", { class: "num" }, `${(r.total_ms / 1000).toFixed(2)} s`)),
    h("span", { class: "stat" }, "Peak GPU ", h("b", { class: "num" }, r.peak_gpu_mib ? `${r.peak_gpu_mib.toLocaleString("en")} MiB` : "n/a")));
  const st = stage({ W, H, src: run.src, gt: r.example ? r.example.gt : [], sgBoxes: r.answer_boxes, vl: r.vlm ? r.vlm.boxes : [],
    labels: { forceVl: !!r.vlm, sg: "Spec-Guard answer" },
    extra: [{ cls: "pg", name: "Program", boxes: r.program_box ? [r.program_box] : [], off: !r.routed },
            { cls: "b0", name: "Detector only", boxes: r.b0_box ? [r.b0_box] : [], off: r.routed },
            { cls: "cand", name: "Detector candidates", boxes: (r.b0_candidates || []).map(c => c.box), off: true,
              labels: (r.b0_candidates || []).map((c, k) => `#${k + 1}${c.score != null ? " " + c.score.toFixed(2) : ""}`) }] });
  const dec = h("div", { class: `decision ${r.routed ? "fb" : ""}` },
    r.routed ? `Spec-Guard replaced the program’s answer with the detector’s top box because ${r.route_reasons.join(" and ")}.`
      : "Every check passed, so Spec-Guard kept the program’s answer.");
  const tabs = [
    ["Checks", () => h("div", {}, ...Object.entries(r.spec_guard).map(([k, v]) =>
      chk(/not applicable/.test(v.reason) ? "na" : v.fires ? "warn" : "ok", k, v.reason === "passed" ? "Passed." : v.reason)),
      r.execution.error ? chk("warn", "Execution", r.execution.error) : null,
      h("p", { class: "note" }, "Spec-Guard acts on G1, G4 and the property test. G2 is recorded only."))],
    ["Program", () => codeBlock("Program that ran", r.program, r.program_source)],
    ["Detector candidates", () => (r.b0_candidates || []).length ? h("div", {},
      h("p", { class: "small muted", style: "margin-bottom:10px" }, "The five best boxes of SAM 3 for the whole sentence, with their scores. The fallback answer is number 1. They are shown to explain the answer; switch on “Detector candidates” under the picture to draw them."),
      h("table", { class: "tbl" }, h("thead", {}, h("tr", {}, h("th", {}, "Rank"), h("th", { class: "n" }, "Score"), h("th", {}, "Box (x0, y0, x1, y1)"))),
        h("tbody", {}, ...r.b0_candidates.map((c, k) => h("tr", {}, h("td", {}, `#${k + 1}`), h("td", { class: "n" }, c.score != null ? c.score.toFixed(3) : "n/a"),
          h("td", { class: "num" }, c.box.map(v => Math.round(v)).join(", "))))))) : h("p", { class: "muted" }, "No candidates recorded.")],
    ["Property test", () => r.property_test.code ? codeBlock("Property test", r.property_test.code, `Written by DeepSeek-Coder-V2-Lite from the sentence alone; outcome: ${r.property_test.outcome}${r.property_test.detail ? `, ${r.property_test.detail}` : ""}.`)
      : h("p", { class: "muted" }, r.property_test.generated ? "No test could be extracted from the model output." : "Not run in this session.")],
    ["Timing", () => timingPanel(r)],
    ["Perception calls", () => tracePanel(r)],
    ["Record", () => recordPanel(r)]
  ];
  $("#live-body").replaceChildren(h("h2", { class: "qecho" }, `“${r.query}”`), head, dec, st, tabset(tabs));
}
function tabset(tabs) {
  const bar = h("div", { class: "tabset", role: "tablist" }), panel = h("div", { class: "tabpanel", role: "tabpanel" });
  tabs.forEach(([name, fn], i) => {
    const b = h("button", { type: "button", role: "tab", "aria-selected": i === 0 ? "true" : "false" }, name);
    b.addEventListener("click", () => { $$("button", bar).forEach(x => x.setAttribute("aria-selected", "false")); b.setAttribute("aria-selected", "true"); panel.replaceChildren(fn()); });
    bar.append(b);
  });
  panel.append(tabs[0][1]());
  return h("div", {}, bar, panel);
}
function checksPanel(r) {
  const items = [];
  const tm = r.template;
  items.push(chk(r.route === "T" ? "ok" : "na", "Normaliser and route",
    h("span", {}, h("code", { class: "line", style: "margin:4px 0 6px" }, r.normalised || "(empty line)"),
      tm ? `Parsed: noun “${tm.noun}”, clauses ${tm.clauses.map(c => `${c[0]} ${c[1]}${c[2] ? " " + c[2] : ""}`).join("; ")}. ` : "",
      `Route ${r.route}: ${r.route_reason}.`)));
  for (const [k, v] of Object.entries(r.spec_guard)) {
    const na = /not applicable/.test(v.reason);
    items.push(chk(na ? "na" : v.fires ? "warn" : "ok", k, v.reason === "passed" ? "Passed." : v.reason));
  }
  if (r.execution.error) items.push(chk("warn", "Execution", r.execution.error));
  return h("div", {}, ...items,
    h("p", { class: "note" }, "G1: can the program return a region? G2: does every word of the sentence reach find()? G4: is the answer a real region and not the whole picture? The router records these checks and does not act on them, unless the fallback is switched on."));
}
function chk(kind, title, body) {
  return h("div", { class: "check" }, h("span", { class: `ic ${kind}`, "aria-hidden": "true" }, kind === "ok" ? "✓" : kind === "warn" ? "!" : "–"),
    h("h4", {}, title, h("span", { class: "sr" }, kind === "ok" ? " passes" : kind === "warn" ? " fails" : " does not apply")), h("p", {}, body));
}
function timingPanel(r) {
  const stages = Object.entries(r.stages_ms), total = r.total_ms || 1;
  const names = { normaliser: "Normaliser", route: "Route", program: "Program", execution: "Restricted run", fallback: "Fallback", vlm: "Qwen3-VL-8B", "test generation": "Test written", "test execution": "Test run", "detector only": "Detector only" };
  const grid = h("div", { class: "wf" });
  let off = 0;
  for (const [k, ms] of stages) {
    const cls = k === "program" ? (r.route === "T" ? "t" : "p") : k === "vlm" ? "vlm" : k.startsWith("test") ? "t" : "";
    grid.append(h("span", {}, names[k] || k),
      h("span", { class: "tr" }, h("i", { class: cls, style: `left:${(100 * off / total).toFixed(2)}%;width:${Math.max(.4, 100 * ms / total).toFixed(2)}%` })),
      h("span", { class: "r" }, ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${ms.toFixed(ms < 10 ? 1 : 0)} ms`));
    off += ms;
  }
  grid.append(h("b", {}, "Total"), h("span"), h("b", { class: "r num" }, `${(total / 1000).toFixed(2)} s`));
  return h("div", {}, grid, h("p", { class: "note" }, "Time of this one run. The reported latency comes from a fixed benchmark of 100 questions (deploy/bench.py), not from single runs."));
}
function tracePanel(r) {
  if (!r.trace.length) return h("p", { class: "muted" }, "The program made no perception calls.");
  return h("div", { class: "scroll" }, h("table", { class: "tbl" },
    h("thead", {}, h("tr", {}, h("th", {}, "Call"), h("th", {}, "Argument"), h("th", { class: "n" }, "Outputs"), h("th", { class: "n" }, "Time"))),
    h("tbody", {}, ...r.trace.map(t => h("tr", {}, h("td", {}, h("code", {}, t.call)), h("td", {}, t.argument ?? ""),
      h("td", { class: "n" }, t.n_out ?? ""), h("td", { class: "n" }, `${t.ms} ms`))))));
}
function recordPanel(r) {
  const json = JSON.stringify(r, null, 1);
  const a = h("a", { class: "btn", download: `specguard_run_${Date.now()}.json`, href: URL.createObjectURL(new Blob([json], { type: "application/json" })) }, "Download the record");
  return h("div", {}, h("p", { class: "small muted", style: "margin-bottom:10px" }, "The full record of this run, without the picture."),
    a, h("pre", { class: "code", style: "margin-top:12px" }, json));
}

/* ------------------------------------------------------------------ explorer */
const X = { cat: "ordinal", variant: "P4", outcome: "router_right_vlm_wrong", q: "", rows: [], total: 0, offset: 0, cur: null };
function initExplorer(params) {
  if (!S.inited.xds) {
    S.inited.xds = true;
    $$("#x-ds button").forEach(b => b.addEventListener("click", () => setDs(b.dataset.v, new URLSearchParams())));
    document.addEventListener("keydown", e => {
      if (!$("#v-explorer").classList.contains("on") || /input|textarea|select/i.test(e.target.tagName) || X.ds !== "refcoco") return;
      if (e.key === "j" || e.key === "k") { e.preventDefault(); rcStep(e.key === "j" ? 1 : -1); }
    });
  }
  setDs(params.get("ds") === "refcoco" ? "refcoco" : (X.ds || "openref"), params);
}
function setDs(ds, params) {
  X.ds = ds;
  $$("#x-ds button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === ds)));
  $("#orx").hidden = ds !== "openref"; $("#rcx").hidden = ds !== "refcoco";
  if (ds === "refcoco") initRcx(params); else initOpenrefExplorer(params);
}
function initOpenrefExplorer(params) {
  const want = params.get("row");
  if (!S.inited.explorer) {
    S.inited.explorer = true;
    $$("#f-cat button").forEach(b => b.addEventListener("click", () => {
      $$("#f-cat button").forEach(x => x.setAttribute("aria-pressed", "false")); b.setAttribute("aria-pressed", "true");
      X.cat = b.dataset.v;
      if (X.cat !== "ordinal" && X.cat !== "all") { $("#f-var").value = "all"; X.variant = "all"; }
      loadRows(true);
    }));
    $("#f-var").addEventListener("change", e => { X.variant = e.target.value; loadRows(true); });
    $("#f-out").addEventListener("change", e => { X.outcome = e.target.value; loadRows(true); });
    let t; $("#f-q").addEventListener("input", e => { clearTimeout(t); t = setTimeout(() => { X.q = e.target.value; loadRows(true); }, 220); });
    $("#rows-more").addEventListener("click", () => loadRows(false));
    $("#rows-rand").addEventListener("click", async () => {
      const qs = new URLSearchParams({ category: X.cat, variant: X.variant, outcome: "all", q: X.q, offset: Math.floor(Math.random() * 1e9) % Math.max(1, X.allTotal || 1), limit: 1 });
      const d = await api(`/api/rows?${qs}`); if (d.rows[0]) showRow(d.rows[0].id);
    });
    document.addEventListener("keydown", e => {
      if (!$("#v-explorer").classList.contains("on") || /input|textarea|select/i.test(e.target.tagName) || X.ds === "refcoco") return;
      if (e.key === "j" || e.key === "k") { e.preventDefault(); step(e.key === "j" ? 1 : -1); }
    });
    loadRows(true, want);
  } else if (want && want !== X.cur) showRow(want);
}
async function loadRows(reset, want) {
  if (reset) { X.offset = 0; X.rows = []; }
  const qs = new URLSearchParams({ category: X.cat, variant: X.variant, outcome: X.outcome, q: X.q, offset: X.offset, limit: 80 });
  const d = await api(`/api/rows?${qs}`);
  X.total = d.total; X.rows.push(...d.rows); X.offset += d.rows.length;
  if (reset) { const all = await api(`/api/rows?${new URLSearchParams({ category: X.cat, variant: X.variant, outcome: "all", q: X.q, limit: 1 })}`); X.allTotal = all.total; }
  const list = $("#rows");
  if (reset) list.replaceChildren();
  for (const r of d.rows) list.append(rowItem(r));
  $("#rows-count").textContent = `${X.total.toLocaleString("en")} ${X.total === 1 ? "question" : "questions"}`;
  $("#rows-more").hidden = X.offset >= X.total;
  if (!X.rows.length) { list.replaceChildren(h("p", { class: "pad muted small" }, "No question matches these filters. Widen the outcome or the wording.")); $("#detail").replaceChildren(); return; }
  if (reset) showRow(want || X.rows[0].id);
}
function rowItem(r) {
  const b = h("button", { class: "rowi", type: "button", "data-id": r.id },
    h("div", { class: "e" }, r.expression),
    h("div", { class: "m" }, h("span", {}, `${CAT[r.category]}, ${r.variant}`), h("span", {}, `route ${r.route}`),
      h("span", {}, "Router ", h("span", { class: `mk ${r.f1_router === 1 ? "y" : "n"}` }, f2(r.f1_router))),
      h("span", {}, "Qwen3-VL ", h("span", { class: `mk ${r.f1_s1 === 1 ? "y" : "n"}` }, f2(r.f1_s1)))));
  b.addEventListener("click", () => showRow(r.id));
  return b;
}
function step(d) {
  const i = X.rows.findIndex(r => r.id === X.cur);
  const n = X.rows[Math.min(X.rows.length - 1, Math.max(0, i + d))];
  if (n) showRow(n.id);
}
function linkBtn() {
  const b = h("button", { type: "button", class: "btn sm" }, "Copy link");
  b.addEventListener("click", async () => { try { await navigator.clipboard.writeText(location.href); b.textContent = "Copied"; } catch { b.textContent = "Copy the address bar"; } setTimeout(() => (b.textContent = "Copy link"), 1600); });
  return b;
}
async function showRow(id) {
  X.cur = id;
  $$(".rowi").forEach(b => b.setAttribute("aria-current", b.dataset.id === id ? "true" : "false"));
  const cur = $(`.rowi[data-id="${CSS.escape(id)}"]`); if (cur) cur.scrollIntoView({ block: "nearest" });
  if ($("#v-explorer").classList.contains("on")) history.replaceState(null, "", `#explorer?row=${encodeURIComponent(id)}`);
  const r = await api(`/api/rows/${encodeURIComponent(id)}`);
  if (X.cur !== id) return;
  const g = r.spec_guard_on_generated;
  const sib = r.siblings.length > 1 ? h("div", { style: "margin-top:18px" }, h("h3", { style: "margin-bottom:6px" }, "The same question in five wordings"),
    h("table", { class: "phr" }, h("tbody", {}, ...r.siblings.map(s => {
      const tr = h("tr", { "aria-current": s.id === r.id ? "true" : "false", tabindex: 0 },
        h("td", { class: "v" }, s.variant), h("td", {}, s.expression),
        h("td", { class: "num", style: "white-space:nowrap" }, h("span", { class: `mk ${s.f1_router === 1 ? "y" : "n"}` }, f2(s.f1_router)), h("span", { class: "muted" }, " / "),
          h("span", { class: `mk ${s.f1_s1 === 1 ? "y" : "n"}` }, f2(s.f1_s1))));
      tr.addEventListener("click", () => showRow(s.id));
      tr.addEventListener("keydown", e => e.key === "Enter" && showRow(s.id));
      return tr;
    }))), h("p", { class: "note" }, "F1 of the router / Qwen3-VL-8B for each wording.")) : null;
  $("#detail").replaceChildren(
    h("h2", { class: "expr" }, `“${r.expression}”`),
    h("div", { style: "display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px" },
      h("span", { class: "tag" }, CAT[r.category]), h("span", { class: "tag" }, r.variant === "P0" ? "P0, fixed wording" : `${r.variant}, reworded`),
      h("span", { class: `tag ${r.route === "T" ? "t" : "p"}` }, r.route === "T" ? "Route T: template program" : "Route P: generated program"),
      h("span", { class: "tag" }, r.id)),
    railRouter(r),
    h("div", { class: "x-act" }, h("a", { class: "btn sm primary", href: `#how?sys=router&row=${encodeURIComponent(r.id)}` }, "Run it in the simulator"), h("a", { class: "btn sm", href: `#how?sys=router&row=${encodeURIComponent(r.id)}&view=cmp` }, "Side by side"), linkBtn()),
    h("div", { class: "detail-grid" },
      h("div", {}, stage({ W: r.width, H: r.height, src: r.has_image ? orImg(r) : null, gt: r.gt, sgBoxes: r.router_boxes, vl: r.s1_boxes, labels: { sg: "Router" } })),
      h("div", {},
        h("div", { class: "scores" },
          h("div", { class: "t" }, h("b", { class: "num" }, f2(r.f1_router)), h("span", {}, "Decidable router")),
          h("div", { class: "p" }, h("b", { class: "num" }, f2(r.f1_c5g)), h("span", {}, "Generated program alone")),
          h("div", { class: "v" }, h("b", { class: "num" }, f2(r.f1_s1)), h("span", {}, "Qwen3-VL-8B"))),
        h("dl", { class: "kv" },
          h("dt", {}, "Normaliser line"), h("dd", {}, h("code", {}, r.normalised || "(none)")),
          h("dt", {}, "Route"), h("dd", {}, `${r.route}${r.route_registered !== r.route ? ` (before amendment 1 it was ${r.route_registered})` : ""}`),
          h("dt", {}, "Checks on the generated program"), h("dd", {}, `G1 ${g.G1.fires ? "fires" : "passes"}; G2 ${g.G2.fires ? "fires" : "passes"}${g.G2.fires ? ` (${g.G2.reason})` : ""}`),
          h("dt", {}, "Execution"), h("dd", { class: "num" }, `${r.execution.kind}, ${r.execution.exec_latency_s} s${r.execution.error ? `, ${r.execution.error}` : ""}`)),
        sib)),
    h("div", { class: "two-code" },
      codeBlock("Program the router ran", r.program, r.route === "T" ? "Built from the parse; no language model." : "Generated by Qwen2.5-Coder-7B with prompt C5-G."),
      codeBlock("Program generated for the same expression", r.generated_program, "Qwen2.5-Coder-7B, prompt C5-G (E25, E27).")),
    h("p", { class: "note" }, "F1 at IoU 0.5 for this one question. The benchmark’s own boxes are dashed. The files are listed on the About page."));
}

/* ------------------------------------------------------------------ RefCOCO explorer */
const RX = { split: "refcoco_testB", outcome: "sg_right_program_wrong", q: "", rows: [], total: 0, offset: 0, cur: null, sel: null, splits: [] };
async function initRcx(params) {
  if (!S.inited.rcx) {
    S.inited.rcx = true;
    RX.splits = await api("/api/refcoco/splits");
    $("#r-split").replaceChildren(...RX.splits.map(x => h("option", { value: x.key }, `${x.label} (${x.n.toLocaleString("en")} questions)`)));
    if (params.get("split")) RX.split = params.get("split");
    $("#r-split").value = RX.split;
    const syncOutcome = () => {
      const sp = RX.splits.find(x => x.key === RX.split);
      const hasSg = sp.systems.some(x => x.kind === "specguard"), hasVlm = sp.systems.some(x => x.kind === "vlm");
      $$("#r-out option").forEach(o => { o.disabled = (o.value.startsWith("sg_") && !hasSg) || (o.value === "vlm_wrong" && !hasVlm); });
      if ($("#r-out").selectedOptions[0].disabled) { $("#r-out").value = "program_right_b0_wrong"; RX.outcome = "program_right_b0_wrong"; }
    };
    syncOutcome();
    $("#r-split").addEventListener("change", e => { RX.split = e.target.value; RX.sel = null; syncOutcome(); loadRcRows(true); });
    $("#r-out").addEventListener("change", e => { RX.outcome = e.target.value; loadRcRows(true); });
    let t; $("#r-q").addEventListener("input", e => { clearTimeout(t); t = setTimeout(() => { RX.q = e.target.value; loadRcRows(true); }, 220); });
    $("#r-more").addEventListener("click", () => loadRcRows(false));
    $("#r-rand").addEventListener("click", () => {
      const sp = RX.splits.find(x => x.key === RX.split);
      rcShowRow(Math.floor(Math.random() * sp.n));
    });
    const want = params.get("i");
    await loadRcRows(true, want !== null ? +want : null);
  }
}
async function loadRcRows(reset, want) {
  if (reset) { RX.offset = 0; RX.rows = []; }
  const qs = new URLSearchParams({ split: RX.split, outcome: RX.outcome, q: RX.q, offset: RX.offset, limit: 80 });
  const d = await api(`/api/refcoco/rows?${qs}`);
  RX.total = d.total; RX.rows.push(...d.rows); RX.offset += d.rows.length;
  const list = $("#r-rows");
  if (reset) list.replaceChildren();
  const mk = (lab, v) => v === undefined ? null : h("span", {}, `${lab} `, h("span", { class: `mk ${v ? "y" : "n"}` }, v ? "right" : "wrong"));
  for (const r of d.rows) {
    const b = h("button", { class: "rowi", type: "button", "data-i": r.index },
      h("div", { class: "e" }, r.query),
      h("div", { class: "m" }, h("span", {}, `#${r.index}`), mk("Spec-Guard", r.sg), mk("program", r.program), mk("Qwen3-VL", r.vlm)));
    b.addEventListener("click", () => rcShowRow(r.index));
    list.append(b);
  }
  $("#r-count").textContent = `${RX.total.toLocaleString("en")} ${RX.total === 1 ? "question" : "questions"}`;
  $("#r-more").hidden = RX.offset >= RX.total;
  if (!RX.rows.length) { list.replaceChildren(h("p", { class: "pad muted small" }, "No question matches these filters.")); if (want == null) $("#r-detail").replaceChildren(); }
  if (reset) rcShowRow(want ?? (RX.rows[0] ? RX.rows[0].index : 0));
}
function rcStep(d) {
  const i = RX.rows.findIndex(r => r.index === RX.cur);
  const n = RX.rows[Math.min(RX.rows.length - 1, Math.max(0, i + d))];
  if (n) rcShowRow(n.index);
}
const RC_GROUPS = [["Spec-Guard", e => e.kind === "specguard"], ["Programs, modern stack (SAM 3, SigLIP 2, Depth Anything V2 Large)", e => e.kind === "program" && e.stack === "modern"],
  ["Programs, legacy stack (GLIP-L, CLIP ViT-L/14, MiDaS DPT hybrid)", e => e.kind === "program" && e.stack === "legacy"], ["Baselines", e => e.kind === "b0" || e.kind === "vlm"]];
async function rcShowRow(i) {
  RX.cur = i;
  $$("#r-rows .rowi").forEach(b => b.setAttribute("aria-current", +b.dataset.i === i ? "true" : "false"));
  const cur = $(`#r-rows .rowi[data-i="${i}"]`); if (cur) cur.scrollIntoView({ block: "nearest" });
  if ($("#v-explorer").classList.contains("on")) history.replaceState(null, "", `#explorer?ds=refcoco&split=${RX.split}&i=${i}`);
  const r = await api(`/api/refcoco/rows/${RX.split}/${i}`);
  if (RX.cur !== i) return;
  const by = Object.fromEntries(r.systems.map(s => [s.id, s]));
  const reg = by.specguard || by.c5_ds_specguard;
  const prog = by.modern_c5_ds || by.c5_ds_program;
  if (!RX.sel || !by[RX.sel]) RX.sel = prog ? prog.id : r.systems[0].id;
  const sel = by[RX.sel];
  const vlm = by.qwen3vl, b0 = by.modern_b0;
  const st = stage({ W: r.W, H: r.H, src: r.has_image ? rcImg(r, RX.split, i) : null, gt: [r.gt],
    sgBoxes: reg && reg.box ? [reg.box] : [], vl: vlm && vlm.box ? [vlm.box] : [], vlOn: true,
    labels: { sg: "Spec-Guard", noSg: !reg },
    extra: [{ cls: "pg", name: sel.label.split(" (")[0], boxes: sel.box ? [sel.box] : [] },
            { cls: "b0", name: "Detector only", boxes: b0 && b0.box ? [b0.box] : [], off: true }] });
  const fl = reg && (await simData("flow")).guard.find(f => f.split === RX.split && f.cell === "c5_ds"), g1 = !!fl && Object.values(fl.g1).some(l => l.includes(i)), pf = reg && !reg.program_box;
  if (RX.cur !== i) return;
  const rail = reg ? strip(h, "guard", { in: "on", spec: "on", llm: "on", prog: "on", g1: g1 ? "bad" : "on", run: g1 ? "off" : "on", chk: g1 ? "off" : reg.routed ? "bad" : "on", b0: reg.routed ? "on" : "off", out: "on" },
    { spec: "C5", g1: g1 ? "fails" : "passes", run: g1 ? "" : pf ? "no region" : "1 region", chk: g1 ? "" : !reg.routed ? "both pass" : pf ? "G4 fails" : reg.whole_image ? (reg.test_outcome === "pass" ? "G4 fails" : "both fail") : "test fails", b0: reg.routed ? "1 box" : "", out: reg.correct ? "right" : "wrong" }) : null;
  const dec = reg ? h("div", { class: `decision ${reg.routed ? "fb" : ""}` },
    h("b", {}, reg.routed ? "The detector answers. " : "The program’s answer is kept. "),
    reg.routed ? `Reason: ${reg.why.join(" and ")}. ` : "G4 and the property test pass. ",
    `Overlap (IoU) with the benchmark’s box: ${f2(reg.iou)}, ${reg.correct ? "right" : "wrong"}. The program alone: ${f2(reg.program_iou)}.`) : null;
  const tbody = h("tbody");
  for (const [gname, test] of RC_GROUPS) {
    const items = r.systems.filter(test);
    if (!items.length) continue;
    tbody.append(h("tr", { class: "grp-h" }, h("td", { colspan: 4 }, gname)));
    for (const s of items) {
      const tr = h("tr", { tabindex: 0, "aria-current": s.id === RX.sel ? "true" : "false" },
        h("td", {}, s.label.replace(/ \((modern|legacy) stack\)/, ""), s.kind === "specguard" && s.routed ? h("div", { class: "small muted" }, `detector’s box: ${s.why.join(", ")}`) : null),
        h("td", { class: "small muted" }, s.exp + (s.source && s.exp === "E7" ? ", before D34" : "")),
        h("td", { class: "n" }, f2(s.iou)), h("td", { class: s.correct ? "ok" : "bad" }, s.correct ? "right" : "wrong"));
      const pick = () => { RX.sel = s.id; rcShowRow(i); };
      tr.addEventListener("click", pick); tr.addEventListener("keydown", e => e.key === "Enter" && pick());
      tbody.append(tr);
    }
  }
  const table = h("div", { class: "scroll systbl-w", tabindex: 0, role: "group", "aria-label": "Every system on this question" }, h("table", { class: "tbl systbl" },
    h("thead", {}, h("tr", {}, h("th", {}, "System"), h("th", {}, "Run"), h("th", { class: "n" }, "IoU"), h("th", {}, "At 0.5"))), tbody));
  const codeWrap = h("div", { class: "two-code" }, h("p", { class: "muted small" }, "Loading the program"));
  $("#r-detail").replaceChildren(...[
    h("h2", { class: "expr" }, `“${r.query}”`),
    h("div", { style: "display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px" },
      h("span", { class: "tag" }, r.split_label), h("span", { class: "tag" }, `question ${r.index}`), r.ref_id != null ? h("span", { class: "tag" }, `object ${r.ref_id}`) : null),
    rail,
    reg ? h("div", { class: "x-act" }, h("a", { class: "btn sm primary", href: `#how?sys=guard&row=${RX.split}:${r.index}` }, "Run it in the simulator"), h("a", { class: "btn sm", href: `#how?sys=guard&row=${RX.split}:${r.index}&view=cmp` }, "Side by side"), linkBtn()) : h("div", { class: "x-act" }, linkBtn()),
    dec,
    h("div", { class: "detail-grid rc" }, h("div", {}, st), h("div", {}, h("h3", {}, "Every system on this question"), h("p", { class: "small muted", style: "margin:2px 0 8px" }, "Select a line to draw its box and show its program."), table)),
    codeWrap,
    h("p", { class: "note" }, "An answer is right when its overlap (IoU) with the benchmark’s box is 0.5 or more. Programs marked “before D34” ran before an execution mistake was fixed; the reported tables use the runs after the fix (E18).")].filter(Boolean));
  if (sel.kind === "program" || sel.kind === "specguard") {
    const p = await api(`/api/refcoco/program/${RX.split}/${i}/${sel.id}`);
    if (RX.cur !== i) return;
    codeWrap.replaceChildren(
      codeBlock(`Program: ${sel.label}`, p.program || "(not archived)", sel.cond ? `Prompt ${sel.cond.toUpperCase()}` : ""),
      p.test ? codeBlock("Property test for this sentence", p.test, sel.test_outcome ? `Outcome on this program: ${sel.test_outcome}` : "Written from the sentence alone. Its outcome is on the Spec-Guard line of the same program.") : h("div"));
  } else codeWrap.replaceChildren(h("p", { class: "muted small" }, sel.kind === "vlm" ? "Qwen3-VL-8B answers directly; there is no program." : "The detector’s best box for the whole sentence; there is no program."));
}

/* ------------------------------------------------------------------ best result per model */
function bestMatrix(bm) {
  if (!bm) return null;
  const cols = bm.columns, scored = bm.models.filter(m => Object.keys(m.best).length);
  const head1 = h("tr", {}, h("th", { rowspan: 2 }, "Model"),
    h("th", { colspan: 3, class: "grp" }, "OpenRef, F1 at IoU 0.5"), h("th", { colspan: 5, class: "grp" }, "RefCOCO family, accuracy at IoU 0.5"));
  const head2 = h("tr", {}, ...cols.map(c => h("th", { class: "n" }, c.label.replace("OpenRef, ", ""))));
  const body = h("tbody", {}, ...scored.map(m => h("tr", {},
    h("th", { scope: "row" }, h("div", { class: "mname" }, m.name), h("div", { class: "mfam" }, m.family)),
    ...cols.map(c => {
      const b = m.best[c.id];
      if (!b) return h("td", { class: "mx empty" }, "not run");
      const top = Math.abs(b.value - bm.column_max[c.id]) < 1e-9;
      const td = h("td", { class: `mx${top ? " top" : ""}`, style: `--v:${(b.value / 100).toFixed(3)}`, tabindex: 0 },
        h("div", { class: "mv num" }, f2(b.value)), h("div", { class: "mc" }, b.config.split(" (")[0].split(":")[0]), top ? h("span", { class: "sr" }, "best in this column") : null);
      hover(td, `<b>${esc(m.name)}</b>, ${esc(c.label)}<br>${f2(b.value)}: ${esc(b.config)}<br><span style="opacity:.75">best of ${b.n_configs} archived configuration${b.n_configs > 1 ? "s" : ""}; ${esc(b.source)}</span>`);
      return td;
    }))));
  return h("figure", { class: "chart anchor", id: "res-best" },
    h("figcaption", {}, h("h2", { class: "p-h" }, "Best result of every model"), h("span", { class: "src" }, "e17, e18_e7, e23, e24, e28, e29, phase2a_qwen3vl")),
    h("p", { class: "note", style: "margin:0 0 14px" }, "Each cell is the model’s highest archived score on that split and names the configuration that reached it: the program alone (any prompt, either stack), the OpenRef router it writes for, or Spec-Guard built on its programs. The highest value of each column has a dark outline. Point at a cell for its source."),
    h("div", { class: "scroll" }, h("table", { class: "matrix" }, h("thead", {}, head1, head2), body)),
    h("p", { class: "note" }, "The detectors appear alone, as the corrected baseline B0. Spec-Guard on C1 programs is not counted for a code model: every C1 program fails, so that score is the detector’s own. Empty cells were not run (Yi-Coder-9B: scope of E7, D27). SigLIP 2, Depth Anything V2, CLIP and MiDaS are components inside programs and have no standalone score; see the Models page."));
}

const PLACE = { "Qwen2.5-Coder-7B-Instruct": "Router, blocks 2 and 6. Also tried in block 3 of Spec-Guard.", "DeepSeek-Coder-V2-Lite-Instruct": "Spec-Guard, block 3, and the property test of block 7. Also tried in block 6 of the router.", "Yi-Coder-9B-Chat": "Spec-Guard, block 3, in the comparison of code models.",
  "Qwen3-VL-8B-Instruct": "In neither figure. It gets the same picture and sentence and answers directly.", "SAM 3": "Perception API of both: find() and exists(). Block 9 of Spec-Guard.", "GLIP-L": "The same place in the older stack.",
  "SigLIP 2 So400m patch14-384": "Perception API of Spec-Guard: verify_property() and best_text_match().", "Depth Anything V2 Large": "Perception API of Spec-Guard: compute_depth().", "CLIP ViT-L/14": "The place of SigLIP 2 in the older stack.", "MiDaS DPT hybrid": "The place of Depth Anything V2 in the older stack." };
const S_MODELS = { inited: false };
async function initModels() {
  if (S_MODELS.inited) return;
  S_MODELS.inited = true;
  const R = S.summary || (S.summary = await api("/api/summary"));
  const bm = R.by_model, cols = Object.fromEntries(bm.columns.map(c => [c.id, c]));
  const grid = $("#models");
  const fams = [["Code models, which write the programs", m => m.family === "Code model"], ["Vision-language model, the comparison", m => m.family.startsWith("Vision")],
    ["Detectors, behind find() and the fallback", m => m.family.startsWith("Detector")], ["Other parts of the perception API", m => m.component]];
  for (const [title, test] of fams) {
    const ms = bm.models.filter(test);
    grid.append(h("h2", { class: "sec-h" }, title));
    grid.append(h("div", { class: `mcards n${ms.length}` }, ...ms.map(m => {
      const best = Object.entries(m.best).sort((a, b) => b[1].value - a[1].value);
      return h("article", { class: "mcard panel" },
        h("div", { class: "mtop" }, h("span", { class: "tag" }, m.family), h("span", { class: "small muted" }, m.used)),
        h("h3", {}, m.name), h("code", { class: "small muted" }, m.hf),
        h("p", {}, m.role), PLACE[m.name] ? h("p", { class: "place" }, h("b", {}, "Place in the figures. "), PLACE[m.name]) : null,
        best.length ? h("table", { class: "tbl mini" }, h("tbody", {}, ...best.map(([cid, b]) => {
          const top = Math.abs(b.value - bm.column_max[cid]) < 1e-9;
          return h("tr", {}, h("td", {}, cols[cid].label, h("div", { class: "small muted" }, b.config)),
            h("td", { class: "n" }, h("b", { class: `num${top ? " topv" : ""}` }, f2(b.value)), top ? h("div", { class: "small topn" }, "best here") : null));
        }))) : h("p", { class: "small muted" }, "Called by the programs. Its effect is inside every program result, so it has no score of its own."));
    })));
  }
}

/* ------------------------------------------------------------------ results */
const SERIES = ["var(--t)", "var(--p)", "var(--vlm)"];
async function initResults() {
  if (S.inited.results) return;
  S.inited.results = true;
  const R = S.summary || (S.summary = await api("/api/summary"));
  const box = $("#res");
  const hd = R.headline;
  box.append(
    h("div", { class: "panel pad" }, bestMatrix(R.by_model)),
    h("h2", { id: "res-or", class: "sec-h" }, "OpenRef"),
    h("p", { class: "sec-p" }, `The router scores ${f2(hd.router_all)} F1 on all ${hd.n_all.toLocaleString("en")} questions, against ${f2(hd.s1_all)} for Qwen3-VL-8B, and ${f2(hd.router_para)} on reworded counting questions, where the generated programs alone score ${f2(hd.c5g_para)}. Qwen3-VL-8B is ahead on single objects. `,
      R.phase2b && R.phase2b.natural ? `The lead on counting belongs to the wording of this benchmark: on ${R.phase2b.natural.n} counting sentences written by people the router is right on ${f2(R.phase2b.natural.acc.router)}%, below the detector alone at ${f2(R.phase2b.natural.acc.b0)}% (E38).` : ""),
    h("div", { class: "panel pad" }, barChart(R.by_type)),
    h("div", { class: "panel pad" }, mainTable(R)),
    h("div", { class: "panel pad anchor", id: "res-diff" }, forest(R.comparisons)),
    h("div", { class: "panel pad anchor", id: "res-hyp" }, h("figure", { class: "chart" },
      h("figcaption", {}, h("h3", {}, "Registered hypotheses, E24 to E29"), h("span", { class: "src" }, "results/e24, e25, e27, e28, e29")),
      h("p", { class: "note", style: "margin:0 0 12px" }, `Each one was written down before its test run. ${R.hypotheses.filter(x => x.holds).length} of ${R.hypotheses.length} hold; the falsified ones stay in the record. Those of E30 to E38 are on the `, h("a", { href: "#findings?at=fx-hyp" }, "Findings page"), "."),
      h("div", { class: "hyps" }, ...R.hypotheses.map(x => h("div", { class: "hyp" },
        h("span", { class: `tag ${x.holds ? "ok" : "warn"}` }, x.holds ? "Holds" : "Falsified"),
        h("span", {}, h("b", {}, x.exp), " ", hypName(x.name))))))),
    h("div", { class: "cols2" }, h("div", { class: "panel pad" }, latency(R.latency_s)), h("div", { class: "panel pad" }, routeShare(R.route_share))),
    h("div", { class: "panel pad anchor", id: "res-pub" }, published(R.published)),
    ...refcocoResults(R.refcoco, R.refcoco_controls).filter(Boolean)
  );
  subnav("#nav-results", "results", [["res-best", "Best per model"], ["res-or", "OpenRef"], ["res-diff", "Intervals"], ["res-hyp", "Hypotheses"], ["res-pub", "Published numbers"], ["res-rc", "RefCOCO family"], ...($("#res-ctl") ? [["res-ctl", "Controls"]] : [])]);
}
const RAMP = ["#a7d8d1", "#5db8ac", "#1f978a", "#0b6a61"];
function refcocoResults(rc, controls) {
  if (!rc) return [];
  const reg = rc.specguard.filter(x => x.generator.startsWith("DeepSeek-Coder-V2-Lite") && (x.exp === "E23" || x.generator.endsWith("C5")));
  const steps = [["program", "Program alone"], ["rule", "G4, whole picture"], ["proptest", "Property test"], ["both", "Spec-Guard, both checks"]];
  const W = 980, left = 160, right = 40, bh = 13, gap = 3, gpad = 22, pw = W - left - right;
  const svg = h("svg", { class: "ch", role: "img", "aria-label": "Spec-Guard ablation on RefCOCO splits" });
  let y = 10;
  for (const r of reg) {
    svg.append(h("text", { class: "lab", x: left - 12, y: y + (bh + gap) * 2 + 2, "text-anchor": "end" }, r.split));
    steps.forEach(([k, lab], j) => {
      const v = r[k], w = Math.max(2, pw * v / 100), yy = y + j * (bh + gap);
      const m = h("g", { class: "m" }, h("rect", { class: "mark", x: left, y: yy, width: w, height: bh, rx: 4, style: `fill:${RAMP[j]}` }),
        h("rect", { class: "hit", x: left, y: yy - 1, width: pw, height: bh + 2 }));
      if (j === 3) m.append(h("text", { class: "val", x: left + w + 6, y: yy + bh - 2 }, f2(v, 1)));
      hover(m, `<b>${esc(r.split)}, ${esc(r.exp)}</b><br>${esc(lab)}: ${f2(v)}`);
      svg.append(m);
    });
    const yb = y + 4 * (bh + gap) - gap;
    const tick = (v, col, name) => { if (v == null) return; const x = left + pw * v / 100;
      const g = h("g", { class: "m" }, h("line", { x1: x, x2: x, y1: y - 3, y2: yb + 3, style: `stroke:${col};stroke-width:2.5` }), h("rect", { class: "hit", x: x - 5, y: y - 3, width: 10, height: yb - y + 6 }));
      hover(g, `<b>${esc(r.split)}</b><br>${name}: ${f2(v)}`); svg.append(g); };
    tick(r.b0, "var(--ink)", "Detector only (B0)"); tick(r.qwen3vl, "var(--vlm)", "Qwen3-VL-8B");
    y += 4 * (bh + gap) + gpad;
  }
  const yb = y - gpad + 6;
  for (const t of [0, 25, 50, 75, 100]) { const x = left + pw * t / 100; svg.prepend(h("line", { class: "gl", x1: x, x2: x, y1: 0, y2: yb })); svg.append(h("text", { x, y: yb + 16, "text-anchor": "middle" }, t)); }
  svg.setAttribute("viewBox", `0 0 ${W} ${yb + 24}`);
  const chart = h("figure", { class: "chart" },
    h("figcaption", {}, h("h3", {}, "Spec-Guard on RefCOCO: what each check adds"), h("span", { class: "src" }, "results/e23 and e24 result files")),
    h("div", { class: "legend" }, ...steps.map(([, n], j) => h("span", {}, h("i", { style: `background:${RAMP[j]}` }), n)),
      h("span", {}, h("i", { style: "background:var(--ink);width:3px" }), "detector only (B0)"), h("span", {}, h("i", { style: "background:var(--vlm);width:3px" }), "Qwen3-VL-8B")),
    h("div", { class: "scroll" }, h("div", { style: "min-width:640px" }, svg)), h("p", { class: "note" }, "Accuracy at IoU 0.5 with C5 programs of DeepSeek-Coder-V2-Lite. testA is E23; testB is E24, the confirmation on splits never used before. Spec-Guard closes most of the gap between the program and the detector-only baseline but stays below it on RefCOCO; Qwen3-VL-8B remains far ahead. Point at a bar for its value."));
  const sgT = h("figure", { class: "chart" }, h("figcaption", {}, h("h3", {}, "Spec-Guard, every cell"), h("span", { class: "src" }, "results/e23, results/e24")),
    h("div", { class: "scroll" }, h("table", { class: "tbl" },
      h("thead", {}, h("tr", {}, ...["Run", "Split", "Generator", "Program", "G4", "Property test", "Both", "Both minus B0 (95% CI)", "B0"].map((x, i) => h("th", { class: i > 2 ? "n" : "" }, x)))),
      h("tbody", {}, ...rc.specguard.map(r => h("tr", { class: r.exp === "E24" && r.generator.endsWith("Lite, C5") ? "me" : "" },
        h("td", {}, r.exp), h("td", {}, r.split), h("td", {}, r.generator), ...["program", "rule", "proptest", "both"].map(k => h("td", { class: "n" }, f2(r[k]))),
        h("td", { class: "n" }, r.both_minus_b0 ? `${sg(r.both_minus_b0[0])} (${sg(r.both_minus_b0[1])}, ${sg(r.both_minus_b0[2])})` : "n/a"), h("td", { class: "n" }, f2(r.b0))))))),
    h("p", { class: "note" }, "Highlighted: the registered system on the confirmation splits. Cluster bootstrap over ref_id, 10,000 draws, seed 4."));
  const mainT = h("figure", { class: "chart" }, h("figcaption", {}, h("h3", {}, "C5 programs against their own detector and Qwen3-VL-8B"), h("span", { class: "src" }, "results/e18_e7, results/e20, results/phase2a_qwen3vl")),
    h("div", { class: "scroll" }, h("table", { class: "tbl" },
      h("thead", {}, h("tr", {}, ...["Stack", "Split", "Generator", "Program", "Program minus B0 (95% CI)", "Whole picture (%)", "With G4", "G4 minus B0 (95% CI)", "B0", "Qwen3-VL-8B"].map((x, i) => h("th", { class: i > 2 ? "n" : "" }, x)))),
      h("tbody", {}, ...rc.main.map(r => h("tr", {}, h("td", {}, r.stack), h("td", {}, r.split), h("td", {}, r.generator), h("td", { class: "n" }, f2(r.program)),
        h("td", { class: "n" }, `${sg(r.program_minus_b0[0])} (${sg(r.program_minus_b0[1])}, ${sg(r.program_minus_b0[2])})`), h("td", { class: "n" }, f2(r.whole_image_pct)),
        h("td", { class: "n" }, f2(r.g4)), h("td", { class: "n" }, r.g4_minus_b0 ? `${sg(r.g4_minus_b0[0])} (${sg(r.g4_minus_b0[1])}, ${sg(r.g4_minus_b0[2])})` : "n/a"),
        h("td", { class: "n" }, f2(r.b0)), h("td", { class: "n" }, f2(r.qwen3vl))))))),
    h("p", { class: "note" }, "Program: post-D34 execution (E18). B0: the detector’s top detection for the full expression (E14, D33). Same values as results/tables/phase2b_main.md."));
  const ladT = h("figure", { class: "chart" }, h("figcaption", {}, h("h3", {}, "Prompt specification ladder, C1 to C5"), h("span", { class: "src" }, "results/e18_e7/*_compare.json")),
    h("div", { class: "scroll" }, h("table", { class: "tbl" },
      h("thead", {}, h("tr", {}, ...["Stack", "Split", "Generator", "C1", "C2", "C3", "C4", "C5", "B0"].map((x, i) => h("th", { class: i > 2 ? "n" : "" }, x)))),
      h("tbody", {}, ...rc.ladder.map(r => {
        const vals = ["c1", "c2", "c3", "c4", "c5"].map(k => r[k]).filter(v => v != null), best = Math.max(...vals);
        return h("tr", {}, h("td", {}, r.stack), h("td", {}, r.split), h("td", {}, r.generator),
          ...["c1", "c2", "c3", "c4", "c5"].map(k => h("td", { class: "n" }, r[k] == null ? "not run" : r[k] === best ? h("b", {}, f2(r[k])) : f2(r[k]))), h("td", { class: "n" }, f2(r.b0)));
      })))),
    h("p", { class: "note" }, "C1 lists the tools, C2 adds what to return, C3 the distance tools, C4 when to use them, C5 to pass the whole description to find(). The best level of each line is bold. Accuracy at IoU 0.5 after the D34 execution fix."));
  const okC = (controls || []).filter(c => c.passed).length;
  const ctl = controls && controls.length ? h("figure", { class: "chart" }, h("figcaption", {}, h("h3", {}, "Control: the published accuracies come out again from the stored answers"), h("span", { class: "src" }, "E18, E23, E24")),
    h("p", { class: "note", style: "margin:0 0 6px" }, `Every accuracy is computed a second time from the single answers that the explorer shows. ${okC} of ${controls.length} are identical to the archived value.`),
    h("details", { class: "src-d" }, h("summary", {}, `Show all ${controls.length} checks`), h("div", { class: "scroll" }, h("table", { class: "tbl" }, h("thead", {}, h("tr", {}, h("th", {}, "Check"), h("th", { class: "n" }, "Archived"), h("th", { class: "n" }, "Recomputed"), h("th", {}, "Result"))),
      h("tbody", {}, ...controls.map(c => h("tr", {}, h("td", {}, c.check), h("td", { class: "n" }, f2(c.archived)), h("td", { class: "n" }, f2(c.recomputed)),
        h("td", {}, h("span", { class: `tag ${c.passed ? "ok" : "warn"}` }, c.passed ? "identical" : "differs"))))))))) : null;
  const best = rc.specguard.find(x => x.exp === "E24" && x.split === "RefCOCO testB" && x.generator.endsWith("Lite, C5"));
  return [h("h2", { id: "res-rc", class: "sec-h" }, "RefCOCO, RefCOCO+ and RefCOCOg"),
    h("p", { class: "sec-p" }, best ? `On RefCOCO testB the checks lift the generated program from ${f2(best.program)}% to ${f2(best.both)}%. The detector alone reaches ${f2(best.b0)}%, so the checks close most of the gap to the detector and do not pass it.` : ""),
    h("div", { class: "panel pad" }, chart), h("div", { class: "panel pad" }, sgT), h("div", { class: "panel pad" }, mainT), h("div", { class: "panel pad" }, ladT), ctl ? h("div", { class: "panel pad anchor", id: "res-ctl" }, ctl) : null];
}

function hypName(k) {
  const m = { c5g: "C5-G", c5o: "C5-O", s1: "S1", s3: "S3", s3n: "S3-N", ds: "DeepSeek", q7: "Qwen-7B", b0: "detector", proptest: "property test",
    refcoco: "RefCOCO", refcocop: "RefCOCO+", para: "paraphrase", c1: "C1", c5: "C5" };
  const [id, ...rest] = k.split("_");
  return `${id}: ` + rest.map(w => m[w] || w).join(" ");
}
function barChart(bt) {
  const W = 980, left = 170, right = 50, bh = 15, gap = 3, gpad = 20, pw = W - left - right;
  const svg = h("svg", { class: "ch", role: "img", "aria-label": "F1 by query type for three systems" });
  let y = 8;
  for (const t of [0, 25, 50, 75, 100]) svg.append(h("line", { class: "gl", x1: left + pw * t / 100, x2: left + pw * t / 100, y1: 0, y2: 1 }));
  const gl = $$("line", svg);
  for (const [g, gname] of bt.groups) {
    svg.append(h("text", { class: "lab", x: left - 12, y: y + (bh + gap) * 1.5 + 4, "text-anchor": "end" }, gname));
    bt.series.forEach((s, k) => {
      const v = s.values[g], w = Math.max(2, pw * v / 100), yy = y + k * (bh + gap);
      const m = h("g", { class: "m" }, h("rect", { class: "mark", x: left, y: yy, width: w, height: bh, rx: 4, style: `fill:${SERIES[k]}` }),
        h("rect", { class: "hit", x: left, y: yy - 1, width: pw, height: bh + 2 }));
      if (k === 0) m.append(h("text", { class: "val", x: left + w + 6, y: yy + bh - 3 }, f2(v, 1)));
      hover(m, `<b>${esc(s.name)}</b><br>${esc(gname)}: ${f2(v)} F1`);
      svg.append(m);
    });
    y += 3 * (bh + gap) + gpad;
  }
  const yb = y - gpad + 6;
  gl.forEach((l, i) => { l.setAttribute("y2", yb); svg.append(h("text", { x: l.getAttribute("x1"), y: yb + 16, "text-anchor": "middle" }, [0, 25, 50, 75, 100][i])); });
  svg.append(h("line", { class: "base", x1: left, x2: left, y1: 0, y2: yb }));
  svg.setAttribute("viewBox", `0 0 ${W} ${yb + 24}`);
  return h("figure", { class: "chart" },
    h("figcaption", {}, h("h3", {}, "F1 by query type"), h("span", { class: "src" }, bt.source)),
    h("div", { class: "legend" }, ...bt.series.map((s, k) => h("span", {}, h("i", { style: `background:${SERIES[k]}` }), s.name))),
    h("div", { class: "scroll" }, h("div", { style: "min-width:640px" }, svg)), h("p", { class: "note" }, "Point at a bar for its value. The router’s values are labelled; all values are in the table below."));
}
function mainTable(R) {
  const cols = [["ordinal", "Ordinal"], ["para", "Paraphrased"], ["multi", "Multi"], ["single", "Single"], ["all", "All"]];
  const ob = R.oracle_bound_not_accuracy;
  return h("figure", { class: "chart" },
    h("figcaption", {}, h("h3", {}, "OpenRef test, F1 at IoU 0.5"), h("span", { class: "src" }, "results/e28, e29 and e27 result files")),
    h("div", { class: "scroll" }, h("table", { class: "tbl" },
      h("thead", {}, h("tr", {}, h("th", {}, "System"), h("th", {}, "Experiment"), ...cols.map(([, n]) => h("th", { class: "n" }, n)))),
      h("tbody", {}, ...R.main_table.map((r, i) => h("tr", { class: i === 0 ? "me" : "" }, h("td", {}, r.system, r.note ? h("div", { class: "small muted" }, r.note) : null),
        h("td", { class: "muted" }, r.exp), ...cols.map(([k]) => h("td", { class: "n" }, r[k] === null || r[k] === undefined ? "n/a" : f2(r[k])))))))),
    h("p", { class: "note" }, `Paraphrased: mean over the four paraphrases P1 to P4 of each ordinal expression. An oracle that picks the better route for every row would reach ${f2(ob.all_template_rows)} on all rows and ${f2(ob.ordinal_paraphrase)} on paraphrases; this is an upper bound, not an accuracy.`));
}
function forest(comps) {
  const lo = Math.min(0, ...comps.map(c => c.ci95[0])) - 3, hi = Math.max(0, ...comps.map(c => c.ci95[1])) + 3;
  const W = 980, left = 470, rh = 27, pw = W - left - 20, X = d => left + pw * (d - lo) / (hi - lo);
  const H = 30 + rh * comps.length;
  const svg = h("svg", { class: "ch", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Paired differences with 95% intervals" });
  for (let t = Math.ceil(lo / 10) * 10; t <= hi; t += 10) {
    svg.append(h("line", { class: t === 0 ? "zero" : "gl", x1: X(t), x2: X(t), y1: 18, y2: H - 6 }),
      h("text", { x: X(t), y: 12, "text-anchor": "middle" }, t === 0 ? "0" : sg(t, 0)));
  }
  comps.forEach((c, i) => {
    const y = 34 + i * rh, [a, b] = c.ci95;
    const col = a > 0 ? "var(--t)" : b < 0 ? "var(--vlm)" : "var(--ink-3)";
    const name = c.name.replace(/ \((no direction predicted|no direction)\)/, "");
    const g = h("g", { class: "m" },
      h("text", { class: "lab", x: left - 14, y: y + 4, "text-anchor": "end" }, `${c.exp}  ${name}`),
      h("line", { x1: X(a), x2: X(b), y1: y, y2: y, style: `stroke:${col};stroke-width:2.5;stroke-linecap:round` }),
      h("circle", { class: "mark", cx: X(c.diff), cy: y, r: 5.5, style: `fill:${col}` }),
      h("rect", { class: "hit", x: 0, y: y - rh / 2, width: W, height: rh }));
    hover(g, `<b>${esc(c.exp)}: ${esc(c.name)}</b><br>${sg(c.diff)} points, 95% interval ${sg(a)} to ${sg(b)}<br>n ${c.n}; ${f2(c.a)} against ${f2(c.b)}`);
    svg.append(g);
  });
  return h("figure", { class: "chart" },
    h("figcaption", {}, h("h3", {}, "Paired differences with 95% intervals"), h("span", { class: "src" }, "results/e28 and e29 result files")),
    h("div", { class: "legend" }, h("span", {}, h("i", { style: "background:var(--t)" }), "interval above zero"),
      h("span", {}, h("i", { style: "background:var(--vlm)" }), "interval below zero"), h("span", {}, h("i", { style: "background:var(--ink-3)" }), "interval includes zero")),
    h("div", { class: "scroll" }, h("div", { style: "min-width:760px" }, svg)),
    h("p", { class: "note" }, "Paired bootstrap over samples, 10,000 draws, seed 4. Comparisons marked as having no predicted direction are reported, not tested."));
}
function latency(lat) {
  const rows = Object.entries(lat), mx = Math.max(...rows.map(r => r[1]));
  return h("figure", { class: "chart" }, h("figcaption", {}, h("h3", {}, "Latency recorded in E28"), h("span", { class: "src" }, "results/e28/e28_results.json")),
    h("div", { class: "wf", style: "grid-template-columns:minmax(140px,1.4fr) 1fr 64px" }, ...rows.flatMap(([k, v]) => [h("span", { class: "small" }, k),
      h("span", { class: "tr" }, h("i", { class: /template exec/.test(k) ? "t" : /S1/.test(k) ? "vlm" : /C5-G/.test(k) ? "p" : "", style: `left:0;width:${(100 * v / mx).toFixed(1)}%` })),
      h("span", { class: "r" }, `${f2(v, 3)} s`)])),
    h("p", { class: "note" }, "Seconds per call, descriptive, from the batch runs of the experiments. "));
}
function routeShare(rs) {
  return h("figure", { class: "chart" }, h("figcaption", {}, h("h3", {}, "Questions sent to the template program"), h("span", { class: "src" }, "results/e28/e28_results.json")),
    h("table", { class: "tbl" }, h("thead", {}, h("tr", {}, h("th", {}, "Subset"), h("th", { class: "n" }, "Route T"), h("th", { class: "n" }, "Questions"))),
      h("tbody", {}, ...Object.entries(rs).map(([k, [a, b]]) => h("tr", {}, h("td", {}, k), h("td", { class: "n" }, a), h("td", { class: "n" }, b))))),
    h("p", { class: "note" }, "“As registered” is the route before E28 amendment 1 (the query-preservation check), which was fixed on the dev split before the test run."));
}
function refcoco(rc) {
  if (!rc || !rc.length) return "";
  return h("figure", { class: "chart" }, h("figcaption", {}, h("h3", {}, "Single-referent setting: Spec-Guard as a fallback on RefCOCO"), h("span", { class: "src" }, "results/e24/e24_results.json")),
    h("div", { class: "scroll" }, h("table", { class: "tbl" },
      h("thead", {}, h("tr", {}, ...["Setting", "Program", "Spec-Guard rule", "Property test", "Both", "Detector only", "n"].map((x, i) => h("th", { class: i ? "n" : "" }, x)))),
      h("tbody", {}, ...rc.map(r => h("tr", {}, h("td", {}, r.setting), ...["program", "rule", "proptest", "both", "b0"].map(k => h("td", { class: "n" }, f2(r[k]))), h("td", { class: "n" }, r.n)))))),
    h("p", { class: "note" }, "Accuracy at IoU 0.5 on testB. When a check fires, the answer falls back to the detector’s top box."));
}
function published(p) {
  if (!p) return "";
  const t = (head, rows) => h("div", { class: "scroll" }, h("table", { class: "tbl" }, h("thead", {}, h("tr", {}, ...head.map((x, i) => h("th", { class: i && i < head.length - 1 ? "n" : "" }, x)))), h("tbody", {}, ...rows)));
  return h("figure", { class: "chart" }, h("figcaption", {}, h("h3", {}, "Numbers other 2026 papers report"), h("span", { class: "src" }, "deploy/published_2026.json")),
    h("p", { class: "note", style: "margin:0 0 12px" }, p.note),
    t(["System, as published", "Ordinal", "Multi", "Single", "Source"], p.openref.map(r => h("tr", {}, h("td", {}, r.system), h("td", { class: "n" }, f2(r.ordinal, 1)), h("td", { class: "n" }, f2(r.multi, 1)), h("td", { class: "n" }, f2(r.single, 1)), h("td", { class: "small muted" }, r.source)))),
    h("div", { style: "height:14px" }),
    t(["System, as published", "RefCOCO testA", "RefCOCO+ testA", "Source"], p.refcoco_testA.map(r => h("tr", {}, h("td", {}, r.system), h("td", { class: "n" }, f2(r.refcoco, 1)), h("td", { class: "n" }, f2(r.refcoco_plus, 1)), h("td", { class: "small muted" }, r.source)))),
    ...(p.grefcoco_testA.some(r => r.pr != null) ? [h("div", { style: "height:14px" }), t(["gRefCOCO testA, as published", "Precision", "No-target accuracy", "Source"], p.grefcoco_testA.filter(r => r.pr != null).map(r => h("tr", {}, h("td", {}, r.system), h("td", { class: "n" }, f2(r.pr, 1)), h("td", { class: "n" }, f2(r.n_acc, 1)), h("td", { class: "small muted" }, r.source))))] : []));
}

/* ------------------------------------------------------------------ every block of the two figures */
const API_D = { "SAM 3": "find() and exists(). facebook/sam3.", "SigLIP 2": "verify_property() and best_text_match(). google/siglip2-so400m-patch14-384.", "Depth Anything V2 Large": "compute_depth() and the comparisons built on it (D26).", Grouping: "group_lines() and order_from(): plain code, no model (E25).", Frozen: "None of these models was trained or changed for this work.", Code: "src/specguard/api/" };
const ARCH_OR = [
  { n: 1, t: "Query input", s: "sentence q and picture I", d: { Role: "A sentence of up to 200 characters and a picture.", Limits: "16 megapixels, 4096 px per side (configs/deploy.yaml)." } },
  { n: 2, t: "Normaliser", s: "q to the fixed-form line ℓ", d: { Role: "Rewrites the sentence into the line the rule parser reads, for example “from left {sixth} column from top {fifth} peach”.", Model: "Qwen2.5-Coder-7B-Instruct, greedy, 48 new tokens.", Prompt: "prompts/e27_normalise.prompt, frozen in E27.", Code: "scripts/e27_normalise.py" } },
  { n: 3, t: "Rule parser", s: "ℓ to the template t", d: { Role: "Reads one or two clauses, in either order, and the object. No model.", Frozen: "The E17 parser with amendment 1 of E27.", Code: "scripts/ordinal_template.py, scripts/e27_rule.py" } },
  { n: 4, t: "Decidable check", s: "is t parsed, and is every clause of it in q?", d: { Yes: "Route T.", No: "Route P.", Why: "The normaliser sometimes adds a position nobody asked for. The comparison with q catches this.", Frozen: "Amendment 1 of E28, fixed on the dev split before the test run.", Code: "scripts/e28_route.py" } },
  { n: 5, t: "Route T", s: "template program by code, no language model", d: { Role: "Builds the program from t: find(object), group_lines, order_from.", Why: "On counting sentences this removes generation errors such as swapped rows and columns (D39).", Code: "scripts/e28_route.py template_program" } },
  { n: 6, t: "Route P", s: "C5-G program by Qwen2.5-Coder-7B", d: { Role: "A language model writes the program for the original sentence q.", Model: "Qwen2.5-Coder-7B-Instruct, greedy, 320 new tokens.", Prompt: "prompts/api_depth_desc_c5g.prompt, frozen in E25.", Recorded: "The static checks G1 and G2 are stored for these programs. On this benchmark they do not change the answer." } },
  { n: "API", t: "Frozen perception API", s: "shared component, not a step", d: { ...API_D, Threshold: "SAM 3 at 0.40, chosen on the OpenRef dev split (results/e17/selection.json).", Sandbox: "Programs run in a restricted namespace: no imports, no files, no network, a time limit (src/specguard/api/executor.py)." } },
  { n: 7, t: "Final answer", s: "the set of boxes B̂, may be empty", d: { Score: "F1 at IoU 0.5, and exact-set accuracy.", Empty: "Nothing found means an empty set. The router says “nothing here” instead of guessing.", Record: "Every stage, every call, the time of each stage and the peak GPU memory, downloadable as JSON on the live page." } }
];
const ARCH_RC = [
  { n: 1, t: "Query input", s: "sentence q and picture I", d: { Role: "One sentence that names a single object (RefCOCO, RefCOCO+, RefCOCOg) and one image." } },
  { n: 2, t: "Prompt specification P", s: "C1 to C5-G, eight levels", d: { "C1 to C5": "The tools; what to return; distance tools; when to use them; pass the whole description to find().", "C5-L, C5-O, C5-G": "Lists of objects; worked counting examples; grouping tools. Used on OpenRef.", Registered: "C5 is the level of the registered system (E24).", Files: "prompts/api*.prompt" } },
  { n: 3, t: "Frozen code LLM", s: "writes the program; never sees I", d: { Registered: "DeepSeek-Coder-V2-Lite-Instruct, greedy, 320 new tokens.", Also: "Qwen2.5-Coder-7B and Yi-Coder-9B on the same grid (E7).", Test: "DeepSeek-Coder-V2-Lite also writes the property test, from q alone, 192 new tokens (prompts/proptest_refcoco.prompt)." } },
  { n: 4, t: "Program z", s: "plain Python, archived for every question", d: { Role: "It may only call the functions of the perception API.", Where: "The Explorer shows every one of them." } },
  { n: 5, t: "Static check", s: "G1, the output contract", d: { Rule: "The text parses, defines execute_command, and can return a region. Read as a syntax tree, before anything runs.", Fails: "The program is not run; block 9 answers.", Specified: "2 November, before any check was measured.", Code: "src/specguard/guard/checks.py g1_fires" } },
  { n: 6, t: "Restricted run", s: "runs z on I and returns b̂", d: { Role: "Restricted namespace: no imports, no files, no network, a time limit.", Threshold: "SAM 3 at 0.30.", "Older stack": "GLIP-L, CLIP ViT-L/14 and MiDaS DPT hybrid, the original ViperGPT tools, for the comparison of stacks (E7, E18).", Code: "src/specguard/api/executor.py" } },
  { n: 7, t: "Result checks", s: "G4 and the property test", d: { G4: "Fails when there is no region, or when b̂ is within 1 px of the whole picture (confirmed on val in E21).", "Property test": "Runs on b̂ only. Every outcome except “pass” rejects the answer (E22, D36).", Rule: "One failure is enough (scripts/e24_analyze.py).", Code: "src/specguard/guard/checks.py g4_fires, scripts/proptest_exec.py" } },
  { n: 8, t: "Final answer", s: "one box: b̂ or b0", d: { Score: "Right when the IoU with the annotated box is 0.5 or more." } },
  { n: 9, t: "Corrected B0 fallback", s: "find(q), top box, no program", d: { Role: "The best SAM 3 box for the whole sentence, taken without a threshold, so there is always one.", Corrected: "The first version kept a threshold and returned the whole picture when nothing passed it (E14, D33)." } },
  { n: "API", t: "Frozen perception API", s: "shared component, not a step", d: API_D }
];
const figLinks = f => [["pdf", "PDF"], ["png", "PNG"], ["svg", "SVG"]].flatMap(([x, t], i) => [i ? ", " : "", h("a", { href: new URL(`figures/${f}.${x}`, import.meta.url).href, download: `${f}.${x}` }, t)]);
async function initHow(params) {
  if (HOW) return HOW.open(params);
  if (S.inited.how) return S.inited.how;
  return (S.inited.how = (async () => {
    const comp = (title, cls, list, fig) => h("div", { class: cls }, h("h3", {}, title), h("p", { class: "small muted fig-dl" }, "Download the figure: ", ...figLinks(fig)), ...list.map(n => h("details", {}, h("summary", { class: n.n === "API" ? "" : `c${n.n}` }, h("i", { class: `num-b ${n.n === "API" ? "api" : ""}` }, n.n), h("b", {}, n.t), h("span", {}, n.s)),
      h("dl", { class: "kv" }, ...Object.entries(n.d).flatMap(([k, v]) => [h("dt", {}, k), h("dd", {}, k === "Code" ? h("code", {}, v) : v)])))));
    $("#how-comp").append(comp("A. Decidable router, seven blocks", "router", ARCH_OR, "fig_route"), comp("B. Spec-Guard, nine blocks", "guard", ARCH_RC, "fig_pipeline"));
    $("#how-words").append(...GLOSSARY.map(([t, d]) => h("div", {}, h("dt", {}, t), h("dd", {}, d))));
    initFilms();
    subnav("#nav-how", "how", [["how-sim", "Simulator"], ["films", "Videos"], ["parts", "Every block"], ["words", "Glossary"]]);
    try {
      const { mountHow } = await import(new URL("sim.js", import.meta.url));
      HOW = await mountHow($("#how-sim"), simEnv(), params);
    } catch (e) { $("#how-sim").replaceChildren(h("p", { class: "notice err" }, `The simulator could not start: ${e.message}`)); }
  })());
}
async function initFilms() {
  const box = $("#how-films"), url = f => new URL(`media/${f}`, import.meta.url).href;
  let V; try { const r = await fetch(url("videos.json")); if (!r.ok) throw 0; V = await r.json(); } catch { $("#films").hidden = true; return; }
  const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
  box.replaceChildren(...V.films.map(f => {
    const v = h("video", { controls: true, preload: "none", playsinline: true, poster: url(f.poster), src: url(f.file), "aria-label": f.title }, ...(f.captions || []).map(([l, n]) => h("track", { kind: "subtitles", srclang: l, label: n, src: url(`${f.key}.${l}.vtt`) })));
    v.addEventListener("play", () => { if (HOW) HOW.stop(); $$("video", box).forEach(x => x !== v && x.pause()); });
    return h("article", { class: "film-c", id: `film-${f.key}` }, v, h("div", {}, h("h3", {}, f.title), h("p", {}, `${f.about} ${mmss(f.seconds)} minutes.`)),
      h("div", { class: "chap", role: "group", "aria-label": "Chapters" }, ...f.chapters.map(c => h("button", { type: "button", onclick: () => { v.currentTime = c.t; v.play(); } }, h("b", {}, mmss(c.t)), c.title))),
      h("details", {}, h("summary", {}, "Read the narration"), ...f.chapters.map(c => h("p", {}, c.text))),
      h("p", { class: "small" }, h("a", { href: url(f.file), download: f.file }, `Download the video (${f.mb} MB)`), ...(f.captions || []).flatMap(([l, n], i) => [i ? ", " : ". Subtitles: ", h("a", { href: url(`${f.key}.${l}.vtt`), download: `${f.key}.${l}.vtt` }, n)])));
  }), h("p", { class: "note", style: "grid-column:1/-1" }, V.note));
}
const GLOSSARY = [
  ["Referring expression", "A phrase that points to something in a picture, such as “the second drink from the left”."],
  ["Visual grounding", "Finding the thing a phrase points to and drawing a box around it."],
  ["Visual program", "A short Python program that answers a question about a picture by calling tools, such as a detector."],
  ["Detector", "A model that draws a box around every object of a given name. Here it is SAM 3; the older stack used GLIP-L."],
  ["Vision-language model (VLM)", "A model that takes a picture and a sentence and answers directly. Qwen3-VL-8B is the one compared here."],
  ["Symbols", "q: the sentence. I: the picture. P: the prompt. z: the program. b̂: the program’s box. b0: the detector’s box. ℓ: the fixed-form line. t: the template read from it. B̂: the set of boxes the router returns."],
  ["Prompt specification", "The fixed instruction text for the code model: the tools, the rules and worked examples. It has eight levels, C1 to C5, C5-L, C5-O and C5-G, and each adds one thing."],
  ["Normaliser", "The block that rewrites a sentence into one fixed pattern a rule can read."],
  ["Decidable check", "A test that always ends in a clear yes or no and needs no model to judge it."],
  ["Frozen", "Used as released. No model was trained or tuned for this work."],
  ["Route T and route P", "T: plain code fills in a template program. P: a language model writes the program."],
  ["G1, G2, G4", "Checks of the specification. G1 reads the program before it runs: can it return a region? G4 looks at the result: is it a real region, and not the whole picture? G2, whether the words of the sentence reach find(), is recorded but not acted on. G3 is specified but not built."],
  ["Property test", "A few yes-or-no questions about the answer, written from the sentence alone. The idea is from PropTest."],
  ["Fallback, B0", "Using the detector’s own best box for the whole sentence when the program’s answer is rejected."],
["IoU", "Overlap of two boxes, from 0 (apart) to 1 (identical). An answer counts as right at 0.5 or more."],
  ["F1", "One score that drops both for missed objects and for extra ones. 100 is perfect."],
  ["OpenRef", "A 2026 benchmark with counting, every-match and single-object questions."],
  ["RefCOCO, RefCOCO+, RefCOCOg", "Standard sets of sentences about everyday photos. RefCOCO+ bans words such as “left”."],
  ["gRefCOCO, Ref-Adv-s", "Sets with sentences that match nothing or several things (gRefCOCO), and with look-alike objects (Ref-Adv-s)."],
  ["E28, D34 and similar", "Numbers of registered experiments (E) and of recorded deviations from the plan (D), so that every figure can be traced."]
];

async function initAbout() {
  if (S.inited.about) return;
  S.inited.about = true;
  const v = S.version || (S.version = await api("/api/version"));
  await loadHealth();
  const hl = S.health, R = S.summary || (S.summary = await api("/api/summary")), P = R.phase2b || {}, hd = R.headline, n0 = x => x.toLocaleString("en");
  const splits = Object.fromEntries((await api("/api/refcoco/splits").catch(() => [])).map(x => [x.key, x.n]));
  const rc = R.refcoco.specguard.find(x => x.exp === "E24" && x.split === "RefCOCO testB" && x.generator.endsWith("Lite, C5")), nat = P.natural, g = P.grefcoco, H = [...R.hypotheses, ...(P.hypotheses || [])];
  const sec = (id, title, lead, ...kids) => [h("h2", { class: "sec-h", id }, title), lead ? h("p", { class: "sec-p" }, lead) : null, ...kids];
  const card = (t, ...ps) => h("div", { class: "panel pad" }, h("h3", {}, t), ...ps.map(p => p.nodeType ? p : h("p", {}, p)));
  /* ---- the work in short; every number is read from the summary */
  const short = h("div", { class: "about" },
    card("The question", "A vision-language model draws a box around “the fifth peach from the top of the sixth column” and gives no reason for it. A visual program does give a reason: it can be read, line by line. But a program written by a language model can run without an error and still be wrong.", "Which of its mistakes can be caught by checks that need no other model to judge them?"),
    card("The approach", "Two systems, built from released models with nothing trained. The decidable router checks the question first: when a rule can read it, plain code writes the program. Spec-Guard checks the program before it runs and its answer afterwards, and lets the detector answer when a check fails.", h("p", {}, h("a", { href: "#how" }, "See both running"), ".")),
    card("What was found", h("ul", { class: "ul" },
      h("li", {}, `OpenRef, ${n0(hd.n_all)} questions: the router scores ${f2(hd.router_all)} F1, Qwen3-VL-8B ${f2(hd.s1_all)}.`, nat ? ` The lead on counting belongs to the wording of that benchmark: on ${nat.n} counting sentences written by people the router is right on ${f2(nat.acc.router)}%, below the detector alone (${f2(nat.acc.b0)}%).` : ""),
      rc ? h("li", {}, `RefCOCO testB, ${n0(splits.refcoco_testB || 0)} sentences: the checks lift the program from ${f2(rc.program)}% to ${f2(rc.both)}%. The detector alone reaches ${f2(rc.b0)}%.`) : null,
      g ? h("li", {}, `gRefCOCO testA: the router says “nothing here” on ${f2(g.testA.scores.router.none.exact_set)}% of the sentences that match nothing, Qwen3-VL-8B on ${f2(g.testA.scores.vlm_e.none.exact_set)}% when told that it may.`, P.absence ? ` Without crashed programs the router’s share is ${f2(P.absence.testA.no_target_acc_errors_excluded)}%.` : "") : null)),
    card("What it does not show", "It does not beat a vision-language model at naming one object, and it is not faster. The full list of limits stands beside the results.", h("p", {}, h("a", { href: "#findings?at=fx-lim" }, "All limits"), " and ", h("a", { href: "#findings?at=fx-fail" }, "every kind of mistake"), "."), "Questions about video are future work."));
  /* ---- data */
  const row = (...c) => h("tr", {}, ...c.map((x, i) => h("td", { class: i === 1 ? "n" : "" }, x)));
  const D = h("div", { class: "panel pad" }, h("div", { class: "scroll" }, h("table", { class: "tbl" }, h("thead", {}, h("tr", {}, h("th", {}, "Test set"), h("th", { class: "n" }, "Questions"), h("th", {}, "What it asks"), h("th", {}, "Source and terms"))), h("tbody", {},
    row("OpenRef, test", n0(hd.n_all), "Counting, every match, one object", "arXiv 2605.25706 (2026). Apache 2.0 on the dataset card."),
    row("OpenRef, reworded", n0(4 * hd.router_minus_c5g_para.n), "The same counting questions in four other wordings", "Written by a fixed grammar for this work (scripts/e27_paraphrase.py), no language model involved."),
    ...[["refcoco_testA", "RefCOCO testA"], ["refcoco_testB", "RefCOCO testB"], ["refcocop_testA", "RefCOCO+ testA"], ["refcocop_testB", "RefCOCO+ testB"], ["refcocog_test", "RefCOCOg test"]].filter(([k]) => splits[k]).map(([k, t]) => row(t, n0(splits[k]), /\+/.test(t) ? "One object, without words such as “left”" : "One object", "Pictures of MS COCO 2014, under the Flickr Terms of Use.")),
    g ? row("gRefCOCO testA and testB", n0(g.testA.n.all + g.testB.n.all), "Nothing, one object or several", "Numbers only. Its pictures and sentences are not published here.") : null,
    P.refadv ? row("Ref-Adv-s", n0(P.refadv.scores.specguard.all.n), "One object among look-alikes", "ICLR 2026. Numbers only.") : null))),
    h("p", { class: "note" }, "testB of RefCOCO and RefCOCO+ was used for the first time in the registered confirmation (E24)."));
  /* ---- files */
  const F = f => new URL(f, import.meta.url).href, gh = "https://github.com/mdhumayun7/spec-guard";
  const file = (t, d, ...links) => h("li", {}, h("div", {}, h("b", {}, t), h("span", {}, d)), h("p", {}, ...links));
  const files = h("ul", { class: "panel files" },
    file("Architecture of Spec-Guard", "Nine numbered blocks, vector drawing.", ...figLinks("fig_pipeline")), file("Architecture of the decidable router", "Seven numbered blocks, vector drawing.", ...figLinks("fig_route")),
    file("Video: both systems, the short version", "Two and a half minutes, narrated in English, with captions.", h("a", { href: F("media/short.mp4"), download: "short.mp4" }, "MP4"), ", ", h("a", { href: F("media/short.hi.vtt"), download: "short.hi.vtt" }, "Hindi subtitles")),
    file("Video: the decidable router", "Narrated in English, with captions.", h("a", { href: F("media/router.mp4"), download: "router.mp4" }, "MP4"), ", ", h("a", { href: F("media/router.hi.vtt"), download: "router.hi.vtt" }, "Hindi subtitles")), file("Video: Spec-Guard", "Narrated in English, with captions.", h("a", { href: F("media/guard.mp4"), download: "guard.mp4" }, "MP4"), ", ", h("a", { href: F("media/guard.hi.vtt"), download: "guard.hi.vtt" }, "Hindi subtitles")),
    file("Code, prompts and archived results", "The scripts of every experiment beside the files they wrote.", h("a", { href: gh, rel: "noopener", target: "_blank" }, "GitHub")),
    file("Register of experiments and of deviations", "What was planned, what was changed and why.", h("a", { href: `${gh}/blob/main/docs/experiments.md`, rel: "noopener", target: "_blank" }, "Experiments"), ", ", h("a", { href: `${gh}/blob/main/docs/deviations.md`, rel: "noopener", target: "_blank" }, "Deviations")));
  /* ---- for a talk or an exam */
  const kit = h("div", { class: "about" },
    card("Handout", "One sheet, two sides: both figures, two worked examples, the main numbers with their limits, and a QR code to this page.", h("p", {}, h("a", { href: F("files/spec_guard_handout.pdf"), download: "spec_guard_handout.pdf" }, "Download the PDF")),
      h("p", { class: "qr" }, h("img", { src: F("files/qr.svg"), alt: "QR code with the address of this page", width: "116", height: "116" }), h("span", {}, "The code alone: ", h("a", { href: F("files/qr.png"), download: "spec_guard_qr.png" }, "PNG"), ", ", h("a", { href: F("files/qr.svg"), download: "spec_guard_qr.svg" }, "SVG"), "."))),
    h("div", { class: "panel pad" }, h("h3", {}, "Without internet"), h("p", {}, STATIC ? "Save a copy in this browser beforehand. Then open the same address in the room, and it works without a connection. Pictures that are not in the copy are replaced by a grey panel." : "The public page can be saved for offline use. This service can also run on a laptop: python deploy/app.py --offline."), h("div", { id: "offline" })),
    h("div", { class: "panel pad wide" }, h("h3", {}, "In front of a projector"), h("p", {}, "“Presenter view” at the top of the page makes everything larger. In the simulator, “Full screen” fills the wall, Space runs or pauses, the arrow keys move one block, and “Play all” runs every example in turn while nobody is at the keyboard.")));
  /* ---- questions */
  const faq = [
    ["Is a model running on this page?", STATIC ? "No. The page has no server behind it. Rules such as the parser, the checks and the counting run in your browser; what the models said is read from archived runs. Every block in the simulator says which of the two it is." : "Yes, on the Live demo page, when a GPU is attached. Everything else reads archived runs."],
    ["Were the examples picked because they look good?", "No. Each example is the first question, in file order, that meets a rule, and the rule is written under it. The simulator also has a Random button, the explorer lists every question, and the Findings page sorts every wrong answer."],
    ["Why not simply use a vision-language model?", "For naming one object, do. Programs are worth it when the answer has to be explained, when counting follows a fixed form of words, or when “nothing here” has to be a possible answer. The overview shows both sides on the same questions."],
    ["What does “decidable” mean here?", "The check always ends with a plain yes or no, and nobody has to trust a model’s opinion for it. It asks whether a rule can read the rewritten question, and whether every part of it is in the original sentence."],
    ["Can I try my own picture?", STATIC ? h("span", {}, "Yes, for counting. A small detector runs in your browser and the router’s own rules do the rest: ", h("a", { href: "#live?at=photo" }, "a picture of your own"), ". It is not the reported system, which needs the code models and SAM 3 on a GPU. The picture stays on your device. The boxes it finds can also be moved by hand in the ", h("a", { href: "#live?at=play" }, "playground"), ".") : "Yes, on the Live demo page. The picture is processed in memory and not written to disk."],
    ["How do I know that the numbers are right?", `The hypotheses were registered before their runs: ${H.length} are listed on this site, and the ${H.filter(x => !x.holds).length} falsified ones are shown like the rest. Every change of plan is in the register of deviations. The explorer’s answers reproduce the published accuracies, and the archived files carry checksums.`]];
  const qa = h("div", { class: "faq" }, ...faq.map(([q, a]) => h("details", {}, h("summary", {}, q), h("p", {}, a))));
  /* ---- technical */
  const tick = s => h("span", { class: `tag ${s === "verified" ? "ok" : /MISMATCH|missing/.test(s) ? "warn" : ""}` }, s);
  const ftable = o => h("table", { class: "tbl" }, h("tbody", {}, ...Object.entries(o).map(([k, s]) => h("tr", {}, h("td", { style: "overflow-wrap:anywhere" }, h("code", { style: "font-size:12.5px" }, k)), h("td", {}, tick(s))))));
  const all = { ...hl.archived_files, ...(hl.archived_files_refcoco || {}) }, cnt = {}; Object.values(all).forEach(x => (cnt[x] = (cnt[x] || 0) + 1));
  const tech = h("div", { class: "about" },
    h("div", { class: "panel pad" }, h("h3", {}, "This copy"), h("dl", { class: "kv", style: "margin-top:10px" },
      h("dt", {}, "Mode"), h("dd", {}, STATIC ? "Public page: archived runs, recorded runs, simulator in the browser" : hl.mode), h("dt", {}, "Version"), h("dd", {}, h("code", {}, v.commit)),
      ...(STATIC ? [] : [h("dt", {}, "GPU"), h("dd", {}, hl.gpu ? hl.gpu.name : "none"), h("dt", {}, "Cold start"), h("dd", {}, hl.cold_start_s ? `${hl.cold_start_s.total_s} s` : "n/a")]),
      h("dt", {}, "Code models"), h("dd", {}, Object.values(v.coders).join(", ")), h("dt", {}, "Comparison"), h("dd", {}, `${v.models.vlm.split("/").pop()}${hl.vlm ? "" : " (not loaded)"}`),
      h("dt", {}, "Prompts"), h("dd", {}, h("code", {}, v.prompts.normaliser), ", ", h("code", {}, v.prompts.program)), h("dt", {}, "Threshold of SAM 3"), h("dd", {}, `${f2(v.tau)} in the router, ${f2(v.refcoco ? v.refcoco.sam3_threshold : .3)} in Spec-Guard`), ...(STATIC ? [] : [h("dt", {}, "Python"), h("dd", {}, v.python)]))),
    h("div", { class: "stack" },
      card("Privacy", STATIC ? "Nothing you type, draw or open leaves your browser. The page loads no fonts, scripts or trackers from other sites." : "Uploaded pictures are processed in memory and never written to disk. The record stays in your browser unless you download it. The page loads nothing from other sites."),
      card("Purpose", "A research prototype that finds objects described in words. It is not a surveillance or identification product, and it is not meant for tracking people."),
      ...(STATIC ? [] : [card("Limits of the service", `Sentences up to ${v.limits.max_query_chars} characters. Pictures up to ${v.limits.max_image_side} px per side and ${(v.limits.max_image_pixels / 1e6).toFixed(0)} megapixels. Time limit ${v.timeout_s} s. One query at a time. The service is reached only through an SSH tunnel.`, h("p", {}, h("a", { href: "/api/docs" }, "Programmatic access"), "."))])),
    h("div", { class: "panel pad wide" }, h("h3", {}, "Archived files"), h("p", {}, `The site reads ${Object.keys(all).length} archived run files. Those with a list of checksums (SHA-256) are compared with it when the site is built; older runs were archived before that rule, and the list says so.`),
      h("div", { class: "tags" }, ...Object.entries(cnt).map(([k, n]) => h("span", { class: `tag ${k === "verified" ? "ok" : /MISMATCH|missing/.test(k) ? "warn" : ""}` }, `${n} ${k}`))), h("details", { class: "src-d" }, h("summary", {}, `Show all ${Object.keys(all).length} files`), ftable(all))));
  $("#about").append(...[
    ...sec("short", "The work in short", null, short),
    ...sec("data", "Test sets", "All results come from public test sets. No model was trained on them, or on anything else, for this work.", D),
    ...sec("files", "Downloads", "The two architecture figures are vector drawings and can be used in a report, a paper or slides.", files),
    ...sec("kit", "For a talk or an exam", null, kit),
    ...sec("cite", "Cite this work", null, h("div", { class: "panel pad", id: "cite-b" })),
    ...sec("faq", "Questions and answers", null, qa),
    ...sec("tech", "Technical details", null, tech)].filter(Boolean));
  renderCite(v);
  if (STATIC) mountOffline($("#offline"), simEnv());
  subnav("#nav-about", "about", [["people", "People"], ["short", "In short"], ["data", "Test sets"], ["files", "Downloads"], ["kit", "For a talk"], ["cite", "Cite"], ["faq", "Questions"], ["tech", "Technical details"]]);
}
function renderCite(v) {
  const year = 2026, txt = `@misc{humayun${year}specguard,\n  author       = {Humayun, MD},\n  title        = {{Spec-Guard}: Specification-Guarded Visual Programs for Referring Expressions},\n  year         = {${year}},\n  howpublished = {\\url{https://mdhumayun7.github.io/spec-guard-demo/}},\n  note         = {Demo and code, commit ${v.commit}. M.Tech dissertation work, SVNIT Surat; supervisor M. A. Zaveri}\n}`;
  const btn = h("button", { type: "button", class: "btn sm" }, "Copy the entry");
  btn.addEventListener("click", async () => { try { await navigator.clipboard.writeText(txt); btn.textContent = "Copied"; } catch { btn.textContent = "Select and copy the text"; } setTimeout(() => (btn.textContent = "Copy the entry"), 1800); });
  $("#cite-b").replaceChildren(h("p", { class: "muted" }, "Every number on this site is read from result files in the public repository, next to the scripts that produced them: ", h("a", { href: "https://github.com/mdhumayun7/spec-guard", rel: "noopener", target: "_blank" }, "github.com/mdhumayun7/spec-guard"), "."),
    h("pre", { class: "cite" }, txt), btn);
}

/* ------------------------------------------------------------------ findings (Phase 2B, comparison with 2026 systems) */
// Every number is read from summary.phase2b (deploy/results.py phase2b_summary), itself read from archived result
// files. gRefCOCO and Ref-Adv-s appear as aggregate numbers only (annotation licences not confirmed).
const PCT = x => `${f2(x)}%`;
function segCtl(label, opts, cur, onPick) {
  const box = h("div", { class: "seg", role: "group", "aria-label": label });
  const draw = v => $$("button", box).forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === v)));
  for (const [v, name] of opts) box.append(h("button", { type: "button", "data-v": v, onclick: () => { draw(v); onPick(v); } }, name));
  draw(cur);
  return box;
}
function hbars({ groups, series, max = 100, unit = "", refs = [], aria }) {
  // grouped horizontal bars; groups: [[key,label,n]], series: [{name,color,values:{key:v}}]
  const W = 900, left = 150, right = 70, bh = 14, gap = 3, gpad = 16, pw = W - left - right;
  const svg = h("svg", { class: "ch", role: "img", "aria-label": aria });
  let y = 8;
  const X = v => left + pw * Math.max(0, v) / max;
  for (const t of [0, 25, 50, 75, 100].filter(t => t <= max)) svg.append(h("line", { class: "gl", x1: X(t), x2: X(t), y1: 0, y2: 1, "data-t": t }));
  const gl = $$("line", svg), gy = {};
  for (const [g, gname, n] of groups) {
    const gh = series.length * (bh + gap);
    gy[g] = [y - 5, y + gh + 2];
    svg.append(h("text", { class: "lab", x: left - 12, y: y + gh / 2 + 2, "text-anchor": "end" }, gname),
      n ? h("text", { x: left - 12, y: y + gh / 2 + 16, "text-anchor": "end" }, `n ${n.toLocaleString("en")}`) : "");
    series.forEach((s, k) => {
      const v = s.values[g], yy = y + k * (bh + gap);
      if (v === undefined || v === null) return;
      const m = h("g", { class: "m" }, h("rect", { class: "mark", x: left, y: yy, width: Math.max(2, X(v) - left), height: bh, rx: 3, style: `fill:${s.color}` }),
        h("text", { class: "val", x: X(v) + 6, y: yy + bh - 3 }, f2(v, 1)),
        h("rect", { class: "hit", x: left, y: yy - 1, width: pw, height: bh + 2 }));
      hover(m, `<b>${esc(s.name)}</b><br>${esc(gname)}: ${f2(v)}${unit}${n ? `<br>n ${n.toLocaleString("en")}` : ""}`);
      svg.append(m);
    });
    y += gh + gpad;
  }
  const yb = y - gpad + 4;
  for (const r of refs) {
    const [ra, rb] = r.group && gy[r.group] ? gy[r.group] : [0, yb];
    const g = h("g", { class: "m" }, h("line", { x1: X(r.v), x2: X(r.v), y1: ra, y2: rb, style: "stroke:var(--ink);stroke-width:1.5;stroke-dasharray:3 3" }),
      h("rect", { class: "hit", x: X(r.v) - 5, y: ra, width: 10, height: rb - ra }));
    hover(g, `<b>${esc(r.name)}</b>: ${f2(r.v, 1)}${unit}<br>${esc(r.source)}<br>Reported by its authors; not the same run.`);
    svg.append(g);
  }
  gl.forEach(l => { l.setAttribute("y2", yb); svg.append(h("text", { x: l.getAttribute("x1"), y: yb + 16, "text-anchor": "middle" }, l.dataset.t)); });
  svg.append(h("line", { class: "base", x1: left, x2: left, y1: 0, y2: yb }));
  svg.setAttribute("viewBox", `0 0 ${W} ${yb + 24}`);
  return svg;
}
const refLegend_ = () => h("span", {}, h("i", { style: "background:none;border-left:2px dashed var(--ink);border-radius:0" }), "published 2026 systems, all rows");
function refNote(refs, src) {
  if (!refs.length) return "";
  return h("p", { class: "note" }, "Dashed lines on the all-rows group, as published by their authors (" + src + "); different runs, not the same rows: " +
    [...refs].sort((a, b) => b.v - a.v).map(r => `${r.name} ${f2(r.v, 1)}`).join("; ") + ".");
}
function legendRow(series, extra = []) {
  return h("div", { class: "legend" }, ...series.map(s => h("span", {}, h("i", { style: `background:${s.color}` }), s.name)), ...extra);
}
function figPanel(title, src, ...kids) {
  return h("div", { class: "panel pad" }, h("figure", { class: "chart" }, h("figcaption", {}, h("h2", { class: "p-h" }, title), h("span", { class: "src" }, src)), ...kids));
}

async function initFindings() {
  if (S.inited.findings) return;
  S.inited.findings = true;
  const R = S.summary || (S.summary = await api("/api/summary"));
  const P = R.phase2b, box = $("#fx");
  if (!P) { box.append(h("p", { class: "muted" }, "This build has no Phase 2B results.")); return; }
  const g = P.grefcoco, ta = g && g.testA.scores, comp = P.components || [], c0 = comp[0], adv = P.refadv;
  const cards = [];
  if (ta) cards.push(h("div", {}, h("div", { class: "fig" }, f2(ta.router.none.exact_set), h("small", {}, "%")),
    h("p", {}, `of the gRefCOCO testA sentences that match nothing are answered “nothing here” by the router; Qwen3-VL-8B does so on ${f2(ta.vlm.none.exact_set)}% with its own prompt and ${f2(ta.vlm_e.none.exact_set)}% when told it may (E30, E33).`)));
  if (c0) cards.push(h("div", {}, h("div", { class: "fig" }, sg(c0.both_minus_program.diff), h("small", {}, "points")),
    h("p", {}, `from the decidable checks over the unchecked program on untouched ${c0.setting} (95% interval ${sg(c0.both_minus_program.ci95[0])} to ${sg(c0.both_minus_program.ci95[1])}); the checks raise the program on every benchmark tested.`)));
  if (c0) cards.push(h("div", {}, h("div", { class: "fig" }, f2(c0.accepted_acc.both), h("small", {}, "%")),
    h("p", {}, `accuracy of the programs the checks accept on ${c0.setting}, at ${f2(c0.coverage.both, 1)}% coverage, against ${f2(c0.accuracy.program)}% for all programs.`)));
  if (adv) cards.push(h("div", {}, h("div", { class: "fig" }, f2(adv.scores.specguard.all["acc@0.5"]), h("small", {}, "%")),
    h("p", {}, `Spec-Guard on the adversarial Ref-Adv-s, against ${f2(adv.scores.qwen3vl.all["acc@0.5"])}% for Qwen3-VL-8B: a vision-language model is far ahead here, and this is stated as a limit.`)));
  box.append(
    h("div", { class: "evidence fx-cards" }, ...cards),
    grefcocoPanel(g, R.published, P.absence),
    refadvPanel(adv, R.published),
    h("div", { class: "panel pad anchor", id: "fx-fail" }, h("h2", { class: "p-h" }, "Where it goes wrong"), h("div", { id: "fails" })),
    selectivePanel(comp, P.note_a),
    costPanel(P.cost),
    h("div", { class: "panel pad anchor", id: "fx-rel" }, h("h2", { class: "p-h" }, "The closest published systems"), h("div", { id: "related" })),
    hypPanel(P.hypotheses),
    limitsPanel(P, R),
    figuresPanel(P.figures));
  subnav("#nav-findings", "findings", [["fx-g", "Nothing there"], ["fx-adv", "Look-alikes"], ["fx-fail", "Where it goes wrong"], ["fx-sel", "What the checks accept"], ["fx-cost", "Cost"], ["fx-rel", "Related systems"], ["fx-hyp", "Hypotheses"], ["fx-lim", "Limits"], ["fx-figs", "Figures"]].filter(([id]) => document.getElementById(id)));
  mountRelated($("#related"), simEnv()).catch(e => $("#related").replaceChildren(h("p", { class: "muted" }, e.message)));
  await mountFails($("#fails"), simEnv()).catch(e => $("#fails").replaceChildren(h("p", { class: "muted" }, e.message)));
}

function grefcocoPanel(g, pub, absence) {
  if (!g) return "";
  const splits = [["testA", "testA"], ["testB", "testB"], ["conf", "train sample (untouched)"]];
  let sp = "testA", met = "exact_set";
  const holder = h("div");
  const SYS = [["router", "Decidable router", "var(--t)"], ["vlm", "Qwen3-VL-8B, prompt S1", "var(--vlm)"], ["vlm_e", "Qwen3-VL-8B, prompt S1E (may answer empty)", "var(--warn)"]];
  const draw = () => {
    const d = g[sp], groups = [["none", "No target", d.n.none], ["single", "One target", d.n.single], ["multiple", "Several targets", d.n.multiple], ["all", "All rows", d.n.all]];
    const series = SYS.filter(([k]) => d.scores[k]).map(([k, n, col]) => ({ name: n, color: col, values: Object.fromEntries(groups.map(([gk]) => [gk, d.scores[k][gk][met]])) }));
    const refs = met === "sample_f1" && sp === "testA" ? (pub && pub.grefcoco_testA || []).filter(p => p.sample_f1 != null).map(p => ({ name: p.system, v: p.sample_f1, source: p.source, group: "all" })) : [];
    holder.replaceChildren(legendRow(series, refs.length ? [refLegend_()] : []),
      h("div", { class: "scroll" }, h("div", { style: "min-width:640px" }, hbars({ groups, series, unit: "%", refs, aria: "gRefCOCO scores by number of targets" }))),
      refNote(refs, "VGE, arXiv 2611.22625, Table 1(a)"),
      d.role === "confirmation" ? h("p", { class: "note" }, "The train sample was never used to design or tune anything; it is where the post hoc combination rule (E32) was confirmed.") : "");
  };
  draw();
  const panel = figPanel("Saying “nothing here”: gRefCOCO, where some sentences match nothing", "results/e32/e32_e33_*_results.json (E30, E32, E33)",
    h("p", { class: "note", style: "margin:0 0 12px" }, "Qwen3-VL-8B almost always draws a box. The router’s program returns an empty answer when the detector finds nothing, so it says “nothing here” far more often. It is behind on sentences with one target: both are shown."),
    h("div", { class: "fx-ctl" }, segCtl("Split", splits, sp, v => { sp = v; draw(); }), segCtl("Metric", [["exact_set", "Exact set (no-target accuracy)"], ["sample_f1", "Sample F1"]], met, v => { met = v; draw(); })),
    holder, h("p", { class: "note" }, "Exact set: every target found and nothing else; on no-target rows this is no-target accuracy. Sample F1 follows VGE (arXiv 2611.22625). S1E was not run on testB."), absence ? h("p", { class: "note" }, `A program that crashes also returns nothing. With those rows left out, the router’s no-target accuracy is ${f2(absence.testA.no_target_acc_errors_excluded)} on testA (${f2(absence.testA.no_target_acc_as_scored)} as scored), ${f2(absence.testB.no_target_acc_errors_excluded)} on testB (${f2(absence.testB.no_target_acc_as_scored)}) and ${f2(absence.conf.no_target_acc_errors_excluded)} on the untouched sample (${f2(absence.conf.no_target_acc_as_scored)}). Post hoc analysis A3.`) : "");
  panel.id = "fx-g";
  return panel;
}

function refadvPanel(adv, pub) {
  if (!adv) return "";
  const subsets = [["all", "All"], ["negation", "With negation"], ["no_negation", "Without"], ["distractors_2_3", "2-3 distractors"],
    ["distractors_4_6", "4-6"], ["distractors_7plus", "7 or more"], ["coco", "COCO images"], ["openimages", "Open Images"]];
  const SYS = [["specguard", "Spec-Guard", "var(--t)"], ["program", "Program alone", "var(--p)"], ["b0", "Detector only (B0)", "var(--ink-3)"], ["qwen3vl", "Qwen3-VL-8B", "var(--vlm)"]];
  let thr = "acc@0.5";
  const holder = h("div");
  const draw = () => {
    const groups = subsets.map(([k, n]) => [k, n, adv.scores.specguard[k].n]);
    const series = SYS.map(([k, n, col]) => ({ name: n, color: col, values: Object.fromEntries(groups.map(([gk]) => [gk, adv.scores[k][gk][thr]])) }));
    const refs = thr === "acc@0.5" ? (pub && pub.refadv_s || []).map(p => ({ name: p.system, v: p.acc50, source: p.source, group: "all" })) : [];
    holder.replaceChildren(legendRow(series, refs.length ? [refLegend_()] : []),
      h("div", { class: "scroll" }, h("div", { style: "min-width:640px" }, hbars({ groups, series, unit: "%", refs, aria: "Ref-Adv-s accuracy by subset" }))),
      refNote(refs, "Ref-Adv repository table, ICLR 2026"));
  };
  draw();
  const panel = figPanel("One object among look-alikes: Ref-Adv-s (ICLR 2026)", "results/e31/e31_results.json (E31)",
    h("p", { class: "note", style: "margin:0 0 12px" }, `The checks lift the program on hard distractors and negation, and fall back to the detector on ${f2(adv.fallback_rate, 1)}% of rows; Qwen3-VL-8B stays far ahead here. This is one of the limits.`),
    h("div", { class: "fx-ctl" }, segCtl("IoU threshold", [["acc@0.5", "IoU 0.5"], ["acc@0.75", "0.75"], ["acc@0.9", "0.9"]], thr, v => { thr = v; draw(); })),
    holder);
  panel.id = "fx-adv";
  return panel;
}

function selectivePanel(comp, noteA) {
  if (!comp.length) return "";
  let k = 0;
  const holder = h("div");
  const RULES = [["all", "All programs", "circle"], ["whole_image_only", "G4 passed", "square"], ["test_only", "Property test passed", "triangle"], ["both", "Both passed, Spec-Guard", "star"]];
  const shape = (s, x, y, r, cls) => s === "circle" ? h("circle", { cx: x, cy: y, r, class: cls }) : s === "square" ? h("rect", { x: x - r, y: y - r, width: 2 * r, height: 2 * r, class: cls })
    : s === "triangle" ? h("path", { d: `M${x},${y - r * 1.2}L${x + r * 1.1},${y + r * .8}L${x - r * 1.1},${y + r * .8}Z`, class: cls })
      : h("path", { d: Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 5 * i - Math.PI / 2, rr = i % 2 ? r * .55 : r * 1.4; return `${i ? "L" : "M"}${x + rr * Math.cos(a)},${y + rr * Math.sin(a)}`; }).join("") + "Z", class: cls });
  const draw = () => {
    const c = comp[k], W = 640, H = 330, l = 56, r = 20, t = 14, b = 44, X = v => l + (W - l - r) * v / 100;
    const ys = [c.accuracy.b0, c.accuracy.program, ...Object.values(c.accepted_acc)], na0 = noteA && noteA[c.setting];
    if (na0) ys.push(na0.b0_acc_accepted);
    const lo = Math.max(0, Math.floor((Math.min(...ys) - 5) / 10) * 10), Y = v => t + (H - t - b) * (1 - (v - lo) / (100 - lo));
    const yt = []; for (let v = lo; v <= 100; v += 10) yt.push(v);
    const svg = h("svg", { class: "ch", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `Accuracy of accepted programs against coverage, ${c.setting}` });
    for (const v of [0, 20, 40, 60, 80, 100]) svg.append(h("line", { class: "gl", x1: X(v), x2: X(v), y1: t, y2: H - b }), h("text", { x: X(v), y: H - b + 18, "text-anchor": "middle" }, v));
    for (const v of yt) svg.append(h("line", { class: "gl", x1: l, x2: W - r, y1: Y(v), y2: Y(v) }), h("text", { x: l - 8, y: Y(v) + 4, "text-anchor": "end" }, v));
    
    svg.append(h("text", { x: (l + W - r) / 2, y: H - 6, "text-anchor": "middle" }, "Programs accepted (coverage, %)"),
      h("text", { x: 14, y: (t + H - b) / 2, transform: `rotate(-90 14 ${(t + H - b) / 2})`, "text-anchor": "middle" }, "Accuracy of accepted programs (%)"));
    const b0 = h("g", { class: "m" }, h("line", { x1: l, x2: W - r, y1: Y(c.accuracy.b0), y2: Y(c.accuracy.b0), style: "stroke:var(--ink-3);stroke-dasharray:4 4" }),
      h("text", { x: W - r - 4, y: Y(c.accuracy.b0) - 6, "text-anchor": "end" }, `detector alone, all rows ${f2(c.accuracy.b0)}`),
      h("rect", { class: "hit", x: l, y: Y(c.accuracy.b0) - 6, width: W - l - r, height: 12 }));
    hover(b0, `<b>Detector only (B0)</b>, every row: ${f2(c.accuracy.b0)}%`);
    svg.append(b0);
    const na = noteA && noteA[c.setting];
    if (na) {
      const m = h("g", { class: "m" }, shape("circle", X(na.accepted_pct), Y(na.b0_acc_accepted), 7, "na"), h("rect", { class: "hit", x: X(na.accepted_pct) - 10, y: Y(na.b0_acc_accepted) - 10, width: 20, height: 20 }));
      hover(m, `<b>Detector alone on the same accepted rows</b>: ${f2(na.b0_acc_accepted)}%<br>accepted programs ${f2(na.program_acc_accepted)}%; difference ${sg(na.program_minus_b0_accepted[0])} (95% interval ${sg(na.program_minus_b0_accepted[1])} to ${sg(na.program_minus_b0_accepted[2])})`);
      svg.append(m);
    }
    for (const [rk, rn, sh] of RULES) {
      const x = rk === "all" ? 100 : c.coverage[rk], y = rk === "all" ? c.accuracy.program : c.accepted_acc[rk];
      const m = h("g", { class: "m" }, shape(sh, X(x), Y(y), 7, rk === "both" ? "sgp" : "pp"), h("rect", { class: "hit", x: X(x) - 10, y: Y(y) - 10, width: 20, height: 20 }));
      hover(m, `<b>${esc(rn)}</b><br>coverage ${f2(x, 1)}%, accuracy ${f2(y)}%`);
      svg.append(m);
    }
    holder.replaceChildren(h("div", { class: "legend" }, ...RULES.map(([, n, sh]) => h("span", {}, h("svg", { viewBox: "0 0 16 16", width: 14, height: 14 }, shape(sh, 8, 8, 5, n.startsWith("Both") ? "sgp" : "pp")), n)),
      h("span", {}, h("i", { style: "background:none;border-top:2px dashed var(--ink-3);border-radius:0;height:0" }), "detector alone, all rows"),
      na ? h("span", {}, h("svg", { viewBox: "0 0 16 16", width: 14, height: 14 }, h("circle", { cx: 8, cy: 8, r: 5, class: "na" })), "detector alone, same accepted rows") : ""),
      h("div", { class: "scroll" }, h("div", { style: "min-width:420px;max-width:760px" }, svg)),
      na ? h("p", { class: "note" }, `Read this with care: on ${c.setting} the detector alone is ${f2(na.b0_acc_accepted)}% on the very rows whose programs the checks accept, against ${f2(na.program_acc_accepted)}% for those programs. The checks select reliable programs; they do not make programs better than the detector.`)
        : h("p", { class: "note" }, "Post hoc decomposition of registered runs (A2)."));
  };
  draw();
  const panel = figPanel("What the checks accept is far more precise", "results/analysis/a1_a2.json (A2, post hoc) and results/e24/e24_results.json",
    h("div", { class: "fx-ctl" }, segCtl("Benchmark", comp.map((c, i) => [String(i), c.setting]), "0", v => { k = +v; draw(); })), holder);
  panel.id = "fx-sel";
  return panel;
}

function costPanel(cost) {
  if (!cost) return "";
  const rows = [];
  const COL = { "Decidable router": "var(--t)", "Spec-Guard": "var(--t)", "Program alone": "var(--p)", "Detector only (B0)": "var(--ink-3)", "Qwen3-VL-8B, S1": "var(--vlm)" };
  for (const [, s] of Object.entries(cost)) for (const [n, v] of Object.entries(s.systems)) rows.push({ set: s.label, metric: s.metric, n, ...v });
  const W = 900, l = 300, r = 110, rh = 30, H = 40 + rh * rows.length, lo = Math.log10(0.2), hi = Math.log10(16), X = v => l + (W - l - r) * (Math.log10(v) - lo) / (hi - lo);
  const svg = h("svg", { class: "ch", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Seconds per query" });
  for (const v of [0.25, 0.5, 1, 2, 4, 8]) svg.append(h("line", { class: "gl", x1: X(v), x2: X(v), y1: 20, y2: H - 10 }), h("text", { x: X(v), y: 14, "text-anchor": "middle" }, `${v} s`));
  let last = null;
  rows.forEach((d, i) => {
    const y = 34 + i * rh;
    if (d.set !== last) { svg.append(h("text", { class: "lab", x: 4, y: y + 4, style: "font-weight:600" }, d.set)); last = d.set; }
    const g = h("g", { class: "m" }, h("text", { class: "lab", x: l - 12, y: y + 4, "text-anchor": "end" }, d.n),
      h("line", { x1: X(d.p10_s), x2: X(d.p90_s), y1: y, y2: y, style: `stroke:${COL[d.n] || "var(--ink-2)"};stroke-width:5;stroke-linecap:round;opacity:.35` }),
      h("circle", { class: "mark", cx: X(d.median_s), cy: y, r: 6, style: `fill:${COL[d.n] || "var(--ink-2)"}` }),
      h("text", { class: "val", x: W - r + 10, y: y + 4 }, `${d.metric === "sample_f1" ? "F1" : "Acc"} ${f2(d.accuracy, 1)}`),
      h("rect", { class: "hit", x: 0, y: y - rh / 2, width: W, height: rh }));
    hover(g, `<b>${esc(d.n)}</b> (${esc(d.set)})<br>median ${f2(d.median_s)} s; 10th to 90th percentile ${f2(d.p10_s)} to ${f2(d.p90_s)} s<br>${d.metric === "sample_f1" ? "sample F1" : "accuracy at IoU 0.5"} ${f2(d.accuracy)}`);
    svg.append(g);
  });
  const panel = figPanel("What it costs: seconds per query on the same rows", "results/analysis/cost_accuracy.json (descriptive)",
    h("p", { class: "note", style: "margin:0 0 12px" }, "Stage timings recorded for every row, one H100 NVL shard, batch 1; the dot is the median, the bar the 10th to 90th percentile. The checked programs are slower than Qwen3-VL-8B in this implementation: nothing had to be trained, but every answer takes longer."),
    h("div", { class: "scroll" }, h("div", { style: "min-width:640px" }, svg)));
  panel.id = "fx-cost";
  return panel;
}

function hypPanel(hyps) {
  if (!hyps || !hyps.length) return "";
  const panel = figPanel("Registered hypotheses, Phase 2B", "results/e30, e31, e32, e35, e36 and e38 result files",
    h("p", { class: "note", style: "margin:0 0 12px" }, "Each was written before its run; a hypothesis holds when the 95% interval lies on the side it names. Falsified ones are shown as prominently as the rest. For E35, H1 and H2 compare each depth model with chance and have no single difference."),
    h("div", { class: "scroll" }, h("table", { class: "tbl" },
      h("thead", {}, h("tr", {}, h("th", {}, "Experiment"), h("th", {}, "Hypothesis"), h("th", {}, "Data"), h("th", { class: "n" }, "Difference"), h("th", { class: "n" }, "95% interval"), h("th", {}, "Verdict"))),
      h("tbody", {}, ...hyps.map(x => h("tr", {}, h("td", {}, h("b", {}, x.exp)), h("td", {}, x.name.replace(/\bvlm_e\b/g, "Qwen3-VL-8B (S1E)").replace(/\bvlm\b/g, "Qwen3-VL-8B (S1)").replace(/\bC\b/g, "rule C"),
        x.post_hoc ? h("span", { class: "tag", style: "margin-left:6px" }, "post hoc on this split") : ""), h("td", { class: "muted" }, x.split),
        h("td", { class: "n" }, x.diff == null ? "see note" : sg(x.diff)), h("td", { class: "n" }, x.ci95 ? `${sg(x.ci95[0])} to ${sg(x.ci95[1])}` : ""),
        h("td", {}, h("span", { class: `tag ${x.holds ? "ok" : "warn"}` }, x.holds ? "Holds" : "Falsified"))))))));
  panel.id = "fx-hyp";
  return panel;
}

function limitsPanel(P, R) {
  const L = [], g = P.grefcoco, c = P.components || [], adv = P.refadv, na = P.note_a, cost = P.cost;
  const nat = P.natural;
  if (nat) L.push(["The lead on counting does not carry over to sentences written by people", `On ${nat.n} counting sentences from RefCOCO and RefCOCOg the router reaches ${f2(nat.acc.router)}, the program alone ${f2(nat.acc.program)} and the detector alone ${f2(nat.acc.b0)}; both registered hypotheses are falsified (E38). On the ${nat.vlm.refcoco_testA.n} of them from RefCOCO testA, Qwen3-VL-8B reaches ${f2(nat.vlm.refcoco_testA.qwen3vl)}.`]);
  if (g) L.push(["Far below Qwen3-VL-8B on single objects", `gRefCOCO testA, one target: sample F1 ${f2(g.testA.scores.router.single.sample_f1)} against ${f2(g.testA.scores.vlm.single.sample_f1)} for Qwen3-VL-8B.`]);
  if (c[0]) L.push(["Spec-Guard below the detector alone on RefCOCO testB", `${f2(c[0].accuracy.both)} against ${f2(c[0].accuracy.b0)}; on RefCOCO+ testB the two are level (${f2(c[1].accuracy.both)} and ${f2(c[1].accuracy.b0)}).`]);
  const e32 = (P.hypotheses || []).find(x => x.exp === "E32" && /H1/.test(x.name) && /untouched/.test(x.split));
  if (e32) L.push(["Combining the router’s empty answer with Qwen3-VL-8B does not help", `On untouched data the combination is ${sg(e32.diff)} points below Qwen3-VL-8B (95% interval ${sg(e32.ci95[0])} to ${sg(e32.ci95[1])}).`]);
  if (g && P.router_rejections) L.push(["The router’s empty answers are imprecise", `It answers nothing on ${f2(g.conf.router_empty_rate.present, 1)}% of untouched rows that do have a target; ${f2(Math.min(...Object.values(P.router_rejections)), 0)} to ${f2(Math.max(...Object.values(P.router_rejections)), 0)}% of these are programs that raised an error.`]);
  const e33 = (P.hypotheses || []).find(x => x.exp === "E33" && /H1/.test(x.name) && /untouched/.test(x.split));
  if (e33) L.push(["The lead on absent objects shrinks on untouched data", `Router over Qwen3-VL-8B told it may answer empty: ${sg(e33.diff)} points on the untouched sample (95% interval ${sg(e33.ci95[0])} to ${sg(e33.ci95[1])}).`]);
  if (adv) L.push(["Far below Qwen3-VL-8B on look-alikes", `Ref-Adv-s: Spec-Guard ${f2(adv.scores.specguard.all["acc@0.5"])} against ${f2(adv.scores.qwen3vl.all["acc@0.5"])} for Qwen3-VL-8B.`]);
  if (na) { const a = na["RefCOCO testB"]; L.push(["The accepted questions are the easy ones", `On RefCOCO testB the detector alone is ${f2(a.b0_acc_accepted)}% on the rows whose programs are accepted, against ${f2(a.program_acc_accepted)}% for those programs.`]); }
  if (cost) { const r = cost.grefcoco_testA.systems, a = cost.refadv_s.systems; L.push(["Slower than Qwen3-VL-8B", `Median ${f2(r["Decidable router"].median_s)} s against ${f2(r["Qwen3-VL-8B, S1"].median_s)} s (gRefCOCO); Spec-Guard ${f2(a["Spec-Guard"].median_s)} s against ${f2(a["Qwen3-VL-8B, S1"].median_s)} s (Ref-Adv-s).`]); }
  const panel = h("div", { class: "panel pad", id: "fx-lim" }, h("h2", { class: "p-h" }, "What this work does not show"),
    h("p", { class: "note", style: "margin:4px 0 14px" }, "These limits belong to the claims above. This work does not claim to beat 2026 vision-language models or trained systems."),
    h("ol", { class: "fx-lims" }, ...L.map(([t, d]) => h("li", {}, h("b", {}, t), h("span", {}, d)))));
  return panel;
}

function figuresPanel(figs) {
  if (!figs || !figs.length) return "";
  const url = n => STATIC ? `data/fig/${n}.png` : `/api/figure/${n}`;
  const dlg = h("dialog", { class: "fx-dlg", "aria-label": "Figure" });
  const show = f => { dlg.replaceChildren(h("button", { type: "button", class: "icon-btn fx-x", "aria-label": "Close", onclick: () => dlg.close() }, "×"),
    h("img", { src: url(f.name), alt: f.title }), h("p", {}, f.title, ". ", h("a", { href: url(f.name), download: `${f.name}.png` }, "Download"))); dlg.showModal(); };
  dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });
  const panel = h("div", { class: "panel pad", id: "fx-figs" }, h("h2", { class: "p-h" }, "Figures of the dissertation"),
    h("p", { class: "note", style: "margin:4px 0 14px" }, "Drawn by committed scripts from the archived result files (docs/figure_audit.md). Figures that show pictures of gRefCOCO or Ref-Adv-s are not published here."),
    h("div", { class: "fx-gal" }, ...figs.map(f => h("button", { type: "button", class: "fx-fig", onclick: () => show(f) },
      h("img", { src: url(f.name), alt: "", loading: "lazy" }), h("span", {}, f.title)))), dlg);
  return panel;
}

/* ------------------------------------------------------------------ start */
initShell();
initTheme();
initPresent();
await loadHealth();
addEventListener("hashchange", route);
route();
if (!STATIC) setInterval(loadHealth, 20000);
