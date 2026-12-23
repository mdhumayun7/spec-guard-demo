// Spec-Guard rules in the browser: a line-by-line port of the parts of the system that need no model.
//
//   parse, readNormalised   scripts/ordinal_template.py parse(), scripts/e27_rule.py read_normalised()
//   preserved, templateProgram, route   scripts/e28_route.py
//   dedup, orderFrom, groupLines        src/specguard/api/grouping.py
//   wholeImage, decide      src/specguard/guard/checks.py g4_fires(), deploy/refcoco.py ROUTE
//
// Detections, generated programs and test outcomes are archived model outputs; everything in this file is
// computed. deploy/check_sim.mjs runs it on every archived row and compares it with the archived run; the
// counts it writes (static/sim/parity.json) are shown on the page. No DOM here, so Node can import it.

const UNITS = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth",
  "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth", "eighteenth",
  "nineteenth", "twentieth"];
const CARD = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
  "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
const ORD = new Map([...UNITS.map((w, i) => [w, i + 1]),
  ["twenty-first", 21], ["twenty-second", 22], ["twenty-third", 23], ["twenty-fourth", 24], ["twenty-fifth", 25],
  ["thirtieth", 30], ["nineth", 9], ["twelveth", 12], ["fiveth", 5], ...CARD.map((w, i) => [w, i + 1])]);
export const ORDINALS = UNITS;
export const SIDES = ["left", "right", "top", "bottom"];
export const ALPHA = 0.3, DUP_IOU = 0.5;
const horizontal = s => s === "left" || s === "right";

const clauseRe = () => /from\s+(left|right|top|bottom)\s*\{\s*([a-z0-9\-]+)\s*\}\s*(row|column)?/gi;

export function ordinalValue(tok) {
  const t = tok.toLowerCase().trim();
  if (ORD.has(t)) return ORD.get(t);
  const m = /^(\d+)(st|nd|rd|th)?$/.exec(t);
  return m ? parseInt(m[1], 10) : null;
}
const strip = s => s.replace(/^[ .,]+|[ .,]+$/g, "");
const squeeze = s => s.split(/\s+/).filter(Boolean).join(" ");

/** The E17 parser. Returns {noun, clauses: [[side, k, unit|null], ...]} or null. */
export function parse(expr) {
  const s = squeeze(expr), clauses = [];
  let pos = 0;
  for (const m of s.matchAll(clauseRe())) {
    if (s.slice(pos, m.index).trim()) return null;
    const k = ordinalValue(m[2]);
    if (k === null) return null;
    clauses.push([m[1].toLowerCase(), k, m[3] ? m[3].toLowerCase() : null]);
    pos = m.index + m[0].length;
  }
  const noun = strip(s.slice(pos));
  if (!clauses.length || !noun || clauses.length > 2) return null;
  return { noun, clauses };
}

/** E27 amendment 1: the parser, then the same clauses in either order. Returns [template|null, status]. */
export function readNormalised(text) {
  let t = parse(text);
  if (t) return [t, "parsed"];
  const cl = [...text.matchAll(clauseRe())];
  if (cl.length !== 2) return [null, "unparsed"];
  let noun = text;
  for (const m of cl) noun = noun.split(m[0]).join(" ");
  noun = strip(squeeze(noun));
  const unit = cl.filter(m => m[3]);
  if (unit.length !== 1 || !noun) return [null, "unparsed"];
  const member = unit[0] === cl[0] ? cl[1] : cl[0];
  t = parse(`${unit[0][0].trim()} ${member[0].trim()} ${noun}`);
  return t ? [t, "reordered"] : [null, "unparsed"];
}

/** E28 amendment 1, with the reason per clause: is every part of the template stated in the expression? */
export function preservation(expression, t) {
  const text = expression.toLowerCase().replaceAll("{", " ").replaceAll("}", " ");
  const toks = text.match(/[a-z0-9\-]+/g) || [];
  return t.clauses.map(([side, k, unit]) => {
    const sideOk = new RegExp(`\\b${side}(most)?\\b`).test(text);
    let kOk = toks.some(w => ordinalValue(w) === k);
    if (!kOk && k === 1) kOk = new RegExp(`\\b${side}most\\b`).test(text) || !!(unit && new RegExp(`\\b${side}(most)? ${unit}\\b`).test(text));
    const unitOk = !unit || new RegExp(`\\b${unit}s?\\b`).test(text);
    return { side, k, unit, sideOk, kOk, unitOk, ok: sideOk && kOk && unitOk };
  });
}
export const preserved = (expression, t) => preservation(expression, t).every(c => c.ok);

export function route(expression, normalised) {
  const [t, read] = readNormalised(normalised);
  return { template: t, read, route: t && preserved(expression, t) ? "T" : "P", routeRegistered: t ? "T" : "P" };
}

/** The template program of scripts/e28_route.py, byte for byte. */
export function templateProgram(t) {
  const q = JSON.stringify, cl = t.clauses;
  const head = "def execute_command(image) -> ImagePatch:\n    image_patch = ImagePatch(image)\n" +
    `    patches = image_patch.find(${q(t.noun)})\n`;
  if (cl.length === 1) {
    const [side, k, unit] = cl[0];
    if (unit === null) return head + `    seq = order_from(patches, ${q(side)})\n    return seq[${k - 1}] if len(seq) >= ${k} else None\n`;
    const within = horizontal(side) ? "top" : "left";
    return head + `    lines = group_lines(patches, ${q(side)})\n    if len(lines) < ${k}:\n        return None\n` +
      `    return order_from(lines[${k - 1}], ${q(within)})[0]\n`;
  }
  const [[s1, k1], [s2, k2]] = cl;
  if (horizontal(s1) === horizontal(s2)) return head + "    return None\n";
  return head + `    lines = group_lines(patches, ${q(s1)})\n    if len(lines) < ${k1}:\n        return None\n` +
    `    seq = order_from(lines[${k1 - 1}], ${q(s2)})\n    return seq[${k2 - 1}] if len(seq) >= ${k2} else None\n`;
}

