// Side-by-side view, the drawing game, the catalogue of wrong answers and the guided tour.
//
// Everything here shows archived answers of the test runs. The only thing computed is the overlap (IoU) of two
// boxes and, for the catalogue, nothing: its counts come from sim/fails.json (deploy/build_sim.py, with a control
// that they add up to the number of wrong rows in the archived results).

import * as C from "./sim-core.js";
import { ARCH } from "./arch.js";
import { data, loadGuard, loadRouter } from "./sim.js";

const n0 = n => n.toLocaleString("en");
const CODER = { ds: "DeepSeek-Coder-V2-Lite", q7: "Qwen2.5-Coder-7B" };
const count = (n, w) => `${n} ${w}${n === 1 ? "" : w.endsWith("x") ? "es" : "s"}`;

/** Sentences that insult people, or name them by body, race or religion, are left out of random picks. They stay in every score. */
const RUDE = /\b(ass|asses|butt|boob\w*|breast\w*|sexy|slut\w*|whore|bitch\w*|fat\w*|fatty|ugly|dumb|idiot|stupid|retard\w*|gay|fag\w*|chink|oriental|asian|black (guy|man|woman|girl|boy|kid|person|dude|lady|people)|white (guy|man|woman|girl|boy|kid|person|dude|lady|people)|indian|mexican|jew\w*|muslim|terrorist|tranny|midget|crack|crotch|nude|naked|cleavage)\b/i;
export const polite = q => !RUDE.test(q || "");

/* ------------------------------------------------------------------ small pieces */
/** A picture with boxes in the simulator's colours. boxes: [[x0,y0,x1,y1], class] */
function picture(E, { src, W, H, boxes, alt = "", lazy = true }) {
  const { h } = E, r = ([b, c]) => h("rect", { class: `bx ${c}`, x: b[0], y: b[1], width: Math.max(1, b[2] - b[0]), height: Math.max(1, b[3] - b[1]) });
  return h("div", { class: "sim-pic pic-s", style: `--ar:${W / H};aspect-ratio:${W}/${H}` },
    src ? h("img", { src, alt, loading: lazy ? "lazy" : null, draggable: "false" }) : h("div", { class: "empty" }, "This picture is not stored here."),
    h("svg", { class: "sov", viewBox: `0 0 ${W} ${H}`, "aria-hidden": "true" }, ...boxes.filter(x => x[0]).map(r)));
}
/** The numbered blocks as one row of dots. state per node id: on, bad, off */
function dots(E, sys, st, label) {
  const { h } = E, A = ARCH[sys], all = [...A.nodes].sort((a, b) => a.n - b.n);
  return h("ol", { class: `dots ${sys}`, "aria-label": label }, ...all.map(n => {
    const s = st[n.id] || "off", name = n.t.join(" ").replace("B0", "B0");
    return h("li", { class: `c${n.n} ${s}`, title: `Block ${n.n}, ${name}: ${s === "bad" ? "stops here" : s === "on" ? "used" : "not used"}` }, n.n, h("span", { class: "sr" }, ` ${name}, ${s === "bad" ? "stops here" : s === "on" ? "used" : "not used"}`));
  }));
}
const mark = (E, ok, part) => E.h("span", { class: `tag ${ok ? "ok" : part ? "warn" : "vlm"}` }, ok ? "right" : part ? "partly" : "wrong");
const key = (E, kinds) => {
  const N = { ans: "answer", miss: "answer that matches nothing", gt: "benchmark’s own box", ret: "returned by the program, b̂", vl: "Qwen3-VL-8B", you: "your box" };
  return E.h("p", { class: "sim-legend key" }, ...kinds.map(c => E.h("span", {}, E.h("i", { class: `sw ${c}` }), N[c])));
};
const more = (E, src) => src ? E.h("details", { class: "src-d" }, E.h("summary", {}, "Show the program"), E.h("pre", { class: "code sim-code", tabindex: "0", html: E.pyHtml(src.trim()) })) : null;

