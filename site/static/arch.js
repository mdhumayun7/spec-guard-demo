// The two architecture figures of the dissertation, drawn as live diagrams.
//
// Blocks, numbers, arrows and symbols follow the figures: nine numbered blocks for Spec-Guard, seven for
// the decidable router, and the frozen perception API as a shared component that is not a step.
//   q sentence, I picture, P prompt specification, z program, b-hat the program's box, b0 the detector's box,
//   l normaliser line, t parsed template, z_T and z_P the programs of the two routes, B-hat the set of boxes
// Used by the simulator (sim.js), the whole-test-set view, the live page (strip) and the videos.

const NS = "http://www.w3.org/2000/svg";
const S = (t, a = {}, ...kids) => { const e = document.createElementNS(NS, t); for (const [k, v] of Object.entries(a)) if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v); for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) e.append(k); return e; };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** Path through points with rounded corners. */
function rp(pts, r = 11) {
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]], l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]), q = Math.min(r, l1 / 2, l2 / 2);
    d += ` L${b[0] - (b[0] - a[0]) / l1 * q} ${b[1] - (b[1] - a[1]) / l1 * q} Q${b[0]} ${b[1]} ${b[0] + (c[0] - b[0]) / l2 * q} ${b[1] + (c[1] - b[1]) / l2 * q}`;
  }
  const e = pts[pts.length - 1];
  return `${d} L${e[0]} ${e[1]}`;
}
const X = i => 5 + 158 * i, CW = 124, L4 = [0, 1, 2, 3];
const gap = i => [[X(i) + CW + 1, 0], [X(i + 1) - 4, 0]];