/* ---- geometry. Boxes are [x0, y0, x1, y1] with a top-left origin. ---- */
export function iou(a, b) {
  const ix = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])), iy = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const inter = ix * iy, u = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter;
  return u > 0 ? inter / u : 0;
}
/** Greedy duplicate suppression in input order (detections arrive best first). */
export function dedup(boxes) {
  const keep = [];
  for (const b of boxes) if (keep.every(k => iou(b, k) < DUP_IOU)) keep.push(b);
  return keep;
}
const cx = b => (b[0] + b[2]) / 2, cy = b => (b[1] + b[3]) / 2;
export function orderFrom(boxes, side) {
  const ps = dedup(boxes), c = horizontal(side) ? cx : cy, dir = side === "right" || side === "bottom" ? -1 : 1;
  return ps.map((b, i) => [b, i]).sort((p, q) => dir * (c(p[0]) - c(q[0])) || p[1] - q[1]).map(p => p[0]);
}
export function groupLines(boxes, side, alpha = ALPHA) {
  const ps = dedup(boxes);
  if (!ps.length) return [];
  const c = horizontal(side) ? cx : cy, ext = horizontal(side) ? b => b[2] - b[0] : b => b[3] - b[1];
  const order = ps.map((b, i) => [b, i]).sort((p, q) => c(p[0]) - c(q[0]) || p[1] - q[1]).map(p => p[0]);
  const es = ps.map(ext).sort((a, b) => a - b), med = es[Math.floor(es.length / 2)] || 1;
  const lines = [[order[0]]];
  for (const b of order.slice(1)) {
    const cur = lines[lines.length - 1];
    if (c(b) - c(cur[cur.length - 1]) > alpha * med) lines.push([b]); else cur.push(b);
  }
  if (side === "right" || side === "bottom") lines.reverse();
  return lines;
}

/** Runs the template program on a set of detections and keeps every intermediate value. Another limit than ALPHA is a what-if of the playground. */
export function runTemplate(t, found, alpha = ALPHA) {
  const cl = t.clauses, out = { found, kept: dedup(found), lines: null, lineIndex: null, line: null, side1: null, seq: null, side2: null, k: null, answer: null, why: "" };
  let pool = found;
  if (cl.length === 2 && horizontal(cl[0][0]) === horizontal(cl[1][0])) { out.why = "both clauses count along the same axis"; return out; }
  if (cl.length === 2 || cl[0][2] !== null) {
    const [s1, k1] = cl[0];
    out.side1 = s1; out.lines = groupLines(found, s1, alpha); out.lineIndex = k1;
    if (out.lines.length < k1) { out.why = `only ${out.lines.length} ${horizontal(s1) ? "columns" : "rows"} found`; return out; }
    out.line = pool = out.lines[k1 - 1];
  }
  const [s2, k2] = cl.length === 2 ? cl[1] : cl[0][2] !== null ? [horizontal(cl[0][0]) ? "top" : "left", 1] : cl[0];
  out.side2 = s2; out.k = k2; out.seq = orderFrom(pool, s2);
  if (out.seq.length < k2) { out.why = `only ${out.seq.length} in the line`; return out; }
  out.answer = out.seq[k2 - 1];
  return out;
}

/* ---- Spec-Guard decision on single-referent expressions ---- */
export const REJECT = { program_fail: "the program returned no patch", no_test: "no property test was produced",
  test_error: "the property test raised an error", assert_fail: "the property test failed" };
export function wholeImage(box, W, H, tol = 1) {
  return !!box && [0, 0, W, H].every((v, i) => Math.abs(box[i] - v) <= tol);
}
/** The rule of scripts/e24_analyze.py: keep the program's answer only if nothing fires. */
export function decide({ whole, outcome }) {
  const why = [];
  if (whole) why.push("the program returned the whole image");
  if (REJECT[outcome]) why.push(REJECT[outcome]);
  return { fallback: why.length > 0, why };
}

/* ---- scores, as scripts/openref_score.py match(): one to one, greedy by descending IoU, IoU >= 0.5 ---- */
export function f1(boxes, gt) {
  const pairs = boxes.flatMap((b, i) => gt.map((g, j) => [iou(b, g), i, j])).filter(p => p[0] >= .5).sort((p, q) => q[0] - p[0]), a = new Set(), b = new Set();
  let tp = 0;
  for (const [, i, j] of pairs) if (!a.has(i) && !b.has(j)) { a.add(i); b.add(j); tp++; }
  return boxes.length + gt.length ? 2 * tp / (boxes.length + gt.length) : 1;
}

/* ---- three ways to break a program on purpose. Each one makes the static check G1 fire on every program;
        deploy/check_sim.mjs runs the real check (guard/checks.py g1_fires) on the results. ---- */
export const BREAK = {
  paren: { t: "Drop a closing bracket", why: "does not parse", f: s => s.includes("ImagePatch(image)\n") ? s.replace("ImagePatch(image)\n", "ImagePatch(image\n") : `${s.trimEnd()}(` },
  name: { t: "Rename the function", why: "no execute_command", f: s => s.replaceAll("def execute_command(", "def answer(") },
  word: { t: "Return a word, not a region", why: "every return is a non-patch literal", f: s => s.replace(/return\b[^\n]*/g, 'return "left"') }
};
