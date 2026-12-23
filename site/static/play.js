// "Playground": move the objects by hand and see the rows, the counting, the program and the answer change at once.
//
// The rules are those of the system (sim-core.js: rule parser, decidable check, template program, group_lines,
// order_from), run again on every movement. No model runs here. The balls are drawn; the boxes of the test pictures are
// the archived ones of SAM 3 until a visitor moves them; a picture of one's own comes from photo.js and stays on the
// device. A scene can be put into a link (balls and test pictures only). Nothing here is a result.

import * as C from "./sim-core.js";
import { data } from "./sim.js";

const W0 = 520, H0 = 400, D = 48, MOST = 60, KEY = "sg-play", TURN = 20, TRIES = 500;
const horizontal = s => s === "left" || s === "right", mid = b => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const many = (n, w) => `${n} ${n === 1 ? w : w === "person" ? "people" : /(s|x|z|ch|sh)$/.test(w) ? `${w}es` : `${w}s`}`, plural = w => many(2, w).slice(2);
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
export function solve(boxes, q, noun = "ball", alpha = C.ALPHA) {
  const a = ask(q, noun), r = C.route(a.expression, a.line);
  return { ...a, ...r, run: C.runTemplate(r.template, boxes, alpha) };
}
/** Distance between two neighbours along the axis that makes the rows, in sizes of a middle-sized box. */
export function gaps(boxes, b, side) {
  const c = v => mid(v)[horizontal(side) ? 0 : 1], ps = C.dedup(boxes), i = ps.map((v, k) => [v, k]).sort((x, y) => c(x[0]) - c(y[0]) || x[1] - y[1]).map(x => x[0]), at = i.indexOf(b);
  if (at < 0) return null;
  const e = ps.map(v => horizontal(side) ? v[2] - v[0] : v[3] - v[1]).sort((x, y) => x - y), med = e[Math.floor(e.length / 2)] || 1;
  return { before: at ? (c(b) - c(i[at - 1])) / med : null, after: at < i.length - 1 ? (c(i[at + 1]) - c(b)) / med : null };
}
/** Every question of the playground's kind whose answer is the box b. */
export function questions(boxes, b, noun = "ball", alpha = C.ALPHA) {
  if (!C.dedup(boxes).includes(b)) return [];
  const out = [], add = q => { if (q.k1 > 0 && q.k2 > 0 && q.k1 <= 20 && q.k2 <= 20 && solve(boxes, q, noun, alpha).run.answer === b) out.push(q); };
  for (const [u, S1, S2] of [["row", ["top", "bottom"], ["left", "right"]], ["column", ["left", "right"], ["top", "bottom"]]]) for (const s1 of S1) {
    const L = C.groupLines(boxes, s1, alpha), n = L.findIndex(l => l.includes(b));
    if (n >= 0) for (const s2 of S2) add({ k2: C.orderFrom(L[n], s2).indexOf(b) + 1, s2, u, k1: n + 1, s1 });
  }
  for (const s2 of C.SIDES) add({ k2: C.orderFrom(boxes, s2).indexOf(b) + 1, s2, u: "", k1: 1, s1: "top" });
  return out;
}
/** What each line of the template program does on this picture. */
export function steps(run, q, noun, all) {
  const o = k => C.ORDINALS[k - 1], unit = q.u, out = [{ key: "find", text: `find(“${noun}”) gives ${many(all, noun)}.${run.kept.length < all ? ` Boxes that cover each other count once, so ${run.kept.length} are left.` : ""}` }];
  if (unit) {
    out.push({ key: "lines", text: `group_lines puts them into ${many(run.lines.length, unit)}, numbered from the ${q.s1}.` });
    if (run.lines.length < q.k1) { out.push({ key: "pick", text: `There is no ${o(q.k1)} ${unit}, so the program stops here and returns nothing.` }); return out; }
    out.push({ key: "pick", text: `There is a ${o(q.k1)} ${unit}, so the program goes on with it.` });
  }
  out.push({ key: "seq", text: `order_from counts ${unit ? "it" : "all of them"} from the ${q.s2}: ${many(run.seq.length, noun)}.` });
  out.push({ key: "answer", text: run.answer ? `Number ${q.k2} is returned.` : `There is no number ${q.k2}, so nothing is returned.` });
  return out;
}
const random = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/** The same question on many slightly different sets of boxes: each shifted by up to `shift` of its size, or missed. */
export function shake(boxes, q, noun, { shift = 0, miss = 0, n = TRIES, alpha = C.ALPHA, seed = 1 } = {}) {
  const R = random(seed), hit = boxes.map(() => 0); let none = 0;
  for (let t = 0; t < n; t++) {
    const at = [], B = [];
    boxes.forEach((b, i) => { const x = (2 * R() - 1) * shift * (b[2] - b[0]), y = (2 * R() - 1) * shift * (b[3] - b[1]), gone = R() < miss; if (!gone) { at.push(i); B.push([b[0] + x, b[1] + y, b[2] + x, b[3] + y]); } });
    const a = B.length ? solve(B, q, noun, alpha).run.answer : null; if (a) hit[at[B.indexOf(a)]]++; else none++;
  }
  return { n, hit, none };
}
/** The camera turned by some degrees. The picture and the middles of the boxes turn; the boxes stay upright, as a detector draws them. */
export function camera(kind, W, H, deg) {
  if (!deg) return { k: 1, to: b => [...b], back: b => [...b] };
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), X = W / 2, Y = H / 2, k = kind === "balls" ? 1 : Math.min(W / (W * c + H * Math.abs(s)), H / (W * Math.abs(s) + H * c));
  const box = (x, y, w, g) => [x - w, y - g, x + w, y + g];
  return { k,
    to: b => { const [x, y] = mid(b), w = (b[2] - b[0]) * k / 2, g = (b[3] - b[1]) * k / 2; let u = X + k * (c * (x - X) - s * (y - Y)), v = Y + k * (s * (x - X) + c * (y - Y)); if (kind === "balls") { u = clamp(u, w, W - w); v = clamp(v, g, H - g); } return box(u, v, w, g); },
    back: b => { const [u, v] = mid(b), p = (u - X) / k, r = (v - Y) / k; return box(X + c * p + s * r, Y - s * p + c * r, (b[2] - b[0]) / k / 2, (b[3] - b[1]) / k / 2); } };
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
/** A scene of the guessing game; the rows get less even the longer the visitor is right. */
export function puzzle(streak, R = Math.random) {
  const n = (a, b) => a + Math.floor(R() * (b - a + 1)), rows = n(2, streak > 1 ? 4 : 3), cols = n(3, 5), j = Math.min(.04 + .035 * streak, .3) * D, col = R() < .25, one = a => a[n(0, a.length - 1)];
  let list = grid(rows, cols, 92, rows > 3 ? 88 : 105).map(b => { const x = (2 * R() - 1) * j, y = (2 * R() - 1) * j; return [b[0] + x, b[1] + y, b[2] + x, b[3] + y].map(tenth); }).map(b => [b[0], b[1], tenth(b[0] + D), tenth(b[1] + D)]);
  if (streak > 2) list = list.filter((_, i) => i !== n(0, list.length - 1) || list.length < 7);
  return { list, q: col ? { u: "column", k1: n(1, cols), s1: one(["left", "right"]), k2: n(1, rows), s2: one(["top", "bottom"]) } : { u: "row", k1: n(1, rows), s1: one(["top", "bottom"]), k2: n(1, cols), s2: one(["left", "right"]) } };
}