/* ------------------------------------------------------------------ side by side */
/** The current question of the simulator, answered by every system and in every archived setting. */
export function compareView(E, open) {
  const { h, f2 } = E, el = h("div", { class: "cmpv", hidden: true });
  const card = (title, sub, pic, body, btn, cls = "") => h("article", { class: `cmp ${cls}` }, h("header", {}, h("h4", {}, title), sub ? h("p", { class: "small muted" }, sub) : null), pic, ...body.filter(Boolean), btn || null);
  const go = (t, spec) => h("button", { type: "button", class: "btn sm", onclick: () => open(spec) }, t);
  const row = (name, v, ok, part) => h("p", { class: "cmp-r" }, h("span", {}, name), h("b", { class: "num" }, f2(v)), mark(E, ok, part));

  async function guard(cs) {
    const { row: r, W, H, src, split, index } = cs, by = Object.fromEntries(r.systems.map(s => [s.id, s])), gt = r.gt, testB = /testB$/.test(split);
    const P = (b, c) => picture(E, { src, W, H, boxes: [[gt, "gth"], [gt, "gt"], ...b, ...c] }), good = s => s && s.iou >= .5;
    const reg = by.specguard || by.c5_ds_specguard, det = by.modern_b0, vl = by.qwen3vl || (cs.vlm ? { box: cs.vlm, iou: C.iou(cs.vlm, gt), demo: true } : null), prog = by.modern_c5_ds || by.c5_ds_program;
    const first = [
      card("Program without checks", "C5, DeepSeek-Coder-V2-Lite", P([[prog.box, prog.box && C.wholeImage(prog.box, W, H) ? "ret all" : "ret"]], []), [row("Overlap (IoU)", prog.iou, good(prog)), h("p", { class: "small muted" }, !prog.box ? "The program returned no region." : C.wholeImage(prog.box, W, H) ? "It returned the whole picture." : "The program’s own answer, whatever it is.")]),
      card("Spec-Guard", "the registered system", P([], [[reg.box, "ans"]]), [row("Overlap (IoU)", reg.iou, good(reg)), h("p", { class: "small muted" }, reg.routed ? `The detector’s box, because ${reg.why.join(" and ")}.` : "The program’s box; every check passed.")], null, "me"),
      card("Detector only", "SAM 3 on the whole sentence, corrected B0", P([], [[det.box, "ans"]]), [row("Overlap (IoU)", det.iou, good(det)), h("p", { class: "small muted" }, "No program and no check.")]),
      vl ? card("Qwen3-VL-8B", vl.demo ? "asked directly, in the recorded walkthrough" : "asked directly", P([[vl.box, "vl"]], []), [row("Overlap (IoU)", vl.iou, good(vl)), h("p", { class: "small muted" }, "One box and no program to read.")]) : null].filter(Boolean);
    let second, title, lead;
    if (testB) {
      title = "The same question with another prompt or code model";
      lead = "Each setting was run on the whole test set. The dots are the nine blocks of the figure: filled when the question went through, orange where a check stopped it, empty when not used.";
      const cells = await Promise.all([["c5_ds", "C5, DeepSeek-Coder-V2-Lite", "the registered system"], ["c5_q7", "C5, Qwen2.5-Coder-7B", "another code model"], ["c1_ds", "C1, DeepSeek-Coder-V2-Lite", "the tools and nothing else"]]
        .map(async ([c, t, s]) => [c, t, s, await loadGuard(split, index, c === "c5_ds" ? null : { cell: c })]));
      second = cells.map(([c, t, s, k]) => {
        const g1 = !!k.g1, pb = g1 ? null : k.sg.program_box, whole = C.wholeImage(pb, W, H), d = C.decide({ whole, outcome: k.sg.test_outcome }), fall = g1 || d.fallback, a = fall ? k.sg.b0_box : pb, v = a ? C.iou(a, gt) : 0;
        const st = { in: "on", spec: "on", llm: "on", prog: "on", g1: g1 ? "bad" : "on", run: g1 ? "off" : "on", chk: g1 ? "off" : fall ? "bad" : "on", b0: fall ? "on" : "off", out: "on" };
        return card(t, s, P(pb ? [[pb, "ret"]] : [], [[a, "ans"]]), [dots(E, "guard", st, "Blocks this question went through"),
          h("p", {}, g1 ? `G1 fails: the program ${k.g1}. It never ran.`.replace("the program no ", "there is no ") : fall ? `${pb ? "The program answered, but " : ""}${pb ? d.why.join(" and ") : "The program returned no region"}. The detector’s box is used.` : "Every check passes. The program’s box is kept."),
          row("Overlap (IoU)", v, v >= .5), more(E, k.program)], go("Run this one", { sys: "guard", split, index, edit: c === "c5_ds" ? null : { cell: c } }), c === "c5_ds" ? "me" : "");
      });
    } else {
      title = "The same question at each level of the prompt specification";
      lead = "Programs of DeepSeek-Coder-V2-Lite without any check, after the D34 execution fix (E18). Each level adds one thing to the prompt.";
      const PR = await data("prompts"), lv = ["c1", "c2", "c3", "c4", "c5"].filter(l => by[`modern_${l}_ds`]);
      const txt = await Promise.all(lv.map(l => E.api(`/api/refcoco/program/${split}/${index}/modern_${l}_ds`).catch(() => ({}))));
      second = lv.map((l, i) => { const s = by[`modern_${l}_ds`], L = PR.levels.find(x => x.id === l.toUpperCase());
        return card(l.toUpperCase(), L.adds, P([[s.box, "ret"]], []), [row("Overlap (IoU)", s.iou, s.iou >= .5), s.box ? null : h("p", { class: "small muted" }, "No region: the program could not run."), more(E, txt[i].program)]); });
    }
    return [h("p", { class: "sim-q" }, `“${cs.expression}”`), h("h3", { class: "cmp-h" }, "The same question, every system"), key(E, ["ans", "ret", ...(vl ? ["vl"] : []), "gt"]), h("div", { class: "cmp-g" }, ...first),
      vl ? "" : h("p", { class: "note" }, "Qwen3-VL-8B was run on testA of this benchmark, not on testB, so it has no answer here."), h("h3", { class: "cmp-h" }, title), h("p", { class: "note cmp-l" }, lead), h("div", { class: `cmp-g ${testB ? "g3" : "g5"}` }, ...second)];
  }

  async function router(cs) {
    const { row: r, W, H, src } = cs, gb = (await data("c5g")).rows[r.id], own = r.route === "P" ? r.router_boxes : gb ? gb.b : null;
    const P = (x, W1 = W, H1 = H, s1 = src, gt = r.gt) => picture(E, { src: s1, W: W1, H: H1, boxes: [...gt.map(b => [b, "gth"]), ...gt.map(b => [b, "gt"]), ...x] }), ans = (b, c = "ans") => (b || []).map(q => [q, c]);
    const st = z => ({ in: "on", norm: "on", parse: z.template === null ? "bad" : "on", check: z.route === "T" ? "on" : "bad", T: z.route === "T" ? "on" : "off", P: z.route === "P" ? "on" : "off", out: "on" });
    const first = [
      card("Decidable router", `route ${r.route}: ${r.route === "T" ? "code wrote the program" : "a language model wrote the program"}`, P(ans(r.router_boxes)), [dots(E, "router", st(r), "Blocks this question went through"), row("F1", r.f1_router, r.f1_router === 1, r.f1_router > 0), more(E, r.program)], null, "me"),
      card("Generated program alone", "C5-G by Qwen2.5-Coder-7B, no route", own ? P(own.map(b => [b, C.wholeImage(b, W, H) ? "ret all" : "ret"])) : P([]), [row("F1", r.f1_c5g, r.f1_c5g === 1, r.f1_c5g > 0), h("p", { class: "small muted" }, own && !own.length ? "It returned nothing." : own && own.some(b => C.wholeImage(b, W, H)) ? "It returned the whole picture." : "What route P would have answered."), more(E, r.route === "P" ? r.program : r.generated_program)]),
      card("Qwen3-VL-8B", "asked directly", P(ans(r.s1_boxes, "vl")), [row("F1", r.f1_s1, r.f1_s1 === 1, r.f1_s1 > 0), h("p", { class: "small muted" }, `${count((r.s1_boxes || []).length, "box")} and no program to read.`)])];
    const kids = [h("p", { class: "sim-q" }, `“${cs.expression}”`), h("h3", { class: "cmp-h" }, "The same question, every system"), key(E, ["ans", "ret", "vl", "gt"]), h("div", { class: "cmp-g g3" }, ...first)];
    if (r.siblings && r.siblings.length > 1) {
      const S = await Promise.all(r.siblings.map(s => E.api(`/api/rows/${encodeURIComponent(s.id)}`)));
      kids.push(h("h3", { class: "cmp-h" }, "The same question in five wordings"), h("p", { class: "note cmp-l" }, "P0 is the fixed wording of the benchmark; P1 to P4 say the same thing in other words (E27). The normaliser should bring all five back to the same line."),
        h("div", { class: "cmp-g g5" }, ...S.map(z => card(z.variant, `“${z.expression}”`, P([...ans(z.router_boxes), ...ans(z.s1_boxes, "vl")], z.width, z.height, E.orImg(z), z.gt), [h("p", { class: "line" }, z.normalised || "(empty line)"), dots(E, "router", st(z), "Blocks this question went through"),
          row("Router, F1", z.f1_router, z.f1_router === 1, z.f1_router > 0), row("Qwen3-VL-8B, F1", z.f1_s1, z.f1_s1 === 1, z.f1_s1 > 0)], go("Run this one", { sys: "router", id: z.id }), z.id === r.id ? "me" : ""))));
    }
    return kids;
  }
  let turn = 0;                                        // a newer question wins over one that is still loading
  return { el, async show(cs) {
    const me = ++turn, put = (...k) => { if (me === turn) el.replaceChildren(...k); };
    put(h("p", { class: "muted" }, "Loading the archived answers"));
    const base = cs.edited || cs.custom || (cs.cell && cs.cell !== "c5_ds") ? cs.sys === "guard" ? await loadGuard(cs.split, cs.index) : await loadRouter(cs.id) : cs;
    try { put(...await (cs.sys === "guard" ? guard(base) : router(base))); } catch (e) { put(h("p", { class: "notice err" }, `These answers could not be loaded: ${e.message}`)); }
  } };
}