export const VB = [0, 0, 1240, 398];
export const ARCH = {
  guard: {
    name: "Spec-Guard", letter: "B",
    nodes: [
      { id: "in", n: 1, t: ["Query", "input"], s: ["text q,", "image I"] }, { id: "spec", n: 2, t: ["Prompt", "spec. P"], s: ["C1–C5-G,", "eight levels"] },
      { id: "llm", n: 3, t: ["Frozen", "code LLM"], s: ["never sees", "image I"] }, { id: "prog", n: 4, t: ["Program"], s: ["z"] },
      { id: "g1", n: 5, t: ["Static", "check"], s: ["G1: contract"] }, { id: "run", n: 6, t: ["Restricted", "run"], s: ["runs z on I"] },
      { id: "chk", n: 7, t: ["Result", "checks"], s: ["G4 + property", "test"] }, { id: "out", n: 8, t: ["Final", "answer"], s: ["one box:", "b̂ or b0"] }
    ].map((n, i) => ({ ...n, x: X(i), y: 70, w: CW, h: 106 })).concat([{ id: "b0", n: 9, x: X(7), y: 250, w: CW, h: 118, t: ["Corrected", "B0 fallback"], s: ["find(q) top-1,", "no program"] }]),
    api: { x: 762, y: 250, w: 268, h: 80, rows: [["find", "exists", "best_text_match"], ["verify_property", "compute_depth"]] },
    legend: { x: 5, y: 262 }, failText: "check fails: to corrected B0",
    edges: {
      ...Object.fromEntries(["q", "P", "z1", "z2", "z3", "r", "a"].map((k, i) => [k, { d: rp(gap(i).map(([x]) => [x, 123])), kind: "text", sym: ["q", "P", "z", "z", "z", "b̂", "b̂"][i], lab: [X(i) + CW + 15.5, 113, "middle"], cnt: [X(i) + CW + 17, 146, "middle"] }])),
      pt: { d: "M383 70 C383 8 1015 8 1015 64", kind: "text", sym: "test", lab: [699, 15, "middle"], text: "property test (written by the LLM)", cnt: [699, 40, "middle"] },
      img: { d: rp([[67, 177], [67, 206], [826, 206], [826, 182]]), kind: "img", sym: "I", labs: [[77, 198, "start", "image I"], [818, 198, "end", "image I"]] },
      calls: { d: "M857 182 V244", kind: "img", two: true, sym: "I", labs: [[866, 211, "start", "calls,"], [866, 226, "start", "patches"]] },
      tcalls: { d: "M984 182 V244", kind: "img", two: true, sym: "b̂", labs: [[993, 211, "start", "test"], [993, 226, "start", "calls"]] },
      g1f: { d: rp([[699, 177], [699, 350], [1105, 350]]), kind: "fail", sym: "G1", labs: [[690, 296, "end", "G1 fails"]], cnt: [690, 314, "end"] },
      g4f: { d: rp([[1051, 177], [1051, 286], [1105, 286]]), kind: "fail", sym: "G4", labs: [[1059, 213, "start", "G4/PT"], [1059, 228, "start", "fails"]], cnt: [1059, 246, "start"] },
      b0: { d: "M1173 249 V183", kind: "fail", sym: "b0", lab: [1184, 219, "start"], cnt: [1184, 236, "start"] },
      img2: { d: rp([[896, 336], [896, 388], [1173, 388], [1173, 375]]), kind: "img", two: true, sym: "I", labs: [[905, 380, "start", "image I"], [1184, 386, "start", "image I"]] }
    }
  },
  router: {
    name: "Decidable router", letter: "A",
    nodes: [
      { id: "in", n: 1, t: ["Query", "input"], s: ["text q,", "image I"] }, { id: "norm", n: 2, t: ["Normaliser"], s: ["Qwen2.5-Coder-7B,", "greedy,", "48 tokens"] },
      { id: "parse", n: 3, t: ["Rule", "parser"], s: ["two clauses,", "either order"] }, { id: "check", n: 4, t: ["Decidable", "check"], s: ["parsed, and", "query preserved:", "all clauses in q?"] }
    ].map((n, i) => ({ ...n, x: X(i), y: 122, w: CW, h: 120 })).concat([
      { id: "T", n: 5, x: 690, y: 8, w: 136, h: 96, t: ["Route T"], s: ["template program", "by code, no LLM"] }, { id: "P", n: 6, x: 690, y: 262, w: 136, h: 96, t: ["Route P"], s: ["C5-G program,", "Qwen2.5-Coder-7B"] },
      { id: "out", n: 7, x: X(7), y: 122, w: CW, h: 120, t: ["Final", "answer"], s: ["set of boxes B̂,", "may be empty"], foot: ["evaluated by", "F1 @ IoU 0.5;", "exact-set accuracy"] }]),
    api: { x: 872, y: 142, w: 196, h: 80, rows: [["find", "group_lines"], ["order_from"]] },
    legend: { x: 163, y: 262 }, failText: "check fails: to route P",
    edges: {
      ...Object.fromEntries(["q", "l", "t"].map((k, i) => [k, { d: rp(gap(i).map(([x]) => [x, 182])), kind: "text", sym: ["q", "ℓ", "t"][i], lab: [X(i) + CW + 15.5, 172, "middle"], cnt: [X(i) + CW + 17, 205, "middle"] }])),
      qc: { d: rp([[67, 121], [67, 62], [541, 62], [541, 116]]), kind: "text", sym: "q", lab: [304, 53, "middle"], text: "q (the check compares the parsed clauses with q)" },
      yes: { d: rp([[604, 166], [643, 166], [643, 56], [685, 56]]), kind: "text", sym: "yes", labs: [[652, 122, "start", "yes"]], cnt: [652, 140, "start"] },
      no: { d: rp([[604, 198], [643, 198], [643, 310], [685, 310]]), kind: "fail", sym: "no", labs: [[652, 250, "start", "no"]], cnt: [652, 268, "start"] },
      zT: { d: rp([[827, 56], [954, 56], [954, 137]]), kind: "img", sym: "zT", lab: [886, 46, "middle"], cnt: [886, 74, "middle"] },
      zP: { d: rp([[827, 310], [954, 310], [954, 228]]), kind: "img", sym: "zP", lab: [886, 330, "middle"], cnt: [886, 300, "middle"] },
      B: { d: rp([[1069, 182], [1106, 182]]), kind: "img", sym: "B̂", lab: [1087, 172, "middle"], cnt: [1089, 205, "middle"] },
      I: { d: rp([[59, 243], [59, 388], [1000, 388], [1000, 228]]), kind: "img", sym: "I", labs: [[1010, 308, "start", "I"]] },
      qp: { d: rp([[75, 243], [75, 376], [758, 376], [758, 364]]), kind: "text", sym: "q", labs: [[85, 300, "start", "q, I"], [768, 375, "start", "q"]] }
    }
  }
};