/* ---- a scene in a link: positions in tenths, which is also how the scene itself keeps them, so a link gives the same answer */
const tenth = v => Math.round(v * 10) / 10;
const SIDE = { l: "left", r: "right", t: "top", b: "bottom" }, UNIT = { r: "row", c: "column", w: "" };
const key = (o, v) => Object.keys(o).find(k => o[k] === v);
export function pack(P) {
  const q = P.q, n = v => Math.round(v * 10), pts = P.items.map(i => (P.kind === "balls" ? mid(i.b) : i.b).map(n).join("."));
  return [P.kind === "balls" ? "b" : `p${P.pic}`, q.k2, key(SIDE, q.s2), key(UNIT, q.u), q.k1, key(SIDE, q.s1), pts.join("-"), ...(P.tilt ? [`r${P.tilt}`] : []), ...(P.alpha && P.alpha !== C.ALPHA ? [`a${Math.round(P.alpha * 100)}`] : [])].join("~");
}
/** Reads a link. Anything that is not exactly a scene gives null; no text of the link reaches the page. */
export function unpack(s) {
  const m = /^(b|p[0-2])~(\d{1,2})~([lrtb])~([rcw])~(\d{1,2})~([lrtb])~([\d.-]{1,1800})(?:~r(-?\d{1,2}))?(?:~a(\d{1,3}))?$/.exec(String(s || "")); if (!m) return null;
  const q = { k2: +m[2], s2: SIDE[m[3]], u: UNIT[m[4]], k1: +m[5], s1: SIDE[m[6]] }, balls = m[1] === "b", pts = m[7].split("-").map(p => p.split(".").map(v => (/^\d{1,5}$/.test(v) ? v / 10 : NaN))), tilt = +(m[8] || 0), alpha = m[9] ? m[9] / 100 : C.ALPHA;
  if (q.k1 < 1 || q.k2 < 1 || q.k1 > 20 || q.k2 > 20 || pts.length > MOST || !pts.every(p => p.length === (balls ? 2 : 4) && p.every(v => v >= 0 && v <= 9999) && (balls ? p[0] <= W0 && p[1] <= H0 : p[2] > p[0] && p[3] > p[1]))) return null;
  if (q.u && horizontal(q.s2) !== (q.u === "row")) return null;
  if (q.u && horizontal(q.s1) === (q.u === "row")) return null;
  if (Math.abs(tilt) > TURN || alpha < .05 || alpha > 1) return null;
  return { q, pic: balls ? null : +m[1][1], boxes: balls ? pts.map(([x, y]) => ball(x, y)) : pts, tilt, alpha };
}

const LINE = [[/^\s*patches = /, "find"], [/group_lines/, "lines"], [/if len\(lines\)|^\s*return None$/, "pick"], [/seq = order_from/, "seq"], [/return seq/, "answer"]], LEVEL = { find: 1, lines: 2, pick: 3, seq: 4, answer: 5 };