/* ------------------------------------------------------------------ you against the systems */
const ROUND = ["count", "one", "count", "one", "count"];
async function draw5(E) {
  const r0 = n => Math.floor(Math.random() * n), seen = new Set(), out = [];
  const pick = async kind => {
    for (let tries = 0; tries < 40; tries++) {
      if (kind === "count") {
        const v = `P${1 + r0(4)}`, q = `/api/rows?category=ordinal&variant=${v}&outcome=all`, t = (await E.api(`${q}&limit=1`)).total, x = (await E.api(`${q}&limit=1&offset=${r0(t)}`)).rows[0], r = await E.api(`/api/rows/${encodeURIComponent(x.id)}`);
        if (r.gt.length !== 1 || !E.orImg(r) || seen.has(r.image)) continue;
        seen.add(r.image);
        return { kind, q: r.expression, src: E.orImg(r), W: r.width, H: r.height, gt: r.gt[0], ours: r.router_boxes, vl: r.s1_boxes, name: "Decidable router", okO: r.f1_router === 1, okV: r.f1_s1 === 1, href: `#how?sys=router&row=${encodeURIComponent(r.id)}` };
      }
      const q = "/api/refcoco/rows?split=refcoco_testA&outcome=all", t = (await E.api(`${q}&limit=1`)).total, x = (await E.api(`${q}&limit=1&offset=${r0(t)}`)).rows[0];
      if (!polite(x.query)) continue;
      const r = await E.api(`/api/refcoco/rows/refcoco_testA/${x.index}`), sg = r.systems.find(s => s.id === "specguard"), vl = r.systems.find(s => s.id === "qwen3vl"), src = E.rcImg(r, "refcoco_testA", x.index);
      if (!sg || !vl || !src || seen.has(src)) continue;
      seen.add(src);
      return { kind, q: r.query, src, W: r.W, H: r.H, gt: r.gt, ours: sg.box ? [sg.box] : [], vl: vl.box ? [vl.box] : [], name: "Spec-Guard", okO: sg.correct, okV: vl.correct, href: `#how?sys=guard&row=refcoco_testA:${x.index}` };
    }
    throw new Error("No suitable question was found.");
  };
  for (const k of ROUND) out.push(await pick(k));
  return out;
}
export function mountChallenge(root, E) {
  const { h, f2 } = E;
  let Q = [], i = 0, box = null, shown = false, log = [];
  const left = h("div", { class: "chl-pic" }), right = h("div", { class: "chl-side" }), panel = h("div", { class: "panel pad chl" }, left, right);
  root.replaceChildren(panel);
  const start = () => { left.replaceChildren(h("div", { class: "chl-start" }, h("p", { class: "big" }, "Five questions from the test sets."), h("p", {}, "Draw one box for each. Then see what this work and Qwen3-VL-8B answered on the same picture."), h("button", { type: "button", class: "btn primary", onclick: begin }, "Start")));
    right.replaceChildren(h("h3", {}, "How it goes"), h("ol", { class: "plain-ol" }, h("li", {}, "Read the sentence and drag a box around what it points to."), h("li", {}, "Your box counts as right when it overlaps the benchmark’s own box by an IoU of 0.5 or more, the same rule as for the systems."), h("li", {}, "Three questions ask you to count, two name a single object. They are picked at random, whether the systems got them right or not.")),
      h("p", { class: "small muted" }, "Five questions are a game and not a measurement. The measured results are on the Results page. Nothing you draw leaves your browser.")); };
  async function begin() {
    left.replaceChildren(h("p", { class: "muted chl-start" }, h("span", { class: "spin" }), " Picking five questions"));
    try { Q = await draw5(E); } catch (e) { left.replaceChildren(h("p", { class: "notice err" }, e.message)); return; }
    i = 0; log = []; ask();
  }
  function ask() {
    const q = Q[i]; box = null; shown = false;
    const ov = h("svg", { class: "sov", viewBox: `0 0 ${q.W} ${q.H}`, "aria-hidden": "true" }), pic = h("div", { class: "sim-pic draw chl-canvas", style: `--ar:${q.W / q.H};aspect-ratio:${q.W}/${q.H}` }, h("img", { src: q.src, alt: `Test picture for “${q.q}”`, draggable: "false" }), ov), leg = h("div", { class: "chl-leg" });
    left.replaceChildren(pic, leg);
    const R = (b, c) => h("rect", { class: `bx ${c}`, x: b[0], y: b[1], width: Math.max(1, b[2] - b[0]), height: Math.max(1, b[3] - b[1]) });
    const pt = e => { const r = pic.getBoundingClientRect(), c = v => Math.min(1, Math.max(0, v)); return [c((e.clientX - r.left) / r.width) * q.W, c((e.clientY - r.top) / r.height) * q.H]; };
    let a = null;
    pic.addEventListener("pointerdown", e => { if (shown || e.button) return; e.preventDefault(); pic.setPointerCapture(e.pointerId); a = pt(e); });
    pic.addEventListener("pointermove", e => { if (!a) return; const p = pt(e), b = [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[0], p[0]), Math.max(a[1], p[1])]; ov.replaceChildren(R(b, "you")); if (b[2] - b[0] > 4 && b[3] - b[1] > 4) box = b; check.disabled = !box; });
    const up = () => { a = null; }; pic.addEventListener("pointerup", up); pic.addEventListener("pointercancel", up);
    const check = h("button", { type: "button", class: "btn primary", disabled: true, onclick: () => reveal() }, "Check my box"), skip = h("button", { type: "button", class: "btn", onclick: () => { box = null; reveal(); } }, "Show the answers");
    const res = h("div", { "aria-live": "polite" });
    right.replaceChildren(h("p", { class: "st-n" }, `Question ${i + 1} of ${Q.length}, ${q.kind === "count" ? "counting (OpenRef)" : "one object (RefCOCO testA)"}`), h("p", { class: "chl-q" }, `“${q.q}”`), h("div", { class: "try-row" }, check, skip), res, tally());
    function reveal() {
      shown = true; pic.classList.remove("draw"); check.hidden = skip.hidden = true;
      const v = box ? C.iou(box, q.gt) : 0, L = { you: !!box && v >= .5, ours: q.okO, vl: q.okV, q };
      log.push(L);
      ov.replaceChildren(R(q.gt, "gth"), R(q.gt, "gt"), ...q.vl.map(b => R(b, "vl")), ...q.ours.map(b => R(b, "ans")), ...(box ? [R(box, "you")] : []));
      leg.replaceChildren(key(E, [...(box ? ["you"] : []), "ans", "vl", "gt"]));
      const line = (sw, n, ok, x) => h("tr", {}, h("td", {}, h("i", { class: `sw ${sw}` }), n), h("td", { class: "n" }, x), h("td", {}, mark(E, ok)));
      const best = b => b.length ? f2(Math.max(...b.map(z => C.iou(z, q.gt)))) : "empty";
      res.replaceChildren(h("table", { class: "score" }, h("tbody", {}, line("you", "You", L.you, box ? f2(v) : "no box"), line("ans", q.name, q.okO, best(q.ours)), line("vl", "Qwen3-VL-8B", q.okV, best(q.vl)))), h("p", { class: "small muted" }, "Overlap with the benchmark’s own box."),
        h("div", { class: "try-row" }, h("button", { type: "button", class: "btn primary", onclick: () => { i++; i < Q.length ? ask() : end(); } }, i + 1 < Q.length ? "Next question" : "See the result"), h("a", { class: "btn", href: q.href }, `See how the ${q.kind === "count" ? "router" : "system"} got there`)));
      right.lastChild.replaceWith(tally()); const b = res.querySelector("button"); if (b) b.focus({ preventScroll: true });
    }
  }
  const sum = k => log.filter(l => l[k]).length;
  const tally = () => h("p", { class: "chl-t" }, ...[["you", "You"], ["ours", "This work"], ["vl", "Qwen3-VL-8B"]].map(([k, n]) => h("span", {}, n, " ", h("b", { class: "num" }, sum(k)))), h("span", { class: "muted" }, `after ${count(log.length, "question")}`));
  function end() {
    left.replaceChildren(h("table", { class: "tbl" }, h("thead", {}, h("tr", {}, h("th", {}, "Question"), h("th", {}, "You"), h("th", {}, "This work"), h("th", {}, "Qwen3-VL-8B"))), h("tbody", {}, ...log.map(l => h("tr", {}, h("td", {}, h("a", { href: l.q.href }, `“${l.q.q}”`)), ...["you", "ours", "vl"].map(k => h("td", {}, mark(E, l[k]))))))));
    const y = sum("you"), o = sum("ours"), v = sum("vl"), top = Math.max(y, o, v);
    right.replaceChildren(h("h3", {}, y === top && y > o && y > v ? "You win this round." : y === top ? "A tie at the top." : "The machine wins this round."), h("div", { class: "scores" }, h("div", {}, h("b", { class: "num" }, `${y} of ${log.length}`), h("span", {}, "You")), h("div", { class: "t" }, h("b", { class: "num" }, `${o} of ${log.length}`), h("span", {}, "This work")), h("div", { class: "v" }, h("b", { class: "num" }, `${v} of ${log.length}`), h("span", {}, "Qwen3-VL-8B"))),
      h("p", { class: "small muted" }, "“This work” is the decidable router on counting questions and Spec-Guard on single objects. Five questions are too few to compare systems."), h("div", { class: "try-row" }, h("button", { type: "button", class: "btn primary", onclick: begin }, "Play another round"), h("a", { class: "btn", href: "#results" }, "Measured results")));
  }
  start();
}

