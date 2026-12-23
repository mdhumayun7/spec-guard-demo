// "A picture of your own": a counting question about a visitor's picture, answered inside the browser.
//
// This is not the reported system. SAM 3 and the code models need a GPU, so the boxes come from a small detector
// (YOLOX-s, photo/worker.js) and the question is put together with menus, which takes the place of the normaliser.
// The rule parser, the decidable check, the template program, group_lines and order_from are the same browser rules as
// in the simulator (sim-core.js). The picture is read from the visitor's device and is not sent anywhere.

import * as C from "./sim-core.js";
import { askForm, createPlayer, data, gridlike, layout } from "./sim.js";

const COCO = ("person,bicycle,car,motorcycle,airplane,bus,train,truck,boat,traffic light,fire hydrant,stop sign,parking meter,bench,bird,cat,dog,horse,sheep,cow,elephant,bear,zebra,giraffe,backpack,umbrella,handbag,tie,suitcase,frisbee,skis,snowboard,sports ball,kite,baseball bat,baseball glove,skateboard,surfboard,tennis racket,bottle,wine glass,cup,fork,knife,spoon,bowl,banana,apple,sandwich,orange,broccoli,carrot,hot dog,pizza,donut,cake,chair,couch,potted plant,bed,dining table,toilet,tv,laptop,mouse,remote,keyboard,cell phone,microwave,oven,toaster,sink,refrigerator,book,clock,vase,scissors,teddy bear,hair drier,toothbrush").split(",");
const MANY = { person: "people", bus: "buses", sheep: "sheep", skis: "skis", knife: "knives", sandwich: "sandwiches", bench: "benches", "wine glass": "wine glasses", toothbrush: "toothbrushes", couch: "couches", scissors: "scissors", mouse: "mice", broccoli: "broccoli" };
const some = (n, w) => `${n} ${n === 1 ? w : MANY[w] || `${w}s`}`;
const SIDE = 1600, SIZE = 640;
/** Test pictures to try it with. The names are those of the benchmark question; `as` is the class of the small detector. */
const SAMPLES = [["test:ordinal:00026", "Fruit in a crate"], ["test:ordinal:00181", "Airplanes"], ["test:ordinal:00130", "Cars in a street"]];