export function mountPlay(root, E) {
  const { h, reduced } = E, P = { kind: "balls", pic: 0, W: W0, H: H0, noun: "ball", src: null, items: [], q: { ...Q0 }, sel: null, start: [], first: null, undo: [], level: null, guess: null, draw: false, solved: false, tilt: 0, alpha: C.ALPHA, step: null, zones: false, heat: null, tab: "prog" };
  const store = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }, keep = v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* storage blocked */ } };
  let turn = 0, frame = 0, url = null, won = store(), cam = camera("balls", W0, H0, 0), timer = 0, zoned = null;
  const btn = (t, f, c = "") => h("button", { type: "button", class: `btn sm ${c}`, onclick: f }, t), opt = (v, t, s) => h("option", { value: v, selected: s }, t);

  /* the stage: bands behind, the way of counting, then the objects */
  const field = h("g", { class: "pl-field" }), bands = h("g"), way = h("g"), things = h("g"), over = h("g"), ov = h("svg", { class: "sov" }, field, bands, way, things, over), pic = h("div", { class: "sim-pic pl-pic" }, ov);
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
    const x = P.level !== null || !!P.guess; tail.hidden = !q.u; word.textContent = P.noun; line.hidden = !x; line.nextSibling.hidden = x; line.textContent = `The ${ask(q, P.noun).expression.slice(4)}.`;
  }
  const setQ = q => { P.q = q; menus(); mark(); fresh(); draw(); speak(); };
  const read = () => {
    const q = { k2: +k2.value, s2: s2.value, u: un.value, k1: +k1.value, s1: s1.value };
    if (q.u && horizontal(q.s2) !== (q.u === "row")) q.s2 = q.u === "row" ? "left" : "top";
    if (horizontal(q.s1) === (q.u !== "column")) q.s1 = q.u === "column" ? "left" : "top";
    setQ(q);
  };
  [k2, s2, un, k1, s1].forEach(e => e.addEventListener("change", read));

  /* what the rules say now */
  const told = h("p", { class: "pl-say" }), live = h("p", { class: "sr", "aria-live": "polite", "aria-atomic": "true" }), nums = h("div", { class: "pl-nums" }), near = h("div", { class: "pl-near" }), code = h("pre", { class: "code pl-code", tabindex: "0", "aria-label": "The program for this question" }), from = h("p", { class: "small muted" }), game = h("div", { class: "pl-game", hidden: true });
  const tools = { run: btn("Run it line by line", () => play(), "primary"), add: btn("Add a ball", () => add()), del: btn("Remove", () => remove()), undo: btn("Undo", () => back()), mix: btn("Mix up", () => mix()), again: btn("Start again", () => again()), link: btn("Copy a link to this scene", () => share()) }, linkBox = h("p", { class: "small", role: "status" });
  const press = (g, v) => E.$$("button", g).forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === v)));
  const what = h("div", { class: "try-row", role: "group", "aria-label": "What to play with" }, ...[["balls", "Balls"], ...PICTURES.map(([, t], i) => [`p${i}`, t])].map(([v, t]) => h("button", { type: "button", class: "btn sm", "data-v": v, onclick: () => (v === "balls" ? balls() : picture(+v[1])) }, t)), h("a", { class: "btn sm", href: "#live?at=photo" }, "A picture of your own"));
  const levels = h("div", { class: "try-row", role: "group", "aria-label": "Challenges" }, h("span", { class: "small muted" }, "Challenges:"), ...LEVELS.map((l, i) => h("button", { type: "button", class: "btn sm", "data-v": String(i), onclick: () => level(i) }, `${i + 1}. ${l.t}`)), h("button", { type: "button", class: "btn sm", "data-v": "g", onclick: () => guess(0) }, "Guess the answer"));

  /* the four panels beside the stage */
  const sb = btn("Back", () => go(-1)), sn = btn("Next", () => go(1)), sc = h("span", { class: "small muted" }), one = h("div"), qs = h("div", { class: "pl-qs" }), zb = h("button", { type: "button", class: "btn sm", "aria-pressed": "false", onclick: () => { P.zones = !P.zones; draw(); } }, "Show where a move changes the answer"), zk = h("p", { class: "small pl-key", hidden: true }, h("i", { class: "z1" }), "another answer", h("i", { class: "z2" }), "no answer", h("i", { class: "z0" }), "no change");
  const range = (label, min, max, step, v, on) => { const i = h("input", { type: "range", min, max, step, value: v, "aria-label": label }), o = h("b", { class: "num" }); i.addEventListener("input", () => on(+i.value)); return { i, o, el: (t, note) => h("label", { class: "pl-r" }, h("span", {}, t, " ", o), i, note) }; };
  const rt = range("Turn the camera, in degrees", -TURN, TURN, 1, 0, v => { P.tilt = v; look(); fresh(); draw(); later2(); }), ra = range("A new row starts above", .05, 1, .05, C.ALPHA, v => { P.alpha = v; fresh(); draw(); later2(); }), nt = h("span", { class: "small muted" }), na = h("span", { class: "small muted" });
  const rs = range("Every box shifts by up to", 0, 50, 5, 10, v => { rs.o.textContent = `${v}%`; }), rm = range("The detector misses", 0, 30, 5, 0, v => { rm.o.textContent = `${v}%`; }), res = h("div", { class: "pl-res", role: "status" }); rs.o.textContent = "10%"; rm.o.textContent = "0%";
  const lim = h("span"), panels = {
    prog: h("div", {}, h("p", { class: "small muted" }, "Press a line, or run them one by one, to see what each does on the picture."), code, h("div", { class: "try-row" }, sb, sn, sc)),
    why: near,
    one: h("div", {}, one, qs, h("div", { class: "pl-zone" }, zb, zk)),
    if: h("div", {}, rt.el("Turn the camera by", nt), ra.el(lim, na), h("div", { class: "pl-shake" }, h("h3", {}, "How steady is this answer?"), h("p", { class: "small muted" }, "A detector is never exact. This asks the same question many times on slightly different boxes."), rs.el("Every box shifts by up to"), rm.el("The detector misses"), btn(`Try it ${TRIES} times`, () => test()), res)) };
  const tabs = h("div", { class: "seg pl-tabs", role: "group", "aria-label": "Look closer" }, ...[["prog", "Program"], ["why", "Rows"], ["one", "This ball"], ["if", "What if"]].map(([v, t]) => h("button", { type: "button", "data-v": v, onclick: () => tab(v) }, t)));
  function tab(v) { P.tab = v; press(tabs, v); for (const [k, e] of Object.entries(panels)) e.hidden = k !== v; if (v !== "one") P.zones = false; if (v !== "prog" && P.step !== null) { clearTimeout(timer); timer = 0; P.step = null; } draw(); }
  const side = h("div", { class: "pl-side" }, nums, tabs, ...Object.values(panels));
  root.replaceChildren(h("div", { class: "panel pad pl" }, h("div", { class: "pl-top" }, what, levels), game, form, told,
    h("div", { class: "pl-grid" }, h("div", {}, pic, h("div", { class: "try-row pl-tools" }, ...Object.values(tools)), linkBox, from), side), live));

  /* ---- objects: i.b is where an object is in the picture, i.v where the camera sees it. The rules work on what is seen. */
  const boxes = () => P.items.map(i => i.v), see = i => { i.v = cam.to(i.b); }, look = () => { cam = camera(P.kind, P.W, P.H, P.tilt); P.items.forEach(see); const im = pic.querySelector("img"); if (im) im.style.transform = P.tilt ? `rotate(${P.tilt}deg) scale(${cam.k.toFixed(5)})` : ""; };
  const snap = () => { P.undo.push({ b: P.items.map(i => [...i.b]), sel: P.items.indexOf(P.sel) }); if (P.undo.length > 60) P.undo.shift(); };
  function put2(i, v) {                                       // from a place on the stage to a place in the picture, in tenths
    const b = cam.back(v), w = P.kind === "balls" ? D : Math.min(P.W, tenth(b[2] - b[0])), g = P.kind === "balls" ? D : Math.min(P.H, tenth(b[3] - b[1])), x = tenth(clamp(b[0], 0, P.W - w)), y = tenth(clamp(b[1], 0, P.H - g)); i.b = [x, y, tenth(x + w), tenth(y + g)]; see(i);
  }
  function place(i, x, y) { const v = i.v, w = v[2] - v[0], g = v[3] - v[1], x0 = clamp(x, 0, P.W - w), y0 = clamp(y, 0, P.H - g); put2(i, [x0, y0, x0 + w, y0 + g]); }
  function put(list) {
    P.items = list.map(b => ({ b: [...b] })); P.items.forEach(see); things.replaceChildren(); P.sel = null;
    // large boxes first, so that a small one on top of them can still be taken
    [...P.items].sort((a, b) => (b.b[2] - b.b[0]) * (b.b[3] - b.b[1]) - (a.b[2] - a.b[0]) * (a.b[3] - a.b[1])).forEach(show);
  }
  const guessing = () => P.guess && !P.guess.done;
  function show(i) {
    const round = P.kind === "balls"; i.hit = round ? h("circle", { class: "pl-hit" }) : null; i.shape = h(round ? "circle" : "rect"); i.num = h("text", { class: "lb num mid", "text-anchor": "middle" });
    i.el = h("g", { class: "pl-i", tabindex: "0", role: "button" }, i.hit, i.shape, i.num); things.append(i.el);
    let off = null, was = null, moved = false;
    i.el.addEventListener("touchstart", e => e.preventDefault(), { passive: false });   // a finger on an object moves it, not the page
    i.el.addEventListener("pointerdown", e => {
      if (P.draw || e.button) return; e.preventDefault(); e.stopPropagation(); if (guessing()) return choose(i); if (locked(i)) { pick(i); return; }
      const [x, y] = at(e); off = [x - i.v[0], y - i.v[1]]; was = [x, y]; moved = false; pick(i); i.el.focus({ preventScroll: true }); i.el.setPointerCapture(e.pointerId);
    });
    i.el.addEventListener("pointermove", e => { if (!off) return; const [x, y] = at(e); if (!moved) { if (Math.hypot(x - was[0], y - was[1]) < 2 * u()) return; moved = true; snap(); only(i); fresh(); i.el.classList.add("drag"); } place(i, x - off[0], y - off[1]); later(); });
    const end = () => { if (!off) return; off = null; i.el.classList.remove("drag"); if (moved) settle(); }; i.el.addEventListener("pointerup", end); i.el.addEventListener("pointercancel", end);
    i.el.addEventListener("focus", () => pick(i));
    i.el.addEventListener("keydown", e => {
      if (guessing()) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(i); } return; }
      const s = (e.shiftKey ? 12 : 3) * (P.W / W0), d = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key];
      if (d) { e.preventDefault(); if (locked(i)) return; snap(); only(i); fresh(); place(i, i.v[0] + d[0], i.v[1] + d[1]); draw(); settle(); } else if ((e.key === "Delete" || e.key === "Backspace") && P.level === null) { e.preventDefault(); remove(); }
    });
  }
  const pick = i => { if (P.sel === i) return; P.sel = i; draw(); };
  const locked = i => P.level !== null && LEVELS[P.level].lock && P.items.indexOf(i) === P.first.index;
  /** In a challenge one ball may be moved: taking another one puts the first back. */
  function only(i) { if (P.level === null) return; P.items.forEach((j, k) => { if (j !== i) { j.b = [...P.start[k]]; see(j); } }); }
  function free() {                                          // the emptiest place for a new ball
    let best = [W0 / 2, H0 / 2], far = -1;
    for (let x = D; x <= W0 - D; x += 10) for (let y = D; y <= H0 - D; y += 10) { const d = Math.min(...P.items.map(i => { const [a, b] = mid(i.b); return Math.hypot(a - x, b - y); }), 200 + Math.min(x, W0 - x, y, H0 - y)); if (d > far) { far = d; best = [x, y]; } }
    return ball(...best);
  }
  const join = b => { snap(); const i = { b }; see(i); P.items.push(i); show(i); P.sel = i; fresh(); draw(); settle(); };
  function add() {
    if (P.items.length >= MOST) return;
    if (P.kind !== "balls") { P.draw = !P.draw; pic.classList.toggle("draw", P.draw); label(); return; }
    join(free());
  }
  function remove() { if (!P.sel || P.items.length < 2) return; snap(); const i = P.sel, k = P.items.indexOf(i); i.el.remove(); P.items.splice(k, 1); P.sel = P.items[Math.min(k, P.items.length - 1)]; fresh(); draw(); settle(); }
  function back() { const s = P.undo.pop(); if (!s) return; put(s.b); P.sel = P.items[s.sel] || null; fresh(); draw(); settle(); }
  function mix() { snap(); P.items.forEach(i => place(i, i.v[0] + (Math.random() - .5) * 74, i.v[1] + (Math.random() - .5) * 52)); fresh(); draw(); settle(); }
  function again() { if (P.level !== null) return level(P.level); snap(); P.tilt = 0; P.alpha = C.ALPHA; put(P.start); look(); fresh(); draw(); settle(); }

  /* drawing a missing box, and the corner that changes the size of the chosen one */
  let born = null;
  pic.addEventListener("pointerdown", e => { if (!P.draw) return; e.preventDefault(); const [x, y] = at(e); born = { x, y, r: h("rect", { class: "bx you" }) }; over.append(born.r); pic.setPointerCapture(e.pointerId); });
  pic.addEventListener("pointermove", e => { if (!born) return; const [x, y] = at(e); born.b = [clamp(Math.min(x, born.x), 0, P.W), clamp(Math.min(y, born.y), 0, P.H), clamp(Math.max(x, born.x), 0, P.W), clamp(Math.max(y, born.y), 0, P.H)]; shapeOf(born.r, born.b); });
  const drawn = () => { if (!born) return; const v = born.b; born.r.remove(); born = null; if (!v || Math.min(v[2] - v[0], v[3] - v[1]) < 8 * u()) return; P.draw = false; pic.classList.remove("draw"); const i = {}; put2(i, v); join(i.b); };
  pic.addEventListener("pointerup", drawn); pic.addEventListener("pointercancel", () => { if (born) { born.r.remove(); born = null; } });
  const corner = h("rect", { class: "pl-grip" }); let hold = false;
  corner.addEventListener("touchstart", e => e.preventDefault(), { passive: false });
  corner.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); hold = true; snap(); fresh(); corner.setPointerCapture(e.pointerId); });
  corner.addEventListener("pointermove", e => { if (!hold || !P.sel) return; const [x, y] = at(e), v = P.sel.v, m = 10 * u(); put2(P.sel, [v[0], v[1], clamp(x, v[0] + m, P.W), clamp(y, v[1] + m, P.H)]); later(); });
  ["pointerup", "pointercancel"].forEach(t => corner.addEventListener(t, () => { if (hold) { hold = false; settle(); } }));
  function grip() { const on = P.kind !== "balls" && P.sel, s = 13 * u(); if (!on) { corner.remove(); return; } if (!corner.isConnected) over.append(corner); const b = P.sel.v; for (const [k, v] of Object.entries({ x: b[2] - s / 2, y: b[3] - s / 2, width: s, height: s })) corner.setAttribute(k, v); }

  /* ---- the program, line by line */
  const fresh = () => { clearTimeout(timer); timer = 0; P.step = null; P.heat = null; res.replaceChildren(); };   // the picture changed: what was shown about it no longer holds
  function play() {
    clearTimeout(timer); if (timer) { timer = 0; draw(); return; }
    if (P.tab !== "prog") tab("prog"); P.heat = null; if (P.step === null || P.step >= P.steps.length - 1) P.step = 0; draw(); speak(); const next = () => { timer = setTimeout(() => { if (P.step === null || P.step >= P.steps.length - 1) { timer = 0; draw(); return; } P.step++; draw(); speak(); next(); }, 1500); }; next(); draw();
  }
  function go(d) { clearTimeout(timer); timer = 0; P.heat = null; P.step = P.step === null ? (d > 0 ? 0 : P.steps.length - 1) : clamp(P.step + d, 0, P.steps.length - 1); draw(); speak(); }
  code.addEventListener("click", e => { const s = e.target.closest("[data-k]"), n = s ? P.steps.findIndex(x => x.key === s.dataset.k) : -1; if (n >= 0) { clearTimeout(timer); timer = 0; P.heat = null; P.step = n; draw(); speak(); } });
  const speak = () => { live.textContent = P.step === null ? `${P.now.text}${P.now.run.lines ? ` ${many(P.now.run.lines.length, P.q.u)}.` : ""}` : P.steps[P.step].text; };

  /* ---- drawing */
  const shapeOf = (e, b) => { for (const [k, v] of Object.entries({ x: b[0], y: b[1], width: Math.max(1, b[2] - b[0]), height: Math.max(1, b[3] - b[1]) })) e.setAttribute(k, v.toFixed(1)); };
  const later = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; draw(); }); };
  function draw() {
    if (!P.items.length) return;
    const q = P.q, B = boxes(), r = solve(B, q, P.noun, P.alpha), { run } = r, round = P.kind === "balls", kept = new Set(run.kept), row = new Map(); (run.lines || []).forEach((l, i) => l.forEach(b => row.set(b, i)));
    P.steps = steps(run, q, P.noun, P.items.length); if (P.step !== null) P.step = Math.min(P.step, P.steps.length - 1);
    const st = P.step === null ? null : P.steps[P.step], L = guessing() ? 1 : st ? LEVEL[st.key] : 5, seq = run.seq || [], unit = q.u, shown = L < 4 ? [] : unit ? seq : seq.slice(0, q.k2), answer = L > 4 ? run.answer : null, total = P.heat && P.heat.n;
    bands.replaceChildren(...(round && run.lines && L > 1 ? run.lines.flatMap((l, i) => {
      const m = 8, x0 = Math.min(...l.map(b => b[0])) - m, y0 = Math.min(...l.map(b => b[1])) - m, on = L > 2 && i === q.k1 - 1, w = Math.max(...l.map(b => b[2])) + m - x0, g = Math.max(...l.map(b => b[3])) + m - y0, hz = horizontal(q.s1);
      return [h("rect", { class: `pl-band ${on ? "on" : ""}`, x: x0, y: y0, width: w, height: g, rx: 14 }), h("text", { class: `pl-rn ${on ? "on" : ""}`, x: hz ? x0 + w / 2 : Math.max(9, x0 - 11), y: hz ? Math.max(9, y0 - 11) : y0 + g / 2, "text-anchor": "middle" }, i + 1)]; }) : []));
    way.replaceChildren(...(run.answer && L > 3 && q.k2 > 1 ? [h("path", { class: "pl-way", d: seq.slice(0, q.k2).map((b, i) => `${i ? "L" : "M"}${mid(b).map(v => v.toFixed(1)).join(" ")}`).join("") })] : []));
    P.items.forEach((i, n) => {
      const b = i.v, [x, y] = mid(b), k = shown.indexOf(b), on = k >= 0, ans = !!answer && b === answer, twice = L > 0 && !kept.has(b), li = L > 1 ? row.get(b) : undefined, share = total ? P.heat.hit[n] / total : 0;
      i.el.setAttribute("class", `pl-i ${i === P.sel ? "sel" : ""} ${twice ? "twice" : ""} ${locked(i) ? "lock" : ""} ${guessing() ? "ask" : ""} ${P.guess && P.guess.mine === i ? "mine" : ""} ${i.el.classList.contains("drag") ? "drag" : ""}`);
      if (round) { const R = (b[2] - b[0]) / 2; for (const e of [i.hit, i.shape]) { e.setAttribute("cx", x.toFixed(1)); e.setAttribute("cy", y.toFixed(1)); } i.hit.setAttribute("r", R + 9); i.shape.setAttribute("r", R + (ans ? 4 : 0)); i.shape.setAttribute("class", `pl-ball ${ans ? "win" : on ? "in" : L === 1 && st ? "hot" : ""}`); }
      else { shapeOf(i.shape, b); i.shape.setAttribute("class", `bx ${ans ? "ans pl-a" : on ? "pl-on" : li === undefined || (L > 2 && li !== q.k1 - 1 && st) ? "cand" : L === 3 && li === q.k1 - 1 ? "pl-on" : li % 2 ? "l1" : "l0"}`); }
      i.num.setAttribute("x", x.toFixed(1)); i.num.setAttribute("y", y.toFixed(1)); i.num.textContent = total ? (share ? `${Math.max(1, Math.round(100 * share))}%` : "") : on ? k + 1 : ""; i.num.setAttribute("class", round ? `pl-t ${ans ? "win" : ""} ${total ? "pc" : ""}` : "lb num mid");
      i.el.setAttribute("aria-label", `${P.noun} ${n + 1}${li !== undefined && unit ? `, ${unit} ${li + 1}` : ""}${on ? `, number ${k + 1} in the count` : ""}${ans ? ", the answer" : ""}${twice ? ", counted once with the one it covers" : ""}`);
    });
    const N = run.lines ? run.lines.length : null, o = v => C.ORDINALS[v - 1];
    r.text = run.answer ? `The answer is number ${q.k2}${unit ? ` in the ${o(q.k1)} ${unit}` : ""}.` : unit && N < q.k1 ? `There is no ${o(q.k1)} ${unit}, so the program returns nothing.` : `${unit ? `The ${o(q.k1)} ${unit} has` : "The picture has"} only ${seq.length === 1 ? "one" : seq.length} ${many(seq.length, P.noun).replace(/^\d+ /, "")}, so the program returns nothing.`;
    const was = P.first && P.level === null && !P.guess ? (run.answer ? P.items.findIndex(i => i.v === run.answer) : -1) : null, moved = P.changed || P.tilt || P.alpha !== C.ALPHA;
    told.replaceChildren(guessing() ? "Which one does the program choose?" : st ? st.text : r.text, !st && was !== null && moved && was !== P.first.index ? h("span", { class: "tag pl-new" }, "not the answer of the start") : "");
    nums.replaceChildren(...[[run.kept.length, `${plural(P.noun)} found`], ...(unit && L > 1 ? [[N, many(N, unit).replace(/^\d+ /, "")], [run.line ? run.line.length : 0, `in the ${o(q.k1)} ${unit}`]] : [])].map(([v, t]) => h("div", {}, h("b", { class: "num" }, v), h("span", {}, t))));
    say.textContent = r.line; const p = C.templateProgram(r.template).trimEnd();
    if (code._p !== p) { code._p = p; code.replaceChildren(...p.split("\n").map(l => { const m = LINE.find(([re]) => re.test(l)); return h("span", { class: "cl", "data-k": m ? m[1] : null, html: `${E.pyHtml(l)}\n` }); })); }
    E.$$(".cl", code).forEach(e => e.classList.toggle("on", !!st && e.dataset.k === st.key)); side.classList.toggle("wait", !!guessing());
    sc.textContent = st ? `Step ${P.step + 1} of ${P.steps.length}` : `${P.steps.length} steps`; sb.disabled = P.step === 0; sn.disabled = P.step === P.steps.length - 1; tools.run.textContent = timer ? "Pause" : "Run it line by line";
    P.now = r; ruler(run); about(run); zones(run); grip(); label();
  }
  /** Why the chosen object belongs to its row: the step to the next one on each side, against the limit of the rule. */
  function ruler(run) {
    const T = E.$$("button", tabs), unit = P.q.u; T[1].textContent = unit ? `${unit[0].toUpperCase()}${unit.slice(1)}s` : "Order"; T[2].textContent = `This ${P.noun}`; if (P.tab !== "why") return;
    if (!run.lines) { near.replaceChildren(h("p", { class: "small muted" }, "Without a row or a column, only the order from one side matters.")); return; }
    const sd = P.q.s1, hz = horizontal(sd), g = P.sel && gaps(boxes(), P.sel.v, sd), it = P.kind === "balls" ? "ball" : "box", wide = hz ? "width" : "height";
    const bar = (t, v) => { const cut = v > P.alpha; return h("div", { class: "pl-gap" }, h("span", {}, t), h("div", { class: "pl-bar", "aria-hidden": "true" }, h("i", { style: `width:${Math.min(100, v * 100).toFixed(0)}%`, class: cut ? "cut" : "" }), h("em", { style: `left:${P.alpha * 100}%` })), h("b", { class: "num" }, v.toFixed(2)), h("span", { class: cut ? "cut" : "" }, cut ? `new ${unit}` : `same ${unit}`)); };
    near.replaceChildren(h("p", { class: "small muted" }, `They are taken in order, from ${hz ? "left to right" : "top to bottom"}. A new ${unit} starts when the step from one to the next is more than ${P.alpha.toFixed(2)} of a ${it}’s ${wide}.`),
      ...(g ? [g.before === null ? null : bar(`Step before the chosen ${P.noun}`, g.before), g.after === null ? null : bar(`Step after the chosen ${P.noun}`, g.after)].filter(Boolean) : [h("p", { class: "small" }, P.sel ? "It covers another one by half or more, so the two are counted once." : `Choose a ${P.noun} to see its steps.`)]));
  }
  /** Every way to ask for the chosen object. */
  function about(run) {
    if (P.tab !== "one") return; zb.disabled = !P.sel;
    if (!P.sel) { one.replaceChildren(h("p", { class: "small muted" }, `Choose a ${P.noun} to see every question that leads to it.`)); qs.replaceChildren(); return; }
    const Q = questions(boxes(), P.sel.v, P.noun, P.alpha), same = q => ["k1", "k2", "s1", "s2", "u"].every(k => (k[1] === "1" && !q.u) || q[k] === P.q[k]);
    one.replaceChildren(h("p", { class: "small muted" }, Q.length ? `${Q.length} questions lead to this ${P.noun}. Choose one to ask it.` : run.kept.includes(P.sel.v) ? "No question of this kind leads to it: it is further than the twentieth from every side." : "It covers another one by half or more, so the two are counted once and no question leads to it."));
    qs.replaceChildren(...Q.map(q => h("button", { type: "button", "aria-pressed": String(same(q)), onclick: () => { const i = P.sel; setQ(q); P.sel = i; draw(); } }, ask(q, P.noun).expression)));
  }
  /** Where the chosen object could be put, and what the program would answer then. The map stays while it is moved. */
  function zones(run) {
    const on = P.zones && P.sel && P.tab === "one" && P.level === null && !P.guess; zb.setAttribute("aria-pressed", String(!!P.zones)); zk.hidden = !on;
    if (!on) { if (zoned) field.replaceChildren(); zoned = null; return; }
    const id = JSON.stringify([P.items.indexOf(P.sel), P.items.filter(i => i !== P.sel).map(i => i.v), P.sel.v[2] - P.sel.v[0], P.q, P.alpha, P.tilt, P.kind, P.pic]); if (zoned === id) return; zoned = id;
    const B = boxes(), n = P.items.indexOf(P.sel), v = [...B[n]], w = v[2] - v[0], g = v[3] - v[1], base = run.answer ? B.indexOf(run.answer) : -1, X = 52, Y = Math.round(X * P.H / P.W), cw = P.W / X, ch = P.H / Y, out = []; B[n] = v;
    for (let j = 0; j < Y; j++) for (let i = 0, last = null; i < X; i++) {
      const x = clamp((i + .5) * cw, w / 2, P.W - w / 2), y = clamp((j + .5) * ch, g / 2, P.H - g / 2); v[0] = x - w / 2; v[1] = y - g / 2; v[2] = x + w / 2; v[3] = y + g / 2;
      const a = solve(B, P.q, P.noun, P.alpha).run.answer, z = (a ? B.indexOf(a) : -1) === base ? 0 : a ? 1 : 2;
      if (last && last.z === z) last.w++; else out.push(last = { z, i, j, w: 1 });
    }
    field.replaceChildren(...out.filter(c => c.z).map(c => h("rect", { class: `z${c.z}`, x: (c.i * cw).toFixed(1), y: (c.j * ch).toFixed(1), width: (c.w * cw + .4).toFixed(1), height: (ch + .4).toFixed(1) })));
  }
  /** From where to where a slider can go before the answer changes. */
  function holds() {
    const f = (vals, now, run) => { const id = v => { const [B, a] = run(v), r = solve(B, P.q, P.noun, a).run.answer; return r ? B.indexOf(r) : -1; }, z = vals.indexOf(now), base = id(now); let a = z, b = z; while (a > 0 && id(vals[a - 1]) === base) a--; while (b < vals.length - 1 && id(vals[b + 1]) === base) b++; return [vals[a], vals[b]]; };
    const deg = Array.from({ length: 2 * TURN + 1 }, (_, i) => i - TURN), al = Array.from({ length: 20 }, (_, i) => (i + 1) * 5 / 100), base = P.items.map(i => i.b), d = v => `${String(v).replace("-", "−")}°`;
    const [a, b] = f(deg, 0, v => { const c = camera(P.kind, P.W, P.H, v); return [base.map(c.to), P.alpha]; }), [c, e] = f(al, C.ALPHA, v => [boxes(), v]);
    rt.i.value = P.tilt; ra.i.value = P.alpha; rt.o.textContent = d(P.tilt); ra.o.textContent = P.alpha.toFixed(2); lim.textContent = P.q.u ? `A new ${P.q.u} starts above` : "A new row starts above"; ra.i.disabled = !P.q.u;
    nt.textContent = a === -TURN && b === TURN ? `The answer does not change between ${d(a)} and ${d(b)}.` : `The answer of 0° holds from ${d(a)} to ${d(b)}.`;
    na.textContent = P.q.u ? `The system uses 0.30. The answer is the same from ${c.toFixed(2)} to ${e.toFixed(2)}.` : "This question has no row or column, so the limit is not used.";
  }
  let held = 0; const later2 = () => { P.undo.length ? 0 : label(); linkBox.textContent = ""; clearTimeout(held); held = setTimeout(speak, 400); };
  function test() {
    fresh(); draw(); const s = +rs.i.value / 100, m = +rm.i.value / 100, now = P.now.run.answer ? P.items.findIndex(i => i.v === P.now.run.answer) : -1, t = shake(boxes(), P.q, P.noun, { shift: s, miss: m, alpha: P.alpha }), same = now < 0 ? t.none : t.hit[now], none = now < 0 ? 0 : t.none, other = t.n - same - none, w = v => `width:${(100 * v / t.n).toFixed(1)}%`;
    P.heat = t; draw(); res.replaceChildren(h("p", {}, h("b", {}, now < 0 ? `It returned nothing again in ${same} of ${t.n} tries.` : `The same answer in ${same} of ${t.n} tries.`)), h("div", { class: "pl-mix", "aria-hidden": "true" }, h("i", { class: "s0", style: w(same) }), h("i", { class: "s1", style: w(other) }), h("i", { class: "s2", style: w(none) })),
      h("p", { class: "small pl-key" }, h("i", { class: "s0" }), `same ${same}`, h("i", { class: "s1" }), `${now < 0 ? "an" : "another"} answer ${other}`, ...(now < 0 ? [] : [h("i", { class: "s2" }), `none ${none}`])), h("p", { class: "small muted" }, "The picture shows how often each one was the answer. This is about this scene only, not a result."));
  }
  function label() {
    const lv = P.level !== null, gs = !!P.guess, b = P.kind === "balls", odd = P.tilt || P.alpha !== C.ALPHA; tools.add.textContent = b ? "Add a ball" : P.draw ? "Draw it now, or press to stop" : "Add a box"; tools.add.setAttribute("aria-pressed", String(P.draw)); tools.add.hidden = tools.del.hidden = lv || gs; tools.mix.hidden = lv || gs || !b; tools.link.hidden = lv || gs || P.kind === "photo"; tools.run.hidden = !!guessing(); tools.undo.hidden = tools.again.hidden = gs;
    tools.del.disabled = !P.sel || P.items.length < 2; tools.undo.disabled = !P.undo.length; tools.again.disabled = !P.undo.length && !odd; E.$$("button", tabs).forEach((e, i) => { e.hidden = i > 1 && (lv || gs); });
    const w = odd ? `What if: ${[P.tilt ? `the camera is turned by ${String(P.tilt).replace("-", "−")}°` : null, P.alpha !== C.ALPHA ? `the limit is ${P.alpha.toFixed(2)} instead of ${C.ALPHA.toFixed(2)}` : null].filter(Boolean).join(", and ")}. ` : "";
    from.textContent = w + (b ? "" : P.kind === "photo" ? "Boxes of the small detector on your picture. It stays on this device, so there is no link for it." : P.changed || odd ? "This is no longer the archived run." : "Boxes found by SAM 3 in the archived test run. Drag one, pull its corner, or add one that is missing.");
    if (P.tab === "if") holds();
  }

  /* ---- after a change */
  const state2 = list => { const { run } = solve(list, P.q, P.noun); return { answer: run.answer, index: run.answer ? list.indexOf(run.answer) : -1, lines: run.lines ? run.lines.length : 0 }; }, mark = () => { P.first = state2(P.start); };
  function settle() { P.changed = P.items.length !== P.start.length || P.items.some((i, k) => i.b.some((v, n) => Math.abs(v - P.start[k][n]) > .05)); linkBox.textContent = ""; draw(); speak(); if (P.level !== null) judge(); }
  function frameOf() { pic.setAttribute("style", `--ar:${P.W / P.H};aspect-ratio:${P.W}/${P.H}`); ov.setAttribute("viewBox", `0 0 ${P.W} ${P.H}`); pic.classList.toggle("pl-balls", P.kind === "balls"); E.$$("img", pic).forEach(x => x.remove()); if (P.src) pic.prepend(h("img", { src: P.src, alt: P.kind === "photo" ? "Your picture" : "Test picture", draggable: "false" })); scale(); }
  function scene({ kind, pic: n = 0, W, H, src, noun, list, q, start = null, tilt = 0, alpha = C.ALPHA }) {
    if (url && src !== url) { URL.revokeObjectURL(url); url = null; }
    fresh(); Object.assign(P, { kind, pic: n, W, H, src, noun, q: { ...q }, level: null, guess: null, tilt, alpha, undo: [], changed: false, draw: false, start: (start || list).map(b => [...b]) }); pic.classList.remove("draw"); frameOf(); cam = camera(kind, W, H, tilt); put(list); look(); mark(); P.sel = kind === "balls" ? P.items[Math.min(7, P.items.length - 1)] : null; menus(); game.hidden = true; press(what, kind === "balls" ? "balls" : kind === "photo" ? "" : `p${n}`); press(levels, ""); settle();
  }
  function balls(list = grid(3, 5), q = Q0, more = {}) { turn++; scene({ kind: "balls", W: W0, H: H0, src: null, noun: "ball", list, q, start: list, ...more }); }
  async function picture(n, list = null, q = null, more = {}) {
    const my = ++turn, [id] = PICTURES[n]; from.textContent = "Opening the picture";
    try {
      const [row, det] = await Promise.all([E.api(`/api/rows/${encodeURIComponent(id)}`), data("detections")]); if (my !== turn) return;
      const d = det.rows[id], t = C.route(row.expression, row.normalised).template, two = t.clauses.length === 2, [a, b] = two ? t.clauses : [null, t.clauses[0]];
      scene({ kind: "picture", pic: n, W: row.width, H: row.height, src: E.orImg(row), noun: d.t, list: list && list.every(v => v[0] < row.width && v[1] < row.height) ? list.map(v => [v[0], v[1], Math.min(v[2], row.width), Math.min(v[3], row.height)]) : d.b, start: d.b, q: q || { k2: b[1], s2: b[0], u: two ? (horizontal(a[0]) ? "column" : "row") : "", k1: two ? a[1] : 1, s1: two ? a[0] : "top" }, ...more });
    } catch { if (my === turn) from.textContent = "The picture could not be loaded. Check the connection and try again."; }
  }
  /** From photo.js: the visitor's picture (a blob that stays in this browser) with the boxes of the small detector. */
  function photo({ blob, W, H, noun, list }) { turn++; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(blob); const grd = C.groupLines(list, "top").length > 1; scene({ kind: "photo", W, H, src: url, noun, list, q: grd ? { ...Q0, k2: 1, k1: 1 } : { ...Q0, u: "", k2: Math.min(2, list.length) } }); }

  /* ---- challenges */
  const plain = () => { if (P.tab === "one" || P.tab === "if") tab("prog"); P.zones = false; };
  function level(n) {
    turn++; const l = LEVELS[n], list = l.scene(); plain(); scene({ kind: "balls", W: W0, H: H0, src: null, noun: "ball", list, q: l.q }); P.level = n; P.solved = false; P.sel = null; menus(); press(what, ""); press(levels, String(n)); draw(); tell();
  }
  const ticks = () => E.$$("button", levels).forEach((b, i) => { if (!LEVELS[i]) return; const d = (won.done || []).includes(i); b.classList.toggle("done", d); b.setAttribute("aria-label", `Challenge ${i + 1}, ${LEVELS[i].t}${d ? ", solved" : ""}`); });
  function tell(...k) { const l = LEVELS[P.level]; game.hidden = false; game.classList.toggle("won", P.solved); game.classList.remove("lost"); game.replaceChildren(h("p", { class: "pl-goal" }, h("b", {}, `${P.level + 1}. ${l.t}. `), l.goal, " Moving a second ball puts the first one back."), ...k.filter(Boolean)); ticks(); }
  function judge() {
    const l = LEVELS[P.level], now = state2(boxes()), i = P.items.findIndex((x, k) => x.b.some((v, n) => Math.abs(v - P.start[k][n]) > .01)); if (i < 0) { P.solved = false; return tell(); }
    const d = Math.hypot(P.items[i].b[0] - P.start[i][0], P.items[i].b[1] - P.start[i][1]) / D; P.solved = l.done(P.first, now);
    if (!P.solved) return tell(h("p", { class: "small" }, l.score ? `Moved by ${d.toFixed(2)} of a ball. The answer is still the same.` : `Not yet. ${l.not(now)}`));
    won.done = [...new Set([...(won.done || []), P.level])]; if (l.score) won.best = Math.min(won.best ?? 9, d); keep(won);
    const low = l.score ? (l.low ??= smallest(l).d) : null, next = LEVELS[P.level + 1];
    tell(h("p", {}, h("b", {}, l.score ? `Solved with a move of ${d.toFixed(2)} of a ball. ` : "Solved. "), l.why), l.score ? h("p", { class: "small" }, d <= low + .015 ? "That is as small as it gets." : `Your best is ${won.best.toFixed(2)}. The smallest possible is about ${low.toFixed(2)}.`) : null, next ? h("p", {}, btn(`Next: ${next.t}`, () => level(P.level + 1), "primary")) : (won.done.length === LEVELS.length ? h("p", {}, "All four are solved.") : null));
  }

  /* ---- guess what the program will answer */
  function guess(streak) {
    turn++; const { list, q } = puzzle(streak); plain(); scene({ kind: "balls", W: W0, H: H0, src: null, noun: "ball", list, q }); P.guess = { streak, done: false, mine: null }; P.sel = null; menus(); press(what, ""); press(levels, "g"); draw(); speakGuess();
  }
  function speakGuess(...k) {
    const g = P.guess; game.hidden = false; game.classList.toggle("won", g.done && g.ok); game.classList.toggle("lost", g.done && !g.ok);
    game.replaceChildren(h("p", { class: "pl-goal" }, h("b", {}, "Guess the answer. "), g.done ? "" : "Press the ball that the program will choose. The rows get less even the longer you are right."), ...k, h("div", { class: "try-row" }, g.done ? btn("Next scene", () => guess(g.streak), "primary") : btn("It returns nothing", () => choose(null)), h("span", { class: "small" }, `In a row: ${g.streak}. Best: ${won.guess || 0}.`)));
    live.textContent = g.done ? game.textContent : `Guess the answer. ${line.textContent}`;
  }
  function choose(i) {
    const g = P.guess, a = P.now.run.answer, r = P.now, N = r.run.lines.length; g.done = true; g.mine = i; g.ok = i ? i.v === a : !a; g.streak = g.ok ? g.streak + 1 : 0; if (g.ok) { won.guess = Math.max(won.guess || 0, g.streak); keep(won); }
    P.sel = i; menus(); draw(); speakGuess(h("p", {}, h("b", {}, g.ok ? "Right. " : "Not this time. "), `The program sees ${many(N, P.q.u)}. `, r.text, g.ok ? "" : " You can move the balls now and find out why."));
  }

  /* ---- a link to the scene */
  async function share() {
    const a = `${location.origin}${location.pathname}#live?at=play&s=${pack(P)}`;
    try { await navigator.clipboard.writeText(a); linkBox.textContent = "The link is copied. Whoever opens it sees this scene and this question."; }
    catch { const i = h("input", { class: "line-in", readonly: true, value: a, "aria-label": "Link to this scene" }); linkBox.replaceChildren("Copy this link: ", i); i.select(); }
  }
  function open(s) { const v = unpack(s); if (!v) { balls(); linkBox.textContent = "This link does not hold a scene, so the playground starts from the beginning."; return; } const more = { tilt: v.tilt, alpha: v.alpha }; if (v.pic === null) balls(v.boxes, v.q, more); else picture(v.pic, v.boxes, v.q, more); }

  tab("prog"); balls(); ticks();
  return { open, photo, P, reduced, stop: () => { if (timer) { clearTimeout(timer); timer = 0; draw(); } }, start: n => (n === "guess" ? guess(0) : n === "balls" ? balls() : /^p[0-2]$/.test(n) ? picture(+n[1]) : LEVELS[+n - 1] ? level(+n - 1) : null), tab: v => { if (panels[v]) tab(v); } };
}
