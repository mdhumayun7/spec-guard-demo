// Block-by-block simulator of the two architectures (page "How it works").
//
// Every block shows its input and its output on a real test image. Two kinds of block, named on the page:
//   "archived"  output of a model (SAM 3, the code models, Qwen3-VL-8B), read from the archived run
//   "computed"  a rule that runs here, in the browser (sim-core.js, checked by deploy/check_sim.mjs)
// The picture is a pure function of the time (render), so the same code plays, steps, scrubs and is
// filmed for the two videos (deploy/media/render_videos.py).

import * as C from "./sim-core.js";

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

/* ------------------------------------------------------------------ the two schematics */
const RACK = (x, rows) => ({ x, y: 8, w: 214, h: 224, rows: rows.map((r, i) => ({ ...r, x: x + 8, y: 40 + i * 37, w: 198, h: 33 })) });
export const SCHEMA = {
  router: {
    nodes: [
      { id: "in", x: 4, y: 92, w: 110, t: "Input", s: "picture, sentence" },
      { id: "norm", x: 144, y: 92, w: 142, t: "Normaliser", s: "Qwen2.5-Coder-7B", cls: "p" },
      { id: "route", x: 316, y: 92, w: 142, t: "Route check", s: "two yes-or-no tests", cls: "g" },
      { id: "tmpl", x: 566, y: 22, w: 200, t: "Template program", s: "no language model", cls: "t" },
      { id: "gen", x: 526, y: 162, w: 150, t: "Program writer", s: "Qwen2.5-Coder-7B", cls: "p" },
      { id: "g12", x: 706, y: 162, w: 130, t: "Text checks", s: "G1 and G2", cls: "g" },
      { id: "out", x: 1126, y: 92, w: 110, t: "Answer", s: "boxes, record", cls: "t" }],
    rack: RACK(872, [{ id: "find", t: "find()", s: "SAM 3" }, { id: "group", t: "group_lines()", s: "rows, columns" }, { id: "order", t: "order_from()", s: "count from a side" },
      { id: "verify", t: "verify_property()", s: "SigLIP 2" }, { id: "depth", t: "compute_depth()", s: "Depth Anything V2" }]),
    pivot: [492, 120], laneLabels: { T: ["route T", 468, 72], P: ["route P", 462, 178] },
    edges: { a: "M114 120 L144 120", b: "M286 120 L316 120", c: "M458 120 L492 120", T1: "M492 120 C528 120 522 50 566 50", P1: "M492 120 C520 120 498 190 526 190",
      P2: "M676 190 L706 190", T2: "M766 50 C830 50 812 120 872 120", P3: "M836 190 C862 190 846 120 872 120", z: "M1086 120 L1126 120" }
  },
  guard: {
    nodes: [
      { id: "in", x: 4, y: 92, w: 110, t: "Input", s: "picture, sentence" },
      { id: "gen", x: 146, y: 92, w: 156, t: "Program writer", s: "DeepSeek-Coder-V2-Lite", cls: "p" },
      { id: "whole", x: 602, y: 22, w: 166, t: "Whole-image rule", s: "compares four numbers", cls: "g" },
      { id: "test", x: 602, y: 162, w: 166, t: "Property test", s: "asks about the answer", cls: "g" },
      { id: "dec", x: 812, y: 92, w: 122, t: "Decision", s: "keep or fall back", cls: "g" },
      { id: "keep", x: 996, y: 22, w: 124, t: "Program", s: "its box is kept", cls: "t" },
      { id: "b0", x: 996, y: 162, w: 124, t: "Detector only", s: "SAM 3, full sentence" },
      { id: "out", x: 1150, y: 92, w: 86, t: "Answer", s: "one box", cls: "t" }],
    rack: RACK(336, [{ id: "find", t: "find()", s: "SAM 3" }, { id: "verify", t: "verify_property()", s: "SigLIP 2" }, { id: "match", t: "best_text_match()", s: "SigLIP 2" },
      { id: "depth", t: "compute_depth()", s: "Depth Anything V2" }, { id: "py", t: "sort, compare", s: "plain Python" }]),
    pivot: [964, 120], laneLabels: { T: ["keep", 948, 66], P: ["fall back", 926, 184] },
    edges: { a: "M114 120 L146 120", b: "M302 120 L336 120", w: "M550 120 C580 120 572 50 602 50", t: "M550 120 C580 120 572 190 602 190", w2: "M768 50 C794 50 786 120 812 120",
      t2: "M768 190 C794 190 786 120 812 120", c: "M934 120 L964 120", T1: "M964 120 C986 120 974 50 996 50", P1: "M964 120 C986 120 974 190 996 190",
      T2: "M1120 50 C1142 50 1130 120 1150 120", P2: "M1120 190 C1142 190 1130 120 1150 120" }
  }
};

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

