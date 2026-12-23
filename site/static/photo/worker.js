// The small detector of "A picture of your own": YOLOX-s on ONNX Runtime Web, in a worker so that the page stays usable.
// In: { id, input: Float32Array(3 x 640 x 640, BGR, 0..255) }. Out: { id, boxes } in input pixels, or progress messages.
import * as ort from "./ort.js";

const SIZE = 640, FLOOR = .15, OVERLAP = .45, at = f => new URL(f, import.meta.url).href;
let ready = null;

async function fetchAll(files, total) {
  let done = 0; const out = [];
  for (const f of files) {
    const r = await fetch(at(f)); if (!r.ok) throw new Error(`${f} could not be loaded (${r.status}).`);
    const parts = []; let n = 0;
    if (r.body) { const rd = r.body.getReader(); for (;;) { const { done: end, value } = await rd.read(); if (end) break; parts.push(value); n += value.length; postMessage({ progress: Math.min(1, (done + n) / total) }); } }
    else { const b = new Uint8Array(await r.arrayBuffer()); parts.push(b); n = b.length; }
    done += n; const all = new Uint8Array(n); let k = 0; for (const p of parts) { all.set(p, k); k += p.length; } out.push(all);
  }
  return out;
}
function start() {
  return (ready ||= (async () => {
    const m = await (await fetch(at("detector.json"))).json(), [wasm, model] = await fetchAll(["ort.wasm", m.file], m.runtime_bytes + m.bytes);
    postMessage({ stage: "start" });
    ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = wasm.buffer;
    return ort.InferenceSession.create(model, { executionProviders: ["wasm"], graphOptimizationLevel: "all" });
  })().catch(e => { ready = null; throw e; }));
}
const iou = (a, b) => { const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]); if (w <= 0 || h <= 0) return 0; const i = w * h; return i / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i); };
/** YOLOX head: 8,400 anchors-free cells of strides 8, 16 and 32, each with a box, an object score and 80 class scores. */
export function decode(o, n = 85) {
  const c = []; let i = 0;
  for (const s of [8, 16, 32]) for (let y = 0; y < SIZE / s; y++) for (let x = 0; x < SIZE / s; x++, i += n) {
    let k = 0; for (let j = 1; j < 80; j++) if (o[i + 5 + j] > o[i + 5 + k]) k = j;
    const v = o[i + 4] * o[i + 5 + k]; if (v < FLOOR) continue;
    const cx = (o[i] + x) * s, cy = (o[i + 1] + y) * s, w = Math.exp(o[i + 2]) * s, h = Math.exp(o[i + 3]) * s; c.push({ c: k, s: v, b: [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2] });
  }
  c.sort((a, b) => b.s - a.s); const keep = [];
  for (const d of c) if (!keep.some(k => k.c === d.c && iou(k.b, d.b) > OVERLAP)) keep.push(d);
  return keep;
}
onmessage = async ({ data: { id, input } }) => {
  try {
    const ses = await start(); postMessage({ stage: "look" }); const t = performance.now();
    const r = await ses.run({ [ses.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, SIZE, SIZE]) });
    postMessage({ id, boxes: decode(r[ses.outputNames[0]].data), ms: performance.now() - t });
  } catch (e) { postMessage({ id, error: e.message || String(e) }); }
};