/** b0, B0, zT and zP carry a subscript. */
function sym(t, text) {
  let low = false;
  t.replaceChildren(...text.split(/(b0|B0|zT|zP)/).filter(Boolean).flatMap(p => {
    if (/^(b0|B0|zT|zP)$/.test(p)) { const base = S("tspan", low ? { dy: "-.2em" } : {}, document.createTextNode(p[0])), sub = S("tspan", { dy: ".28em", "font-size": ".72em" }, document.createTextNode(p.slice(1))); low = true; return [base, sub]; }
    const r = S("tspan", low ? { dy: "-.2em" } : {}, document.createTextNode(p)); low = false; return [r];
  }));
  return t;
}
const txt = (x, y, s, cls, anchor) => sym(S("text", { x, y, class: cls, "text-anchor": anchor }), s);
let uid = 0;

/** Draws one figure. `pick(id)` is called with a block id, or "api:find" for a call of the perception API. */
export function drawArch(sys, { pick = null, legend = true, label = "" } = {}) {
  const A = ARCH[sys], id = `ar${++uid}`, R = { sys, edges: {}, nodes: {}, api: {}, svg: null };
  const svg = R.svg = S("svg", { class: "arch idle", viewBox: VB.join(" "), role: "group", "aria-label": label || `${A.name}: architecture with ${A.nodes.length} numbered blocks and a shared perception API` });
  const defs = S("defs"); svg.append(defs);
  for (const k of ["text", "img", "fail"]) for (const s of ["b", "f"]) defs.append(S("marker", { id: `${id}${k}${s}`, viewBox: "0 0 10 10", refX: 8.4, refY: 5, markerWidth: 9.5, markerHeight: 9.5, markerUnits: "userSpaceOnUse", orient: "auto-start-reverse", class: `mk ${k} ${s}` }, S("path", { d: "M1.2 1 L8.6 5 L1.2 9" })));
  const gE = S("g"), gL = S("g", { class: "labs" }), gN = S("g"), gC = S("g", { class: "cnts" }); svg.append(gE, gL, gN, gC);
  for (const [k, e] of Object.entries(A.edges)) {
    const m = `url(#${id}${e.kind}b)`, base = S("path", { class: `eb ${e.kind}`, d: e.d, "marker-end": m, "marker-start": e.two ? m : null }), flow = S("path", { class: `ef ${e.kind}`, d: e.d }), vol = S("path", { class: `ev ${e.kind}`, d: e.d });
    gE.append(vol, base, flow); flow.style.strokeDasharray = "0 9999";
    R.edges[k] = { ...e, base, flow, vol, labels: [] };
    if (e.lab) R.edges[k].labels.push(txt(e.lab[0], e.lab[1], e.text || e.sym, `el ${e.text ? "long" : ""}`, e.lab[2]));
    for (const [x, y, an, t] of e.labs || []) R.edges[k].labels.push(txt(x, y, t, "el long", an));
    gL.append(...R.edges[k].labels);
    if (e.cnt) gC.append(R.edges[k].count = txt(e.cnt[0], e.cnt[1], "", "ec", e.cnt[2]));
  }
  const press = (g, fn) => { if (!pick) return; g.setAttribute("tabindex", 0); g.setAttribute("role", "button"); g.addEventListener("click", fn); g.addEventListener("keydown", ev => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); ev.stopPropagation(); fn(); } }); };
  for (const n of A.nodes) {
    const cx = n.x + n.w / 2, one = n.t.length === 1, y0 = n.y + (one ? 58 : n.s.length > 2 ? 54 : 50), g = S("g", { class: `an c${n.n}`, "aria-label": `Block ${n.n}, ${n.t.join(" ")}: ${n.s.join(" ")}`.replaceAll("b̂", "b hat").replaceAll("B̂", "B hat") });
    const tight = n.t.length + n.s.length > 4;
    g.append(S("rect", { class: "halo", x: n.x - 4, y: n.y - 4, width: n.w + 8, height: n.h + 8, rx: 13 }), S("rect", { class: "card", x: n.x, y: n.y, width: n.w, height: n.h, rx: 9 }),
      S("path", { class: "strip", d: `M${n.x + .8} ${n.y + 9} v-1 a8.2 8.2 0 0 1 8.2 -8.2 h${n.w - 18} a8.2 8.2 0 0 1 8.2 8.2 v1 z` }),
      S("circle", { class: "bd", cx: n.x + 20, cy: n.y + 25, r: 10.5 }), S("text", { class: "bn", x: n.x + 20, y: n.y + 29.4, "text-anchor": "middle" }, document.createTextNode(n.n)));
    n.t.forEach((t, i) => g.append(txt(cx, y0 + 16 * i - (tight ? 1 : 0), t, "at", "middle")));
    const sy = y0 + 16 * (n.t.length - 1) + (tight ? 15 : 17);
    n.s.forEach((t, i) => g.append(txt(cx, sy + 13.5 * i, t, "as", "middle")));
    const v = S("text", { class: "av", x: n.x + n.w - 9, y: n.y + 29.4, "text-anchor": "end" }); g.append(v);
    (n.foot || []).forEach((t, i) => gL.append(txt(cx, n.y + n.h + 20 + 14 * i, t, "af", "middle")));
    R.nodes[n.id] = { ...n, g, v }; gN.append(g); press(g, () => pick(n.id));
  }
  const a = A.api, ga = S("g", { class: "api", "aria-label": "Frozen perception API, a shared component" }, S("rect", { class: "halo", x: a.x - 4, y: a.y - 4, width: a.w + 8, height: a.h + 8, rx: 13 }), S("rect", { class: "card", x: a.x, y: a.y, width: a.w, height: a.h, rx: 9 }), S("text", { class: "apt", x: a.x + a.w / 2, y: a.y + 20, "text-anchor": "middle" }, document.createTextNode("Frozen perception API")));
  a.rows.forEach((row, j) => {
    const ws = row.map(f => (f.length + 2) * 6.65 + 11), tot = ws.reduce((p, c) => p + c, 0) + 6 * (row.length - 1); let x = a.x + (a.w - tot) / 2;
    row.forEach((f, i) => {
      const y = a.y + 30 + 23.5 * j, g = S("g", { class: "fn", "aria-label": `${f}()` }, S("rect", { x, y, width: ws[i], height: 19, rx: 5 }), S("text", { x: x + ws[i] / 2, y: y + 13.4, "text-anchor": "middle" }, document.createTextNode(`${f}()`)));
      R.api[f] = { g, x: x + ws[i] / 2, y }; ga.append(g); press(g, () => pick(`api:${f}`)); x += ws[i] + 6;
    });
  });
  R.apiG = ga; gN.append(ga);
  if (legend) {
    const { x, y } = A.legend, rows = [["text", "text / code"], ["img", "image I, program execution, perception API"], ["fail", A.failText], ["box", "shared frozen component (not a step)"]];
    const g = S("g", { class: "lg" }, S("rect", { class: "lgb", x, y, width: 322, height: 100, rx: 7 }), S("text", { class: "lgt", x: x + 15, y: y + 20 }, document.createTextNode("Legend")));
    rows.forEach(([k, t], i) => { const yy = y + 36 + 17.5 * i; g.append(k === "box" ? S("rect", { class: "lgs", x: x + 15, y: yy - 6, width: 34, height: 13, rx: 3 }) : S("path", { class: `eb ${k}`, d: `M${x + 15} ${yy} H${x + 48}`, "marker-end": `url(#${id}${k}b)` }), txt(x + 59, yy + 4, t, "lgx", "start")); });
    R.legend = g; gL.append(g);
  }
  R.pkt = S("g", { class: "pkt", opacity: 0 }, S("rect", { x: -13, y: -11, width: 26, height: 22, rx: 11 }), S("text", { y: 4.6, "text-anchor": "middle" })); svg.append(R.pkt);
  return R;
}
/** Lengths need a laid-out path, so this is called once the svg is in the page. */
export function measure(R) { for (const e of Object.values(R.edges)) e.len = e.flow.getTotalLength(); return R; }

