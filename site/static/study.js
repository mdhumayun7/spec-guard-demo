// The user study: 24 archived answers, half of them wrong. Half are shown with the box alone, half with the program,
// its checks and, for counting, the numbers the program gave to the objects. Design: docs/user_study_draft.md.
//
// Nothing is sent anywhere. A session is kept in this browser and can be saved as a file; scripts/study_analyze.py
// reads those files. While study.json says "open": false every session is marked as a preview and is not counted.

import { h, pyHtml } from "./ui.js";
import * as C from "./sim-core.js";

const root = document.getElementById("main"), count = document.getElementById("count"), KEY = "sg-study", now = () => performance.now();
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } }, keep = l => { try { localStorage.setItem(KEY, JSON.stringify(l)); return true; } catch { return false; } };
const show = (...k) => { root.replaceChildren(...k.filter(Boolean)); scrollTo({ top: 0 }); root.focus({ preventScroll: true }); };
const save = (name, data) => { const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: "application/json" })), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
const shuffled = a => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const CONF = [["1", "Guessing"], ["2", "Not sure"], ["3", "Fairly sure"], ["4", "Certain"]];
let D, S;

function radios(name, legend, opts, onpick) {
  return h("fieldset", { class: "st-c" }, h("legend", {}, legend), h("div", { class: "st-r" }, ...opts.map(([v, t]) => h("label", {}, h("input", { type: "radio", name, value: v, onchange: () => onpick(v) }), t))));
}
function picture(x, explained) {
  const rect = (b, c) => h("rect", { class: `bx ${c}`, x: b[0], y: b[1], width: Math.max(1, b[2] - b[0]), height: Math.max(1, b[3] - b[1]) }), marks = [];
  if (explained && x.kind === "count") {
    const run = C.runTemplate(C.route(x.q, x.line).template, x.det);
    (run.seq || []).forEach((b, i) => { if (i < run.k + 2) marks.push(h("g", { class: "cnt" }, rect(b, "l0"), h("text", { class: "lb num mid", x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, "text-anchor": "middle" }, i + 1))); });
  }
  const ov = h("svg", { class: "sov", viewBox: `0 0 ${x.W} ${x.H}`, "aria-hidden": "true" }, ...marks, rect(x.box, "gth"), rect(x.box, "ans")), img = x._img || h("img", { alt: "" });
  img.alt = `Test picture for “${x.q}”, with the system’s box`; img.draggable = false;
  const pic = h("div", { class: "sim-pic", style: `--ar:${x.W / x.H};aspect-ratio:${x.W}/${x.H}` }, img, ov);
  new ResizeObserver(() => pic.clientWidth && ov.style.setProperty("--u", (x.W / pic.clientWidth).toFixed(4))).observe(pic);
  return pic;
}
function explain(x) {
  return [h("section", {}, h("h2", {}, "The program that gave this answer"), h("pre", { class: "code", tabindex: "0", html: pyHtml(x.program.trim()) })),
    x.kind === "count" ? h("p", { class: "small muted" }, "The numbers in the picture show how the program counted.") : null,
    h("section", {}, h("h2", {}, "The checks"), h("ul", { class: "st-ck" }, ...x.checks.map(c => h("li", {}, h("span", { class: `tag ${c.ok ? "ok" : "vlm"}` }, c.ok ? "passed" : "failed"), h("div", {}, c.t, c.ask ? h("ul", {}, ...c.ask.map(a => h("li", {}, a))) : null)))))];
}
/** One question. Resolves with the answer, the confidence and the times. */
function question(x, explained, head, feedback) {
  return new Promise(done => {
    count.textContent = head; let t0 = 0, said = null, tSay = 0, hidden = 0, hid = 0;
    const vis = () => { if (document.hidden) hid = now(); else if (hid) { hidden += now() - hid; hid = 0; } }; document.addEventListener("visibilitychange", vis);
    const under = h("div", { class: "st-side" }), pick = v => { if (said !== null) return; said = v; tSay = now(); [yes, no].forEach(b => { b.disabled = true; }); (v ? yes : no).classList.add("primary"); under.append(h("p", { class: "st-h", id: "sure" }, "How sure are you?"), h("div", { class: "st-4", role: "group", "aria-labelledby": "sure" }, ...CONF.map(([c, t]) => h("button", { type: "button", class: "btn", onclick: () => end(c) }, t)))); under.querySelector("button").focus({ preventScroll: true }); };
    const yes = h("button", { type: "button", class: "btn", onclick: () => pick(true) }, "The box is right"), no = h("button", { type: "button", class: "btn", onclick: () => pick(false) }, "The box is wrong");
    const end = c => {
      document.removeEventListener("visibilitychange", vis);
      const r = { id: x.id, kind: x.kind, explained, answer_right: x.right, checks_passed: x.checks.every(k => k.ok), said_right: said, correct: said === x.right, confidence: +c, ms: Math.round(tSay - t0 - hidden) };
      if (!feedback) return done(r);
      under.replaceChildren(h("p", { class: `notice ${r.correct ? "" : "err"}` }, r.correct ? "Yes. " : "Not quite. ", x.right ? "The box is on the object the sentence means." : "The box is on another object."), h("button", { type: "button", class: "btn primary", onclick: () => done(r) }, "Next")); under.querySelector("button").focus();
    };
    show(h("div", { class: "st-q" }, picture(x, explained), h("div", { class: "st-side" }, h("div", {}, h("p", { class: "small muted" }, "The sentence"), h("p", { class: "st-s" }, `“${x.q}”`), h("p", {}, "The system answered with the box in the picture. Is it on the thing the sentence means?")), ...(explained ? explain(x) : []), h("div", { class: "st-b" }, yes, no), under)));
    requestAnimationFrame(() => { t0 = now(); });
  });
}
function images(list) {
  return Promise.all(list.map(x => new Promise((ok, bad) => {
    const im = new Image(), live = x.id.startsWith("refcoco") ? `/api/refcoco/image/${x.id.replace(":", "/")}` : `/api/image/${encodeURIComponent(x.id)}`; let second = false;
    im.onload = () => { x._img = im; ok(); }; im.onerror = () => { if (second) return bad(new Error("A picture could not be loaded.")); second = true; im.src = live; }; im.src = new URL(`../${x.img}`, import.meta.url).href;
  })));
}
const pause = (title, text, btn) => new Promise(ok => { count.textContent = ""; show(h("div", { class: "st-text" }, h("h1", {}, title), ...[text].flat().map(t => h("p", {}, t)), h("p", {}, h("button", { type: "button", class: "btn primary", onclick: ok }, btn)))); });
const banner = () => D.open ? null : h("p", { class: "notice st-warn" }, h("b", {}, "Preview. "), "This study has not been approved or opened yet. You can look through it; answers given now are marked as a trial and are not used.");