/* ------------------------------------------------------------------ where it goes wrong */
const WHY = {
  router: [["P_extra", "Found everything, and too much", "Route P. All the right boxes are there, with extra ones beside them."],
    ["P_other", "Other boxes", "Route P. Some or all of the returned boxes sit on something else."],
    ["T_other", "Counted to the wrong place", "Route T. The program ran as written and landed on another object. One missed or doubled detection, or a row that is not straight, is enough to shift a count."],
    ["P_missed", "Missed some", "Route P. Every returned box is right, but not every match was found."],
    ["P_none", "Returned nothing", "Route P. The program ran and came back empty."],
    ["T_none", "Too few objects to count to", "Route T. The boxes form fewer rows, or a shorter row, than the sentence needs. The program returns nothing instead of guessing."],
    ["P_error", "The program broke", "Route P. The generated program raised an error."]],
  guard: [["none", "No right box to choose from", "A check rejected the program, and the detector’s box is wrong too."],
    ["keep_both", "Passed every check, wrong either way", "The program is wrong, no check noticed, and the detector would have been wrong as well."],
    ["keep_det", "Passed every check, though the detector was right", "The checks trusted a wrong program. Falling back would have helped."],
    ["lost", "Rejected by mistake", "The program was right. A check rejected it, and the detector’s box is wrong."]]
};
export async function mountFails(root, E) {
  const { h, $$, f2 } = E, D = await data("fails"), list = h("div", { class: "fl" });
  const seg = h("div", { class: "seg", role: "group", "aria-label": "System" }, ...[["router", "A. Decidable router, OpenRef"], ["guard", "B. Spec-Guard, RefCOCO testB"]].map(([v, t]) => h("button", { type: "button", "data-v": v, onclick: () => draw(v) }, t))), lead = h("p", { class: "note cmp-l" });
  async function thumbs(sys, k, slot) {
    const ids = D[sys].kinds[k].rows, out = [], seen = new Set();
    for (const id of ids) {
      if (out.length === 3) break;
      const r = await (sys === "router" ? E.api(`/api/rows/${encodeURIComponent(id)}`) : E.api(`/api/refcoco/rows/${D.guard.split}/${id}`)), src = sys === "router" ? E.orImg(r) : E.rcImg(r, D.guard.split, id), q = r.expression || r.query;
      if (!src || seen.has(src) || !polite(q)) continue;
      seen.add(src);
      const gt = sys === "router" ? r.gt : [r.gt], sg = sys === "guard" ? r.systems.find(s => s.id === "c5_ds_specguard") : null, a = sys === "router" ? r.router_boxes : sg.box ? [sg.box] : [];
      out.push(h("a", { class: "fl-c", href: sys === "router" ? `#how?sys=router&row=${encodeURIComponent(id)}` : `#how?sys=guard&row=${D.guard.split}:${id}`, title: "Follow this question through the blocks" },
        h("span", { class: "fl-p" }, picture(E, { src, W: r.width || r.W, H: r.height || r.H, boxes: [...gt.map(b => [b, "gth"]), ...gt.map(b => [b, "gt"]), ...(k === "lost" ? [[sg.program_box, "ret"]] : []), ...a.map(b => [b, gt.some(g => C.iou(b, g) >= .5) ? "ans" : "miss"])] })), h("span", { class: "fl-q" }, `“${q}”`)));
    }
    slot.replaceChildren(...out);
  }
  function draw(sys) {
    $$("button", seg).forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === sys)));
    const d = D[sys], wrong = d.n - d.right, max = Math.max(...Object.values(d.kinds).map(k => k.n));
    lead.textContent = sys === "router" ? `Of ${n0(d.n)} OpenRef test questions (E28), ${n0(wrong)} do not get exactly the right set of boxes. A question with ten right boxes and one extra counts here too. Every one of them is in the list below.` : `Of ${n0(d.n)} RefCOCO testB questions (E24), ${n0(wrong)} end with a wrong box. Every one of them is in the list below.`;
    list.replaceChildren(...WHY[sys].map(([k, t, why]) => { const n = d.kinds[k].n, slot = h("div", { class: "fl-t" }, h("p", { class: "small muted" }, "Loading")); thumbs(sys, k, slot).catch(e => slot.replaceChildren(h("p", { class: "small muted" }, e.message)));
      return h("article", { class: "fl-r" }, h("div", {}, h("p", { class: "fl-n" }, h("b", { class: "num" }, n0(n)), h("span", {}, `${f2(100 * n / wrong, 1)}% of the wrong answers`)), h("div", { class: "fl-b" }, h("i", { style: `width:${(100 * n / max).toFixed(1)}%` })), h("h4", { role: "heading", "aria-level": "3" }, t), h("p", { class: "small" }, why)), slot); }));
  }
  root.replaceChildren(seg, lead, key(E, ["ans", "miss", "gt", "ret"]), list, h("p", { class: "note" }, "The pictures are the first of each kind in file order, without repeated pictures and insulting sentences. Select one to follow it through the blocks. The counts come from the archived answers and add up to the number of wrong ones (deploy/build_sim.py)."));
  draw("router");
}