function reveal(e, go) {                 // draws the first `go` units of an edge, keeping the dashes of a failure edge
  const L = e.len, g = clamp(go, 0, L);
  if (g <= 0) { e.flow.style.strokeDasharray = "0 9999"; e.flow.removeAttribute("marker-end"); e.flow.removeAttribute("marker-start"); return; }
  if (e.kind !== "fail") e.flow.style.strokeDasharray = g >= L ? "none" : `${g} 9999`;
  else { const out = []; let p = 0; while (p < g) { const on = Math.min(8, g - p); out.push(on, 6); p += 14; } out[out.length - 1] = 9999; e.flow.style.strokeDasharray = out.join(" "); }
  const m = e.base.getAttribute("marker-end").replace(/b\)$/, "f)");
  if (g >= L - .5) { e.flow.setAttribute("marker-end", m); if (e.two) e.flow.setAttribute("marker-start", m); } else e.flow.removeAttribute("marker-end");
}

/** One moment of a run. done: edges already travelled; now: edges of this block, in order; way: 0 to 1 along them;
    also: edges that fill in beside them; k: 0 to 1 for those; sym: what the packet shows. */
export function paint(R, { done, now = [], way = 0, also = [], k = 0 }) {
  R.svg.classList.remove("idle");
  let left = way * now.reduce((n, e) => n + R.edges[e].len, 0), at = null;
  for (const [n, e] of Object.entries(R.edges)) if (!now.includes(n) && !also.includes(n)) reveal(e, done.has(n) ? e.len : 0);
  for (const n of now) { const e = R.edges[n]; reveal(e, left); if (left > 0 && left < e.len) at = [n, left]; left -= e.len; }
  for (const n of also) reveal(R.edges[n], k * R.edges[n].len);
  if (!at && k > 0 && k < 1 && also.length) at = [also[0], k * R.edges[also[0]].len];
  if (at) {
    const e = R.edges[at[0]], p = e.flow.getPointAtLength(at[1]), t = R.pkt.lastChild, r = R.pkt.firstChild;
    if (R.pkt._s !== e.sym) { sym(t, e.sym); R.pkt._s = e.sym; const w = Math.max(24, e.sym.length * 7.6 + 12); r.setAttribute("x", -w / 2); r.setAttribute("width", w); R.pkt.setAttribute("class", `pkt ${e.kind}`); }
    R.pkt.setAttribute("transform", `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)})`); R.pkt.setAttribute("opacity", 1);
  } else R.pkt.setAttribute("opacity", 0);
  return at;
}
export function idle(R) { R.svg.classList.add("idle"); for (const e of Object.values(R.edges)) reveal(e, 0); R.pkt.setAttribute("opacity", 0); for (const n of Object.values(R.nodes)) { n.g.setAttribute("class", `an c${n.n}`); n._c = null; n.v.textContent = ""; } R.apiG.setAttribute("class", "api"); R._a = null; for (const f of Object.values(R.api)) { f.g.setAttribute("class", "fn"); f._c = null; } }

