// Block-by-block simulator of the two architectures (page "How it works").
//
// The diagram is the figure of the dissertation (arch.js): the same numbered blocks, arrows and symbols. Every
// block shows its input and its output on a real test image. Two kinds of block, named on the page:
//   "archived"  output of a model (SAM 3, the code models, Qwen3-VL-8B), read from the archived run
//   "computed"  a rule that runs here, in the browser (sim-core.js, checked by deploy/check_sim.mjs)
// The picture is a pure function of the time (render), so the same code plays, steps, scrubs and is
// filmed for the videos (deploy/media/render_films.py).

import * as C from "./sim-core.js";
import * as A from "./arch.js";
import { compareView, polite } from "./extras.js";

let E = null;                 // helpers handed over by app.js: h, $, $$, f2, pyHtml, api, orImg, rcImg, reduced
const DATA = {};
async function data(name) {
  if (!DATA[name]) DATA[name] = fetch(new URL(`sim/${name}.json`, import.meta.url)).then(r => { if (!r.ok) throw new Error(`${name}.json: ${r.status}`); return r.json(); });
  return DATA[name];
}
const NTH = k => C.ORDINALS[k - 1] || `${k}th`;
const many = w => /(ch|x|ss|us)$/.test(w) ? w + "es" : /s$/.test(w) ? w : w + "s";
const plural = (n, w) => `${n} ${n === 1 ? w : many(w)}`;
const horizontal = s => s === "left" || s === "right";
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = x => { x = clamp(x); return x < .5 ? 2 * x * x : 1 - (2 - 2 * x) ** 2 / 2; };
const CODER = { ds: "DeepSeek-Coder-V2-Lite", q7: "Qwen2.5-Coder-7B" };
const TAU = .4;

/* ------------------------------------------------------------------ small builders */
const at = (t, el) => { el.dataset.at = t; return el; };
const rectOf = (b, cls, extra = {}) => E.h("rect", { class: cls, x: b[0], y: b[1], width: Math.max(1, b[2] - b[0]), height: Math.max(1, b[3] - b[1]), ...extra });
const inS = (cs, ok) => cs.film ? (ok ? "stated" : "not stated") : ok ? "stated in the sentence" : "not in the sentence";
const label = (x, y, cls, text, anchor) => E.h("text", { class: `lb ${cls}`, x, y, "text-anchor": anchor }, text);
const box = (title, ...kids) => E.h("div", { class: "io-b" }, title ? E.h("p", { class: "io-t" }, title) : null, ...kids);
function stream(el, from, to) {          // text appears word by word, as a language model writes it
  const words = [], walk = n => {
    for (const c of [...n.childNodes]) {
      if (c.nodeType === 3) {
        const f = document.createDocumentFragment();
        for (const w of c.data.match(/\s*\S+|\s+/g) || []) { const s = E.h("span", {}, w); words.push(s); f.append(s); }
        c.replaceWith(f);
      } else walk(c);
    }
  };
  walk(el);
  words.forEach((s, i) => { s.dataset.at = (from + (to - from) * i / Math.max(1, words.length)).toFixed(4); s.dataset.snap = "1"; });
  el.querySelectorAll("[class^=mk-]").forEach(m => { const f = m.querySelector("[data-at]"); if (f) { m.dataset.at = f.dataset.at; m.dataset.snap = "1"; } });
  return el;
}
function code(src, mode, from = .2, to = .85, hl = null) {
  const pre = E.h("pre", { class: "code sim-code", tabindex: "0", "aria-label": "Program" }), lines = String(src || "").replace(/\n+$/, "").split("\n");
  lines.forEach((l, i) => {
    const s = E.h("span", { class: "ln", html: E.pyHtml(l) || " " });
    pre.append(s, "\n"); if (hl && l.includes(hl)) s.classList.add("hl");
    if (mode === "lines") at(from + (to - from) * i / lines.length, s);
  });
  if (mode === "stream") stream(pre, from, to);
  return pre;
}
const ORD_RE = new RegExp(`^(${C.ORDINALS.join("|")}|\\d+(st|nd|rd|th)?|(left|right|top|bottom)most)$`, "i");
/** Marks the words that carry the side, the number, the unit and the object, so both phrasings can be compared. */
function marked(text, noun) {
  const nouns = new Set((noun || "").toLowerCase().split(/\s+/).filter(Boolean).flatMap(w => [w, w + "s", w.replace(/s$/, "")]));
  return text.split(/(\s+)/).map(w => {
    const k = w.toLowerCase().replace(/[{}.,]/g, "");
    const c = !k ? null : /^(left|right|top|bottom)$/.test(k) ? "side" : ORD_RE.test(k) ? "num" : /^(row|column)s?$/.test(k) ? "unit" : nouns.has(k) ? "noun" : null;
    return c ? E.h("span", { class: `mk-${c}` }, w) : w;
  });
}
const verdict = (ok, yes, no, t) => at(t, E.h("p", { class: `vd ${ok ? "ok" : "no"}` }, E.h("b", { "aria-hidden": "true" }, ok ? "✓" : "✕"), ok ? yes : no));
const tested = (rows, from, to) => E.h("table", { class: "chk" }, E.h("tbody", {}, ...rows.map((r, i) =>
  at(from + (to - from) * i / Math.max(1, rows.length), E.h("tr", { class: r.ok ? "ok" : "no" }, E.h("td", {}, r.ok ? "✓" : "✕"), E.h("td", {}, r.k), E.h("td", {}, r.v))))));