/* ------------------------------------------------------------------ steps: architecture A */
function routerSteps(cs) {
  const { h, f2 } = E, { row, line, expression, W, H, custom } = cs;
  const r = C.route(expression, line), t = r.template, det = cs.det;
  const found = det && t && det.t === t.noun ? det.b : null, boxCap = found ? found.length : 0;
  const S = [], push = s => S.push(s);
  const qp = () => h("p", { class: "qbig" }, "“", ...marked(expression, t && t.noun), "”");
  push({ id: "in", node: "in", edges: [], dur: 3.2, kind: "given", title: "Input", val: "ready",
    plain: "The system gets a picture and a sentence that points to something in it. It must put a box around exactly that thing.",
    tech: "One image and one referring expression of at most 200 characters. The answer is a set of boxes: one for a counting question, several for “every bus”.",
    in: () => [box("Sentence", qp())], out: () => [box("Sent on", at(.35, h("p", {}, "The sentence goes to the normaliser.")), at(.6, h("p", {}, `The picture (${W} × ${H} pixels) waits in the sandbox until a program asks about it.`)))], layer: () => [] });
  if (custom) push({ id: "norm", node: "norm", edges: ["a"], dur: 3.4, kind: "given", title: "Normaliser, skipped", val: "you wrote it", skipped: true,
    plain: "You wrote the fixed-form line yourself with the menus, so the language model is not needed here.",
    tech: "Normally Qwen2.5-Coder-7B writes this line. A language model cannot run in this page, so your question enters after it. Every block from here on is computed for your question.",
    in: () => [box("Your question", qp())], out: () => [box("Fixed-form line", at(.3, h("p", { class: "line big" }, ...marked(line, t && t.noun))))], layer: () => [] });
  else push({ id: "norm", node: "norm", edges: ["a"], dur: 5.2, kind: "archived", title: "Normaliser", val: "1 line", ms: cs.ms && cs.ms.normaliser,
    plain: "A language model rewrites the sentence into one fixed pattern that a simple rule can read. It only rewords; it never sees the picture.",
    tech: "Qwen2.5-Coder-7B-Instruct, greedy decoding, at most 48 new tokens, prompt prompts/e27_normalise.prompt (frozen in E27). The line below is its archived output for this sentence.",
    in: () => [box("Sentence", qp())],
    out: () => [box("Fixed-form line", stream(h("p", { class: "line big" }, ...marked(line, t && t.noun)), .25, .62)),
      at(.72, h("p", { class: "legend-mk" }, h("span", { class: "mk-side" }, "side"), h("span", { class: "mk-num" }, "number"), h("span", { class: "mk-unit" }, "row or column"), h("span", { class: "mk-noun" }, "object")))], layer: () => [] });
  const cl = t ? C.preservation(expression, t) : [];
  push({ id: "route", node: "route", edges: ["b"], dur: 7, kind: "computed", title: "Route check", val: `route ${r.route}`, lane: r.route, editable: !cs.film,
    plain: r.route === "T" ? "Two tests with a plain yes or no. Can a rule read the line? Does the line say only what the sentence said? Both pass, so ordinary code can write the program."
      : t ? "The line can be read, but it claims something the sentence never said. The check catches this and sends the question to the program writer instead."
        : "The line is not a counting pattern, so there is nothing for the rule to fill in. The question goes to the program writer.",
    tech: "Test 1 is the parser of E17 with the clause-order amendment of E27. Test 2 is the query-preservation check of E28: the side, the number and the unit of every clause must be stated in the original sentence.",
    in: () => [box("Fixed-form line", h("p", { class: "line" }, ...marked(line, t && t.noun))), box("Original sentence", h("p", {}, "“", ...marked(expression, t && t.noun), "”"))],
    out: () => [box("Test 1: can the rule read it?", verdict(!!t, "Yes. It names an object and where to count from.", "No. It holds no counting pattern.", .22)),
      t ? box("Test 2: does it say only what the sentence said?", tested(cl.flatMap(c => [
        { ok: c.sideOk, k: `“${c.side}”`, v: inS(cs, c.sideOk) },
        { ok: c.kOk, k: `“${NTH(c.k)}”`, v: inS(cs, c.kOk) },
        ...(c.unit ? [{ ok: c.unitOk, k: `“${c.unit}”`, v: inS(cs, c.unitOk) }] : [])]), .36, .7)) : null,
      at(.8, h("p", { class: `lane ${r.route}` }, h("b", {}, `Route ${r.route}`), r.route === "T" ? "ordinary code writes the program" : "a language model writes the program"))], layer: () => [] });

  if (r.route === "T") {
    const src = C.templateProgram(t), run = found ? C.runTemplate(t, found) : null;
    push({ id: "tmpl", node: "tmpl", edges: ["c", "T1"], dur: 5, kind: "computed", title: "Template program", val: `${src.trim().split("\n").length} lines`,
      plain: "Ordinary code fills in a short program from the parts of the line. The same line always gives the same program, and no language model is involved.",
      tech: "template_program() of scripts/e28_route.py, written here by its browser port. It uses three calls only: find, group_lines and order_from.",
      in: () => [box("Parts read from the line", h("table", { class: "chk plain" }, h("tbody", {}, h("tr", {}, h("td", {}, "object"), h("td", {}, h("span", { class: "mk-noun" }, t.noun))),
        ...t.clauses.map(([s, k, u], i) => h("tr", {}, h("td", {}, i || !u ? "count" : `${u}`), h("td", {}, h("span", { class: "mk-num" }, NTH(k)), " from the ", h("span", { class: "mk-side" }, s)))))))],
      out: () => [box("Program", code(src, "lines", .22, .78))], layer: () => [] });
    push({ id: "find", node: "find", edges: ["T2"], dur: 5.4, kind: "archived", title: "find(): look for the object", val: found ? plural(boxCap, "box") : "not stored", ms: cs.ms && cs.ms.execution,
      plain: `The program asks the detector for every “${t.noun}” in the picture. It draws a box around each one it is confident about.`,
      tech: "SAM 3 (facebook/sam3) with the noun as its text prompt. Boxes with a score of at least 0.40 are kept, a threshold chosen on the OpenRef dev split. These are the archived boxes of the test run.",
      in: () => [box("Call", h("p", { class: "line" }, `find("${t.noun}")`), h("p", { class: "small muted" }, "on the whole picture"))],
      out: () => [box("Result", found ? at(.7, h("p", { class: "bignum" }, h("b", {}, boxCap), boxCap === 1 ? "box" : "boxes")) : h("p", {}, "The detections for this word were not stored."),
        found && det.s.length ? at(.78, h("p", { class: "small muted" }, `Confidence between ${f2(Math.min(...det.s))} and ${f2(Math.max(...det.s))}.`)) : null)],
      scan: true, layer: () => (found || []).map(b => at(.2 + .42 * ((b[1] + b[3]) / 2) / H, rectOf(b, "bx cand"))) });
    if (run && run.lines) {
      const s1 = run.side1, u = horizontal(s1) ? "column" : "row", m = run.lines.length, ok = m >= run.lineIndex;
      const inLine = b => run.line && run.line.includes(b), merged = found.length - run.kept.length;
      push({ id: "group", node: "group", edges: [], dur: 6.4, kind: "computed", title: `group_lines(): find the ${u}s`, val: plural(m, u),
        plain: `The boxes are sorted into ${u}s by their position, and the ${u}s are numbered from the ${s1}. A new ${u} starts wherever there is a clear gap.`,
        tech: `A new ${u} starts where the distance between neighbouring centres is more than 0.3 of the median box ${horizontal(s1) ? "width" : "height"}. Boxes that overlap by more than 0.5 IoU count as one object. Both settings were chosen on the dev split.`,
        in: () => [box("Boxes", h("p", {}, `${plural(found.length, "box")} from find()`, merged ? `, ${merged} merged as duplicate${merged > 1 ? "s" : ""}` : ""))],
        out: () => [box(`Centres along the picture, ${horizontal(s1) ? "left to right" : "top to bottom"}`, strip(run, W, H, s1)),
          at(.8, h("p", {}, ok ? [h("b", {}, plural(m, u)), `. The ${NTH(run.lineIndex)} from the ${s1} holds ${plural(run.line.length, t.noun)}.`] : [h("b", {}, plural(m, u)), `, so there is no ${NTH(run.lineIndex)}. The program returns nothing.`]))],
        layer: () => run.lines.flatMap((ln, i) => {
          const a = .16 + .46 * i / m, x0 = Math.min(...ln.map(b => b[0])), x1 = Math.max(...ln.map(b => b[2])), y0 = Math.min(...ln.map(b => b[1])), y1 = Math.max(...ln.map(b => b[3]));
          const on = ok && i === run.lineIndex - 1, g = h("g", { class: on ? "gl on" : "gl", "data-dim": on ? null : .72 });
          ln.forEach(b => g.append(rectOf(b, `bx ${i % 2 ? "l1" : "l0"}`)));
          const tag = horizontal(s1) ? label((x0 + x1) / 2, Math.max(0, y0), "num up", i + 1, "middle") : label(Math.max(0, x0), (y0 + y1) / 2, "num side", i + 1, "end");
          g.append(tag); return [at(a, g)];
        }) });
    }
    if (run && run.seq) {
      const u = run.side1 ? (horizontal(run.side1) ? "column" : "row") : "picture", k = run.k, ok = !!run.answer;
      push({ id: "order", node: "order", edges: [], dur: 5.6, kind: "computed", title: "order_from(): count", val: ok ? `the ${NTH(k)}` : "nothing",
        plain: `Inside that ${u} the boxes are counted from the ${run.side2}. ${ok ? `Number ${k} is the one the sentence asks for.` : `There are only ${run.seq.length}, so there is no number ${k}.`}`,
        tech: "order_from() sorts by box centre from the named side; the program then takes one element of that list, or returns None when the list is too short. It never guesses.",
        in: () => [box("Boxes", h("p", {}, `${plural((run.line || found).length, "box")} ${run.line ? `in the chosen ${u}` : "in the picture"}`)), box("Count from", h("p", {}, "the ", h("span", { class: "mk-side" }, run.side2)))],
        out: () => [box("Counting", h("ol", { class: "tally" }, ...run.seq.slice(0, 14).map((_, j) => at(.18 + .5 * j / Math.min(14, Math.max(k, 1)), h("li", { class: j === k - 1 ? "hit" : "" }, j + 1)))),
          at(.78, h("p", {}, ok ? [`Number ${k} is returned: `, h("code", {}, `seq[${k - 1}]`)] : "The program returns nothing.")))],
        layer: () => run.seq.flatMap((b, j) => {
          const a = .16 + .5 * j / Math.max(k, 1), hit = j === k - 1, g = h("g", { class: hit ? "cnt hit" : "cnt", "data-dim": hit ? null : .8 }, rectOf(b, "bx l0"), label((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, "num mid", j + 1, "middle"));
          return a > .74 ? [at(.74, g)] : hit ? [at(a, g), at(.78, rectOf(b, "bx ans"))] : [at(a, g)];
        }) });
    }
    const answer = found ? (run.answer ? [run.answer] : []) : custom ? [] : row.router_boxes;
    push(answerStep(cs, answer, "T2", run && run.why));
  } else {
    const src = cs.programP, sgg = cs.guardP || {}, args = [...String(src || "").matchAll(/\.find\(\s*(['"])(.*?)\1/g)].map(m => m[2]);
    const hit = args.filter(a => det && det.t === a), ans = cs.boxesP || [];
    push({ id: "gen", node: "gen", edges: ["c", "P1"], dur: 6.2, kind: "archived", title: "Program writer", val: `${String(src || "").trim().split("\n").length} lines`, ms: cs.ms && cs.ms.program,
      plain: "A language model writes a short Python program for this sentence. It may only use the tools it was shown, such as find().",
      tech: "Qwen2.5-Coder-7B-Instruct with prompt C5-G (prompts/api_depth_desc_c5g.prompt), greedy, at most 320 new tokens. The program below is its archived output.",
      in: () => [box("Sentence", h("p", {}, `“${expression}”`)), box("Instructions", h("p", {}, "The list of tools, the rules for using them, and worked examples."))],
      out: () => [box("Program", code(src, "stream", .22, .88))], layer: () => [] });
    push({ id: "g12", node: "g12", edges: ["P2"], dur: 5, kind: "archived", title: "Text checks (G1, G2)", wide: true, val: (sgg.G1 && sgg.G1.fires) || (sgg.G2 && sgg.G2.fires) ? "flagged" : "passed",
      plain: "Two checks read the program as text. Does it return a region of the picture? Do the words of the sentence reach the detector? On this benchmark the result is recorded; it does not change the answer.",
      tech: "G1, output contract: the program parses and returns a patch or a list. G2, query preservation: every content word of the sentence appears in some find() call. Written down on 2 November, before any check was measured.",
      in: () => [box("Program", code(src, "still"))],
      out: () => [box("G1: returns a region?", verdict(!(sgg.G1 && sgg.G1.fires), "Yes.", `No: ${sgg.G1 && sgg.G1.reason}.`, .3)), box("G2: keeps the words of the sentence?", verdict(!(sgg.G2 && sgg.G2.fires), "Yes, every content word is searched for.", `No, ${sgg.G2 && sgg.G2.reason}.`, .6))], layer: () => [] });
    push({ id: "find", node: "find", edges: ["P3"], also: toolRows(src, "router"), dur: 6, kind: "archived", title: "Sandbox: run the program", wide: true, val: plural(ans.length, "box"), ms: cs.ms && cs.ms.execution,
      plain: "The program runs in a closed box: no files, no internet, a time limit. Each find() call goes to the detector and comes back with boxes.",
      tech: "Restricted namespace with the API functions only; SAM 3 answers find() at threshold 0.40. The returned boxes below are the archived result of the run.",
      in: () => [box("Program", code(src, "still"))],
      out: () => [box("Calls", ...(args.length ? args : ["none"]).map((a, i) => at(.25 + .1 * i, h("p", { class: "line" }, args.length ? `find("${a}")` : "no find() call", hit.includes(a) ? h("span", { class: "ret" }, ` ${plural(det.b.length, "box")}`) : null)))),
        at(.75, box("Returned", h("p", { class: "bignum" }, h("b", {}, ans.length), ans.length === 1 ? "box" : "boxes")))],
      scan: true, layer: () => (ans.length ? ans : []).map(b => at(.2 + .42 * ((b[1] + b[3]) / 2) / H, rectOf(b, "bx cand"))) });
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
function toolRows(src, sys) {
  const s = String(src || ""), on = [];
  if (/\.find\(/.test(s)) on.push("find");
  if (/verify_property|exists\(/.test(s)) on.push("verify");
  if (/best_text_match/.test(s)) on.push("match");
  if (/depth|is_behind|in_front|between_3d|distance_3d/.test(s)) on.push("depth");
  if (/group_lines/.test(s)) on.push("group");
  if (/order_from/.test(s)) on.push("order");
  if (sys === "guard" && /sort|max\(|min\(|\bfor\b/.test(s)) on.push("py");
  return on;
}
function scoreRows(rows, from) {
  const { h, f2 } = E;
  return h("table", { class: "score" }, h("tbody", {}, ...rows.map((r, i) => at(from + .08 * i, h("tr", { class: r.main ? "main" : "" }, h("td", {}, h("i", { class: `sw ${r.sw}` }), r.name), h("td", { class: "n" }, f2(r.v)), h("td", {}, h("span", { class: `tag ${r.ok ? "ok" : r.part ? "warn" : "vlm"}` }, r.ok ? "right" : r.part ? "partly" : "wrong")))))));
}
function answerStep(cs, boxes, lane, why) {
  const { h } = E, { row, custom } = cs, gt = custom ? [] : row.gt, edges = ["z"];
  const iou1 = boxes.length === 1 && gt.length === 1 ? C.iou(boxes[0], gt[0]) : null;
  const layer = () => [...(custom ? [] : gt.map(b => at(.45, h("g", {}, rectOf(b, "bx gth"), rectOf(b, "bx gt"))))), ...(custom ? [] : (row.s1_boxes || []).map(b => at(cs.film ? .5 : .72, rectOf(b, "bx vl")))), ...boxes.map(b => at(.14, rectOf(b, "bx ans")))];
  return { id: "out", node: "out", edges, dur: 7, kind: "result", title: "Answer", val: boxes.length ? plural(boxes.length, "box") : "empty",
    plain: boxes.length ? (custom || row.f1_router === 1 ? `The ${boxes.length > 1 ? "boxes are" : "box is"} returned together with the program that found ${boxes.length > 1 ? "them" : "it"}, so anyone can see why.` : `The benchmark’s own answer (dashed) is ${row.f1_router > 0 ? "only partly the same" : "a different one, so this counts as wrong"}. Every step is on record, so the mistake can be traced.`) : `The answer is empty: ${why || "the program found nothing"}. It returns nothing rather than a guess.`,
    tech: "The full record holds the line, the route, the program, every call, the boxes and the time of each stage. The result check G4 (no box, or a box covering the whole picture) is recorded here as well.",
    in: () => [box("From the program", h("p", {}, boxes.length ? plural(boxes.length, "box") : "no box"))],
    out: () => custom
      ? [box("Your answer", at(.3, h("p", {}, boxes.length ? "The solid box in the picture. Everything after the detector was computed just now in your browser." : `Nothing: ${why || "the program found nothing"}.`)), at(.5, h("p", { class: "small muted" }, "There is no benchmark answer for a question of your own, so no score is shown. You are the judge.")))]
      : [box("Compared with the benchmark’s own answer (dashed)", iou1 !== null ? at(.5, h("p", { class: "small" }, `The two boxes overlap by ${E.f2(iou1)} (1 is perfect; 0.5 or more counts as right).`)) : null,
        scoreRows([{ sw: "ans", name: `Spec-Guard router, route ${row.route}`, v: row.f1_router, ok: row.f1_router === 1, part: row.f1_router > 0, main: true }, { sw: "none", name: "Generated program alone", v: row.f1_c5g, ok: row.f1_c5g === 1, part: row.f1_c5g > 0 },
          { sw: "vl", name: "Qwen3-VL-8B, asked directly", v: row.f1_s1, ok: row.f1_s1 === 1, part: row.f1_s1 > 0 }], cs.film ? .44 : .58), at(.86, h("p", { class: "small muted" }, "Score: F1 at IoU 0.5 for this one sentence, archived.")))], layer };
}

/* ------------------------------------------------------------------ steps: architecture B */
function guardSteps(cs) {
  const { h, f2 } = E, { row, expression, W, H, program, test, sg, finds, testFinds, vlm } = cs, S = [], push = s => S.push(s);
  const pb = sg.program_box, none = !pb, whole = C.wholeImage(pb, W, H), d = C.decide({ whole, outcome: sg.test_outcome }), b0 = sg.b0_box;
  const returned = b => b ? [at(.62, rectOf(b, whole ? "bx ret all" : "bx ret"))] : [];
  push({ id: "in", node: "in", edges: [], dur: 3.4, kind: "given", title: "Input", val: "ready",
    plain: "The system gets a picture and a sentence that points to one object. It must return one box.", tech: "RefCOCO, RefCOCO+ and RefCOCOg expressions: one referent per sentence, scored as right when the box overlaps the annotated one by IoU 0.5 or more.",
    in: () => [box("Sentence", h("p", { class: "qbig" }, `“${expression}”`))], out: () => [box("Sent on", at(.35, h("p", {}, "The sentence goes to the program writer.")), at(.6, h("p", {}, `The picture (${W} × ${H} pixels) waits in the sandbox.`)))], layer: () => [] });
  push({ id: "gen", node: "gen", edges: ["a"], dur: 6.6, kind: "archived", title: "Program writer", val: `${program.trim().split("\n").length} lines`, ms: cs.ms && cs.ms.program,
    plain: "A language model writes a short Python program for the sentence. It never sees the picture, so it can misread the question or plan the wrong steps.",
    tech: "DeepSeek-Coder-V2-Lite-Instruct with prompt C5, the full specification (prompts/api_depth_desc.prompt), greedy, at most 320 new tokens. This is the registered Spec-Guard cell of E24.",
    in: () => [box("Sentence", h("p", {}, `“${expression}”`)), box("Instructions", h("p", {}, "The tools, what the program must return, and worked examples."))], out: () => [box("Program", code(program, "stream", .18, cs.film ? .5 : .88, cs.hl))], layer: () => [] });
  const rows = toolRows(program, "guard");
  push({ id: "find", node: "find", also: rows, edges: ["b"], dur: 7, kind: "archived", title: "Sandbox: run the program", wide: true, val: none ? "no box" : whole ? "whole picture" : "1 box", ms: cs.ms && cs.ms.execution,
    plain: none ? "The program runs in a closed box. This one ended without returning a region of the picture." : "The program runs in a closed box: no files, no internet, a time limit. It ends by returning one region, its candidate answer. Nothing has checked it yet.",
    tech: "Restricted namespace; SAM 3 at threshold 0.30, SigLIP 2 and Depth Anything V2 answer the calls. An error or a wrong return type is recorded, never hidden.",
    in: () => [box("Program", code(program, "still"))],
    out: () => [finds ? box("Calls", ...finds.map((f, i) => at(.2 + .1 * i, h("p", { class: "line" }, `find("${f.arg}")`, h("span", { class: "ret" }, ` ${plural(f.n, "box")}`)))),
        cs.depth && cs.depth.length > 1 ? at(.46, h("p", { class: "line" }, "compute_depth()", h("span", { class: "ret" }, ` ${cs.depth.map(v => v.toFixed(5)).join(" and ")}`))) : null)
      : box("Calls", h("p", { class: "small muted" }, "This row’s archive holds the returned region, not the boxes of each call.")),
      at(.64, box("Returned", h("p", {}, none ? [h("b", {}, "No region. "), cs.error || ""] : whole ? h("b", {}, "The whole picture") : h("b", {}, "One region (dotted)"))))],
    scan: !!finds, layer: () => [...(finds || []).flatMap((f, k) => f.boxes.map(b => at(.2 + .12 * k, h("g", {}, rectOf(b, k ? "bx cand2" : "bx cand"), label(b[0], b[1], "nm", f.arg, "start"))))), ...returned(pb)] });
  const diffs = pb ? [["left edge", pb[0]], ["top edge", pb[1]], ["right edge", W - pb[2]], ["bottom edge", H - pb[3]]] : [];
  push({ id: "whole", node: "whole", edges: ["w"], dur: 5.6, kind: "computed", title: "Check 1: whole-image rule", val: whole ? "fires" : "passes", bad: whole,
    plain: whole ? `The program handed back the entire picture. ${/if not [^\n]*return image_patch|else image_patch/.test(program) ? "Its code does that when a search finds nothing, so" : "That points at nothing, so"} it is not an answer.` : none ? "There is no region to measure. The next check deals with that." : "Did the program hand back the whole picture? Programs do that when they find nothing. This one did not.",
    tech: "Check G4 of the specification: it fires when every edge of the returned box is within 1 pixel of the picture’s edge. Four subtractions, no model.",
    in: () => [box("Returned box", h("p", { class: "line" }, pb ? pb.map(Math.round).join(", ") : "none")), box("Picture", h("p", { class: "line" }, `0, 0, ${W}, ${H}`))],
    out: () => [pb ? box("Distance to the picture’s edge", h("table", { class: "chk plain" }, h("tbody", {}, ...diffs.map(([k, v], i) => at(.2 + .1 * i, h("tr", {}, h("td", {}, k), h("td", { class: "n" }, `${Math.abs(Math.round(v))} px`))))))) : null,
      verdict(!whole, none ? "Nothing to measure." : "Passes: it is a real region.", "Fires: all four are within 1 pixel.", .72)], layer: () => pb ? [rectOf(pb, "bx ret")] : [] });
  const o = sg.test_outcome, ok = !C.REJECT[o], asserts = (test || "").split("\n").filter(l => /^\s*assert/.test(l));
  const firstFail = testFinds && testFinds.length && testFinds[0].n === 0 && o === "assert_fail";
  push({ id: "test", node: "test", edges: ["t"], dur: 7.4, kind: "archived", title: "Check 2: property test", wide: true, val: ok ? "passes" : "fails", bad: !ok, ms: cs.ms && cs.ms["test execution"],
    plain: "A second program asks simple questions about the returned region only. It was written from the sentence alone, before anyone saw the answer, so it cannot be bent to fit it.",
    tech: "DeepSeek-Coder-V2-Lite writes the test from the expression (prompts/proptest_refcoco.prompt, greedy, 192 new tokens; the PropTest idea). It runs on the returned patch. Every outcome except “pass” rejects the answer.",
    in: () => [box("Region", h("p", {}, none ? "none" : "only what is inside the dotted box")), box("Test for this sentence", code(test || "(no test)", "lines", .12, .4))],
    out: () => [firstFail ? box("Run on the region", at(.5, h("p", { class: "line" }, `exists("${testFinds[0].arg}")`, h("span", { class: "ret" }, " 0 found")))) : asserts.length > 1 && !ok && o === "assert_fail" ? box("Run on the region", at(.5, h("p", { class: "small muted" }, `One of the ${asserts.length} questions was answered “no”.`))) : null,
      verdict(ok, "Passes: every question is answered “yes”.", { assert_fail: "Fails: an answer is “no”.", test_error: "Fails: the test itself raised an error.", no_test: "Fails: there is no usable test.", program_fail: "Fails: the program returned no region." }[o] || "Fails.", .7)],
    layer: () => pb ? [at(.08, h("path", { class: "shade", d: `M0 0H${W}V${H}H0ZM${pb[0]} ${pb[1]}V${pb[3]}H${pb[2]}V${pb[1]}Z`, "fill-rule": "evenodd" })), rectOf(pb, "bx ret")] : [] });
  push({ id: "dec", node: "dec", edges: ["t2"], also2: ["w2"], dur: 4.8, kind: "computed", title: "Decision", val: d.fallback ? "fall back" : "keep", lane: d.fallback ? "P" : "T",
    plain: d.fallback ? "One objection is enough. The program’s answer is dropped." : "No check objects, so the program’s answer stands.",
    tech: "The rule of scripts/e24_analyze.py: fall back when the box is the whole image, or when the test outcome is program_fail, no_test, test_error or assert_fail. Computed here from the two verdicts.",
    in: () => [box("Check 1", verdict(!whole, "passes", "fires", 0)), box("Check 2", verdict(ok, "passes", "fails", 0))],
    out: () => [at(.4, h("p", { class: `lane ${d.fallback ? "P warn" : "T"}` }, h("b", {}, d.fallback ? "Fall back" : "Keep"), d.fallback ? "use the detector alone" : "use the program’s box")), d.fallback ? at(.6, h("p", { class: "small muted" }, `Because ${d.why.join(", and ")}.`)) : null], layer: () => pb ? [rectOf(pb, "bx ret")] : [] });
  const ans = d.fallback ? b0 : pb;
  if (d.fallback) push({ id: "b0", node: "b0", edges: ["c", "P1"], dur: 5, kind: "archived", title: "Detector only", val: b0 ? "1 box" : "no box", ms: cs.ms && cs.ms["detector only"],
    plain: "The detector is given the whole sentence, with no program in between. Its single most confident box becomes the answer.", tech: "Corrected baseline B0 (E14, deviation D33): the top-scoring SAM 3 box for the full expression, taken without a threshold.",
    in: () => [box("Call", h("p", { class: "line" }, `find("${expression}")`), h("p", { class: "small muted" }, "keep the best one"))],
    out: () => [box("Best box", at(.5, h("p", {}, "Drawn in the picture.")), cs.candidates ? at(.65, h("p", { class: "small muted" }, `Confidence ${f2(cs.candidates[0].score)}; the next best had ${f2(cs.candidates[1].score)}.`)) : null)],
    scan: true, layer: () => b0 ? [at(.5, rectOf(b0, "bx ans"))] : [] });
  else push({ id: "keep", node: "keep", edges: ["c", "T1"], dur: 3.6, kind: "computed", title: "The program’s answer is kept", val: "1 box",
    plain: "The region the program returned becomes the answer, and the program comes with it as the explanation.", tech: "Accepted programs are the selective part of the system: their accuracy and coverage are on the Findings page.",
    in: () => [box("Decision", h("p", {}, "keep"))], out: () => [box("Answer", at(.3, h("p", {}, "The program’s box, unchanged.")))], layer: () => pb ? [at(.2, rectOf(pb, "bx ans"))] : [] });
  const p1 = pb ? C.iou(pb, row.gt) : 0, a1 = ans ? C.iou(ans, row.gt) : 0, b1 = b0 ? C.iou(b0, row.gt) : 0;
  push({ id: "out", node: "out", edges: [d.fallback ? "P2" : "T2"], dur: 7, kind: "result", title: "Answer", val: a1 >= .5 ? "right" : "wrong", bad: a1 < .5,
    plain: a1 >= .5 ? (p1 < .5 ? "The checks turned a wrong answer into a right one, and the record says why." : "The answer matches the benchmark’s own box.") : (p1 >= .5 ? "This time the check was wrong: the program had the right box and it was dropped. The site shows these cases too." : "The answer is wrong, and it is shown as it is."),
    tech: "Overlap (IoU) with the annotated box, computed here from the archived boxes. 0.5 or more counts as right, the usual rule on RefCOCO.",
    in: () => [box("Final box", h("p", {}, d.fallback ? "from the detector" : "from the program"))],
    out: () => [box("Overlap with the benchmark’s own box (dashed)", scoreRows([{ sw: "ans", name: "Spec-Guard", v: a1, ok: a1 >= .5, main: true }, { sw: "ret", name: "Program without checks", v: p1, ok: p1 >= .5 }, { sw: "none", name: "Detector only", v: b1, ok: b1 >= .5 },
      ...(vlm ? [{ sw: "vl", name: "Qwen3-VL-8B, asked directly", v: C.iou(vlm, row.gt), ok: C.iou(vlm, row.gt) >= .5 }] : [])], cs.film ? .34 : .5), at(.86, h("p", { class: "small muted" }, "0.5 or more counts as right.")))],
    layer: () => [at(.36, h("g", {}, rectOf(row.gt, "bx gth"), rectOf(row.gt, "bx gt"))), ...(vlm ? [at(.7, rectOf(vlm, "bx vl"))] : []), ...(ans ? [at(.14, rectOf(ans, "bx ans"))] : [])] });
  return S;
}

/* ------------------------------------------------------------------ loading a case */
const base = id => id.split("#")[0];
async function loadRouter(id, edit) {
  const [row, det, g, cases] = await Promise.all([E.api(`/api/rows/${encodeURIComponent(id)}`), data("detections"), data("c5g"), data("cases")]), wk = (((await E.summary()).phase2b || {}).walkthrough || []).find(c => c.id === id);
  const own = edit && edit.custom, d = wk ? { t: wk.finds[0].arg, b: wk.finds[0].boxes, s: [] } : det.rows[base(id)], tr = !edit && cases.trace[id], isP = row.route === "P";
  const gb = g.rows[id];
  return { sys: "router", id, row, W: row.width, H: row.height, src: E.orImg(row), det: d, custom: !!own, expression: own ? edit.expression : row.expression, line: edit ? edit.line : row.normalised, edited: !!edit,
    programP: isP ? row.program : row.generated_program, guardP: row.spec_guard_on_generated, boxesP: isP ? row.router_boxes : gb ? gb.b : [], errorP: isP ? (row.execution && row.execution.error) : gb && gb.e, ms: tr ? tr.stages_ms : null };
}
async function loadGuard(split, index) {
  const sid = split === "refcoco_testB" || split === "refcocop_testB" ? "c5_ds_specguard" : "specguard";
  const [row, pr, cases, sum] = await Promise.all([E.api(`/api/refcoco/rows/${split}/${index}`), E.api(`/api/refcoco/program/${split}/${index}/${sid}`), data("cases"), E.summary()]);
  const sg = row.systems.find(s => s.id === sid); if (!sg) throw new Error("No Spec-Guard record for this row.");
  const key = `${split}:${index}`, wk = ((sum.phase2b || {}).walkthrough || []).find(c => c.id === key), tr = cases.trace[key];
  const v = row.systems.find(s => s.id === "qwen3vl"), pg = row.systems.find(s => s.kind === "program" && s.coder === "ds" && s.cond === "c5" && s.stack === "modern");
  return { sys: "guard", id: key, split, index, row, W: row.W, H: row.H, src: E.rcImg(row, split, index), expression: row.query, sg: wk ? { ...sg, program_box: wk.program_box, b0_box: wk.b0_box, test_outcome: wk.test_outcome } : sg,
    hl: key === "refcoco_testB:2" ? "in_front =" : null, program: (wk ? wk.program : pr && pr.program) || "(no program text stored)", test: wk ? wk.property_test : pr && pr.test, finds: wk ? wk.finds : null, testFinds: wk ? wk.test_finds : null,
    vlm: wk ? wk.vlm[0] : v && v.box, ms: tr ? tr.stages_ms : null, depth: tr ? tr.depth : null, candidates: tr ? tr.candidates : null, error: pg && pg.error };
}
export { loadRouter, loadGuard, data };

/* ------------------------------------------------------------------ the player */
const KIND = { given: ["given", "Input"], archived: ["archived", "Model output, from the archived run"], computed: ["computed", "Rule, computed in your browser"], result: ["result", "Result"] };

export function createPlayer(root, env, opts = {}) {
  E = env;
  const { h, $$ } = E, film = !!opts.film;
  const P = { cs: null, steps: [], T: 0, playing: false, speed: 1, mode: opts.mode || "plain", cur: -1, total: 0, onstep: null };
  const board = h("div", { class: "sim-board" }), stageBox = h("div", { class: "sim-stage" }), insp = h("div", { class: "sim-insp" });
  const title = h("div", { class: "sim-title", "aria-live": film ? null : "polite" }), say = h("p", { class: "sim-say" }), inB = h("div", { class: "io in" }), outB = h("div", { class: "io out" }), extra = h("div", { class: "sim-extra" });
  const grid = h("div", { class: "io-grid" }, h("section", { "aria-label": "Input of this block" }, h("h4", {}, "Input"), inB), h("section", { "aria-label": "Output of this block" }, h("h4", {}, "Output"), outB)); insp.append(title, say, grid, extra);
  const bar = h("div", { class: "sim-bar" });
  root.replaceChildren(board, film ? "" : bar, h("div", { class: "sim-body" }, stageBox, insp));
  let refs = {};

  function drawBoard(sys) {
    const s = SCHEMA[sys], svg = h("svg", { class: "sch", viewBox: "0 0 1240 240", role: "group", "aria-label": "Diagram of the system; each block is a button" });
    refs = { nodes: {}, edges: {}, tracks: {} };
    for (const [k, d] of Object.entries(s.edges)) { const t = h("path", { class: "trk", d }), f = h("path", { class: "flow", d }); svg.append(t, f); refs.edges[k] = f; refs.tracks[k] = t; f._len = 0; }
    svg.append(h("rect", { class: "rack", x: s.rack.x, y: s.rack.y, width: s.rack.w, height: s.rack.h, rx: 10 }), h("text", { class: "rk-t", x: s.rack.x + 12, y: s.rack.y + 21 }, "Sandbox"));
    refs.rack = svg.querySelector(".rack");
    const add = (n, small) => {
      const g = h("g", { class: `nd ${n.cls || ""} ${small ? "sm" : ""}`, tabindex: film ? null : 0, role: "button", "aria-label": `${n.t}, ${n.s}` }, h("rect", { x: n.x, y: n.y, width: n.w, height: small ? n.h : 56, rx: small ? 6 : 9 }));
      if (small) g.append(h("text", { x: n.x + 9, y: n.y + 15 }, n.t), h("text", { class: "s", x: n.x + 9, y: n.y + 27.5 }, n.s), refs.nodes[n.id + ":v"] = h("text", { class: "v", x: n.x + n.w - 8, y: n.y + 21, "text-anchor": "end" }));
      else g.append(h("text", { x: n.x + n.w / 2, y: n.y + 24, "text-anchor": "middle" }, n.t), h("text", { class: "s", x: n.x + n.w / 2, y: n.y + 41, "text-anchor": "middle" }, n.s), refs.nodes[n.id + ":v"] = h("text", { class: "v", x: n.x + n.w / 2, y: n.y + 74, "text-anchor": "middle" }));
      const go = () => { const i = P.steps.findIndex(x => x.node === n.id || (x.also || []).includes(n.id)); if (i >= 0) { pause(); seek(startOf(i) + P.steps[i].dur * .999); } };
      g.addEventListener("click", go); g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); go(); } });
      refs.nodes[n.id] = g; svg.append(g);
    };
    s.nodes.forEach(n => add(n)); s.rack.rows.forEach(n => add(n, true));
    const [px, py] = s.pivot;
    refs.lever = h("line", { class: "lever", x1: px, y1: py, x2: px + 26, y2: py }); refs.pivot = [px, py];
    for (const [k, [t, x, y]] of Object.entries(s.laneLabels)) { refs[`lab${k}`] = h("text", { class: "ll", x, y }, t); svg.append(refs[`lab${k}`]); }
    svg.append(refs.lever, h("circle", { class: "piv", cx: px, cy: py, r: 6.5 }), refs.puck = h("circle", { class: "puck", r: 6, cx: -20, cy: -20 }));
    board.replaceChildren(h("div", { class: "sch-wrap" }, svg)); refs.svg = svg; refs.wrap = board.firstChild;
    for (const f of Object.values(refs.edges)) f._len = f.getTotalLength();
  }
  function drawStage(cs) {
    const img = cs.src ? h("img", { src: cs.src, alt: `Test image for “${cs.expression}”`, draggable: "false" }) : h("div", { class: "empty" }, "This picture is not stored here. The boxes are drawn at their true positions.");
    const [x0, y0, x1, y1] = refs.crop = opts.crop || [0, 0, cs.W, cs.H], cw = x1 - x0, ch = y1 - y0;
    if (opts.crop) Object.assign(img.style, { inset: "auto", width: `${100 * cs.W / cw}%`, height: `${100 * cs.H / ch}%`, left: `${-100 * x0 / cw}%`, top: `${-100 * y0 / ch}%` });
    refs.ov = h("svg", { class: "sov", viewBox: `${x0} ${y0} ${cw} ${ch}`, "aria-hidden": "true" }); refs.scan = h("div", { class: "scan", hidden: true });
    refs.stage = h("div", { class: "sim-pic", style: `--ar:${cw / ch};aspect-ratio:${cw}/${ch}` }, img, refs.ov, refs.scan);
    refs.legend = h("p", { class: "sim-legend" });
    stageBox.replaceChildren(refs.stage, refs.legend); fit();
  }
  function fit() { if (!refs.stage || !P.cs) return; const w = refs.stage.clientWidth; if (w) refs.ov.style.setProperty("--u", ((refs.crop[2] - refs.crop[0]) / w).toFixed(4)); }
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(fit).observe(stageBox);
  const startOf = i => P.steps.slice(0, i).reduce((a, s) => a + s.dur, 0);

  const LEG = { cand: "found by the detector", cand2: "second find()", l0: "one line", ans: "answer", gt: "benchmark’s own box", vl: "Qwen3-VL-8B", ret: "returned by the program" };
  function enter(i) {
    const s = P.steps[i], cs = P.cs; P.cur = i;
    const [k, kn] = KIND[s.kind];
    title.replaceChildren(h("div", {}, h("span", { class: "st-n" }, `Block ${i + 1} of ${P.steps.length}`), h("h3", {}, s.title)), h("span", { class: `kind ${k}` }, s.skipped ? "Skipped for your own question" : film ? kn.split(",")[0] : kn));
    say.textContent = P.mode === "tech" ? s.tech : s.plain; grid.classList.toggle("wide", !!s.wide);
    inB.replaceChildren(...s.in().filter(Boolean)); outB.replaceChildren(...s.out().filter(Boolean));
    extra.replaceChildren(...(s.ms && !film ? [h("p", { class: "small muted" }, `This block took ${s.ms >= 1000 ? `${(s.ms / 1000).toFixed(1)} s` : `${s.ms.toFixed(0)} ms`} in the recorded run on an H100 NVL.`)] : []), ...(s.editable && !cs.custom ? [lineEditor(cs)] : []));
    const layer = s.layer(); refs.ov.replaceChildren(...layer);
    const kinds = ["cand", "cand2", "ret", "ans", "gt", "vl"].filter(c => refs.ov.querySelector(`.bx.${c}`));
    refs.legend.replaceChildren(...(opts.crop && kinds.length < 3 ? [h("span", {}, "Lower part of the picture")] : []), ...kinds.map(c => h("span", {}, h("i", { class: `sw ${c}` }), LEG[c])));
    refs.timed = [inB, outB, refs.ov].flatMap(b => [...b.querySelectorAll("[data-at]")]).map(el => [el, +el.dataset.at, !!el.dataset.snap]);
    refs.dims = [...refs.ov.querySelectorAll("[data-dim]")].map(el => [el, +el.dataset.dim]);
    const alsoT = [...(s.also || [])];
    P.steps.forEach((x, j) => { const n = refs.nodes[x.node]; if (!n) return; n.classList.toggle("done", j < i); n.classList.toggle("now", j === i); });
    for (const r of SCHEMA[cs.sys].rack.rows) { const n = refs.nodes[r.id], own = P.steps.some(x => x.node === r.id), used = P.steps.findIndex(x => (x.also || []).includes(r.id)); if (!own) { n.classList.toggle("done", used >= 0 && used < i); n.classList.toggle("now", alsoT.includes(r.id)); } }
    refs.rack.classList.toggle("now", SCHEMA[cs.sys].rack.rows.some(r => r.id === s.node));
    if (!film && refs.wrap.scrollWidth > refs.wrap.clientWidth) { const n = [...SCHEMA[cs.sys].nodes, ...SCHEMA[cs.sys].rack.rows].find(x => x.id === s.node); if (n) refs.wrap.scrollTo({ left: (n.x + n.w / 2) / 1240 * refs.wrap.scrollWidth - refs.wrap.clientWidth / 2, behavior: P.playing && !E.reduced ? "smooth" : "auto" }); }
    if (P.onstep) P.onstep(i, s);
  }
  function render(T) {
    if (!P.steps.length) return;
    P.T = clamp(T, 0, P.total);
    let i = 0, a = 0; while (i < P.steps.length - 1 && P.T >= a + P.steps[i].dur) { a += P.steps[i].dur; i++; }
    const s = P.steps[i], u = clamp((P.T - a) / s.dur);
    if (i !== P.cur) enter(i);
    const fade = .32 / s.dur;
    for (const [el, t, snap] of refs.timed) { const o = snap ? (u >= t ? 1 : 0) : clamp((u - t) / fade); el.style.opacity = u >= .998 ? 1 : o; }
    for (const [el, t] of refs.dims) { const k = clamp((u - t) / (fade * 1.5)); if (k > 0) el.style.opacity = 1 - .5 * k; }
    // schematic: edges already travelled, the packet on the way in, the lever
    const goneE = new Set(P.steps.slice(0, i).flatMap(x => [...x.edges, ...(x.also2 || [])])), nowE = s.edges, total = nowE.reduce((n, k) => n + refs.edges[k]._len, 0), way = ease(u / Math.min(.3, 1.1 / s.dur)) * total;
    let left = way, pk = null;
    for (const [k, f] of Object.entries(refs.edges)) { f.style.strokeDasharray = `${f._len} ${f._len}`; f.style.strokeDashoffset = goneE.has(k) ? 0 : f._len; }
    for (const k of nowE) { const f = refs.edges[k], go = clamp(left, 0, f._len); f.style.strokeDashoffset = f._len - go; if (left > 0) pk = f.getPointAtLength(go); left -= f._len; }
    for (const k of s.also2 || []) refs.edges[k].style.strokeDashoffset = refs.edges[k]._len * (1 - ease(u / .25));
    const moving = pk && way < total - .5;
    refs.puck.setAttribute("cx", moving ? pk.x : -20); refs.puck.setAttribute("cy", moving ? pk.y : -20);
    const li = P.steps.findIndex(x => x.lane), ln = li >= 0 ? P.steps[li].lane : null, k = li < 0 ? 0 : i > li ? 1 : i === li ? ease((u - .78) / .14) : 0, [px, py] = refs.pivot, q0 = ln && refs.edges[`${ln}1`].getPointAtLength(34), tgt = q0 ? [q0.x, q0.y] : [px + 26, py];
    refs.lever.setAttribute("x2", px + 26 + (tgt[0] - px - 26) * k); refs.lever.setAttribute("y2", py + (tgt[1] - py) * k);
    refs.lever.classList.toggle("set", k > .5); for (const q of ["T", "P"]) refs[`lab${q}`].classList.toggle("on", k > .5 && ln === q);
    for (const q of ["T", "P"]) for (const [e, tr] of Object.entries(refs.tracks)) if (e.startsWith(q) && e.length === 2) tr.classList.toggle("off", k > .5 && ln !== q);
    P.steps.forEach((x, j) => { const v = refs.nodes[x.node + ":v"]; if (v) { const on = j < i || (j === i && u > .7); v.textContent = on ? x.val : ""; refs.nodes[x.node].classList.toggle("bad", !!x.bad && on); } });
    if (refs.scan) { const q = s.scan ? (u - .16) / .5 : -1, on = q > 0 && q < 1; refs.scan.hidden = !on; if (on) refs.scan.style.top = `${(100 * q).toFixed(2)}%`; }
    if (!film) { P.segs.forEach((g, j) => { g.style.setProperty("--f", j < i ? 1 : j > i ? 0 : u); g.setAttribute("aria-current", j === i ? "step" : "false"); }); P.bBack.disabled = P.T <= 0; P.bNext.disabled = i === P.steps.length - 1 && u >= .998; }
  }
  const seek = T => { P.fresh = false; render(T); ui(); };
  let last = 0, raf = 0;
  const loop = now => { if (!P.playing) return; const dt = Math.min(.1, (now - last) / 1000); last = now; render(P.T + dt * P.speed); if (P.T >= P.total) return pause(); raf = requestAnimationFrame(loop); };
  function play() { if (P.playing || !P.steps.length) return; if (P.fresh || P.T >= P.total - .01) { P.cur = -1; P.T = 0; } P.fresh = false; P.playing = true; ui(); if (!film) { const r = root.getBoundingClientRect(); if (r.top < 60 || r.top > innerHeight * .3) scrollBy({ top: r.top - 72, behavior: "smooth" }); } last = performance.now(); raf = requestAnimationFrame(loop); }
  function pause() { P.playing = false; cancelAnimationFrame(raf); ui(); }
  const idx = () => { let i = 0, a = 0; while (i < P.steps.length - 1 && P.T >= a + P.steps[i].dur - 1e-6) { a += P.steps[i].dur; i++; } return i; };
  const endOf = i => startOf(i) + P.steps[i].dur * .999;
  function next() { pause(); const i = idx(), e = endOf(i); seek(P.T < e - .01 ? e : i + 1 < P.steps.length ? endOf(i + 1) : e); }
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
  function lineEditor(cs) {                    // change the normaliser's line and watch the check react
    const inp = h("input", { type: "text", class: "line-in", value: cs.line, "aria-label": "Fixed-form line", spellcheck: "false", maxlength: "160" }), out = h("p", { class: "small", role: "status" }), run = h("button", { type: "button", class: "btn sm" }, "Run with this line");
    const upd = () => { const r = C.route(cs.expression, inp.value), bad = r.template && C.preservation(cs.expression, r.template).find(c => !c.ok);
      out.replaceChildren(h("b", {}, `Route ${r.route}. `), r.route === "T" ? "The line reads, and every part of it is in the sentence." : !r.template ? "The rule cannot read this line." : `The line says “${!bad.sideOk ? bad.side : !bad.kOk ? NTH(bad.k) : bad.unit}”, which the sentence does not.`); };
    inp.addEventListener("input", upd); run.addEventListener("click", () => load({ sys: "router", id: cs.id, edit: { line: inp.value } }, true)); inp.addEventListener("keydown", e => { if (e.key === "Enter") run.click(); });
    upd();
    return h("details", { class: "try", open: cs.edited || null }, h("summary", {}, "Try to fool the check"), h("p", { class: "small muted" }, "Change a word in the line, for example another number or side, and see whether the check notices."), h("div", { class: "try-row" }, inp, run), out);
  }
  async function load(spec, autoplay) {
    pause(); root.classList.add("loading");
    try {
      const cs = spec.sys === "guard" ? await loadGuard(spec.split, spec.index) : await loadRouter(spec.id, spec.edit);
      cs.film = film; P.cs = cs; P.steps = cs.sys === "guard" ? guardSteps(cs) : routerSteps(cs);
      if (opts.durs) P.steps.forEach(s => { if (opts.durs[s.id]) s.dur = opts.durs[s.id]; });
      P.total = P.steps.reduce((a, s) => a + s.dur, 0); P.cur = -1; P.T = 0;
      drawBoard(cs.sys); drawStage(cs);
      if (!film) { P.segs = P.steps.map((s, i) => h("button", { type: "button", class: "seg-b", style: `flex-grow:${s.dur}`, title: s.title, onclick: () => { const was = P.playing; pause(); seek(was ? startOf(i) : endOf(i)); if (was) play(); } }, h("i"), h("span", {}, s.title.split(":")[0]))); P.tl.replaceChildren(...P.segs); }
      P.fresh = !film; render(film ? 0 : P.steps[0].dur * .999); ui(); if (P.onload) P.onload(cs);
      if (autoplay && !E.reduced) play(); else if (autoplay) seek(endOf(0));
    } finally { root.classList.remove("loading"); }
  }
  const setMode = m => { P.mode = m; if (P.cur >= 0) say.textContent = m === "tech" ? P.steps[P.cur].tech : P.steps[P.cur].plain; };
  return { P, load, play, pause, seek, render, setMode, startOf, endOf, fit };
}

/* ------------------------------------------------------------------ the page around the player */
export async function mountHow(root, env, params) {
  E = env;
  const { h, $$ } = E, [cases, parity] = await Promise.all([data("cases"), data("parity").catch(() => null)]);
  const SYS = {
    router: { n: "A", t: "Decidable router", q: "Which one? Where counting matters.", d: "For sentences such as “the fifth peach from the top of the sixth column”. A rule decides whether plain code or a language model writes the program." },
    guard: { n: "B", t: "Spec-Guard", q: "Can this answer be trusted?", d: "For sentences that point to one object. Checks look at the program’s answer and replace it with the detector’s when something is off." } };
  let sys = params.get("sys") === "guard" ? "guard" : "router";
  const tabs = h("div", { class: "sys", role: "tablist", "aria-label": "Architecture" }), chips = h("div", { class: "case-chips", role: "group", "aria-label": "Example questions" }), qline = h("p", { class: "sim-q" }), watch = h("p", { class: "sim-watch", hidden: true }), note = h("p", { class: "small muted sim-rule" }), own = h("div", { class: "own" });
  const simRoot = h("div", { class: "sim" }), modeSeg = h("div", { class: "seg", role: "group", "aria-label": "Explanation" }, ...[["plain", "Plain words"], ["tech", "Technical"]].map(([v, t], i) => h("button", { type: "button", "data-v": v, "aria-pressed": String(!i), onclick: () => { pl.setMode(v); $$("button", modeSeg).forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === v))); } }, t)));
  const err = h("div", { role: "alert" });
  root.replaceChildren(tabs, h("div", { class: "panel sim-panel" }, h("div", { class: "sim-top" }, h("div", { class: "sim-qs" }, qline, watch, note), modeSeg), chips, err, simRoot, own), h("p", { class: "note sim-proof" }, parity ? proof(parity) : ""));
  const pl = createPlayer(simRoot, env);
  const go = async (spec, auto, rule, tip) => {
    err.replaceChildren();
    try { await pl.load(spec, auto); const c = pl.P.cs; qline.replaceChildren(`“${c.expression}”`); watch.textContent = tip || ""; watch.hidden = !tip; note.textContent = c.custom ? "Your own question. Everything after the detector is computed now, in your browser." : c.edited ? "The same picture and sentence, with the line you changed." : rule ? `Real test question; ${rule}.` : "Real test question from the archived run.";
      $$("button[data-k]", chips).forEach(b => b.setAttribute("aria-pressed", String(b.dataset.k === c.id && !c.custom && !c.edited))); ownForm(c);
      history.replaceState(null, "", c.custom || c.edited ? "#how" : `#how?sys=${c.sys}&row=${encodeURIComponent(c.id)}`);
    } catch (e) { err.replaceChildren(h("p", { class: "notice err" }, `This example could not be loaded: ${e.message}`)); }
  };
  const toSpec = (s, id) => s === "guard" ? { sys: s, split: id.split(":")[0], index: +id.split(":")[1] } : { sys: s, id };
  async function random(kind) {
    const s = sys, u = s === "router" ? `/api/rows?${kind}&limit=1&offset=` : `/api/refcoco/rows?${kind}&limit=1&offset=`;
    const n = (await E.api(u + 0)).total, r = (await E.api(u + Math.floor(Math.random() * n))).rows[0];
    if (r) await go(s === "router" ? { sys: s, id: r.id } : { sys: s, split: new URLSearchParams(kind).get("split"), index: r.index }, true);
  }
  function setSys(s, id) {
    sys = s; $$("button", tabs).forEach(b => b.setAttribute("aria-selected", String(b.dataset.v === s)));
    const list = s === "router" ? cases.router.map(c => ({ ...c, k: c.id })) : cases.guard.map(c => ({ ...c, k: `${c.split}:${c.index}` }));
    const kinds = s === "router" ? [["category=ordinal", "a counting question"], ["category=multi", "an “every …” question"], ["category=single", "a single object"], ["category=ordinal&outcome=router_wrong", "one it gets wrong"]]
      : [["split=refcoco_testB&outcome=all", "any RefCOCO question"], ["split=refcoco_testB&outcome=sg_routed", "one that falls back"], ["split=refcoco_testB&outcome=sg_right_program_wrong", "one the checks rescue"], ["split=refcocop_testB&outcome=all", "any RefCOCO+ question"]];
    const sel = h("select", { "aria-label": "Kind of random question" }, ...kinds.map(([v, t]) => h("option", { value: v }, t)));
    chips.replaceChildren(...list.map(c => h("button", { type: "button", class: "cc", "data-k": c.k, title: c.rule, onclick: () => go(toSpec(s, c.k), true, c.rule, c.watch) }, c.label)), h("span", { class: "rnd" }, h("button", { type: "button", class: "cc rndb", onclick: () => random(sel.value).catch(e => err.replaceChildren(h("p", { class: "notice err" }, e.message))) }, "Random:"), sel));
    const first = id && list.find(c => c.k === id); const ex = id ? first : list[0]; go(toSpec(s, id || list[0].k), false, ex && ex.rule, ex && ex.watch);
  }
  tabs.append(...Object.entries(SYS).map(([k, s]) => h("button", { type: "button", role: "tab", "data-v": k, "aria-selected": "false", onclick: () => setSys(k) }, h("span", { class: "sys-n" }, s.n), h("span", {}, h("b", {}, s.t), h("em", {}, s.q), h("small", {}, s.d)))));

  function ownForm(c) {
    if (c.sys !== "router" || !c.det || !c.det.b.length) { own.replaceChildren(); own.hidden = true; return; }
    own.hidden = false; const oid = `${base(c.id)} ${c.det.t}`; if (own._id === oid) return; own._id = oid;
    const noun = c.det.t, rows = C.groupLines(c.det.b, "top").length, cols = C.groupLines(c.det.b, "left").length, opt = (v, t, s) => h("option", { value: v, selected: s }, t || v);
    const nth = (max, s) => h("select", { "aria-label": "Number" }, ...C.ORDINALS.slice(0, Math.max(5, Math.min(20, max))).map((o, i) => opt(o, o, i + 1 === s)));
    const k2 = nth(Math.max(rows, cols, 8), 2), s2 = h("select", { "aria-label": "Count from" }), unit = h("select", { "aria-label": "Row or column" }, opt("row", "within a row:", true), opt("column", "within a column:"), opt("", "in the whole picture")), k1 = nth(Math.max(rows, cols), 1), s1 = h("select", { "aria-label": "Rows or columns counted from" }), tail = h("span", {}), say = h("p", { class: "line" });
    const sync = () => { const u = unit.value, o2 = u === "row" ? ["left", "right"] : u === "column" ? ["top", "bottom"] : C.SIDES, o1 = u === "row" ? ["top", "bottom"] : ["left", "right"], a = s2.value, b = s1.value;
      s2.replaceChildren(...o2.map(x => opt(x, x, x === a))); s1.replaceChildren(...o1.map(x => opt(x, x, x === b))); tail.hidden = !u; tail.children[1].textContent = u; upd(); };
    const q = () => { const u = unit.value; return { expression: `the ${k2.value} ${noun} from the ${s2.value}${u ? ` in the ${k1.value} ${u} from the ${s1.value}` : ""}`, line: `${u ? `from ${s1.value} {${k1.value}} ${u} ` : ""}from ${s2.value} {${k2.value}} ${noun}` }; };
    const upd = () => say.replaceChildren(...marked(q().line, noun));
    [k1, k2, s1, s2].forEach(x => x.addEventListener("change", upd)); unit.addEventListener("change", sync);
    const uw = h("span", {}); tail.append(" the ", k1, " ", uw, " from the ", s1);
    own.replaceChildren(h("h3", {}, "Ask your own counting question about this picture"), h("p", { class: "small muted" }, `The detector found ${plural(c.det.b.length, noun)} here, in ${plural(rows, "row")} and ${plural(cols, "column")} by the same rule. Pick any of them; the program is written and run in your browser.`),
      h("form", { class: "own-f", onsubmit: e => { e.preventDefault(); go({ sys: "router", id: c.id, edit: { custom: true, ...q() } }, true); simRoot.scrollIntoView({ block: "start", behavior: E.reduced ? "auto" : "smooth" }); } },
        h("p", {}, "The ", k2, ` ${noun} from the `, s2, " ", unit, tail), h("div", { class: "own-r" }, say, h("button", { type: "submit", class: "btn primary" }, "Run my question"))));
    sync();
  }
  const want = params.get("row"); setSys(sys, want || null);
  return { pl, open: p => { const s = p.get("sys") === "guard" ? "guard" : "router", r = p.get("row"); if (r && (!pl.P.cs || pl.P.cs.id !== r)) setSys(s, r); else if (s !== sys && p.get("sys")) setSys(s); }, stop: () => pl.pause() };
}
function proof(p) {
  const n = x => x.toLocaleString("en"), a = p.router, b = p.spec_guard;
  return `Is this the real system? The blocks marked “computed” run the same rules as the experiments, rewritten for the browser and checked against the archived runs: ${n(a.route)} of ${n(a.rows)} routes, ${n(a.programs_equal)} of ${n(a.programs)} template programs, ${n(a.answers_exact)} of ${n(a.answers)} answers whose detections are stored, and ${n(b.cells_reproduced)} of ${n(b.cells)} Spec-Guard accuracies over ${n(b.rows)} rows are identical (deploy/check_sim.mjs). The blocks marked “model output” replay what the models answered in those runs.`;
}