/* ------------------------------------------------------------------ guided tour */
const STOPS = [
  { go: "overview", at: "#ov-demo", t: "One question, start to end", d: "A sentence and a picture come in. The system writes a short program, runs it and returns a box. A vision-language model gives a box as well, but no reason for it." },
  { go: "how?sys=router", at: ".sim-board", t: "A. The decidable router", d: "Seven numbered blocks. Block 4 is the idea of this system: a check with a plain yes or no decides whether code or a language model writes the program.", run: true },
  { go: "how?sys=guard", at: ".sim-board", t: "B. Spec-Guard", d: "Nine numbered blocks. The program is checked before it runs, and its answer is checked again. If a check fails, the detector answers instead.", run: true },
  { go: "how?sys=guard&view=cmp", at: ".sim-panel", t: "Side by side", d: "One question answered by every system, and by the same system with another prompt or another code model." },
  { go: "how?sys=guard&view=all", at: ".sim-panel", t: "The whole test set on the figure", d: "Thicker lines carry more questions. The table says where every question ends, the wrong ones included." },
  { go: "live?at=challenge", at: "#challenge", t: "Your turn", d: "Draw the box yourself on five test pictures and compare it with the two systems." },
  { go: "findings?at=fx-fail", at: "#fx-fail", t: "Where it goes wrong", d: "Every wrong answer, sorted by what went wrong. The pictures are the first of each kind, not chosen ones." },
  { go: "results?at=res-best", at: "#res-best", t: "All results", d: "The best score of every model on every test set. Each number is read from an archived result file." },
  { go: "about", at: "#people", t: "Who made it", d: "The people, the data that was used, the figures to download and how to cite the work." },
  { go: "guide?at=g-map", at: "#g-map", t: "Where everything is", d: "The site guide lists every page, what you can test and what should happen. This is the end of the tour." }
];
let T = null;
export function startTour(E, sim) {
  const { h } = E;
  if (T) T.close();
  let i = 0, ring = null;
  const text = h("div", { class: "tour-x", "aria-live": "polite" }), back = h("button", { type: "button", class: "btn sm", onclick: () => show(i - 1) }, "Back"), next = h("button", { type: "button", class: "btn sm primary", onclick: () => i + 1 < STOPS.length ? show(i + 1) : close() }, "Next"), shut = h("button", { type: "button", class: "linkbtn", onclick: () => close() }, "End the tour");
  const box = h("aside", { class: "tour", role: "dialog", "aria-label": "Guided tour" }, text, h("div", { class: "tour-b" }, shut, h("span", { class: "tour-d", "aria-hidden": "true" }, ...STOPS.map(() => h("i"))), back, next));
  const unring = () => { if (ring) ring.classList.remove("tour-on"); ring = null; };
  const esc = e => { if (e.key === "Escape") close(); };
  function close() { unring(); box.remove(); document.removeEventListener("keydown", esc); const p = sim(); if (p) p.stop(); T = null; }
  async function show(k) {
    i = Math.max(0, k); const s = STOPS[i]; unring();
    text.replaceChildren(h("p", { class: "st-n" }, `${i + 1} of ${STOPS.length}`), h("h3", {}, s.t), h("p", {}, s.d)); back.disabled = !i; next.textContent = i + 1 < STOPS.length ? "Next" : "Finish";
    [...box.querySelectorAll(".tour-d i")].forEach((d, j) => d.classList.toggle("on", j <= i));
    location.hash = `#${s.go}`;
    let el = null; for (let t = 0; t < 60 && T && i === k; t++) { await new Promise(r => setTimeout(r, 120)); el = document.querySelector(`section.view.on ${s.at}`); if (el && el.getBoundingClientRect().height > 60 && t > 2) break; }
    if (!T || i !== k || !el) return;
    ring = el; el.classList.add("tour-on"); const r = el.getBoundingClientRect(), y = scrollY + r.top - (r.height < innerHeight - 330 ? Math.max(126, (innerHeight - 240 - r.height) / 2) : 126);
    scrollTo({ top: Math.max(0, y), behavior: E.reduced ? "auto" : "smooth" });
    if (s.run && !E.reduced) { const p = sim(); if (p) setTimeout(() => { if (T && i === k) { p.pl.P.noscroll = true; p.pl.play(); p.pl.P.noscroll = false; } }, 900); }
  }
  T = { close }; document.addEventListener("keydown", esc); document.body.append(box); show(0); next.focus({ preventScroll: true });
}