/** The whole test set on the same figure: line widths follow the number of questions on each arrow. */
export function traffic(R, { total, edges, values = {}, bad = [], grow = 1 }) {      // grow: 0 to 1, for the videos
  idle(R); R.svg.classList.add("vol");
  for (const [k, e] of Object.entries(R.edges)) {
    const n = edges[k]; e.vol.style.strokeWidth = n ? (grow * Math.max(1.5, 14 * n / total)).toFixed(2) : 0; e.base.classList.toggle("none", n === 0);
    if (e.count) e.count.textContent = n === undefined || !grow ? "" : Math.round(grow * n).toLocaleString("en");
  }
  for (const [k, n] of Object.entries(R.nodes)) { n.v.textContent = values[k] || ""; n.g.classList.toggle("bad", bad.includes(k)); }
}

/** The numbered blocks as a line of chips, for places too narrow for the figure. states: {id: "on" | "off" | "bad"}. */
export function strip(h, sys, states = {}, values = {}) {
  const A = ARCH[sys], name = { spec: "Prompt spec. P", llm: "Frozen code LLM", b0: "Corrected B0 fallback" }, order = sys === "guard" ? ["in", "spec", "llm", "prog", "g1", "run", "chk", "b0", "out"] : ["in", "norm", "parse", "check", "T", "P", "api", "out"];
  const list = sys === "guard" ? order : order;
  return h("ol", { class: `strip-l ${sys}`, "aria-label": `${A.name}, block by block` }, ...list.map(id => {
    if (id === "api") return h("li", { class: `sc api ${states.api || ""}` }, h("i", {}, "API"), h("span", {}, "Perception API", values.api ? h("small", {}, values.api) : null));
    const n = A.nodes.find(x => x.id === id);
    return h("li", { class: `sc c${n.n} ${states[id] || ""}` }, h("i", {}, n.n), h("span", {}, name[id] || n.t.join(" "), values[id] ? h("small", {}, values[id]) : null));
  }));
}
