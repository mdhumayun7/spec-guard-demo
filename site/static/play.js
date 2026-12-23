// "Playground": move the objects by hand and see the rows, the counting and the answer change at once.
//
// The rules are those of the system (sim-core.js: rule parser, decidable check, template program, group_lines,
// order_from), run again on every movement. No model runs here. The balls are drawn; the boxes of the test pictures are
// the archived ones of SAM 3 until a visitor moves them; a picture of one's own comes from photo.js and stays on the
// device. A scene can be put into a link (balls and test pictures only). Nothing here is a result.

import * as C from "./sim-core.js";
import { data } from "./sim.js";

const W0 = 520, H0 = 400, D = 48, MOST = 60, KEY = "sg-play";
const horizontal = s => s === "left" || s === "right", mid = b => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
const many = (n, w) => `${n} ${n === 1 ? w : w === "person" ? "people" : /(s|x|z|ch|sh)$/.test(w) ? `${w}es` : `${w}s`}`;
const ball = (x, y) => [x - D / 2, y - D / 2, x + D / 2, y + D / 2];
const grid = (rows, cols, dx = 92, dy = 105) => Array.from({ length: rows * cols }, (_, i) => ball(W0 / 2 + (i % cols - (cols - 1) / 2) * dx, H0 / 2 + (Math.floor(i / cols) - (rows - 1) / 2) * dy));
/** Pictures of the OpenRef test set with their stored detections, and the question they were asked. */
export const PICTURES = [["test:ordinal:00026", "Fruit in a crate"], ["test:ordinal:00181", "Airplanes"], ["test:ordinal:00130", "Cars in a street"]];
const Q0 = { k2: 3, s2: "left", u: "row", k1: 2, s1: "top" };

/* ---- the question, as the rule parser reads it */
export function ask(q, noun) {
  const o = k => C.ORDINALS[k - 1];
  return { expression: `the ${o(q.k2)} ${noun} from the ${q.s2}${q.u ? ` in the ${o(q.k1)} ${q.u} from the ${q.s1}` : ""}`, line: `${q.u ? `from ${q.s1} {${o(q.k1)}} ${q.u} ` : ""}from ${q.s2} {${o(q.k2)}} ${noun}` };
}
export function solve(boxes, q, noun = "ball") {
  const a = ask(q, noun), r = C.route(a.expression, a.line);
  return { ...a, ...r, run: C.runTemplate(r.template, boxes) };
}
/** Distance between two neighbours along the axis that makes the rows, in sizes of a middle-sized box. */
export function gaps(boxes, b, side) {
  const c = v => mid(v)[horizontal(side) ? 0 : 1], ps = C.dedup(boxes), i = ps.map((v, k) => [v, k]).sort((x, y) => c(x[0]) - c(y[0]) || x[1] - y[1]).map(x => x[0]), at = i.indexOf(b);
  if (at < 0) return null;
  const e = ps.map(v => horizontal(side) ? v[2] - v[0] : v[3] - v[1]).sort((x, y) => x - y), med = e[Math.floor(e.length / 2)] || 1;
  return { before: at ? (c(b) - c(i[at - 1])) / med : null, after: at < i.length - 1 ? (c(i[at + 1]) - c(b)) / med : null };
}