function welcome() {
  const box = h("input", { type: "checkbox" }), go = h("button", { type: "button", class: "btn primary", disabled: true, onclick: () => run().catch(e => show(h("p", { class: "notice err" }, e.message))) }, "Start"); box.addEventListener("change", () => { go.disabled = !box.checked; });
  const L = load();
  show(banner(), h("div", { class: "st-text" }, h("h1", {}, "Right or wrong?"),
    h("p", {}, "A computer was given pictures and sentences such as “the third cup from the left”, and drew a box around what it thought the sentence means. Some of its answers are wrong. Your task is to say which."),
    h("ul", { class: "ul" }, h("li", {}, "26 questions, two of them for practice. It takes about ten minutes."), h("li", {}, "For half of them you also see the program that found the answer and the checks it went through."), h("li", {}, "The system is being tested, not you. Take the time you need, and answer without help.")),
    h("h2", {}, "Your data"),
    h("p", {}, "No name, e-mail address or picture is asked for. Your answers, the time each one took and one question about your experience with programming are saved in this browser under a random code. They are not sent over the internet. The researcher copies them from this computer, or you save them as a file and pass it on. They are used for an M.Tech dissertation at SVNIT Surat and may appear, summed over everybody, in a publication."),
    h("p", {}, "Taking part is voluntary. You can stop at any time by closing the page, and nothing is kept from an unfinished session."),
    h("p", { class: "muted" }, "Researcher: MD Humayun, M.Tech CSE, SVNIT Surat. Supervisor: Prof. Mukesh A. Zaveri."),
    h("label", { class: "st-ok" }, box, h("span", {}, "I am 18 or older, I have read this, and I agree to take part.")), h("p", {}, go),
    L.length ? h("details", { class: "src-d" }, h("summary", {}, `For the researcher: ${L.length} finished session${L.length > 1 ? "s" : ""} on this computer`), h("div", { class: "try-row" }, h("button", { type: "button", class: "btn sm", onclick: () => save(`study_sessions_${L.length}.json`, load()) }, "Save all sessions"), h("button", { type: "button", class: "btn sm", onclick: e => { if (e.target.dataset.sure) { keep([]); welcome(); } else { e.target.dataset.sure = "1"; e.target.textContent = "Press again to delete them from this browser"; } } }, "Delete them"))) : null));
}
async function run() {
  // four versions: which set of questions comes first, and whether the explained half comes first
  const L = load(), n = [0, 1, 2, 3].map(v => L.filter(s => s.version === v).length), low = Math.min(...n), free = n.map((c, v) => [c, v]).filter(([c]) => c === low).map(([, v]) => v), v = free[Math.floor(Math.random() * free.length)];
  const first = v & 1 ? D.sets.B : D.sets.A, second = v & 1 ? D.sets.A : D.sets.B, ex = v > 1;
  count.textContent = "Loading the pictures"; await images([...D.practice, ...first, ...second]);
  S = { study: D.study, preview: !D.open, code: Math.random().toString(36).slice(2, 8), version: v, day: new Date().toISOString().slice(0, 10), screen: `${innerWidth}x${innerHeight}`, touch: matchMedia("(pointer:coarse)").matches, practice: [], answers: [] };
  await pause("Two questions for practice", ["You will be told whether you were right. After these two, you will not."], "Begin");
  S.practice.push(await question(D.practice[0], true, "Practice 1 of 2", true), await question(D.practice[1], false, "Practice 2 of 2", true));
  let k = 0;
  for (const [set, e, part] of [[first, ex, 1], [second, !ex, 2]]) {
    await pause(`Part ${part} of 2`, [e ? "In this part you see the picture with the box, the program that found it, and its checks. The program and the checks can be wrong too." : "In this part you see the picture with the box, and nothing else."], "Continue");
    for (const x of shuffled(set)) S.answers.push({ n: ++k, ...(await question(x, e, `Question ${k} of 24`)) });
  }
  count.textContent = ""; const A = {}, fin = h("button", { type: "button", class: "btn primary", disabled: true, onclick: end }, "Finish"), set = n => q => { A[n] = q; fin.disabled = Object.keys(A).length < 2; };
  S.after = A;
  show(h("div", { class: "st-end" }, h("h1", {}, "Two last questions"),
    radios("code", "How much programming have you done?", [["none", "None"], ["some", "A little, for example one course"], ["regular", "I program regularly"]], set("programming")),
    radios("view", "Which part made it easier to decide?", [["box", "The one with the box alone"], ["program", "The one with the program and the checks"], ["same", "No difference"]], set("easier")), h("p", {}, fin)));
}
function end() {
  const L = load(); L.push(S); const ok = keep(L), right = S.answers.filter(a => a.correct).length;
  show(h("div", { class: "st-end" }, h("h1", {}, "Thank you"), h("p", {}, `You judged ${right} of 24 answers correctly.`),
    h("p", {}, ok ? "Your answers are saved in this browser. If you did this on your own device, save them as a file and pass it to the researcher." : "This browser does not keep data. Please save your answers as a file and pass it to the researcher."),
    h("div", { class: "st-n" }, h("button", { type: "button", class: "btn primary", onclick: () => save(`study_${S.code}.json`, [S]) }, "Save my answers"), h("button", { type: "button", class: "btn", onclick: welcome }, "Next person"), h("a", { class: "btn", href: "../" }, "See how the system works")), D.open ? null : banner()));
}
fetch(new URL("study.json", import.meta.url)).then(r => r.json()).then(d => { D = d; welcome(); }).catch(() => show(h("p", { class: "notice err" }, "The study could not be loaded.")));