export function mountPhoto(root, E, onplay = null) {
  const { h, reduced } = E, S = { pic: null, all: [], cls: null, name: "", min: .3 };
  let worker = null, waiting = null, player = null, turn = 0;
  const file = h("input", { type: "file", accept: "image/*", hidden: true }), cam = h("input", { type: "file", accept: "image/*", capture: "environment", hidden: true });
  const drop = h("button", { type: "button", class: "drop ph-drop", onclick: () => file.click() }, h("b", {}, "Choose a picture"), h("span", { class: "small muted" }, "or drop one here"));
  const shot = matchMedia("(pointer:coarse)").matches ? h("button", { type: "button", class: "btn", onclick: () => cam.click() }, "Take a photo") : null;
  const status = h("div", { class: "ph-st", role: "status" }), found = h("div", { class: "ph-found" }), run = h("div", { class: "sim ph-run" });
  const samples = h("div", { class: "try-row" }, h("span", { class: "small muted" }, "Or try a test picture:"), ...SAMPLES.map(([id, t]) => h("button", { type: "button", class: "btn sm", onclick: () => sample(id) }, t)));
  root.replaceChildren(h("div", { class: "panel pad ph" },
    h("div", { class: "ph-top" },
      h("div", {}, drop, shot, file, cam, samples),
      h("div", { class: "notice ph-note" }, h("p", {}, h("b", {}, "This is not the reported system. "), "SAM 3 needs a GPU, so a small detector does the looking here. It knows 80 everyday kinds of object and misses more of them. The counting rules are the real ones."),
        h("p", {}, "Your picture stays on this device. The first picture loads the detector, 33 MB."))),
    status, found, run));
  for (const f of [file, cam]) f.addEventListener("change", () => { if (f.files[0]) open(f.files[0]); f.value = ""; });
  const over = on => drop.classList.toggle("over", on);
  drop.addEventListener("dragover", e => { e.preventDefault(); over(true); }); drop.addEventListener("dragleave", () => over(false));
  drop.addEventListener("drop", e => { e.preventDefault(); over(false); const f = e.dataTransfer.files[0]; if (f) open(f); });

  const say = (...k) => status.replaceChildren(...k);
  const fail = t => say(h("p", { class: "notice err" }, t));
  const clear = () => { if (player) player.pause(); player = null; found.replaceChildren(); run.replaceChildren(); return ++turn; };
  async function sample(id) {
    const my = clear();
    try {
      say(h("p", { class: "muted" }, "Opening the picture"));
      const row = await E.api(`/api/rows/${encodeURIComponent(id)}`), det = (await data("detections")).rows[id], r = await fetch(E.orImg(row)); if (!r.ok) throw new Error("The test picture could not be loaded.");
      const b = await r.blob(); if (my === turn) await open(b, { noun: det.t, n: det.b.length });
    } catch (e) { if (my === turn) fail(e.message); }
  }
  /** Reads the file, turns it upright, makes large photos smaller, and hands the detector its 640 x 640 input. */
  async function open(blob, test = null) {
    const my = clear();
    let bmp; try { bmp = await createImageBitmap(blob, { imageOrientation: "from-image" }); } catch { return fail("This file could not be read as a picture. JPEG, PNG and WebP work; a HEIC photo has to be saved as JPEG first."); }
    const k = Math.min(1, SIDE / Math.max(bmp.width, bmp.height)), W = Math.round(bmp.width * k), H = Math.round(bmp.height * k), cv = document.createElement("canvas"); cv.width = W; cv.height = H; cv.getContext("2d").drawImage(bmp, 0, 0, W, H);
    const jpg = await new Promise(r => cv.toBlob(r, "image/jpeg", .92)); if (my !== turn) return;
    if (S.pic) URL.revokeObjectURL(S.pic.src);
    const src = URL.createObjectURL(jpg), q = Math.min(SIZE / W, SIZE / H), c2 = document.createElement("canvas"); c2.width = c2.height = SIZE;
    const g = c2.getContext("2d", { willReadFrequently: true }); g.fillStyle = "rgb(114,114,114)"; g.fillRect(0, 0, SIZE, SIZE); g.imageSmoothingQuality = "high"; g.drawImage(bmp, 0, 0, Math.round(W * q), Math.round(H * q)); bmp.close();
    const px = g.getImageData(0, 0, SIZE, SIZE).data, N = SIZE * SIZE, input = new Float32Array(3 * N); for (let i = 0; i < N; i++) { input[i] = px[4 * i + 2]; input[N + i] = px[4 * i + 1]; input[2 * N + i] = px[4 * i]; }
    S.pic = { src, blob: jpg, W, H, test };
    try {
      const r = await detect(input); if (my !== turn) return;
      const cl = v => (d, m) => Math.max(0, Math.min(m, d / v)), z = cl(q);
      S.all = r.boxes.map(d => ({ ...d, b: [z(d.b[0], W), z(d.b[1], H), z(d.b[2], W), z(d.b[3], H)].map(v => +v.toFixed(1)) })); S.ms = r.ms; S.min = .3; S.cls = null; choose();
    } catch (e) { if (my === turn) fail(`The small detector could not run in this browser: ${e.message}`); }
  }
  function detect(input) {
    const bar = h("progress", { max: "1", value: "0", "aria-label": "Loading the detector" }), txt = h("span", {}, worker ? "Looking at the picture" : "Loading the detector"), line = h("p", { class: "ph-load" }, txt, worker ? null : bar); say(line);
    if (waiting) waiting.reject(new Error("replaced by a newer picture"));
    if (!worker) worker = new Worker(new URL("photo/worker.js", import.meta.url), { type: "module" });
    return new Promise((resolve, reject) => {
      const id = Math.random(); waiting = { id, resolve, reject };
      worker.onmessage = ({ data: m }) => {
        if (m.progress) { bar.value = m.progress; return; }
        if (m.stage) { txt.textContent = m.stage === "start" ? "Starting the detector" : "Looking at the picture"; bar.removeAttribute("value"); return; }
        if (!waiting || m.id !== waiting.id) return; waiting = null; m.error ? reject(new Error(m.error)) : resolve(m);
      };
      worker.onerror = e => { worker.terminate(); worker = null; waiting = null; reject(new Error(e.message || "the detector could not be started")); };
      worker.postMessage({ id, input }, [input.buffer]);
    });
  }
  const kept = c => S.all.filter(d => d.s >= S.min && (c === undefined || d.c === c));
  /** After the detector: which kind of object, what to call it, how sure the detector must be, and the question. */
  function choose() {
    const by = () => { const m = new Map(); kept().forEach(d => m.set(d.c, (m.get(d.c) || 0) + 1)); return [...m].sort((a, b) => b[1] - a[1]); };
    const { W, H, src, test } = S.pic, ov = h("svg", { class: "sov", viewBox: `0 0 ${W} ${H}`, "aria-hidden": "true" }), chips = h("div", { class: "try-row", role: "group", "aria-label": "Kinds of object found" }), ask = h("div", {});
    const lvl = h("input", { type: "range", min: ".15", max: ".8", step: ".05", value: S.min, "aria-label": "How sure the detector must be" }), num = h("b", { class: "num" }), name = h("input", { type: "text", maxlength: "30", spellcheck: "false", "aria-label": "Name of the object" }), hint = h("p", { class: "small", role: "alert" });
    const pic = h("div", { class: "sim-pic", style: `--ar:${W / H};aspect-ratio:${W}/${H}` }, h("img", { src, alt: "Your picture", draggable: "false" }), ov);
    const upd = () => {
      const L = by(); num.textContent = (+S.min).toFixed(2);
      if (!L.length) { chips.replaceChildren(h("p", {}, "Nothing it knows was found. Try a picture with several clear objects, or let the detector be less sure.")); ov.replaceChildren(); ask.replaceChildren(); return; }
      if (S.cls === null || !L.some(([c]) => c === S.cls)) { S.cls = L[0][0]; S.name = COCO[S.cls]; name.value = S.name; }
      chips.replaceChildren(...L.slice(0, 10).map(([c, n]) => h("button", { type: "button", class: "btn sm", "aria-pressed": String(c === S.cls), onclick: () => { S.cls = c; S.name = COCO[c]; name.value = S.name; upd(); } }, some(n, COCO[c]))));
      const B = kept(S.cls); ov.replaceChildren(...B.map(d => h("rect", { class: "bx cand", x: d.b[0], y: d.b[1], width: d.b[2] - d.b[0], height: d.b[3] - d.b[1] })));
      if (pic.clientWidth) ov.style.setProperty("--u", (W / pic.clientWidth).toFixed(4));
      form();
    };
    const form = () => {
      const n = name.value.trim().toLowerCase().replace(/\s+/g, " "), B = kept(S.cls), ok = /^[a-z][a-z' -]*$/.test(n) && C.route(`the first ${n} from the left`, `from left {first} ${n}`).route === "T";
      hint.textContent = ok ? "" : "Use one or two plain words, without a side or a number."; if (!ok) { ask.replaceChildren(); return; }
      ask.replaceChildren(h("p", { class: "small muted" }, `${B.length === 1 ? "One box" : `${B.length} boxes`}${gridlike(B.map(d => d.b)) ? `, in ${layout(B.map(d => d.b))}` : ""}.`), askForm(E, { noun: n, boxes: B.map(d => d.b) }, q => go(n, B, q)),
        onplay ? h("p", { class: "ph-play" }, h("button", { type: "button", class: "btn sm", onclick: () => onplay({ blob: S.pic.blob, W: S.pic.W, H: S.pic.H, noun: n, list: B.map(d => d.b) }) }, "Move these boxes in the playground")) : null);
    };
    lvl.addEventListener("input", () => { S.min = +lvl.value; upd(); }); name.addEventListener("input", form);
    if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => pic.clientWidth && ov.style.setProperty("--u", (W / pic.clientWidth).toFixed(4))).observe(pic);
    say(); found.replaceChildren(h("div", { class: "ph-grid" }, pic, h("div", {},
      h("h3", {}, "What the small detector sees"), chips,
      test ? h("p", { class: "small muted" }, `In the archived test run SAM 3 was asked for “${test.noun}” in this picture and found ${test.n}.`) : null,
      h("div", { class: "ph-set" }, h("label", {}, h("span", {}, "Call it"), name), h("label", {}, h("span", {}, "How sure it must be ", num), lvl)), hint,
      h("h3", {}, "Your question"), ask, h("p", { class: "small muted ph-ms" }, `The detector needed ${(S.ms / 1000).toFixed(1)} s on this device.`))));
    upd(); found.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
  }
  function go(noun, B, q) {
    const { src, W, H } = S.pic, stage = h("div", {}); run.replaceChildren(h("h3", { class: "p-h ph-h" }, `“${q.expression}”`), stage);
    if (player) player.pause(); player = createPlayer(stage, E);
    player.load({ sys: "router", cs: { sys: "router", id: "own picture", edit: { custom: true }, row: { gt: [] }, W, H, src, det: { t: noun, b: B.map(d => d.b), s: B.map(d => d.s) }, full: null, custom: true, photo: true, expression: q.expression, line: q.line, edited: true } }, true);
    run.scrollIntoView({ block: "start", behavior: reduced ? "auto" : "smooth" });
  }
  return { open, stop: () => player && player.pause() };
}