/* ---- challenges: one ball may be moved */
const wavy = [0, 4, 9, 3, 0];
export const LEVELS = [
  { t: "Change the answer", goal: "Move one ball so that the program gives another answer. The answer itself may not be touched.", q: Q0, scene: () => grid(3, 5), lock: true,
    done: (s, a) => !!a.answer && a.index !== s.index, not: a => (a.answer ? "The answer is still the same ball." : "Now the program returns nothing. It has to give another ball."),
    why: "Rows are numbered in order, and places are counted inside a row. One ball out of line can shift either number. A detector that misses one object can do the same." },
  { t: "No answer at all", goal: "Move one ball so that the program returns nothing.", q: { ...Q0, k2: 5 }, scene: () => grid(3, 5),
    done: (s, a) => !a.answer, not: () => "The program still finds a fifth ball in the second row.", why: "The row had exactly five. With four left there is no fifth, and the program says so instead of guessing." },
  { t: "Two rows become one", goal: "There are two rows, close together. Move one ball so that the program sees only one.", q: { ...Q0, k2: 2, k1: 1 },
    scene: () => [80, 200, 320, 440].map(x => ball(x, 180)).concat([140, 260, 380].map(x => ball(x, 206))),
    done: (s, a) => a.lines === 1, not: a => `The program sees ${many(a.lines, "row")}.`, why: "A row is built from neighbour to neighbour. One ball half-way is close enough to both, and it joins them. This is a real weakness of the rule in crowded or tilted pictures." },
  { t: "The smallest move", goal: "Change the answer with as small a move as you can.", q: Q0, scene: () => grid(3, 5).map((b, i) => { const d = Math.floor(i / 5) === 1 ? wavy[i % 5] : 0; return [b[0], b[1] + d, b[2], b[3] + d]; }), score: true,
    done: (s, a) => a.index !== s.index, why: "A new row starts when the step to the next ball is more than 0.30 of a ball. Where a row is already uneven, less is needed." }
];
const state = (boxes, q) => { const { run } = solve(boxes, q); return { answer: run.answer, index: run.answer ? boxes.indexOf(run.answer) : -1, lines: run.lines ? run.lines.length : 0 }; };
/** The smallest single move that solves a level, by trying every ball on a grid of positions. */
export function smallest(level, step = 1, reach = 26) {
  const B = level.scene(), s = state(B, level.q); let best = null;
  for (let i = 0; i < B.length; i++) {
    if (level.lock && i === s.index) continue;
    const b = B[i], o = [...b];
    for (let dx = -reach; dx <= reach; dx += step) for (let dy = -reach; dy <= reach; dy += step) {
      const d = Math.hypot(dx, dy) / D; if (!d || (best && d >= best.d)) continue;
      b[0] = o[0] + dx; b[2] = o[2] + dx; b[1] = o[1] + dy; b[3] = o[3] + dy; if (level.done(s, state(B, level.q))) best = { d, i, dx, dy };
    }
    o.forEach((v, k) => { b[k] = v; });
  }
  if (best) {                                                // the same direction, a little shorter
    const b = B[best.i], o = [...b], { dx, dy } = best;
    for (let f = .99; f > .8; f -= .01) { b[0] = o[0] + dx * f; b[2] = o[2] + dx * f; b[1] = o[1] + dy * f; b[3] = o[3] + dy * f; if (level.done(s, state(B, level.q))) best.d = Math.hypot(dx, dy) * f / D; else break; }
  }
  return best;
}

/* ---- a scene in a link: positions in tenths, which is also how the scene itself keeps them, so a link gives the same answer */
const tenth = v => Math.round(v * 10) / 10;
const SIDE = { l: "left", r: "right", t: "top", b: "bottom" }, UNIT = { r: "row", c: "column", w: "" };
const key = (o, v) => Object.keys(o).find(k => o[k] === v);
export function pack(P) {
  const q = P.q, n = v => Math.round(v * 10), pts = P.items.map(i => (P.kind === "balls" ? mid(i.b) : i.b).map(n).join("."));
  return [P.kind === "balls" ? "b" : `p${P.pic}`, q.k2, key(SIDE, q.s2), key(UNIT, q.u), q.k1, key(SIDE, q.s1), pts.join("-")].join("~");
}
/** Reads a link. Anything that is not exactly a scene gives null; no text of the link reaches the page. */
export function unpack(s) {
  const m = /^(b|p[0-2])~(\d{1,2})~([lrtb])~([rcw])~(\d{1,2})~([lrtb])~([\d.-]{1,1800})$/.exec(String(s || "")); if (!m) return null;
  const q = { k2: +m[2], s2: SIDE[m[3]], u: UNIT[m[4]], k1: +m[5], s1: SIDE[m[6]] }, balls = m[1] === "b", pts = m[7].split("-").map(p => p.split(".").map(v => (/^\d{1,5}$/.test(v) ? v / 10 : NaN)));
  if (q.k1 < 1 || q.k2 < 1 || q.k1 > 20 || q.k2 > 20 || pts.length > MOST || !pts.every(p => p.length === (balls ? 2 : 4) && p.every(v => v >= 0 && v <= 9999) && (balls ? p[0] <= W0 && p[1] <= H0 : p[2] > p[0] && p[3] > p[1]))) return null;
  if (q.u && horizontal(q.s2) !== (q.u === "row")) return null;
  if (q.u && horizontal(q.s1) === (q.u === "row")) return null;
  return { q, pic: balls ? null : +m[1][1], boxes: balls ? pts.map(([x, y]) => ball(x, y)) : pts };
}

