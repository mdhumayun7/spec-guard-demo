// Shared helpers of the interface: DOM builder, number formats, code colouring, and the data access that
// answers from the service or, in the static build, from the exported JSON files.

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const NS = "http://www.w3.org/2000/svg";
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

function h(tag, attrs = {}, ...kids) {
  const svg = ["svg", "g", "rect", "path", "text", "line", "circle", "ellipse", "defs", "tspan", "animateMotion", "mpath", "title"].includes(tag);
  const e = svg ? document.createElementNS(NS, tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") e.setAttribute("class", v);
    else if (k === "html") e.innerHTML = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
}
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const f2 = (x, d = 2) => (x === null || x === undefined ? "n/a" : Number(x).toFixed(d));
const sg = (x, d = 2) => (x >= 0 ? "+" : "−") + Math.abs(x).toFixed(d);
const pct = x => (100 * x).toFixed(0);

// Static build (GitHub Pages, deploy/export_static.py): the same answers, read from exported JSON.
const STATIC = document.documentElement.dataset.static === "1";
const SCACHE = {};
async function sget(rel) {
  if (!(rel in SCACHE)) SCACHE[rel] = fetch(rel).then(r => { if (!r.ok) throw new Error("This item is not part of the static showcase."); return r.json(); });
  return SCACHE[rel];
}
const sid = s => s.replace(/[^A-Za-z0-9_-]/g, "_");
const OR_OUT = { all: () => true, router_right_vlm_wrong: r => r.f1_router === 1 && r.f1_s1 < 1, router_wrong: r => r.f1_router < 1,
  both_right: r => r.f1_router === 1 && r.f1_s1 === 1, route_P: r => r.route === "P" };
const RC_OUT = { all: () => true, sg_right_program_wrong: r => r.sg && r.program === false, sg_routed: r => r.routed,
  program_right_b0_wrong: r => r.program && r.b0 === false, program_wrong: r => r.program === false, vlm_wrong: r => r.vlm === false };
const normq = q => (q || "").toLowerCase().split(/\s+/).filter(Boolean).join(" ");
const selKey = s => !s ? null : s.kind === "example" ? s.id : s.kind === "rcexample" ? `${s.split}:${s.index}` : s.kind === "recorded" ? s.key : null;
async function staticApi(path, opt) {
  const u = new URL(path, location.href), p = decodeURIComponent(u.pathname.replace(/^.*?\/(health|api\/)/, "/$1")), q = u.searchParams;
  const page = list => { const off = +(q.get("offset") || 0), lim = Math.min(+(q.get("limit") || 60), 200); return { total: list.length, offset: off, rows: list.slice(off, off + lim) }; };
  const text = (q.get("q") || "").toLowerCase().trim();
  if (p === "/health") return sget("data/health.json");
  if (p === "/api/version") return sget("data/version.json");
  if (p === "/api/summary") return sget("data/summary.json");
  if (p === "/api/examples") return sget("data/examples.json");
  if (p === "/api/rows") {
    const rows = (await sget("data/or_rows.json")).filter(r => (q.get("category") || "all") === "all" || r.category === q.get("category"))
      .filter(r => (q.get("variant") || "all") === "all" || r.variant === q.get("variant"))
      .filter(OR_OUT[q.get("outcome") || "all"] || OR_OUT.all).filter(r => !text || r.expression.toLowerCase().includes(text) || r.id.includes(text));
    return page(rows);
  }
  if (p.startsWith("/api/rows/")) return sget(`data/or/${sid(p.slice(10))}.json`);
  if (p === "/api/refcoco/splits") return sget("data/rc_splits.json");
  if (p === "/api/refcoco/rows") {
    const rows = (await sget(`data/rc_rows_${q.get("split")}.json`)).filter(RC_OUT[q.get("outcome") || "all"] || RC_OUT.all)
      .filter(r => !text || r.query.toLowerCase().includes(text));
    return page(rows);
  }
  let m = p.match(/^\/api\/refcoco\/rows\/([^/]+)\/(\d+)$/);
  if (m) { const i = +m[2]; const ch = await sget(`data/rc/${m[1]}/${Math.floor(i / 250)}.json`); if (!ch[i]) throw new Error("No such row."); return ch[i]; }
  m = p.match(/^\/api\/refcoco\/program\/([^/]+)\/(\d+)\/(.+)$/);
  if (m) {
    const i = +m[2], none = { program: "# No program or property test is archived for this system on this row." };
    if (!(await sget("data/health.json")).programs) return { program: "# This export was made without program text (--no-programs)." };
    try { const ch = await sget(`data/rcp/${m[1]}/${Math.floor(i / 50)}.json`); return (ch[i] || {})[m[3]] || none; } catch { return none; }
  }
  if (p === "/api/run") {
    // Replay: the answer the live GPU service gave to this image and expression, recorded by deploy/record_runs.py
    const fd = opt && opt.body, R = await sget("data/recorded.json").catch(() => null);
    if (!R) throw new Error("This static showcase has no recorded runs; live queries need the GPU service.");
    const key = fd.get("recorded") || fd.get("example_id") || (fd.get("example_split") ? `${fd.get("example_split")}:${fd.get("example_index")}` : null);
    if (!key) throw new Error("A new image needs the live GPU service. On this page, choose one of the images above: Run replays the answers recorded from the live service.");
    const mode = fd.get("mode"), f = R.runs[`${key}|${mode}|${normq(fd.get("query"))}`];
    if (!f) {
      const list = (R.queries[key] || {})[mode] || [];
      throw new Error(list.length ? `This expression was not recorded for this image in this mode; a new expression needs the live service. Recorded: ${list.join("; ")}.`
        : "No run was recorded for this image in this mode.");
    }
    const rec = await sget(f);
    await new Promise(r => setTimeout(r, Math.min(1800, 500 + rec.total_ms / 5)));
    return structuredClone(rec);
  }
  throw new Error("Not available in the static showcase.");
}
const rcImg = (r, split, i) => STATIC ? (r && r.static_img) || null : `/api/refcoco/image/${split}/${i}`;
const orImg = r => STATIC ? (r && r.static_img) || null : `/api/image/${encodeURIComponent(r.id)}`;
async function api(path, opt) {
  if (STATIC) return staticApi(path, opt);
  const r = await fetch(path, opt);
  let body = null;
  try { body = await r.json(); } catch { /* not JSON */ }
  if (!r.ok) throw new Error((body && body.detail) || `The server answered ${r.status}.`);
  return body;
}


const KW = new Set("def return if else elif for in not and or None True False while len min max sorted lambda is".split(" "));
const API_FN = new Set("ImagePatch find group_lines order_from exists verify_property best_text_match compute_depth crop simple_query llm_query".split(" "));
function pyHtml(src) {
  const re = /(#[^\n]*)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*)/g;
  let out = "", last = 0, m;
  while ((m = re.exec(src))) {
    out += esc(src.slice(last, m.index));
    const [t] = m;
    if (m[1]) out += `<span class="c">${esc(t)}</span>`;
    else if (m[2]) out += `<span class="s">${esc(t)}</span>`;
    else if (m[3]) out += `<span class="n">${esc(t)}</span>`;
    else if (KW.has(t)) out += `<span class="k">${t}</span>`;
    else if (API_FN.has(t)) out += `<span class="f">${t}</span>`;
    else out += t;
    last = re.lastIndex;
  }
  return out + esc(src.slice(last));
}

export { $, $$, NS, reduced, h, esc, f2, sg, pct, STATIC, sget, normq, selKey, api, rcImg, orImg, pyHtml };