const lane = (cls, big, small, t) => at(t, E.h("p", { class: `lane ${cls}` }, E.h("b", {}, big), small));
const mono = t => E.h("p", { class: "line" }, t);
/** Functions of the frozen perception API that a program text calls, by the names in the figure. */
function calls(src, sys) {
  const s = String(src || ""), on = [];
  if (/\.find\(/.test(s)) on.push("find");
  if (sys === "router") { if (/group_lines\(/.test(s)) on.push("group_lines"); if (/order_from\(/.test(s)) on.push("order_from"); return on; }
  if (/exists\(/.test(s)) on.push("exists");
  if (/best_text_match\(/.test(s)) on.push("best_text_match");
  if (/verify_property\(/.test(s)) on.push("verify_property");
  if (/compute_depth\(|depth_order\(|is_behind\(|is_in_front_of\(|is_between_3d\(|distance_3d\(/.test(s)) on.push("compute_depth");
  return on;
}
const MODEL = { find: "SAM 3", exists: "SAM 3", best_text_match: "SigLIP 2", verify_property: "SigLIP 2", compute_depth: "Depth Anything V2" };
const callList = on => E.h("p", { class: "fnl" }, ...(on.length ? on : ["none"]).map(f => E.h("span", {}, E.h("code", {}, on.length ? `${f}()` : "no call"), MODEL[f] ? E.h("small", {}, MODEL[f]) : null)));
function ladder(P, level, film) {          // the eight levels of the prompt specification
  const { h } = E, say = h("p", { class: "small" }), row = h("div", { class: "lvls", role: "group", "aria-label": "The eight levels of the prompt specification" });
  const show = l => { say.replaceChildren(h("b", {}, `${l.id} adds. `), l.adds); [...row.children].forEach(b => b.classList.toggle("sel", b.dataset.l === l.id)); };
  row.append(...P.levels.map((l, i) => at(.16 + .035 * i, h(film ? "span" : "button", { type: film ? null : "button", "data-l": l.id, class: l.id === level ? "cur" : "", title: film ? null : l.adds, onclick: film ? null : () => show(l) }, l.id))));
  show(P.levels.find(l => l.id === level));
  return [row, at(.46, say)];
}

/* ------------------------------------------------------------------ steps: the decidable router, seven blocks */
function routerSteps(cs) {
  const { h, f2 } = E, { row, line, expression, W, H, custom, film } = cs;
  const r = C.route(expression, line), t = r.template, det = cs.det, tau = cs.tau || TAU;
  const found = det && t && det.t === t.noun ? det.b : null, boxCap = found ? found.length : 0;
  const S = [], push = s => S.push(s);
  const mk = () => marked(expression, t && t.noun), qp = () => h("p", { class: "qbig" }, "“", ...mk(), "”"), lp = big => h("p", { class: `line ${big ? "big" : ""}` }, ...marked(line, t && t.noun));
  push({ id: "in", node: "in", n: 1, edges: [], dur: 3.4, kind: "given", title: "Query input", short: "Input", val: "q, I", guess: !custom && row.gt.length === 1,
    plain: "The system gets a sentence q that points to something, and a picture I. It must put a box around exactly that thing.",
    tech: "One image and one referring expression of at most 200 characters. The answer is a set of boxes: one for a counting question, several for “every bus”, none when nothing matches.",
    in: () => [box("Sentence q", qp())], out: () => [box("Sent on", at(.3, h("p", {}, h("b", {}, "q"), " goes to the normaliser, and again to block 4 for the comparison.")), at(.55, h("p", {}, h("b", {}, "I"), ` (${W} × ${H} pixels) waits for the perception API.`)))], layer: () => [] });
  if (custom) push({ id: "norm", node: "norm", n: 2, edges: ["q"], dur: 3.4, kind: "given", title: "Normaliser, skipped", short: "Normaliser", val: "yours", skipped: true,
    plain: "You wrote the fixed-form line yourself with the menus, so the language model is not needed here.",
    tech: "Normally Qwen2.5-Coder-7B writes this line. A language model cannot run in this page, so your question enters after it. Every block from here on is computed for your question.",
    in: () => [box("Your question", qp())], out: () => [box("Fixed-form line ℓ", at(.3, lp(true)))], layer: () => [] });
  else push({ id: "norm", node: "norm", n: 2, edges: ["q"], dur: 5.2, kind: "archived", title: "Normaliser", val: "1 line", ms: cs.ms && cs.ms.normaliser,
    plain: "A language model rewrites the sentence into one fixed pattern that a simple rule can read. It only rewords; it never sees the picture.",
    tech: "Qwen2.5-Coder-7B-Instruct, greedy decoding, at most 48 new tokens, prompt prompts/e27_normalise.prompt (frozen in E27). The line is its archived output for this sentence.",
    in: () => [box("Sentence q", qp())],
    out: () => [box("Fixed-form line ℓ", stream(lp(true), .25, .62)),
      at(.72, h("p", { class: "legend-mk" }, h("span", { class: "mk-side" }, "side"), h("span", { class: "mk-num" }, "number"), h("span", { class: "mk-unit" }, "row or column"), h("span", { class: "mk-noun" }, "object")))], layer: () => [] });
  push({ id: "parse", node: "parse", n: 3, edges: ["l"], dur: 5, kind: "computed", title: "Rule parser", short: "Parser", val: t ? "t found" : "no t", bad: !t,
    plain: t ? "A fixed rule, not a model, reads the line and takes out its parts: what to count, from which side, and how far. The result is the template t." : "A fixed rule, not a model, tries to read the line. It finds no counting pattern, so there is no template t.",
    tech: "The parser of E17 (scripts/ordinal_template.py) with amendment 1 of E27: one or two clauses “from side {number} row or column”, in either order, then the object. It always ends, and it gives the same result every time.",
    in: () => [box("Fixed-form line ℓ", lp())],
    out: () => [verdict(!!t, "The rule can read it.", "The rule cannot read it.", .2),
      t ? box("Template t", h("table", { class: "chk plain" }, h("tbody", {}, at(.34, h("tr", {}, h("td", {}, "object"), h("td", {}, h("span", { class: "mk-noun" }, t.noun)))),
        ...t.clauses.map(([s, k, u], i) => at(.46 + .12 * i, h("tr", {}, h("td", {}, i || !u ? "count" : `${u}`), h("td", {}, h("span", { class: "mk-num" }, NTH(k)), " from the ", h("span", { class: "mk-side" }, s)))))))) : null], layer: () => [] });
  const cl = t ? C.preservation(expression, t) : [];
  push({ id: "check", node: "check", n: 4, edges: ["t"], also: ["qc"], dur: 7, kind: "computed", title: "Decidable check", short: "Check", val: r.route === "T" ? "yes" : "no", bad: r.route === "P", editable: !film && !custom, off: r.route === "T" ? ["P"] : ["T"],
    plain: r.route === "T" ? "Two conditions with a plain yes or no. Was the line parsed? Is every clause of it stated in the sentence? Both hold, so ordinary code may write the program."
      : t ? "The line was parsed, but it claims something the sentence never said. The check catches this, and a language model writes the program instead."
        : "Nothing was parsed, so there is nothing for a template to fill in. A language model writes the program.",
    tech: "Condition 1 is the parser’s result. Condition 2 is query preservation (E28, amendment 1): the side, the number and the unit of every clause must be stated in q. No model is asked, so the route is the same every time.",
    in: () => [box("Template t", t ? h("p", { class: "line" }, ...marked(line, t.noun)) : h("p", {}, "none")), box("Sentence q, again", h("p", {}, "“", ...mk(), "”"))],
    out: () => [box("1. Parsed?", verdict(!!t, "Yes.", "No.", .18)),
      t ? box("2. Is every clause of t in q?", tested(cl.flatMap(c => [
        { ok: c.sideOk, k: `“${c.side}”`, v: inS(cs, c.sideOk) }, { ok: c.kOk, k: `“${NTH(c.k)}”`, v: inS(cs, c.kOk) },
        ...(c.unit ? [{ ok: c.unitOk, k: `“${c.unit}”`, v: inS(cs, c.unitOk) }] : [])]), .34, .7)) : null,
      lane(r.route, r.route === "T" ? "Yes: route T" : "No: route P", r.route === "T" ? "code writes the program" : "a language model writes the program", .8)], layer: () => [] });

  if (r.route === "T") {
    const src = C.templateProgram(t), run = found ? C.runTemplate(t, found) : null;
    push({ id: "T", node: "T", n: 5, edges: ["yes"], dur: 5, kind: "computed", title: "Route T: template program", short: "Route T", val: `${src.trim().split("\n").length} lines`,
      plain: "Ordinary code fills in a short program from the parts of t. The same template always gives the same program, and no language model is involved.",
      tech: "template_program() of scripts/e28_route.py, written here by its browser port. It uses three calls of the perception API: find, group_lines and order_from.",
      in: () => [box("Template t", h("table", { class: "chk plain" }, h("tbody", {}, h("tr", {}, h("td", {}, "object"), h("td", {}, h("span", { class: "mk-noun" }, t.noun))),
        ...t.clauses.map(([s, k, u], i) => h("tr", {}, h("td", {}, i || !u ? "count" : `${u}`), h("td", {}, h("span", { class: "mk-num" }, NTH(k)), " from the ", h("span", { class: "mk-side" }, s)))))))],
      out: () => [box(["Program z", h("sub", {}, "T")], code(src, "lines", .22, .78))], layer: () => [] });
    push({ id: "find", node: "api", fn: ["find"], edges: ["zT"], also: ["I"], dur: 5.4, kind: cs.photo ? "browser" : "archived", title: "find(): look for the object", short: "find()", val: found ? plural(boxCap, "box") : "not stored", ms: cs.ms && cs.ms.execution, threshold: !film && !custom && !!(cs.full && cs.full.s.length),
      plain: `The program asks the detector for every “${t.noun}” in the picture. It draws a box around each one it is confident about.`,
      tech: cs.photo ? "In the reported system SAM 3 answers this call. It needs a GPU, so here a small detector (YOLOX-s, 80 kinds of object) found the boxes a moment ago in your browser. It misses more, so this run says nothing about the reported scores."
        : "SAM 3 (facebook/sam3) with the noun as its text prompt. Boxes with a score of at least 0.40 are kept, a threshold chosen on the OpenRef dev split. These are the archived boxes of the test run.",
      in: () => [box("Call", mono(`find("${t.noun}")`), h("p", { class: "small muted" }, tau === TAU ? "on the whole picture I" : `on the whole picture I, with your threshold ${f2(tau)}`))],
      out: () => [box("Result", found ? at(.7, h("p", { class: "bignum" }, h("b", {}, boxCap), boxCap === 1 ? "box" : "boxes")) : h("p", {}, "The detections for this word were not stored.")),
        found && det.s.length ? at(.78, h("p", { class: "small muted" }, `Confidence between ${f2(Math.min(...det.s))} and ${f2(Math.max(...det.s))}.`)) : null],
      scan: true, layer: () => (found || []).map(b => at(.2 + .42 * ((b[1] + b[3]) / 2) / H, rectOf(b, "bx cand"))) });
    if (run && run.lines) {
      const s1 = run.side1, u = horizontal(s1) ? "column" : "row", m = run.lines.length, ok = m >= run.lineIndex, merged = found.length - run.kept.length;
      push({ id: "group", node: "api", fn: ["group_lines"], edges: [], dur: 6.4, kind: "computed", title: `group_lines(): find the ${u}s`, short: "group_lines()", val: plural(m, u),
        plain: `The boxes are sorted into ${u}s by their position, and the ${u}s are numbered from the ${s1}. A new ${u} starts wherever there is a clear gap.`,
        tech: `A new ${u} starts where the distance between neighbouring centres is more than 0.3 of the median box ${horizontal(s1) ? "width" : "height"}. Boxes that overlap by 0.5 IoU or more count as one object. Both settings were chosen on the dev split.`,
        in: () => [box("Boxes", h("p", {}, `${plural(found.length, "box")} from find()`, merged ? `, ${merged} merged as duplicate${merged > 1 ? "s" : ""}` : ""))],
        out: () => [box(`Centres along the picture, ${horizontal(s1) ? "left to right" : "top to bottom"}`, strip(run, W, H, s1)),
          at(.8, h("p", {}, ok ? [h("b", {}, plural(m, u)), `. The ${NTH(run.lineIndex)} from the ${s1} holds ${plural(run.line.length, t.noun)}.`] : [h("b", {}, plural(m, u)), `, so there is no ${NTH(run.lineIndex)}. The program returns nothing.`]))],
        layer: () => run.lines.flatMap((ln, i) => {
          const a = .16 + .46 * i / m, x0 = Math.min(...ln.map(b => b[0])), x1 = Math.max(...ln.map(b => b[2])), y0 = Math.min(...ln.map(b => b[1])), y1 = Math.max(...ln.map(b => b[3]));
          const on = ok && i === run.lineIndex - 1, g = h("g", { class: on ? "gl on" : "gl", "data-dim": on ? null : .72 });
          ln.forEach(b => g.append(rectOf(b, `bx ${i % 2 ? "l1" : "l0"}`)));
          g.append(horizontal(s1) ? label((x0 + x1) / 2, Math.max(0, y0), "num up", i + 1, "middle") : label(Math.max(0, x0), (y0 + y1) / 2, "num side", i + 1, "end")); return [at(a, g)];
        }) });
    }
    if (run && run.seq) {
      const u = run.side1 ? (horizontal(run.side1) ? "column" : "row") : "picture", k = run.k, ok = !!run.answer;
      push({ id: "order", node: "api", fn: ["order_from"], edges: [], dur: 5.6, kind: "computed", title: "order_from(): count", short: "order_from()", val: ok ? `the ${NTH(k)}` : "nothing",
        plain: `${run.side1 ? `Inside that ${u} the` : "The"} boxes are counted from the ${run.side2}. ${ok ? `Number ${k} is the one the sentence asks for.` : `There are only ${run.seq.length}, so there is no number ${k}.`}`,
        tech: "order_from() sorts by box centre from the named side; the program then takes one element of that list, or returns None when the list is too short. It never guesses.",
        in: () => [box("Boxes", h("p", {}, `${plural((run.line || found).length, "box")} ${run.line ? `in the chosen ${u}` : "in the picture"}`)), box("Count from", h("p", {}, "the ", h("span", { class: "mk-side" }, run.side2)))],
        out: () => [box("Counting", h("ol", { class: "tally" }, ...run.seq.slice(0, 14).map((_, j) => at(.18 + .5 * j / Math.min(14, Math.max(k, 1)), h("li", { class: j === k - 1 ? "hit" : "" }, j + 1)))),
          at(.78, h("p", {}, ok ? [`Number ${k} is returned: `, h("code", {}, `seq[${k - 1}]`)] : "The program returns nothing.")))],
        layer: () => run.seq.flatMap((b, j) => {
          const a = .16 + .5 * j / Math.max(k, 1), hit = j === k - 1, g = h("g", { class: hit ? "cnt hit" : "cnt", "data-dim": hit ? null : .8 }, rectOf(b, "bx l0"), label((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, "num mid", j + 1, "middle"));
          return a > .74 ? [at(.74, g)] : hit ? [at(a, g), at(.78, rectOf(b, "bx ans"))] : [at(a, g)];
        }) });
    }
    const answer = found ? (run.answer ? [run.answer] : []) : custom || cs.edited ? [] : row.router_boxes;
    push(answerStep(cs, answer, "T", run && run.why));
  } else {
    const src = cs.programP, sgg = cs.guardP || {}, args = [...String(src || "").matchAll(/\.find\(\s*(['"])(.*?)\1/g)].map(m => m[2]);
    const hit = args.filter(a => det && det.t === a), ans = cs.boxesP || [], other = calls(src, "guard").filter(f => f !== "find");
    push({ id: "P", node: "P", n: 6, edges: ["no"], also: ["qp"], dur: 6.4, kind: "archived", title: "Route P: generated program", short: "Route P", val: `${String(src || "").trim().split("\n").length} lines`, ms: cs.ms && cs.ms.program,
      plain: "A language model writes a short Python program for the original sentence q. It may only use the tools it was shown, such as find().",
      tech: `Qwen2.5-Coder-7B-Instruct with prompt C5-G (prompts/api_depth_desc_c5g.prompt), greedy, at most 320 new tokens; its archived output. The static checks are recorded here and do not change the answer: G1 ${sgg.G1 && sgg.G1.fires ? `fails (${sgg.G1.reason})` : "passes"}, G2 ${sgg.G2 && sgg.G2.fires ? `fails (${sgg.G2.reason})` : "passes"}.`,
      in: () => [box("Sentence q", h("p", {}, `“${expression}”`)), box("Prompt C5-G", h("p", {}, "The list of tools, the rules for using them, and worked examples."))],
      out: () => [box(["Program z", h("sub", {}, "P")], code(src, "stream", .22, .88))], layer: () => [] });
    push({ id: "run", node: "api", fn: calls(src, "router"), edges: ["zP"], also: ["I"], dur: 6, kind: "archived", title: "Run the program", short: "Run", wide: true, val: plural(ans.length, "box"), ms: cs.ms && cs.ms.execution,
      plain: "The program runs in a closed box: no files, no internet, a time limit. Each find() call goes to the detector and comes back with boxes.",
      tech: "Restricted namespace with the API functions only; SAM 3 answers find() at threshold 0.40. The returned boxes are the archived result of the run.",
      in: () => [box(["Program z", h("sub", {}, "P")], code(src, "still"))],
      out: () => [box("Calls", ...(args.length ? args : ["none"]).map((a, i) => at(.25 + .1 * i, h("p", { class: "line" }, args.length ? `find("${a}")` : "no find() call", hit.includes(a) ? h("span", { class: "ret" }, ` ${plural(det.b.length, "box")}`) : null))),
          other.length ? at(.5, h("p", { class: "small muted" }, `It also calls ${other.map(f => `${f}()`).join(" and ")}.`)) : null),
        at(.75, box("Returned", h("p", { class: "bignum" }, h("b", {}, ans.length), ans.length === 1 ? "box" : "boxes")))],
      scan: true, layer: () => ans.map(b => at(.2 + .42 * ((b[1] + b[3]) / 2) / H, rectOf(b, "bx cand"))) });
    push(answerStep(cs, ans, "P", cs.errorP));
  }
  return S;
}
function strip(run, W, H, side) {           // the one-dimensional picture that group_lines works on
  const { h } = E, hz = horizontal(side), L = hz ? W : H, c = b => (hz ? b[0] + b[2] : b[1] + b[3]) / 2, m = run.lines.length, V = 460;
  const svg = h("svg", { class: "strip", viewBox: `0 0 ${V} 62`, role: "img", "aria-label": `${m} groups of box centres` });
  svg.append(h("line", { class: "ax", x1: 0, x2: V, y1: 42, y2: 42 }));
  run.lines.forEach((ln, i) => {
    const xs = ln.map(b => V * c(b) / L), a = Math.min(...xs), z = Math.max(...xs), on = i === run.lineIndex - 1;
    const g = h("g", { class: on ? "on" : "" }, h("rect", { class: "gp", x: a - 7, y: 25, width: z - a + 14, height: 34, rx: 6 }), ...xs.map(x => h("circle", { cx: x, cy: 42, r: 3.4 })), h("text", { x: (a + z) / 2, y: 17, "text-anchor": "middle" }, i + 1));
    svg.append(at(.16 + .46 * i / m, g));
  });
  return svg;
}
function scoreRows(rows, from) {
  const { h, f2 } = E;
  return h("table", { class: "score" }, h("tbody", {}, ...rows.map((r, i) => at(from + .08 * i, h("tr", { class: r.main ? "main" : "" }, h("td", {}, h("i", { class: `sw ${r.sw}` }), r.name), h("td", { class: "n" }, f2(r.v)), h("td", {}, h("span", { class: `tag ${r.ok ? "ok" : r.part ? "warn" : "vlm"}` }, r.ok ? "right" : r.part ? "partly" : "wrong")))))));
}
const youRow = (cs, gt) => cs.guess ? [{ sw: "you", name: "You", v: C.iou(cs.guess, gt), ok: C.iou(cs.guess, gt) >= .5 }] : [];
function answerStep(cs, boxes, route, why) {
  const { h } = E, { row, custom } = cs, gt = custom ? [] : row.gt, whatIf = cs.edited, s = custom ? null : whatIf ? C.f1(boxes, gt) : row.f1_router;
  const iou1 = boxes.length === 1 && gt.length === 1 ? C.iou(boxes[0], gt[0]) : null;
  const layer = () => [...gt.map(b => at(.45, h("g", {}, rectOf(b, "bx gth"), rectOf(b, "bx gt")))), ...(custom ? [] : (row.s1_boxes || []).map(b => at(cs.film ? .5 : .72, rectOf(b, "bx vl")))), ...boxes.map(b => at(.14, rectOf(b, "bx ans"))), ...(cs.guess && gt.length === 1 ? [at(.6, rectOf(cs.guess, "bx you"))] : [])];
  return { id: "out", node: "out", n: 7, edges: ["B"], dur: 7, kind: "result", title: "Final answer", short: "Answer", val: boxes.length ? plural(boxes.length, "box") : "empty", bad: s !== null && s < 1,
    plain: boxes.length ? (custom || s === 1 ? `The set B̂ holds ${plural(boxes.length, "box")}. It is returned together with the program that found ${boxes.length > 1 ? "them" : "it"}, so anyone can see why.` : `The benchmark’s own answer (dashed) is ${s > 0 ? "only partly the same" : "a different one, so this counts as wrong"}. Every step is on record, so the mistake can be traced.`) : `The set B̂ is empty: ${why || "the program found nothing"}. The router returns nothing rather than a guess.`,
    tech: "The answer is a set of boxes and may be empty. It is scored with F1 at IoU 0.5 and with exact-set accuracy. The record holds the line, the template, the route, the program, every call and the time of each stage.",
    in: () => [box("From the program", h("p", {}, boxes.length ? plural(boxes.length, "box") : "no box"))],
    out: () => custom
      ? [box("Your answer", at(.3, h("p", {}, boxes.length ? "The solid box in the picture. Everything after the detector was computed just now in your browser." : `Nothing: ${why || "the program found nothing"}.`)), at(.5, h("p", { class: "small muted" }, "There is no benchmark answer for a question of your own, so no score is shown. You are the judge.")))]
      : [box("Compared with the benchmark’s own answer (dashed)", iou1 !== null ? at(.5, h("p", { class: "small" }, `The two boxes overlap by ${E.f2(iou1)} (1 is perfect; 0.5 or more counts as right).`)) : null,
        scoreRows([{ sw: "ans", name: whatIf ? `Your variant, route ${route}` : `Decidable router, route ${row.route}`, v: s, ok: s === 1, part: s > 0, main: true }, ...youRow(cs, gt[0]).map(r => ({ ...r, v: r.ok ? 1 : 0 })), { sw: "none", name: "Generated program alone", v: row.f1_c5g, ok: row.f1_c5g === 1, part: row.f1_c5g > 0 },
          { sw: "vl", name: "Qwen3-VL-8B, asked directly", v: row.f1_s1, ok: row.f1_s1 === 1, part: row.f1_s1 > 0 }], cs.film ? .44 : .58), at(.86, h("p", { class: "small muted" }, whatIf ? "F1 at IoU 0.5 for this one sentence. Your variant is computed here and is not a reported result." : "F1 at IoU 0.5 for this one sentence, archived.")))], layer };
}

/* ------------------------------------------------------------------ steps: Spec-Guard, nine blocks */
function guardSteps(cs) {
  const { h, f2 } = E, { row, expression, W, H, program, test, sg, finds, testFinds, vlm, film, prompts, level } = cs, S = [], push = s => S.push(s);
  const llm = CODER[cs.coder], L = prompts.levels.find(l => l.id === level), g1 = cs.fault ? C.BREAK[cs.fault].why : cs.g1;
  const pb = g1 ? null : sg.program_box, none = !pb, whole = C.wholeImage(pb, W, H), o = sg.test_outcome, d = C.decide({ whole, outcome: o }), fall = !!g1 || d.fallback, b0 = sg.b0_box;
  const last = `Query: ${expression}`, lines = program.trim().split("\n").length, bad = none || whole;
  push({ id: "in", node: "in", n: 1, edges: [], dur: 3.4, kind: "given", title: "Query input", short: "Input", val: "q, I", guess: true,
    plain: "The system gets a sentence q that points to one object, and a picture I. It must return one box.", tech: "RefCOCO, RefCOCO+ and RefCOCOg expressions: one object per sentence, scored as right when the box overlaps the annotated one by IoU 0.5 or more.",
    in: () => [box("Sentence q", h("p", { class: "qbig" }, `“${expression}”`))], out: () => [box("Sent on", at(.3, h("p", {}, h("b", {}, "q"), " goes to the prompt.")), at(.55, h("p", {}, h("b", {}, "I"), ` (${W} × ${H} pixels) goes past the language model, straight to block 6.`)))], layer: () => [] });
  push({ id: "spec", node: "spec", n: 2, edges: ["q"], dur: 6.2, kind: "given", title: "Prompt specification P", short: "Prompt", val: level, settings: !film && !!cs.cells,
    plain: `The sentence is placed at the end of a fixed instruction text, the prompt specification P. ${level === "C1" ? "At its lowest level, C1, it lists the tools and nothing else." : "It lists the tools, says what a program must return, and says when to use which tool."}`,
    tech: `${L.file}, ${L.lines} lines: ${L.tools.filter(x => x !== "__init__").length} functions, ${L.rules.length} rules and ${L.examples} worked examples. It is the same for every question; only the last line changes. The ladder has eight levels, C1 to C5, C5-L, C5-O and C5-G, and each one adds one thing.`,
    in: () => [box("Sentence q", h("p", {}, `“${expression}”`))],
    out: () => [box("Eight levels, one is used", ...ladder(prompts, level, film)), box("P ends with", at(.6, stream(mono(last), .62, .86)))], layer: () => [] });
  push({ id: "llm", node: "llm", n: 3, edges: ["P"], dur: 6.6, kind: "archived", title: "Frozen code LLM", short: "Code LLM", val: "writes z", ms: cs.ms && cs.ms.program,
    plain: "A language model for code reads P and writes a program, word by word. It never sees the picture, so it can misread the question or plan the wrong steps. It is frozen: nothing was trained for this work.",
    tech: `${llm}-Instruct, greedy, at most 320 new tokens. From the sentence alone, DeepSeek-Coder-V2-Lite also writes the property test that block 7 uses.`,
    in: () => [box("Prompt P", h("p", {}, `${L.lines} lines, level ${level}`), mono(last)), box("Picture I", h("p", { class: "vd no" }, h("b", { "aria-hidden": "true" }, "✕"), "never shown to it"))], out: () => [box("Program z, as it is written", code(cs.original || program, "stream", .18, film ? .62 : .88))], layer: () => [] });
  const on = calls(program, "guard");
  push({ id: "prog", node: "prog", n: 4, edges: ["z1"], dur: 5, kind: "archived", title: "Program z", short: "Program", val: `${lines} lines`,
    plain: cs.fault ? "This is the program with your change in it. Everything after this block follows from that change." : "This is the program: ordinary Python that anyone can read. The marked lines call the perception API. If the answer is wrong, the reason is somewhere in this text.",
    tech: "The text is archived for every test question, so every answer on this site can be traced to the program that gave it. Nothing has run yet.",
    in: () => [box("From the language model", h("p", {}, `${lines} lines of text`))], out: () => [box("Program z", callCode(program, cs.hl)), at(.6, box("It asks for", callList(on)))], layer: () => [] });
  const why = ["does not parse", "no execute_command", "no return value"].indexOf(g1), stop = g1 ? (why === 0 ? 0 : why === 1 ? 1 : 2) : 3;
  push({ id: "g1", node: "g1", n: 5, edges: ["z2"], dur: 5.6, kind: "rule", wide: true, title: "Static check G1", short: "G1", val: g1 ? "fails" : "passes", bad: !!g1, breakable: !film && !cs.g1, off: g1 ? ["run", "chk"] : [],
    plain: g1 ? "The program is read as text before anything runs, and it breaks the contract. It will not run at all: the question goes straight to block 9." : "The program is read as text before anything runs. It keeps the contract: it can be read, it has the right name, and it can return a region. So it may run.",
    tech: `G1, the output contract: g1_fires() in src/specguard/guard/checks.py works on the syntax tree and needs no model. Specified on 2 November, before any check was measured.${cs.error && g1 && !cs.fault ? ` The error in the archived run: ${cs.error}` : ""}`,
    in: () => [box("Program z", code(program, "still"))],
    out: () => [box("Contract", tested([["it is valid Python", "it does not parse"], ["it defines execute_command", "no execute_command"], ["it can return a region", "it can only return a word or a number"]].slice(0, stop + 1).map(([y, n], i) => ({ ok: i < stop, k: i < stop ? y : n, v: "" })), .2, .62)),
      lane(g1 ? "P warn" : "T", g1 ? "G1 fails: to block 9" : "G1 passes: to block 6", g1 ? "the program is not run" : "the program may run", .72)], layer: () => [] });
  if (!g1) {
    push({ id: "run", node: "run", n: 6, fn: on, edges: ["z3"], also: ["img", "calls"], dur: 7, kind: "archived", title: "Restricted run", short: "Run", wide: true, val: none ? "no box" : whole ? "whole I" : "1 box", bad: none, ms: cs.ms && cs.ms.execution,
      plain: none ? "The program runs on the picture in a closed box. This one ended without returning a region." : "The program runs on the picture in a closed box: no files, no internet, a time limit. It ends by returning one region b̂, its candidate answer. Nothing has checked it yet.",
      tech: "Restricted namespace; the frozen perception API answers the calls: SAM 3 at threshold 0.30, SigLIP 2 and Depth Anything V2. An error or a wrong return type is recorded, never hidden.",
      in: () => [box("Program z", code(program, "still"))],
      out: () => [finds ? box("Calls and patches", ...finds.map((f, i) => at(.2 + .1 * i, h("p", { class: "line" }, `find("${f.arg}")`, h("span", { class: "ret" }, ` ${plural(f.n, "box")}`)))),
          cs.depth && cs.depth.length > 1 ? at(.46, h("p", { class: "line" }, "compute_depth()", h("span", { class: "ret" }, ` ${cs.depth.map(v => v.toFixed(5)).join(" and ")}`))) : null)
        : box("Calls", callList(on), h("p", { class: "small muted" }, "This row’s archive holds the returned region, not the boxes of each call.")),
        at(.64, box("Returned b̂", h("p", {}, none ? [h("b", {}, "No region. "), cs.error || ""] : whole ? h("b", {}, "The whole picture") : h("b", {}, "One region (dotted)"))))],
      scan: !!finds, layer: () => [...(finds || []).flatMap((f, k) => f.boxes.map(b => at(.2 + .12 * k, h("g", {}, rectOf(b, k ? "bx cand2" : "bx cand"), label(b[0], b[1], "nm", f.arg, "start"))))), ...(pb ? [at(.62, rectOf(pb, whole ? "bx ret all" : "bx ret"))] : [])] });
    const diffs = pb ? [["left edge", pb[0]], ["top edge", pb[1]], ["right edge", W - pb[2]], ["bottom edge", H - pb[3]]] : [];
    push({ id: "g4", node: "chk", n: 7, edges: ["r"], dur: 5.6, kind: "computed", title: "Result checks: G4", short: "G4", val: bad ? "G4 fails" : "G4 ok", bad, 
      plain: none ? "G4 asks whether there is a real region at all. There is none, so the answer cannot be used." : whole ? `The program handed back the entire picture. ${/if not \w+: return image_patch|return image_patch\b/.test(program) ? "Its own fallback line does that when a search finds nothing. " : ""}That is an answer to no question, so G4 fails.` : "G4 asks one thing: is this a real region, or did the program hand back the whole picture? Four numbers are compared. It is a real region.",
      tech: "G4 of the specification: it fails when there is no patch, or when every edge of the patch is within 1 pixel of the picture’s edge. Computed here from the archived box; no model is involved.",
      in: () => [box("Region b̂", h("p", {}, none ? "none" : `${Math.round(pb[2] - pb[0])} × ${Math.round(pb[3] - pb[1])} pixels in a picture of ${W} × ${H}`))],
      out: () => [pb ? box("Distance to the picture’s edge", h("table", { class: "chk plain" }, h("tbody", {}, ...diffs.map(([k, v], i) => at(.2 + .1 * i, h("tr", {}, h("td", {}, k), h("td", { class: "n" }, `${Math.abs(Math.round(v))} px`))))))) : null,
        verdict(!bad, "Passes: it is a real region.", none ? "Fails: there is no region." : "Fails: all four are within 1 pixel.", .72), none ? lane("P warn", "A check fails: to block 9", "the detector answers instead", .82) : null], layer: () => pb ? [rectOf(pb, "bx ret")] : [] });
    if (!none) {
      const ok = !C.REJECT[o], asserts = (test || "").split("\n").filter(l => /^\s*assert/.test(l)), firstFail = testFinds && testFinds.length && testFinds[0].n === 0 && o === "assert_fail";
      push({ id: "pt", node: "chk", n: 7, fn: firstFail ? ["exists"] : calls(test, "guard"), edges: ["pt"], also: ["tcalls"], dur: 7.6, kind: "archived", title: "Result checks: property test", short: "Test", wide: true, val: d.fallback ? (whole && !ok ? "both fail" : ok ? "G4 fails" : "test fails") : "both pass", bad: d.fallback, ms: cs.ms && cs.ms["test execution"], off: d.fallback ? [] : ["b0"],
        plain: "A second small program asks simple questions about the returned region only. It was written from the sentence alone, before anyone saw the answer, so it cannot be bent to fit it.",
        tech: "DeepSeek-Coder-V2-Lite writes the test from the expression (prompts/proptest_refcoco.prompt, greedy, 192 new tokens; the PropTest idea). It runs on the returned patch. Every outcome except “pass” rejects the answer. One failure of either check is enough (scripts/e24_analyze.py).",
        in: () => [box("Region b̂", h("p", {}, "only what is inside the dotted box")), box("Test for this sentence", code(test || "(no test)", "lines", .12, .4))],
        out: () => [firstFail ? box("Run on the region", at(.5, h("p", { class: "line" }, `exists("${testFinds[0].arg}")`, h("span", { class: "ret" }, " 0 found")))) : asserts.length > 1 && !ok && o === "assert_fail" ? box("Run on the region", at(.5, h("p", { class: "small muted" }, `One of the ${asserts.length} questions was answered “no”.`))) : null,
          verdict(ok, "Passes: every question is answered “yes”.", { assert_fail: "Fails: an answer is “no”.", test_error: "Fails: the test itself raised an error.", no_test: "Fails: there is no usable test.", program_fail: "Fails: the program returned no region." }[o] || "Fails.", .62),
          lane(d.fallback ? "P warn" : "T", d.fallback ? "A check fails: to block 9" : "Both pass: to block 8", d.fallback ? `because ${d.why.join(", and ")}` : "b̂ is kept", .76)],
        layer: () => pb ? [at(.08, h("path", { class: "shade", d: `M0 0H${W}V${H}H0ZM${pb[0]} ${pb[1]}V${pb[3]}H${pb[2]}V${pb[1]}Z`, "fill-rule": "evenodd" })), rectOf(pb, "bx ret")] : [] });
    }
  }
  if (fall) push({ id: "b0", node: "b0", n: 9, fn: ["find"], edges: [g1 ? "g1f" : "g4f"], also: ["img2"], sym: { g4f: !bad ? "PT" : C.REJECT[o] && !none ? "G4, PT" : "G4" }, dur: 5.4, kind: "archived", title: ["Corrected B", h("sub", {}, "0"), " fallback"], short: "B0", val: b0 ? "1 box" : "no box", ms: cs.ms && cs.ms["detector only"],
    plain: "The detector is given the whole sentence, with no program in between. Its single most confident box becomes the answer.", tech: "Corrected baseline B0 (E14, deviation D33): the top-scoring SAM 3 box for the full expression q, taken without a threshold.",
    in: () => [box("Call", mono(`find("${expression}")`), h("p", { class: "small muted" }, "on the picture I; keep the best one"))],
    out: () => [box(["Best box b", h("sub", {}, "0")], at(.5, h("p", {}, "Drawn in the picture.")), cs.candidates ? at(.65, h("p", { class: "small muted" }, `Confidence ${f2(cs.candidates[0].score)}; the next best had ${f2(cs.candidates[1].score)}.`)) : null)],
    scan: true, layer: () => b0 ? [at(.5, rectOf(b0, "bx ans"))] : [] });
  const ans = fall ? b0 : pb, pp = sg.program_box, p1 = pp ? C.iou(pp, row.gt) : 0, a1 = ans ? C.iou(ans, row.gt) : 0, b1 = b0 ? C.iou(b0, row.gt) : 0;
  push({ id: "out", node: "out", n: 8, edges: [fall ? "b0" : "a"], dur: 7, kind: "result", title: "Final answer", short: "Answer", val: a1 >= .5 ? "right" : "wrong", bad: a1 < .5,
    plain: cs.fault ? "Even with a broken program the system still answers: the static check stopped it, and the detector stepped in." : a1 >= .5 ? (p1 < .5 ? "The checks turned a wrong answer into a right one, and the record says why." : fall ? "The program was right too, but a check rejected it. The detector’s box is also right, so nothing is lost." : "The answer matches the benchmark’s own box, and the program explains it.") : (p1 >= .5 ? "This time the checks were wrong: the program had the right box and it was dropped. The site shows these cases too." : "The answer is wrong, and it is shown as it is."),
    tech: "One box: b̂ from the program, or b0 from the detector. Overlap (IoU) with the annotated box is computed here from the archived boxes. 0.5 or more counts as right, the usual rule on RefCOCO.",
    in: () => [box("Final box", h("p", {}, fall ? ["b", h("sub", {}, "0"), ", from the detector"] : "b̂, from the program"))],
    out: () => [box("Overlap with the benchmark’s own box (dashed)", scoreRows([{ sw: "ans", name: "Spec-Guard", v: a1, ok: a1 >= .5, main: true }, ...youRow(cs, row.gt), { sw: "ret", name: cs.fault ? "The program before you broke it" : "Program without checks", v: p1, ok: p1 >= .5 }, { sw: "none", name: "Detector only", v: b1, ok: b1 >= .5 },
      ...(vlm ? [{ sw: "vl", name: "Qwen3-VL-8B, asked directly", v: C.iou(vlm, row.gt), ok: C.iou(vlm, row.gt) >= .5 }] : [])], film ? .34 : .5), at(.86, h("p", { class: "small muted" }, "0.5 or more counts as right.")))],
    layer: () => [at(.36, h("g", {}, rectOf(row.gt, "bx gth"), rectOf(row.gt, "bx gt"))), ...(vlm ? [at(.7, rectOf(vlm, "bx vl"))] : []), ...(ans ? [at(.14, rectOf(ans, "bx ans"))] : []), ...(cs.guess ? [at(.55, rectOf(cs.guess, "bx you"))] : [])] });
  return S;
}
function callCode(src, hl) {               // the program with the lines that call the perception API marked
  const pre = code(src, "still"), L = src.replace(/\n+$/, "").split("\n");
  [...pre.querySelectorAll(".ln")].forEach((s, i) => { if (hl && L[i].includes(hl)) s.classList.add("hl"); else if (calls(L[i], "guard").length) s.prepend(at(.16 + .4 * i / L.length, E.h("i", { class: "cm" }))); });
  return pre;
}

/* ------------------------------------------------------------------ loading a case */
const base = id => id.split("#")[0];
async function loadRouter(id, edit) {
  const [row, det, g, cases] = await Promise.all([E.api(`/api/rows/${encodeURIComponent(id)}`), data("detections"), data("c5g"), data("cases")]), wk = (((await E.summary()).phase2b || {}).walkthrough || []).find(c => c.id === id);
  const own = edit && edit.custom, full = wk ? { t: wk.finds[0].arg, b: wk.finds[0].boxes, s: [] } : det.rows[base(id)], tr = !edit && cases.trace[id], isP = row.route === "P";
  const tau = edit && edit.tau, k = tau && full ? full.s.map((v, i) => [v, i]).filter(([v]) => v >= tau).map(([, i]) => i) : null, d = k ? { t: full.t, b: k.map(i => full.b[i]), s: k.map(i => full.s[i]) } : full;
  const gb = g.rows[id];
  return { sys: "router", id, edit, row, W: row.width, H: row.height, src: E.orImg(row), det: d, full, tau, custom: !!own, expression: own ? edit.expression : row.expression, line: edit && edit.line ? edit.line : row.normalised, edited: !!edit,
    programP: isP ? row.program : row.generated_program, guardP: row.spec_guard_on_generated, boxesP: isP ? row.router_boxes : gb ? gb.b : [], errorP: isP ? (row.execution && row.execution.error) : gb && gb.e, ms: tr ? tr.stages_ms : null };
}
async function loadGuard(split, index, edit) {
  const testB = /testB$/.test(split), cell = (testB && edit && edit.cell) || "c5_ds", sid = testB ? `${cell}_specguard` : "specguard", [cond, coder] = cell.split("_");
  const [row, pr, cases, sum, flow, prompts] = await Promise.all([E.api(`/api/refcoco/rows/${split}/${index}`), E.api(`/api/refcoco/program/${split}/${index}/${sid}`), data("cases"), E.summary(), data("flow"), data("prompts")]);
  const sg = row.systems.find(s => s.id === sid); if (!sg) throw new Error("No Spec-Guard record for this row.");
  const key = `${split}:${index}`, reg = cell === "c5_ds", wk = reg && ((sum.phase2b || {}).walkthrough || []).find(c => c.id === key), tr = reg && cases.trace[key];
  const v = row.systems.find(s => s.id === "qwen3vl"), pg = row.systems.find(s => s.kind === "program" && s.coder === coder && s.cond === cond && s.stack === "modern");
  const fl = flow.guard.find(f => f.split === split && f.cell === cell), g1 = Object.entries((fl && fl.g1) || {}).find(([, l]) => l.includes(index)), fault = edit && edit.fault, text = (wk ? wk.program : pr && pr.program) || "(no program text stored)";
  return { sys: "guard", id: key, edit, split, index, cell, level: cond.toUpperCase(), coder, cells: testB, prompts, row, W: row.W, H: row.H, src: E.rcImg(row, split, index), expression: row.query, sg: wk ? { ...sg, program_box: wk.program_box, b0_box: wk.b0_box, test_outcome: wk.test_outcome } : sg,
    g1: g1 ? g1[0] : null, fault, edited: !!fault, original: fault ? text : null, hl: key === "refcoco_testB:2" && reg ? "in_front =" : null, program: fault ? C.BREAK[fault].f(text) : text, test: wk ? wk.property_test : pr && pr.test, finds: wk ? wk.finds : null, testFinds: wk ? wk.test_finds : null,
    vlm: wk ? wk.vlm[0] : v && v.box, ms: tr && !fault ? tr.stages_ms : null, depth: tr ? tr.depth : null, candidates: tr ? tr.candidates : null, error: pg && pg.error };
}
export { loadRouter, loadGuard, data };

/* ------------------------------------------------------------------ the player */
const KIND = { given: ["given", "Input"], browser: ["archived", "Small detector, run in your browser"], archived: ["archived", "Model output, from the archived run"], computed: ["computed", "Rule, computed in your browser"], rule: ["computed", "Rule, no model"], result: ["result", "Result"] };

export function createPlayer(root, env, opts = {}) {
  E = env;
  const { h, $$ } = E, film = !!opts.film;
  const P = { cs: null, steps: [], T: 0, playing: false, speed: 1, mode: opts.mode || "plain", cur: -1, total: 0, onstep: null, guess: null, R: null };
  const board = h("div", { class: "sim-board" }), stageBox = h("div", { class: "sim-stage" }), insp = h("div", { class: "sim-insp" });
  const title = h("div", { class: "sim-title", "aria-live": film ? null : "polite" }), say = h("p", { class: "sim-say" }), inB = h("div", { class: "io in" }), outB = h("div", { class: "io out" }), extra = h("div", { class: "sim-extra" });
  const grid = h("div", { class: "io-grid" }, h("section", { "aria-label": "Input of this block" }, h("h4", { role: "heading", "aria-level": "3" }, "Input"), inB), h("section", { "aria-label": "Output of this block" }, h("h4", { role: "heading", "aria-level": "3" }, "Output"), outB)); insp.append(title, say, grid, extra);
  const bar = h("div", { class: "sim-bar" }), body = h("div", { class: "sim-body" }, stageBox, insp);
  root.replaceChildren(board, film ? "" : bar, body);
  let refs = {};

  function drawBoard(sys) {
    const go = id => { const fn = id.startsWith("api:") ? id.slice(4) : null, hits = P.steps.map((s, i) => [s, i]).filter(([s]) => fn ? (s.fn || []).includes(fn) : s.node === id); if (!hits.length) return; const i = (hits.find(([, i]) => i > P.cur && P.steps[P.cur] && P.steps[P.cur].node === id) || hits[0])[1]; pause(); seek(endOf(i)); };
    P.R = A.drawArch(sys, { pick: film ? null : go });
    board.className = `sim-board ${sys}`; board.replaceChildren(h("div", { class: "sch-wrap" }, P.R.svg)); refs.wrap = board.firstChild; A.measure(P.R);
  }
  function drawStage(cs) {
    const img = cs.src ? h("img", { src: cs.src, alt: cs.photo ? "Your picture" : `Test image for “${cs.expression}”`, draggable: "false" }) : h("div", { class: "empty" }, "This picture is not stored here. The boxes are drawn at their true positions.");
    const [x0, y0, x1, y1] = refs.crop = opts.crop || [0, 0, cs.W, cs.H], cw = x1 - x0, ch = y1 - y0;
    if (opts.crop) Object.assign(img.style, { inset: "auto", width: `${100 * cs.W / cw}%`, height: `${100 * cs.H / ch}%`, left: `${-100 * x0 / cw}%`, top: `${-100 * y0 / ch}%` });
    refs.ov = h("svg", { class: "sov", viewBox: `${x0} ${y0} ${cw} ${ch}`, "aria-hidden": "true" }); refs.scan = h("div", { class: "scan", hidden: true });
    refs.stage = h("div", { class: "sim-pic", style: `--ar:${cw / ch};aspect-ratio:${cw}/${ch}` }, img, refs.ov, refs.scan);
    refs.legend = h("p", { class: "sim-legend" });
    stageBox.replaceChildren(refs.stage, refs.legend); fit(); if (!film) guessing();
  }
  function fit() { if (!refs.stage || !P.cs) return; const w = refs.stage.clientWidth; if (w) refs.ov.style.setProperty("--u", ((refs.crop[2] - refs.crop[0]) / w).toFixed(4)); }
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(fit).observe(stageBox);

  /* guess first: the visitor draws a box before the system runs */
  function guessing() {
    let from = null, live = null; const st = refs.stage, can = () => P.steps[P.cur] && P.steps[P.cur].guess, pt = e => { const r = st.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width) * P.cs.W, clamp((e.clientY - r.top) / r.height) * P.cs.H]; };
    st.addEventListener("pointerdown", e => { if (!can() || e.button || (e.pointerType !== "mouse" && !st.classList.contains("draw"))) return; e.preventDefault(); pause(); st.setPointerCapture(e.pointerId); from = pt(e); live = null; });
    st.addEventListener("pointermove", e => { if (!from) return; const q = pt(e); live = [Math.min(from[0], q[0]), Math.min(from[1], q[1]), Math.max(from[0], q[0]), Math.max(from[1], q[1])]; showGuess(live); });
    const end = () => { if (from && live && live[2] - live[0] > 4 && live[3] - live[1] > 4) { P.guess = live.map(v => Math.round(v)); st.classList.remove("draw"); rebuild(); } else if (from) showGuess(P.guess); from = null; };
    st.addEventListener("pointerup", end); st.addEventListener("pointercancel", end);
  }
  function showGuess(b) { refs.ov.querySelectorAll(".you").forEach(x => x.remove()); if (b) refs.ov.append(rectOf(b, "bx you")); }
  function rebuild() { P.cs.guess = P.guess; const i = P.cur; P.steps = steps(P.cs); P.cur = -1; seek(endOf(i)); }
  const steps = cs => cs.sys === "guard" ? guardSteps(cs) : routerSteps(cs);
  const startOf = i => P.steps.slice(0, i).reduce((a, s) => a + s.dur, 0);

  const LEG = { cand: "found by the detector", cand2: "second find()", ans: "answer", gt: "benchmark’s own box", vl: "Qwen3-VL-8B", ret: "returned by the program, b̂", you: "your guess" };
  const badge = s => h("span", { class: `bdg ${s.node === "api" ? "api" : `c${s.n}`}` }, s.node === "api" ? "API" : s.n);
  function enter(i) {
    const s = P.steps[i], cs = P.cs, R = P.R; P.cur = i;
    const [k, kn] = KIND[s.kind];
    title.className = `sim-title ${cs.sys}`;
    title.replaceChildren(badge(s), h("div", {}, h("span", { class: "st-n" }, s.node === "api" ? "Frozen perception API, shared component" : `Block ${s.n} of the architecture`), h("h3", { role: "heading", "aria-level": "2" }, s.title)), h("span", { class: `kind ${k}` }, s.skipped ? "Skipped for your own question" : film ? kn.split(",")[0] : kn));
    say.textContent = P.mode === "tech" ? s.tech : s.plain; grid.classList.toggle("wide", !!s.wide);
    inB.replaceChildren(...s.in().filter(Boolean)); outB.replaceChildren(...s.out().filter(Boolean));
    extra.replaceChildren(...(film ? [] : [s.ms ? h("p", { class: "small muted" }, `This block took ${s.ms >= 1000 ? `${(s.ms / 1000).toFixed(1)} s` : `${s.ms.toFixed(0)} ms`} in the recorded run on an H100 NVL.`) : null, s.guess ? guessTool() : null, s.settings ? settingsTool(cs) : null, s.editable ? lineEditor(cs) : null, s.breakable ? breakTool(cs) : null, s.threshold ? thresholdTool(cs) : null].filter(Boolean)));
    refs.stage.classList.toggle("guessable", !film && !!s.guess); refs.ov.replaceChildren(...s.layer()); if (s.guess && P.guess) showGuess(P.guess);
    const kinds = Object.keys(LEG).filter(c => refs.ov.querySelector(`.bx.${c}`));
    refs.legend.replaceChildren(...(opts.crop && kinds.length < 3 ? [h("span", {}, "Lower part of the picture")] : []), ...kinds.map(c => h("span", {}, h("i", { class: `sw ${c}` }), LEG[c])));
    refs.timed = [inB, outB, refs.ov].flatMap(b => [...b.querySelectorAll("[data-at]")]).map(el => [el, +el.dataset.at, !!el.dataset.snap]);
    refs.dims = [...refs.ov.querySelectorAll("[data-dim]")].map(el => [el, +el.dataset.dim]);
    if ((!film || opts.follow) && refs.wrap.scrollWidth > refs.wrap.clientWidth) { const n = R.nodes[s.node] || A.ARCH[cs.sys].api; refs.wrap.scrollTo({ left: (n.x + n.w / 2) / A.VB[2] * refs.wrap.scrollWidth - refs.wrap.clientWidth / 2, behavior: (P.playing || opts.follow) && !E.reduced ? "smooth" : "auto" }); }
    if (P.onstep) P.onstep(i, s);
  }
  function render(T) {
    if (!P.steps.length) return;
    P.T = clamp(T, 0, P.total);
    let i = 0, a = 0; while (i < P.steps.length - 1 && P.T >= a + P.steps[i].dur) { a += P.steps[i].dur; i++; }
    const s = P.steps[i], u = clamp((P.T - a) / s.dur), R = P.R;
    if (i !== P.cur) enter(i);
    const mu = s.map ? Math.min(1, s.map / s.dur) : 0, ud = mu ? (mu < 1 ? clamp((u - mu) / (1 - mu - (s.shut || 0) / s.dur)) : 0) : u, fade = .32 / Math.max(.4, s.dur * (1 - mu));
    for (const [el, t, snap] of refs.timed) { const o = snap ? (ud >= t ? 1 : 0) : clamp((ud - t) / fade); el.style.opacity = ud >= .998 ? 1 : +o.toFixed(3); }
    for (const [el, t] of refs.dims) { const k = clamp((ud - t) / (fade * 1.5)); if (k > 0) el.style.opacity = 1 - .5 * k; }
    // the figure: arrows already travelled, the packet on its way in, the state of every block
    const done = new Set(P.steps.slice(0, i).flatMap(x => [...x.edges, ...(x.also || [])])), inT = mu ? mu * .8 : opts.arrive || Math.min(.3, 1.2 / s.dur), way = ease(u / inT), k = ease((u - inT * (s.edges.length ? .55 : 0)) / inT);
    A.paint(R, { done, now: s.edges, way, also: s.also || [], k });
    for (const [n, e] of Object.entries(R.edges)) { const lit = done.has(n) || s.edges.includes(n) || (s.also || []).includes(n); e.labels.forEach(l => l.classList.toggle("lit", lit)); }
    const st = {}, val = {}, bad = {}, off = new Set(), used = new Set(); let apiSeen = false;
    P.steps.forEach((x, j) => { const on = j < i || (j === i && u > (mu ? (mu < 1 ? .96 : .7) : .7)); if (j <= i) { if (x.node !== "api") st[x.node] = j === i ? "now" : "done"; if (x.fn && x.fn.length) apiSeen = true; } if (j < i) (x.fn || []).forEach(f => used.add(f)); if (on) { if (x.node !== "api") { val[x.node] = x.val; bad[x.node] = !!x.bad; } (x.off || []).forEach(n => off.add(n)); } });
    for (const [n, g] of Object.entries(R.nodes)) { const c = `an c${g.n} ${st[n] || ""} ${off.has(n) ? "off" : ""} ${bad[n] ? "bad" : ""}`; if (g._c !== c) { g.g.setAttribute("class", c); g._c = c; } const t = val[n] || ""; if (g.v.textContent !== t) g.v.textContent = t; }
    const ac = `api ${s.node === "api" || (s.fn && s.fn.length) ? "now" : apiSeen ? "done" : ""}`; if (R._a !== ac) { R.apiG.setAttribute("class", ac); R._a = ac; }
    for (const [f, g] of Object.entries(R.api)) { const c = `fn ${(s.fn || []).includes(f) && u > inT * .8 ? "hot" : used.has(f) ? "used" : ""}`; if (g._c !== c) { g.g.setAttribute("class", c); g._c = c; } }
    P.u = u;
    if (refs.scan) { const q = s.scan ? (ud - .16) / .5 : -1, on = q > 0 && q < 1; refs.scan.hidden = !on; if (on) refs.scan.style.top = `${(100 * q).toFixed(2)}%`; }
    if (!film) { P.segs.forEach((g, j) => { g.style.setProperty("--f", j < i ? 1 : j > i ? 0 : u); g.setAttribute("aria-current", j === i ? "step" : "false"); }); P.bBack.disabled = P.T <= 0; P.bNext.disabled = i === P.steps.length - 1 && u >= .998; }
  }
  const seek = T => { P.fresh = false; render(T); ui(); };
  let last = 0, raf = 0;
  const loop = now => { if (!P.playing) return; const dt = Math.min(.1, (now - last) / 1000); last = now; render(P.T + dt * P.speed); if (P.T >= P.total) { pause(); if (P.onend) P.onend(); return; } raf = requestAnimationFrame(loop); };
  function play() { if (P.playing || !P.steps.length) return; if (P.fresh || P.T >= P.total - .01) { P.cur = -1; P.T = 0; } P.fresh = false; P.playing = true; ui(); if (!film && !P.noscroll && !document.fullscreenElement) { const r = root.getBoundingClientRect(); if (r.top < 60 || r.top > innerHeight * .3) scrollBy({ top: r.top - 72, behavior: "smooth" }); } last = performance.now(); raf = requestAnimationFrame(loop); }
  function pause() { P.playing = false; cancelAnimationFrame(raf); ui(); }
  const idx = () => { let i = 0, a = 0; while (i < P.steps.length - 1 && P.T >= a + P.steps[i].dur - 1e-6) { a += P.steps[i].dur; i++; } return i; };
  const endOf = i => startOf(i) + P.steps[i].dur * .999;
  function next() { pause(); if (P.fresh) return seek(endOf(0)); const i = idx(), e = endOf(i); seek(P.T < e - .01 ? e : i + 1 < P.steps.length ? endOf(i + 1) : e); }
  function back() { pause(); const i = idx(); seek(i ? endOf(i - 1) : 0); }

  if (!film) {
    P.bPlay = h("button", { type: "button", class: "btn primary sim-play", onclick: () => (P.playing ? pause() : play()) }); P.bBack = h("button", { type: "button", class: "btn", onclick: back }, "Back"); P.bNext = h("button", { type: "button", class: "btn", onclick: next }, "Next block");
    const sp = h("select", { "aria-label": "Playing speed" }, ...[["0.5", "Half speed"], ["1", "Normal speed"], ["2", "Double speed"]].map(([v, t]) => h("option", { value: v, selected: v === "1" }, t))); sp.addEventListener("change", () => { P.speed = +sp.value; });
    P.tl = h("div", { class: "sim-tl", role: "group", "aria-label": "Blocks" });
    bar.append(h("div", { class: "sim-ctl" }, P.bPlay, P.bBack, P.bNext, sp), P.tl);
    root.addEventListener("keydown", e => { if (/^(INPUT|SELECT|TEXTAREA|BUTTON|SUMMARY)$/.test(e.target.tagName) && e.key === " ") return; if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
      if (e.key === " ") { e.preventDefault(); P.playing ? pause() : play(); } else if (e.key === "ArrowRight") { e.preventDefault(); next(); } else if (e.key === "ArrowLeft") { e.preventDefault(); back(); } });
  }
  function ui() { if (film) return; const done = P.T >= P.total - .01; P.bPlay.textContent = P.playing ? "Pause" : P.fresh || P.T <= 0 ? "Run the simulation" : done ? "Run again" : "Continue"; }

  /* ---- things to try, each at the block it belongs to ---- */
  const tool = (t, sub, ...kids) => h("div", { class: "try" }, h("h4", {}, t), sub ? h("p", { class: "small muted" }, sub) : null, ...kids);
  function guessTool() {
    const touch = matchMedia("(pointer:coarse)").matches;
    return tool("Guess first", P.guess ? "Your box is in the picture. Run the simulation and compare it with the system’s answer in the last block." : "Where would you put the box? Drag one in the picture, then run the simulation and compare.",
      h("div", { class: "try-row" }, touch ? h("button", { type: "button", class: "btn sm", onclick: () => refs.stage.classList.toggle("draw") }, P.guess ? "Draw again" : "Draw a box") : null, P.guess ? h("button", { type: "button", class: "btn sm", onclick: () => { P.guess = null; rebuild(); } }, "Remove my box") : null));
  }
  function settingsTool(cs) {
    const L = [["c5_ds", "C5, DeepSeek-Coder-V2-Lite", "the registered system"], ["c5_q7", "C5, Qwen2.5-Coder-7B", "another code model"], ["c1_ds", "C1, DeepSeek-Coder-V2-Lite", "the tools only"]];
    return tool("Same question, another prompt or code model", "Each of these was run on the whole test set, so the program you will see is the archived one.", h("div", { class: "try-row" }, ...L.map(([c, t, s]) => h("button", { type: "button", class: "btn sm", "aria-pressed": String(c === cs.cell), title: s, onclick: () => c !== cs.cell && load({ sys: "guard", split: cs.split, index: cs.index, edit: c === "c5_ds" ? null : { cell: c } }, true) }, t))));
  }
  function breakTool(cs) {
    const go = f => load({ sys: "guard", split: cs.split, index: cs.index, edit: { cell: cs.cell, ...(f ? { fault: f } : {}) } }, false, "g1");
    return tool("Break the program yourself", "Damage the text and see what the static check says. The verdicts are those of the real check, tested on every archived program.", h("div", { class: "try-row" }, ...Object.entries(C.BREAK).map(([k, b]) => h("button", { type: "button", class: "btn sm", "aria-pressed": String(cs.fault === k), onclick: () => go(k) }, b.t)), cs.fault ? h("button", { type: "button", class: "btn sm", onclick: () => go(null) }, "Restore it") : null));
  }
  function thresholdTool(cs) {
    const t0 = cs.tau || TAU, out = h("p", { class: "small", role: "status" }), r = h("input", { type: "range", min: "0.40", max: "0.95", step: "0.01", value: t0, "aria-label": "Detector threshold" }), num = h("b", { class: "num" }), T = C.route(cs.expression, cs.line).template;
    const same = (a, b) => (!a && !b) || (a && b && a.join() === b.join()), ref = C.runTemplate(T, cs.full.b).answer;
    const upd = () => { const v = +r.value, k = cs.full.b.filter((_, i) => cs.full.s[i] >= v), a = C.runTemplate(T, k).answer; num.textContent = v.toFixed(2); out.textContent = `${k.length} of ${plural(cs.full.b.length, "box")} stay. ${!a ? "The program would return nothing." : same(a, ref) ? "The answer stays the same." : "The answer moves to another box."}`; };
    r.addEventListener("input", upd); r.addEventListener("change", () => load({ sys: "router", id: cs.id, edit: +r.value > TAU ? { tau: +r.value } : null }, false, "find")); upd();
    return tool("What if the detector were stricter?", "Move the confidence threshold. Counting depends on every box, so one lost box can move the answer. The system itself always uses 0.40.", h("div", { class: "try-row" }, r, num), out);
  }
  function lineEditor(cs) {                    // change the normaliser's line and watch the check react
    const inp = h("input", { type: "text", class: "line-in", value: cs.line, "aria-label": "Fixed-form line", spellcheck: "false", maxlength: "160" }), out = h("p", { class: "small", role: "status" }), run = h("button", { type: "button", class: "btn sm" }, "Run with this line");
    const upd = () => { const r = C.route(cs.expression, inp.value), bad = r.template && C.preservation(cs.expression, r.template).find(c => !c.ok);
      out.replaceChildren(h("b", {}, `Route ${r.route}. `), r.route === "T" ? "The line is parsed, and every clause of it is in the sentence." : !r.template ? "The rule parser cannot read this line." : `The line says “${!bad.sideOk ? bad.side : !bad.kOk ? NTH(bad.k) : bad.unit}”, which the sentence does not.`); };
    inp.addEventListener("input", upd); run.addEventListener("click", () => load({ sys: "router", id: cs.id, edit: { line: inp.value } }, true)); inp.addEventListener("keydown", e => { if (e.key === "Enter") run.click(); });
    upd();
    return tool("Try to fool the check", "Change a word in the line, for example another number or side, and see whether the check notices.", h("div", { class: "try-row" }, inp, run), out);
  }
  async function load(spec, autoplay, stay) {
    pause(); root.classList.add("loading");
    try {
      const cs = spec.cs || (spec.sys === "guard" ? await loadGuard(spec.split, spec.index, spec.edit) : await loadRouter(spec.id, spec.edit));
      if (!P.cs || P.cs.id !== cs.id || cs.custom) P.guess = null;
      cs.film = film; cs.guess = P.guess; P.cs = cs; P.steps = steps(cs);
      if (opts.durs) P.steps.forEach(s => { if (opts.durs[s.id]) s.dur = opts.durs[s.id]; s.map = (opts.maps || {})[s.id] || 0; }); if (opts.outro) P.steps.forEach((s, i) => (s.shut = i === P.steps.length - 1 ? opts.outro : P.steps[i + 1].map ? .42 : 0));
      P.total = P.steps.reduce((a, s) => a + s.dur, 0); P.cur = -1; P.T = 0;
      drawBoard(cs.sys); drawStage(cs);
      P.steps.forEach(s => Object.entries(s.sym || {}).forEach(([e, t]) => (P.R.edges[e].sym = t)));
      if (!film) { P.tl.className = `sim-tl ${cs.sys}`; P.segs = P.steps.map((s, i) => { const t = s.short || s.title, long = Array.isArray(s.title) ? "Corrected B0 fallback" : s.title; return h("button", { type: "button", class: `seg-b ${s.node === "api" ? "api" : `c${s.n}`}`, style: `flex-grow:${s.dur}`, title: long, "aria-label": s.node === "api" ? long : `Block ${s.n}, ${long}`, onclick: () => { const was = P.playing; pause(); seek(was ? startOf(i) : endOf(i)); if (was) play(); } }, h("i"), h("span", {}, s.node === "api" ? null : h("b", {}, `${s.n} `), t)); }); P.tl.replaceChildren(...P.segs); }
      const j = stay ? P.steps.findIndex(s => s.id === stay) : -1;
      if (j >= 0) seek(endOf(j)); else { P.fresh = !film; render(film ? 0 : P.steps[0].dur * .999); if (!film) A.idle(P.R); ui(); }
      if (P.onload) P.onload(cs);
      if (j < 0) { if (autoplay && !E.reduced) play(); else if (autoplay) seek(endOf(0)); }
    } finally { root.classList.remove("loading"); }
  }
  const setMode = m => { P.mode = m; if (P.cur >= 0) say.textContent = m === "tech" ? P.steps[P.cur].tech : P.steps[P.cur].plain; };
  return { P, load, play, pause, seek, render, setMode, startOf, endOf, fit, body, board, title };
}

/* ------------------------------------------------------------------ the whole test set on the same figure */
function flowView(flow, open) {
  const { h, f2 } = E, el = h("div", { class: "flow", hidden: true }), head = h("div", { class: "flow-c" }), boardBox = h("div", { class: "sim-board" }), under = h("div", { class: "flow-b" });
  el.append(head, boardBox, under);
  const pc = (n, N) => `${f2(100 * n / N, 1)}%`, n0 = n => n.toLocaleString("en"), any = l => l[Math.floor(Math.random() * l.length)];
  const sel = (name, opts, on) => { const s = h("select", {}, ...opts.map(([v, t]) => h("option", { value: v }, t))); s.addEventListener("change", () => on(s.value)); return h("label", { class: "flow-s" }, h("span", {}, name), s); };
  const draw = (sys, t) => { const R = A.drawArch(sys, { label: "The architecture with the number of test questions on each arrow" }); boardBox.className = `sim-board ${sys}`; boardBox.replaceChildren(h("div", { class: "sch-wrap" }, R.svg)); A.measure(R); A.traffic(R, t); };
  function guard(id) {
    const c = flow.guard.find(x => x.id === id), g = k => Object.entries(c.paths).filter(([p]) => p.startsWith(k + ":")).reduce((a, [, v]) => a + v, 0), pick = f => Object.keys(c.paths).filter(f), sum = ks => ks.reduce((a, k) => a + c.paths[k], 0), rows = ks => ks.flatMap(k => c.rows[k]);
    const G1 = g("G1"), G4 = g("G4"), PT = g("PT"), keep = g("keep"), rej = G1 + G4 + PT, N = c.n;
    draw("guard", { total: N, edges: { q: N, P: N, z1: N, z2: N, pt: N, z3: N - G1, r: N - G1, a: keep, g1f: G1, g4f: G4 + PT, b0: rej }, values: { g1: `${n0(G1)} fail`, chk: `${n0(G4 + PT)} fail`, b0: n0(rej), out: `${f2(c.acc.both)}%`, spec: c.level }, bad: [] });
    const out = [["keep", "Kept, and right", pick(k => /^keep:1/.test(k)), "t"], ["miss", "Kept, but wrong: every check passed", pick(k => /^keep:0/.test(k)), "bad"], ["fix", "Rejected, and corrected by the detector", pick(k => /^(G1|G4|PT):01/.test(k)), "t"], ["same", "Rejected although right, still right", pick(k => /^(G1|G4|PT):11/.test(k)), "mid"], ["lost", "Rejected although right, now wrong", pick(k => /^(G1|G4|PT):10/.test(k)), "bad"], ["none", "Rejected, wrong either way", pick(k => /^(G1|G4|PT):00/.test(k)), "mid"]];
    const max = Math.max(...out.map(o => sum(o[2])));
    under.replaceChildren(h("div", { class: "flow-n" }, ...[["Program without checks", c.acc.program, "p"], ["Spec-Guard", c.acc.both, "t"], ["Detector only", c.acc.b0, ""]].map(([t, v, k]) => h("div", { class: k }, h("b", { class: "num" }, `${f2(v)}%`), h("span", {}, t)))),
      h("table", { class: "tbl flow-t" }, h("thead", {}, h("tr", {}, h("th", {}, "Where every question ends"), h("th", { class: "n" }, "Questions"), h("th", { class: "n" }, "Share"), h("th", { class: "fbar" }, ""), h("th", {}, ""))),
        h("tbody", {}, ...out.map(([, t, ks, k]) => { const n = sum(ks), L = rows(ks); return h("tr", {}, h("td", {}, t), h("td", { class: "n" }, n0(n)), h("td", { class: "n" }, pc(n, N)), h("td", { class: "fbar" }, n ? h("i", { class: k, style: `width:${(100 * n / max).toFixed(1)}%` }) : null), h("td", {}, L.length ? h("button", { type: "button", class: "linkbtn", onclick: () => open({ sys: "guard", split: c.split, index: any(L), edit: c.cell === "c5_ds" ? null : { cell: c.cell } }) }, "Open one") : "")); }))),
      h("p", { class: "note" }, `${n0(G1)} stopped by G1, ${n0(G4)} by G4, ${n0(PT)} more by the property test, ${n0(keep)} kept (${pc(keep, N)}). `, c.level === "C1" ? "At level C1 this code model writes a copy of the tools instead of an answer, so almost no program can run. Block 9 answers nearly everything and the score is the detector’s own; it says nothing about how much the specification adds. " : "",
        `A question counts as right at IoU 0.5. ${c.data}, ${c.level} with ${c.coder}, ${c.exp}; the counts reproduce the archived accuracies exactly (deploy/build_sim.py).`));
  }
  function router(id) {
    const c = flow.router.find(x => x.id === id), p = k => c.paths[k] || { n: 0, right: 0, part: 0, wrong: 0, f1: null }, T = p("T"), a = p("read"), b = p("stated"), N = c.n;
    draw("router", { total: N, edges: { q: N, l: N, t: N, yes: T.n, no: a.n + b.n, zT: T.n, zP: a.n + b.n, B: N }, values: { T: pc(T.n, N), P: pc(a.n + b.n, N), parse: a.n ? `${n0(a.n)} no t` : "", check: b.n ? `${n0(b.n)} no` : "", out: `F1 ${f2(c.f1)}` } });
    under.replaceChildren(h("table", { class: "tbl flow-t" }, h("thead", {}, h("tr", {}, ...["Path through the figure", "Questions", "Mean F1", "Exactly right, partly right, wrong", "Open one"].map((t, i) => h("th", { class: i === 1 || i === 2 ? "n" : i === 3 ? "fbar3" : "" }, t)))),
      h("tbody", {}, ...[["T", "Route T: parsed, and every clause is in q", T], ["read", "Route P: the rule parser found no t", a], ["stated", "Route P: t says something q does not", b]].filter(x => x[2].n).map(([k, t, v]) => h("tr", {}, h("td", {}, t), h("td", { class: "n" }, n0(v.n)), h("td", { class: "n" }, f2(v.f1)),
        h("td", { class: "fbar3" }, h("span", {}, ...[["right", "t"], ["part", "mid"], ["wrong", "bad"]].map(([q, w]) => v[q] ? h("i", { class: w, style: `flex:${v[q]}`, title: `${n0(v[q])}` }, v[q] / v.n > .07 ? n0(v[q]) : "") : null))),
        h("td", {}, ...[["right", "right"], ["part", "partly right"], ["wrong", "wrong"]].filter(([q]) => v[q]).flatMap(([q, w], i) => [i ? ", " : "", h("button", { type: "button", class: "linkbtn", onclick: () => open({ sys: "router", id: any(c.rows[`${k}:${q}`]) }) }, w)])))))),
      h("p", { class: "note" }, `${n0(N)} OpenRef test questions, E28. The mean F1 of ${f2(c.f1)} is the archived one, recomputed from the boxes (deploy/build_sim.py).`));
  }
  return { el, show(sys) {
    if (sys === "guard") { const o = flow.guard.map(c => [c.id, `${c.data}, ${c.level} with ${c.coder}${c.cell === "c5_ds" && c.exp === "E24" ? " (registered)" : ""}`]); head.replaceChildren(sel("Test set, prompt and code model", o, guard)); guard(o[0][0]); }
    else { const o = flow.router.map(c => [c.id, `${c.label} (${n0(c.n)})`]).sort((a, b) => (b[0] === "para") - (a[0] === "para")); head.replaceChildren(sel("Kind of question", o, router)); router(o[0][0]); }
  } };
}

/** "The third bottle from the left in the second row from the top", put together with menus.
 *  onrun gets the sentence and the fixed-form line that the rule parser reads. */
export const layout = boxes => `${plural(C.groupLines(boxes, "top").length, "row")} and ${plural(C.groupLines(boxes, "left").length, "column")}`;
/** Rows and columns are worth offering first when most places of the grid are taken. */
export const gridlike = b => { const r = C.groupLines(b, "top").length, c = C.groupLines(b, "left").length; return r > 1 && c > 1 && b.length >= .6 * r * c; };
export function askForm(env, { noun, boxes }, onrun) {
  E = env;
  const { h } = E, rows = C.groupLines(boxes, "top").length, cols = C.groupLines(boxes, "left").length, opt = (v, t, s) => h("option", { value: v, selected: s }, t || v);
  const nth = (max, s) => h("select", { "aria-label": "Number" }, ...C.ORDINALS.slice(0, Math.max(5, Math.min(20, max))).map((o, i) => opt(o, o, i + 1 === s)));
  const k2 = nth(Math.max(rows, cols, 8), 2), s2 = h("select", { "aria-label": "Count from" }), unit = h("select", { "aria-label": "Row or column" }, opt("row", "within a row:", true), opt("column", "within a column:"), opt("", "in the whole picture")), k1 = nth(Math.max(rows, cols), 1), s1 = h("select", { "aria-label": "Rows or columns counted from" }), tail = h("span", {}), say = h("p", { class: "line" });
  const q = () => { const u = unit.value; return { expression: `the ${k2.value} ${noun} from the ${s2.value}${u ? ` in the ${k1.value} ${u} from the ${s1.value}` : ""}`, line: `${u ? `from ${s1.value} {${k1.value}} ${u} ` : ""}from ${s2.value} {${k2.value}} ${noun}` }; };
  const upd = () => say.replaceChildren(...marked(q().line, noun));
  const sync = () => { const u = unit.value, o2 = u === "row" ? ["left", "right"] : u === "column" ? ["top", "bottom"] : C.SIDES, o1 = u === "row" ? ["top", "bottom"] : ["left", "right"], a = s2.value, b = s1.value;
    s2.replaceChildren(...o2.map(x => opt(x, x, x === a))); s1.replaceChildren(...o1.map(x => opt(x, x, x === b))); tail.hidden = !u; tail.children[1].textContent = u; upd(); };
  [k1, k2, s1, s2].forEach(x => x.addEventListener("change", upd)); unit.addEventListener("change", sync);
  tail.append(" the ", k1, " ", h("span", {}), " from the ", s1);
  const f = h("form", { class: "own-f", onsubmit: e => { e.preventDefault(); onrun(q()); } },
    h("p", {}, "The ", k2, ` ${noun} from the `, s2, " ", unit, tail), h("div", { class: "own-r" }, say, h("button", { type: "submit", class: "btn primary" }, "Run my question")));
  if (!gridlike(boxes)) unit.value = "";
  sync(); return f;
}

/* ------------------------------------------------------------------ the page around the player */
export async function mountHow(root, env, params) {
  E = env;
  const { h, $$ } = E, [cases, parity, flow] = await Promise.all([data("cases"), data("parity").catch(() => null), data("flow")]);
  const SYS = {
    router: { n: "A", t: "Decidable router", q: "Which one? Where counting matters.", d: "For sentences such as “the fifth peach from the top of the sixth column”. A decidable check chooses whether plain code or a language model writes the program." },
    guard: { n: "B", t: "Spec-Guard", q: "Can this answer be trusted?", d: "For sentences that point to one object. Checks look at the program and at its answer, and replace it with the detector’s when something is off." } };
  let sys = params.get("sys") === "guard" ? "guard" : "router", view = ["all", "cmp"].includes(params.get("view")) ? params.get("view") : "one", auto = 0;
  const tabs = h("div", { class: "sys", role: "tablist", "aria-label": "Architecture" }), chips = h("div", { class: "case-chips", role: "group", "aria-label": "Example questions" }), qline = h("p", { class: "sim-q" }), watch = h("p", { class: "sim-watch", hidden: true }), note = h("p", { class: "small muted sim-rule" }), own = h("div", { class: "own anchor", id: "own" });
  const simRoot = h("div", { class: "sim" }), press = (g, v) => $$("button", g).forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === v)));
  const seg = (name, opts, cur, fn) => { const g = h("div", { class: "seg", role: "group", "aria-label": name }, ...opts.map(([v, t]) => h("button", { type: "button", "data-v": v, "aria-pressed": String(v === cur), onclick: () => { press(g, v); fn(v); } }, t))); return g; };
  const modeSeg = seg("Explanation", [["plain", "Plain words"], ["tech", "Technical"]], "plain", v => pl.setMode(v)), viewSeg = seg("What to show", [["one", "One question"], ["cmp", "Side by side"], ["all", "Whole test set"]], view, v => setView(v));
  const err = h("div", { role: "alert" }), one = h("div", {}), openOne = async spec => { setView("one"); await go(spec, true); }, FV = flowView(flow, openOne), CV = compareView(E, openOne), run = h("div", {}), qs = h("div", { class: "sim-qs" }, qline, watch, note);
  const full = h("button", { type: "button", class: "btn sm", title: "Fill the screen, for a projector" }, "Full screen"), link = h("button", { type: "button", class: "btn sm", title: "The link keeps the question and every setting" }, "Copy link"), all = h("button", { type: "button", class: "btn sm", "aria-pressed": "false", title: "Run every example of both systems, one after another, for an unattended screen" }, "Play all");
  const panel = h("div", { class: "panel sim-panel" }, h("div", { class: "sim-top" }, viewSeg, h("div", { class: "sim-tools" }, modeSeg, all, link, full)), one, FV.el);
  run.append(simRoot, h("p", { class: "kbd-hint sim-keys" }, "Keys: Space runs or pauses, the left and right arrows move one block."), own); one.append(qs, chips, err, run, CV.el);
  root.replaceChildren(tabs, panel, h("p", { class: "note sim-proof" }, parity ? proof(parity) : ""));
  full.addEventListener("click", () => document.fullscreenElement ? document.exitFullscreen() : panel.requestFullscreen && panel.requestFullscreen().catch(() => {}));
  if (!document.fullscreenEnabled) full.hidden = true;
  document.addEventListener("fullscreenchange", () => { full.textContent = document.fullscreenElement ? "Leave full screen" : "Full screen"; pl.fit(); });
  link.addEventListener("click", async () => { try { await navigator.clipboard.writeText(location.href); link.textContent = "Copied"; } catch { link.textContent = "Copy the address bar"; } setTimeout(() => (link.textContent = "Copy link"), 1600); });
  const pl = createPlayer(simRoot, env);
  function setView(v) {
    view = v; press(viewSeg, v); stopAll();
    one.hidden = v === "all"; FV.el.hidden = v !== "all"; run.hidden = qs.hidden = v === "cmp"; CV.el.hidden = v !== "cmp"; modeSeg.hidden = all.hidden = v !== "one";
    if (v !== "one") pl.pause();
    if (v === "all") { FV.show(sys); history.replaceState(null, "", `#how?sys=${sys}&view=all`); } else if (pl.P.cs) { address(pl.P.cs); if (v === "cmp") CV.show(pl.P.cs); }
  }
  // the address keeps the question and everything that was changed, so a copied link opens the same run
  const address = c => {
    const p = new URLSearchParams({ sys: c.sys, row: c.id }), e = c.edit || {};
    for (const k of ["cell", "fault", "tau", "line"]) if (e[k] && !(k === "cell" && e[k] === "c5_ds")) p.set(k, e[k]);
    if (e.custom) p.set("q", e.expression);
    if (view === "cmp") p.set("view", "cmp");
    history.replaceState(null, "", `#how?${p}`);
  };
  const editOf = p => { const e = {}; for (const k of ["cell", "fault", "line"]) if (p.get(k)) e[k] = p.get(k); if (e.fault && !C.BREAK[e.fault]) delete e.fault; if (e.cell && !["c5_ds", "c5_q7", "c1_ds"].includes(e.cell)) delete e.cell; const t = +p.get("tau"); if (t > TAU && t < 1) e.tau = t; if (p.get("q") && e.line) Object.assign(e, { custom: true, expression: p.get("q").slice(0, 200) }); return Object.keys(e).length ? e : null; };
  /* every example of both systems in turn, until someone presses a control */
  function stopAll() { clearTimeout(auto); auto = 0; all.setAttribute("aria-pressed", "false"); all.textContent = "Play all"; }
  all.addEventListener("click", () => { if (auto) { stopAll(); pl.pause(); return; } auto = 1; all.setAttribute("aria-pressed", "true"); all.textContent = "Stop"; pl.play(); });
  pl.P.onend = () => { if (!auto) return; auto = setTimeout(async () => {
    const ids = $$("button[data-k]", chips).map(b => b.dataset.k), k = ids.indexOf(pl.P.cs.id) + 1;
    if (k < ids.length) await go(toSpec(sys, ids[k]), true); else { await setSys(sys === "router" ? "guard" : "router", null, true); pl.play(); }
  }, 3500); };
  panel.addEventListener("pointerdown", e => { if (auto && !all.contains(e.target)) stopAll(); });
  pl.P.onload = c => {
    const known = (c.sys === "guard" ? cases.guard.map(x => ({ ...x, k: `${x.split}:${x.index}` })) : cases.router.map(x => ({ ...x, k: x.id }))).find(x => x.k === c.id), plain = !c.custom && !c.edited && (!c.cell || c.cell === "c5_ds");
    qline.replaceChildren(`“${c.expression}”`); const tip = plain && known ? known.watch : ""; watch.textContent = tip; watch.hidden = !tip;
    note.textContent = c.custom ? "Your own question. Everything after the detector is computed now, in your browser." : c.fault ? "The same question, with the program you damaged." : c.tau ? `The same question, with the detector threshold at ${c.tau.toFixed(2)} instead of 0.40. A what-if, not a reported result.` : c.edited ? "The same picture and sentence, with the line you changed." : c.cell && c.cell !== "c5_ds" ? `The same question, with prompt ${c.level} and ${CODER[c.coder]}; archived run.` : known ? `Real test question; ${known.rule}.` : "Real test question from the archived run.";
    $$("button[data-k]", chips).forEach(b => b.setAttribute("aria-pressed", String(b.dataset.k === c.id && plain))); ownForm(c); if (view !== "all") address(c); if (view === "cmp") CV.show(c);
  };
  const go = async (spec, auto) => { err.replaceChildren(); try { await pl.load(spec, auto); } catch (e) { err.replaceChildren(h("p", { class: "notice err" }, `This example could not be loaded: ${e.message}`)); } };
  const toSpec = (s, id) => s === "guard" ? { sys: s, split: id.split(":")[0], index: +id.split(":")[1] } : { sys: s, id };
  async function random(kind) {
    const s = sys, u = s === "router" ? `/api/rows?${kind}&limit=1&offset=` : `/api/refcoco/rows?${kind}&limit=1&offset=`;
    const n = (await E.api(u + 0)).total; let r = null;
    for (let k = 0; k < 20 && !(r && polite(r.expression || r.query)); k++) r = (await E.api(u + Math.floor(Math.random() * n))).rows[0];
    if (r) await go(s === "router" ? { sys: s, id: r.id } : { sys: s, split: new URLSearchParams(kind).get("split"), index: r.index }, true);
  }
  function setSys(s, id, keep, edit) {
    if (!keep) stopAll();
    sys = s; $$("button", tabs).forEach(b => b.setAttribute("aria-selected", String(b.dataset.v === s)));
    const list = s === "router" ? cases.router.map(c => ({ ...c, k: c.id })) : cases.guard.map(c => ({ ...c, k: `${c.split}:${c.index}` }));
    const kinds = s === "router" ? [["category=ordinal", "a counting question"], ["category=multi", "an “every …” question"], ["category=single", "a single object"], ["category=ordinal&outcome=router_wrong", "one it gets wrong"]]
      : [["split=refcoco_testB&outcome=all", "any RefCOCO question"], ["split=refcoco_testB&outcome=sg_routed", "one that falls back"], ["split=refcoco_testB&outcome=sg_right_program_wrong", "one the checks rescue"], ["split=refcocop_testB&outcome=all", "any RefCOCO+ question"]];
    const sel = h("select", { "aria-label": "Kind of random question" }, ...kinds.map(([v, t]) => h("option", { value: v }, t)));
    chips.replaceChildren(...list.map(c => h("button", { type: "button", class: "cc", "data-k": c.k, title: c.rule, onclick: () => go(toSpec(s, c.k), true) }, c.label)), h("span", { class: "rnd" }, h("button", { type: "button", class: "cc rndb", onclick: () => random(sel.value).catch(e => err.replaceChildren(h("p", { class: "notice err" }, e.message))) }, "Random:"), sel));
    if (view === "all" && !id) { FV.show(s); history.replaceState(null, "", `#how?sys=${s}&view=all`); }
    return go({ ...toSpec(s, id || list[0].k), ...(edit ? { edit } : {}) }, false);
  }
  tabs.append(...Object.entries(SYS).map(([k, s]) => h("button", { type: "button", role: "tab", "data-v": k, "aria-selected": "false", onclick: () => setSys(k) }, h("span", { class: "sys-n" }, s.n), h("span", {}, h("b", {}, s.t), h("em", {}, s.q), h("small", {}, s.d)))));

  function ownForm(c) {
    if (c.sys !== "router" || !c.full || !c.full.b.length) { own.replaceChildren(); own.hidden = true; return; }
    own.hidden = false; const oid = `${base(c.id)} ${c.full.t}`; if (own._id === oid) return; own._id = oid;
    const noun = c.full.t;
    own.replaceChildren(h("h3", {}, "Ask your own counting question about this picture"), h("p", { class: "small muted" }, `The detector found ${plural(c.full.b.length, noun)} here${gridlike(c.full.b) ? `, in ${layout(c.full.b)} by the same rule` : ""}. Pick any of them; the program is written and run in your browser. You can also `, h("a", { href: "#live?at=photo" }, "count in a picture of your own"), "."),
      askForm(E, { noun, boxes: c.full.b }, q => { go({ sys: "router", id: c.id, edit: { custom: true, ...q } }, true); simRoot.scrollIntoView({ block: "start", behavior: E.reduced ? "auto" : "smooth" }); }));
  }
  const want = params.get("row"); if (view !== "one") setView(view); setSys(sys, want || null, false, want ? editOf(params) : null);
  return { pl, stop: () => { stopAll(); pl.pause(); }, open: p => {
    const s = p.get("sys") === "guard" ? "guard" : p.get("sys") === "router" ? "router" : null, r = p.get("row"), v = ["all", "cmp"].includes(p.get("view")) ? p.get("view") : "one", e = r ? editOf(p) : null;
    if (!s && !r) return;                              // a link to another part of the page: leave the simulator as it is
    const turn = v !== view; if (turn) setView(v);
    if (r ? !pl.P.cs || pl.P.cs.id !== r || e || pl.P.cs.edited || (pl.P.cs.cell && pl.P.cs.cell !== "c5_ds") : s !== sys) return setSys(s || (/^test:/.test(r) ? "router" : "guard"), r, false, e);
  } };
}
function proof(p) {
  const n = x => x.toLocaleString("en"), a = p.router, b = p.spec_guard, c = p.figure_order;
  return `Is this the real system? The diagram is the architecture figure of the dissertation, and the checks run in its order: on all ${n(c.rows)} archived questions of Spec-Guard each one ends where the archived run ended. The blocks marked “computed” run the same rules as the experiments, rewritten for the browser: ${n(a.route)} of ${n(a.rows)} routes, ${n(a.programs_equal)} of ${n(a.programs)} template programs, ${n(a.answers_exact)} of ${n(a.answers)} answers whose detections are stored, and ${n(b.cells_reproduced)} of ${n(b.cells)} Spec-Guard accuracies are identical (deploy/check_sim.mjs). The blocks marked “model output” replay what the models answered in those runs.`;
}