export function mountPlay(root, E) {
  const { h, reduced } = E, P = { kind: "balls", pic: 0, W: W0, H: H0, noun: "ball", src: null, items: [], q: { ...Q0 }, sel: null, start: [], first: null, undo: [], level: null, draw: false, solved: false };
  const store = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }, keep = v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* storage blocked */ } };
  let turn = 0, frame = 0, url = null, won = store();
  const btn = (t, f, c = "") => h("button", { type: "button", class: `btn sm ${c}`, onclick: f }, t), opt = (v, t, s) => h("option", { value: v, selected: s }, t);

  /* the stage: bands behind, the way of counting, then the objects */
  const bands = h("g"), way = h("g"), things = h("g"), over = h("g"), ov = h("svg", { class: "sov" }, bands, way, things, over), pic = h("div", { class: "sim-pic pl-pic" }, ov);
  const u = () => (pic.clientWidth ? P.W / pic.clientWidth : 1), scale = () => ov.style.setProperty("--u", u().toFixed(4));
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => { scale(); grip(); }).observe(pic);
  const at = e => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ov.getScreenCTM().inverse()); return [p.x, p.y]; };

  /* the question */
  const sel = l => h("select", { "aria-label": l }), k2 = sel("Which one"), s2 = sel("Count from"), un = sel("Where"), k1 = sel("Which row or column"), s1 = sel("Rows or columns counted from"), word = h("span"), tail = h("span", {}, " ", k1, " ", h("span"), " from the ", s1), say = h("code", { class: "line" });
  const line = h("p", { class: "pl-line" }), form = h("div", { class: "own-f pl-q" }, line, h("p", {}, "The ", k2, " ", word, " from the ", s2, " ", un, tail), say);
  function menus() {
    const q = P.q, n = Math.max(8, q.k1, q.k2), nums = (e, v) => e.replaceChildren(...C.ORDINALS.slice(0, n).map((o, i) => opt(i + 1, o, i + 1 === v)));
    nums(k2, q.k2); nums(k1, q.k1); un.replaceChildren(opt("row", "in the row:", q.u === "row"), opt("column", "in the column:", q.u === "column"), opt("", "in the whole picture", !q.u));
    s2.replaceChildren(...(q.u === "row" ? ["left", "right"] : q.u === "column" ? ["top", "bottom"] : C.SIDES).map(x => opt(x, x, x === q.s2)));
    s1.replaceChildren(...(q.u === "column" ? ["left", "right"] : ["top", "bottom"]).map(x => opt(x, x, x === q.s1)));
    tail.hidden = !q.u; tail.children[1].textContent = ""; word.textContent = P.noun; const x = P.level !== null; line.hidden = !x; line.nextSibling.hidden = x; line.textContent = `The ${ask(q, P.noun).expression.slice(4)}.`;
  }
  const read = () => {
    const q = { k2: +k2.value, s2: s2.value, u: un.value, k1: +k1.value, s1: s1.value };
    if (q.u && horizontal(q.s2) !== (q.u === "row")) q.s2 = q.u === "row" ? "left" : "top";
    if (horizontal(q.s1) === (q.u !== "column")) q.s1 = q.u === "column" ? "left" : "top";
    P.q = q; menus(); mark(); draw();
  };
  [k2, s2, un, k1, s1].forEach(e => e.addEventListener("change", read));

  /* what the rules say now */
  const told = h("p", { class: "pl-say" }), live = h("p", { class: "sr", "aria-live": "polite", "aria-atomic": "true" }), nums = h("div", { class: "pl-nums" }), near = h("div", { class: "pl-near" }), code = h("pre", { class: "code", tabindex: "0", "aria-label": "The program for this question" }), from = h("p", { class: "small muted" }), game = h("div", { class: "pl-game", hidden: true });
  const tools = { add: btn("Add a ball", () => add()), del: btn("Remove", () => remove()), undo: btn("Undo", () => back()), mix: btn("Mix up", () => mix()), again: btn("Start again", () => again()), link: btn("Copy a link to this scene", () => share()) }, linkBox = h("p", { class: "small", role: "status" });
  const press = (g, v) => E.$$("button", g).forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === v)));
  const what = h("div", { class: "try-row", role: "group", "aria-label": "What to play with" }, ...[["balls", "Balls"], ...PICTURES.map(([, t], i) => [`p${i}`, t])].map(([v, t]) => h("button", { type: "button", class: "btn sm", "data-v": v, onclick: () => (v === "balls" ? balls() : picture(+v[1])) }, t)), h("a", { class: "btn sm", href: "#live?at=photo" }, "A picture of your own"));
  const steps = h("div", { class: "try-row", role: "group", "aria-label": "Challenges" }, h("span", { class: "small muted" }, "Challenges:"), ...LEVELS.map((l, i) => h("button", { type: "button", class: "btn sm", "data-v": String(i), onclick: () => level(i) }, `${i + 1}. ${l.t}`)));
  root.replaceChildren(h("div", { class: "panel pad pl" }, h("div", { class: "pl-top" }, what, steps), game, form, told,
    h("div", { class: "pl-grid" }, h("div", {}, pic, h("div", { class: "try-row pl-tools" }, tools.add, tools.del, tools.undo, tools.mix, tools.again, tools.link), linkBox, from), h("div", { class: "pl-side" }, nums, near, h("div", {}, h("h3", {}, "The program"), code))), live));

  /* ---- objects */
  const boxes = () => P.items.map(i => i.b), snap = () => { P.undo.push({ b: P.items.map(i => [...i.b]), sel: P.items.indexOf(P.sel) }); if (P.undo.length > 60) P.undo.shift(); };
  function place(i, x, y) { const b = i.b, w = b[2] - b[0], g = b[3] - b[1], x0 = Math.max(0, Math.min(P.W - w, x)), y0 = Math.max(0, Math.min(P.H - g, y)); [x0, y0, x0 + w, y0 + g].forEach((v, k) => { b[k] = tenth(v); }); }
  function put(list) {
    P.items = list.map(b => ({ b: [...b] })); things.replaceChildren(); P.sel = null;
    // large boxes first, so that a small one on top of them can still be taken
    [...P.items].sort((a, b) => (b.b[2] - b.b[0]) * (b.b[3] - b.b[1]) - (a.b[2] - a.b[0]) * (a.b[3] - a.b[1])).forEach(show);
  }
  function show(i) {
    const round = P.kind === "balls"; i.hit = round ? h("circle", { class: "pl-hit" }) : null; i.shape = h(round ? "circle" : "rect"); i.num = h("text", { class: "lb num mid", "text-anchor": "middle" });
    i.el = h("g", { class: "pl-i", tabindex: "0", role: "button" }, i.hit, i.shape, i.num); things.append(i.el);
    let off = null, was = null, moved = false;
    i.el.addEventListener("touchstart", e => e.preventDefault(), { passive: false });   // a finger on an object moves it, not the page
    i.el.addEventListener("pointerdown", e => {
      if (P.draw || e.button) return; e.preventDefault(); e.stopPropagation(); if (locked(i)) { pick(i); return; }
      const [x, y] = at(e); off = [x - i.b[0], y - i.b[1]]; was = [x, y]; moved = false; pick(i); i.el.focus({ preventScroll: true }); i.el.setPointerCapture(e.pointerId);
    });
    i.el.addEventListener("pointermove", e => { if (!off) return; const [x, y] = at(e); if (!moved) { if (Math.hypot(x - was[0], y - was[1]) < 2 * u()) return; moved = true; snap(); only(i); i.el.classList.add("drag"); } place(i, x - off[0], y - off[1]); later(); });
    const end = () => { if (!off) return; off = null; i.el.classList.remove("drag"); if (moved) settle(); }; i.el.addEventListener("pointerup", end); i.el.addEventListener("pointercancel", end);
    i.el.addEventListener("focus", () => pick(i));
    i.el.addEventListener("keydown", e => {
      const s = (e.shiftKey ? 12 : 3) * (P.W / W0), d = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key];
      if (d) { e.preventDefault(); if (locked(i)) return; snap(); only(i); place(i, i.b[0] + d[0], i.b[1] + d[1]); draw(); settle(); } else if ((e.key === "Delete" || e.key === "Backspace") && P.level === null) { e.preventDefault(); remove(); }
    });
  }
  const pick = i => { if (P.sel === i) return; P.sel = i; draw(); };
  const locked = i => P.level !== null && LEVELS[P.level].lock && P.items.indexOf(i) === P.first.index;
  /** In a challenge one ball may be moved: taking another one puts the first back. */
  function only(i) { if (P.level === null) return; P.items.forEach((j, k) => { if (j !== i) P.start[k].forEach((v, n) => { j.b[n] = v; }); }); }
  function free() {                                          // the emptiest place for a new ball
    let best = [W0 / 2, H0 / 2], far = -1;
    for (let x = D; x <= W0 - D; x += 10) for (let y = D; y <= H0 - D; y += 10) { const d = Math.min(...P.items.map(i => { const [a, b] = mid(i.b); return Math.hypot(a - x, b - y); }), 200 + Math.min(x, W0 - x, y, H0 - y)); if (d > far) { far = d; best = [x, y]; } }
    return ball(...best);
  }
  function add() {
    if (P.items.length >= MOST) return;
    if (P.kind !== "balls") { P.draw = !P.draw; pic.classList.toggle("draw", P.draw); label(); return; }
    snap(); const i = { b: free() }; P.items.push(i); show(i); P.sel = i; draw(); settle();
  }
  function remove() { if (!P.sel || P.items.length < 2) return; snap(); const i = P.sel, k = P.items.indexOf(i); i.el.remove(); P.items.splice(k, 1); P.sel = P.items[Math.min(k, P.items.length - 1)]; draw(); settle(); }
  function back() { const s = P.undo.pop(); if (!s) return; put(s.b); P.sel = P.items[s.sel] || null; draw(); settle(); }
  function mix() { snap(); P.items.forEach(i => place(i, i.b[0] + (Math.random() - .5) * 74, i.b[1] + (Math.random() - .5) * 52)); draw(); settle(); }
  function again() { if (P.level !== null) return level(P.level); snap(); put(P.start); draw(); settle(); }

  /* drawing a missing box, and the corner that changes the size of the chosen one */
  let fresh = null;
  pic.addEventListener("pointerdown", e => { if (!P.draw) return; e.preventDefault(); const [x, y] = at(e); fresh = { x, y, r: h("rect", { class: "bx you" }) }; over.append(fresh.r); pic.setPointerCapture(e.pointerId); });
  pic.addEventListener("pointermove", e => { if (!fresh) return; const [x, y] = at(e), c = (v, m) => Math.max(0, Math.min(m, v)); fresh.b = [c(Math.min(x, fresh.x), P.W), c(Math.min(y, fresh.y), P.H), c(Math.max(x, fresh.x), P.W), c(Math.max(y, fresh.y), P.H)]; shapeOf(fresh.r, fresh.b); });
  const drawn = () => { if (!fresh) return; const b = fresh.b; fresh.r.remove(); fresh = null; if (!b || Math.min(b[2] - b[0], b[3] - b[1]) < 8 * u()) return; P.draw = false; pic.classList.remove("draw"); snap(); const i = { b: b.map(tenth) }; P.items.push(i); show(i); P.sel = i; draw(); settle(); };
  pic.addEventListener("pointerup", drawn); pic.addEventListener("pointercancel", () => { if (fresh) { fresh.r.remove(); fresh = null; } });
  const corner = h("rect", { class: "pl-grip" }); let hold = false;
  corner.addEventListener("touchstart", e => e.preventDefault(), { passive: false });
  corner.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); hold = true; snap(); corner.setPointerCapture(e.pointerId); });
  corner.addEventListener("pointermove", e => { if (!hold || !P.sel) return; const [x, y] = at(e), b = P.sel.b, m = 10 * u(); b[2] = tenth(Math.min(P.W, Math.max(b[0] + m, x))); b[3] = tenth(Math.min(P.H, Math.max(b[1] + m, y))); later(); });
  ["pointerup", "pointercancel"].forEach(t => corner.addEventListener(t, () => { if (hold) { hold = false; settle(); } }));
  function grip() { const on = P.kind !== "balls" && P.sel, s = 13 * u(); if (!on) { corner.remove(); return; } if (!corner.isConnected) over.append(corner); const b = P.sel.b; for (const [k, v] of Object.entries({ x: b[2] - s / 2, y: b[3] - s / 2, width: s, height: s })) corner.setAttribute(k, v); }

  /* ---- drawing */
  const shapeOf = (e, b) => { for (const [k, v] of Object.entries({ x: b[0], y: b[1], width: Math.max(1, b[2] - b[0]), height: Math.max(1, b[3] - b[1]) })) e.setAttribute(k, v.toFixed(1)); };
  const later = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; draw(); }); };
  function draw() {
    if (!P.items.length) return;
    const q = P.q, r = solve(boxes(), q, P.noun), { run } = r, round = P.kind === "balls", kept = new Set(run.kept), line = new Map(); (run.lines || []).forEach((l, i) => l.forEach(b => line.set(b, i)));
    const seq = run.seq || [], unit = q.u, shown = unit ? seq : seq.slice(0, q.k2);
    bands.replaceChildren(...(round && run.lines ? run.lines.map((l, i) => { const m = 8, x0 = Math.min(...l.map(b => b[0])) - m, y0 = Math.min(...l.map(b => b[1])) - m; return h("rect", { class: `pl-band ${i === q.k1 - 1 ? "on" : ""}`, x: x0, y: y0, width: Math.max(...l.map(b => b[2])) + m - x0, height: Math.max(...l.map(b => b[3])) + m - y0, rx: 14 }); }) : []));
    way.replaceChildren(...(run.answer && q.k2 > 1 ? [h("path", { class: "pl-way", d: seq.slice(0, q.k2).map((b, i) => `${i ? "L" : "M"}${mid(b).map(v => v.toFixed(1)).join(" ")}`).join("") })] : []));
    P.items.forEach((i, n) => {
      const b = i.b, [x, y] = mid(b), k = shown.indexOf(b), on = k >= 0, ans = b === run.answer, twice = !kept.has(b), li = line.get(b);
      i.el.setAttribute("class", `pl-i ${i === P.sel ? "sel" : ""} ${twice ? "twice" : ""} ${locked(i) ? "lock" : ""} ${i.el.classList.contains("drag") ? "drag" : ""}`);
      if (round) { for (const e of [i.hit, i.shape]) { e.setAttribute("cx", x.toFixed(1)); e.setAttribute("cy", y.toFixed(1)); } i.hit.setAttribute("r", D / 2 + 9); i.shape.setAttribute("r", D / 2 + (ans ? 4 : 0)); i.shape.setAttribute("class", `pl-ball ${ans ? "win" : on ? "in" : ""}`); }
      else { shapeOf(i.shape, b); i.shape.setAttribute("class", `bx ${ans ? "ans pl-a" : on ? "pl-on" : li === undefined ? "cand" : li % 2 ? "l1" : "l0"}`); }
      i.num.setAttribute("x", x.toFixed(1)); i.num.setAttribute("y", y.toFixed(1)); i.num.textContent = on ? k + 1 : ""; i.num.setAttribute("class", round ? `pl-t ${ans ? "win" : ""}` : "lb num mid");
      i.el.setAttribute("aria-label", `${P.noun} ${n + 1}${li !== undefined && unit ? `, ${unit} ${li + 1}` : ""}${on ? `, number ${k + 1} in the count` : ""}${ans ? ", the answer" : ""}${twice ? ", counted once with the one it covers" : ""}`);
    });
    const L = run.lines ? run.lines.length : null, o = v => C.ORDINALS[v - 1];
    r.text = run.answer ? `The answer is number ${q.k2}${unit ? ` in the ${o(q.k1)} ${unit}` : ""}.` : unit && L < q.k1 ? `There is no ${o(q.k1)} ${unit}, so the program returns nothing.` : `${unit ? `The ${o(q.k1)} ${unit} has` : "The picture has"} only ${seq.length === 1 ? "one" : seq.length} ${many(seq.length, P.noun).replace(/^\d+ /, "")}, so the program returns nothing.`;
    const was = P.first && P.level === null ? (run.answer ? P.items.findIndex(i => i.b === run.answer) : -1) : null;
    told.replaceChildren(r.text, was !== null && P.changed && was !== P.first.index ? h("span", { class: "tag pl-new" }, "not the answer of the start") : "");
    nums.replaceChildren(...[[P.items.length === run.kept.length ? P.items.length : run.kept.length, `${many(2, P.noun).slice(2)} found`], ...(unit ? [[L, many(L, unit).replace(/^\d+ /, "")], [run.line ? run.line.length : 0, `in the ${o(q.k1)} ${unit}`]] : [])].map(([v, t]) => h("div", {}, h("b", { class: "num" }, v), h("span", {}, t))));
    say.textContent = r.line; const p = C.templateProgram(r.template); if (code._p !== p) { code._p = p; code.innerHTML = E.pyHtml(p.trimEnd()); }
    ruler(run); grip(); label(); P.now = r;
  }
  /** Why the chosen object belongs to its row: the step to the next one on each side, against the limit of the rule. */
  function ruler(run) {
    if (!run.lines) { near.replaceChildren(h("h3", {}, "How it counts"), h("p", { class: "small muted" }, "Without a row or a column, only the order from one side matters.")); return; }
    const side = P.q.s1, hz = horizontal(side), g = P.sel && gaps(boxes(), P.sel.b, side), unit = P.q.u, one = P.kind === "balls" ? "ball" : "box", wide = hz ? "width" : "height";
    const bar = (t, v) => { const cut = v > C.ALPHA; return h("div", { class: "pl-gap" }, h("span", {}, t), h("div", { class: "pl-bar", "aria-hidden": "true" }, h("i", { style: `width:${Math.min(100, v * 100).toFixed(0)}%`, class: cut ? "cut" : "" }), h("em", { style: `left:${C.ALPHA * 100}%` })), h("b", { class: "num" }, v.toFixed(2)), h("span", { class: cut ? "cut" : "" }, cut ? `new ${unit}` : `same ${unit}`)); };
    near.replaceChildren(h("h3", {}, `Why these ${unit}s`), h("p", { class: "small muted" }, `They are taken in order, from ${hz ? "left to right" : "top to bottom"}. A new ${unit} starts when the step from one to the next is more than ${C.ALPHA.toFixed(2)} of a ${one}’s ${wide}.`),
      ...(g ? [g.before === null ? null : bar(`Step before the chosen ${P.noun}`, g.before), g.after === null ? null : bar(`Step after the chosen ${P.noun}`, g.after)].filter(Boolean) : [h("p", { class: "small" }, P.sel ? "It covers another one by half or more, so the two are counted once." : `Choose a ${P.noun} to see its steps.`)]));
  }
  function label() {
    const lv = P.level !== null, b = P.kind === "balls"; tools.add.textContent = b ? "Add a ball" : P.draw ? "Draw it now, or press to stop" : "Add a box"; tools.add.setAttribute("aria-pressed", String(P.draw)); tools.add.hidden = tools.del.hidden = lv; tools.mix.hidden = lv || !b; tools.link.hidden = lv || P.kind === "photo";
    tools.del.disabled = !P.sel || P.items.length < 2; tools.undo.disabled = !P.undo.length; tools.again.disabled = !P.undo.length;
    from.textContent = b ? "" : P.kind === "photo" ? "Boxes of the small detector on your picture. It stays on this device, so there is no link for it." : P.changed ? "You changed the boxes of SAM 3, so this is no longer the archived run." : "Boxes found by SAM 3 in the archived test run. Drag one, pull its corner, or add one that is missing.";
  }

  /* ---- after a change */
  const mark = () => { P.first = state2(P.start); };
  const state2 = list => { const { run } = solve(list, P.q, P.noun); return { answer: run.answer, index: run.answer ? list.indexOf(run.answer) : -1, lines: run.lines ? run.lines.length : 0 }; };
  function settle() { P.changed = P.items.length !== P.start.length || P.items.some((i, k) => i.b.some((v, n) => Math.abs(v - P.start[k][n]) > .5)); linkBox.textContent = ""; draw(); live.textContent = `${P.now.text}${P.now.run.lines ? ` ${many(P.now.run.lines.length, P.q.u)}.` : ""}`; if (P.level !== null) judge(); }
  function reset() { P.undo = []; P.changed = false; P.draw = false; pic.classList.remove("draw"); mark(); }
  function frameOf() { pic.setAttribute("style", `--ar:${P.W / P.H};aspect-ratio:${P.W}/${P.H}`); ov.setAttribute("viewBox", `0 0 ${P.W} ${P.H}`); pic.classList.toggle("pl-balls", P.kind === "balls"); E.$$("img", pic).forEach(x => x.remove()); if (P.src) pic.prepend(h("img", { src: P.src, alt: P.kind === "photo" ? "Your picture" : "Test picture", draggable: "false" })); scale(); }
  function scene({ kind, pic: n = 0, W, H, src, noun, list, q, start = null }) {
    if (url && src !== url) { URL.revokeObjectURL(url); url = null; }
    Object.assign(P, { kind, pic: n, W, H, src, noun, q: { ...q }, level: null, start: (start || list).map(b => [...b]) }); frameOf(); put(list); reset(); P.sel = kind === "balls" ? P.items[Math.min(7, P.items.length - 1)] : null; menus(); game.hidden = true; press(what, kind === "balls" ? "balls" : kind === "photo" ? "" : `p${n}`); press(steps, ""); settle();
  }
  function balls(list = grid(3, 5), q = Q0) { turn++; scene({ kind: "balls", W: W0, H: H0, src: null, noun: "ball", list, q, start: list }); }
  async function picture(n, list = null, q = null) {
    const my = ++turn, [id] = PICTURES[n]; from.textContent = "Opening the picture";
    try {
      const [row, det] = await Promise.all([E.api(`/api/rows/${encodeURIComponent(id)}`), data("detections")]); if (my !== turn) return;
      const d = det.rows[id], t = C.route(row.expression, row.normalised).template, two = t.clauses.length === 2, [a, b] = two ? t.clauses : [null, t.clauses[0]];
      scene({ kind: "picture", pic: n, W: row.width, H: row.height, src: E.orImg(row), noun: d.t, list: list && list.every(v => v[0] < row.width && v[1] < row.height) ? list.map(v => [v[0], v[1], Math.min(v[2], row.width), Math.min(v[3], row.height)]) : d.b, start: d.b, q: q || { k2: b[1], s2: b[0], u: two ? (horizontal(a[0]) ? "column" : "row") : "", k1: two ? a[1] : 1, s1: two ? a[0] : "top" } });
    } catch { if (my === turn) from.textContent = "The picture could not be loaded. Check the connection and try again."; }
  }
  /** From photo.js: the visitor's picture (a blob that stays in this browser) with the boxes of the small detector. */
  function photo({ blob, W, H, noun, list }) { turn++; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(blob); const grd = C.groupLines(list, "top").length > 1; scene({ kind: "photo", W, H, src: url, noun, list, q: grd ? { ...Q0, k2: 1, k1: 1 } : { ...Q0, u: "", k2: Math.min(2, list.length) } }); }

  /* ---- challenges */
  function level(n) {
    turn++; const l = LEVELS[n], list = l.scene(); scene({ kind: "balls", W: W0, H: H0, src: null, noun: "ball", list, q: l.q }); P.level = n; P.solved = false; P.sel = null; menus(); press(what, ""); press(steps, String(n)); told.textContent = ""; draw(); tell();
  }
  const ticks = () => E.$$("button", steps).forEach((b, i) => { const d = (won.done || []).includes(i); b.classList.toggle("done", d); b.setAttribute("aria-label", `Challenge ${i + 1}, ${LEVELS[i].t}${d ? ", solved" : ""}`); });
  function tell(...k) { const l = LEVELS[P.level]; game.hidden = false; game.classList.toggle("won", P.solved); game.replaceChildren(h("p", { class: "pl-goal" }, h("b", {}, `${P.level + 1}. ${l.t}. `), l.goal, " Moving a second ball puts the first one back."), ...k.filter(Boolean)); ticks(); }
  function judge() {
    const l = LEVELS[P.level], now = state2(boxes()), i = P.items.findIndex((x, k) => x.b.some((v, n) => Math.abs(v - P.start[k][n]) > .01)); if (i < 0) { P.solved = false; return tell(); }
    const d = Math.hypot(P.items[i].b[0] - P.start[i][0], P.items[i].b[1] - P.start[i][1]) / D; P.solved = l.done(P.first, now);
    if (!P.solved) return tell(h("p", { class: "small" }, l.score ? `Moved by ${d.toFixed(2)} of a ball. The answer is still the same.` : `Not yet. ${l.not(now)}`));
    won.done = [...new Set([...(won.done || []), P.level])]; if (l.score) won.best = Math.min(won.best ?? 9, d); keep(won);
    const low = l.score ? (l.low ??= smallest(l).d) : null, next = LEVELS[P.level + 1];
    tell(h("p", {}, h("b", {}, l.score ? `Solved with a move of ${d.toFixed(2)} of a ball. ` : "Solved. "), l.why), l.score ? h("p", { class: "small" }, d <= low + .015 ? "That is as small as it gets." : `Your best is ${won.best.toFixed(2)}. The smallest possible is about ${low.toFixed(2)}.`) : null, next ? h("p", {}, btn(`Next: ${next.t}`, () => level(P.level + 1), "primary")) : (won.done.length === LEVELS.length ? h("p", {}, "All four are solved.") : null));
  }

  /* ---- a link to the scene */
  async function share() {
    const a = `${location.origin}${location.pathname}#live?at=play&s=${pack(P)}`;
    try { await navigator.clipboard.writeText(a); linkBox.textContent = "The link is copied. Whoever opens it sees this scene and this question."; }
    catch { const i = h("input", { class: "line-in", readonly: true, value: a, "aria-label": "Link to this scene" }); linkBox.replaceChildren("Copy this link: ", i); i.select(); }
  }
  function open(s) { const v = unpack(s); if (!v) { balls(); linkBox.textContent = "This link does not hold a scene, so the playground starts from the beginning."; return; } if (v.pic === null) balls(v.boxes, v.q); else picture(v.pic, v.boxes, v.q); }

  balls(); ticks();
  return { open, photo, P, reduced };
}