/* ------------------------------------------------------------------ the closest published systems */
/** What each system checks, when, and what happens when a check fails (related.json, read from the papers). */
export async function mountRelated(root, E) {
  const { h, f2 } = E, [d, R] = await Promise.all([fetch(new URL("related.json", import.meta.url)).then(r => { if (!r.ok) throw new Error("The comparison could not be loaded."); return r.json(); }), E.summary()]);
  const sg = (split, exp) => (R.refcoco.specguard.find(x => x.exp === exp && x.split === split && /^DeepSeek-Coder-V2-Lite(, C5)?$/.test(x.generator)) || {}).both, P = R.phase2b || {};
  const own = { refcoco_testA: sg("RefCOCO testA", "E23"), refcoco_testB: sg("RefCOCO testB", "E24"), grefcoco_none: P.absence && P.absence.testA.no_target_acc_errors_excluded };
  const val = v => typeof v === "number" ? v : own[v], num = v => val(v) == null ? "" : f2(val(v), typeof v === "number" ? 1 : 2);
  const head = (what, kids) => h("thead", {}, h("tr", {}, h("th", { scope: "col" }, h("span", { class: "sr" }, what)), ...kids));
  const S = d.systems, wide = h("table", { class: "tbl rel" }, head("What is compared", S.map(s => h("th", { scope: "col", class: s.own ? "own" : "" }, h("b", {}, s.name), h("span", {}, s.where)))),
    h("tbody", {}, ...d.rows.map(r => h("tr", {}, h("th", { scope: "row" }, r.t), ...S.map(s => h("td", { class: s.own ? "own" : "", "data-s": s.name }, r[s.id]))))));
  const only = S.filter(s => ["viro", "guard", "router"].includes(s.id));
  const nums = h("table", { class: "tbl rel-n" }, head("Test set", [...only.map(s => h("th", { scope: "col", class: "n" }, s.name)), h("th", { scope: "col" }, "What was measured")]),
    h("tbody", {}, ...d.numbers.map(r => h("tr", {}, h("th", { scope: "row" }, r.t), ...only.map(s => h("td", { class: "n" }, r[s.id] === undefined ? h("span", { class: "muted" }, "not run") : `${num(r[s.id])}%`)), h("td", { class: "small muted" }, r.who)))));
  root.replaceChildren(
    h("p", { class: "note", style: "margin:0 0 12px" }, "All five write or choose a program for the sentence and train nothing. They differ in what is checked, when, and what happens after a failed check."),
    h("div", { class: "scroll rel-s" }, wide),
    h("div", { class: "cols2 rel-x" },
      h("div", {}, h("h3", {}, "What this work adds"), h("ul", { class: "ul" }, h("li", {}, "A check on the question before any program exists, with a plain yes or no and no model."), h("li", {}, "Two checks of a program that need no model either: can it return a region, and is the answer more than the whole picture. The property test and the detector as a fallback follow PropTest."), h("li", {}, "Rows and columns are found and counted by fixed code."))),
      h("div", {}, h("h3", {}, "What VIRO does that this work does not"), h("ul", { class: "ul" }, h("li", {}, "It checks the output of every step, not only the end."), h("li", {}, "It sends a faulty program back to the language model to be corrected."), h("li", {}, "It reports more correct “nothing here” answers than the router (last table)."))))
    , h("h3", { class: "rel-h" }, "Published numbers beside ours"), h("div", { class: "scroll" }, nums),
    h("p", { class: "note" }, "VIRO’s numbers are those its authors report (Table 2). The program writers and the detectors differ and the systems were not run side by side here, so a gap in either direction is not evidence that one method is better."),
    h("details", { class: "src-d" }, h("summary", {}, "Sources"), h("ul", { class: "ul" }, ...d.sources.map(s => h("li", {}, h("a", { href: s.u, rel: "noopener", target: "_blank" }, s.t)))), h("p", { class: "note" }, d.note)));
}
