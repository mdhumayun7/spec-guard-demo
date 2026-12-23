// "Save for offline use": keeps a copy of the site in the visitor's browser, for a room without internet.
// The list of files is data/offline.json (deploy/offline.py); sw.js at the root of the site answers from the copy.

const ROOT = new URL("../", import.meta.url), NAME = "sg-offline-", AT_ONCE = 12, mb = b => `${Math.max(1, Math.round(b / 1e6))} MB`;
const names = async () => (await caches.keys()).filter(k => k.startsWith(NAME));

export async function mountOffline(root, E) {
  const { h } = E;
  if (!("serviceWorker" in navigator) || !("caches" in window)) return root.replaceChildren(h("p", { class: "muted" }, "This browser cannot keep an offline copy."));
  let L; try { L = await (await fetch(new URL("data/offline.json", ROOT), { cache: "no-cache" })).json(); } catch { L = null; }
  const G = L && L.groups, pick = { core: true, videos: true, photo: false };
  const state = h("p", { role: "status" }), bar = h("progress", { max: "1", value: "0", hidden: true, "aria-label": "Saving the offline copy" }), go = h("button", { type: "button", class: "btn primary" }), drop = h("button", { type: "button", class: "btn", onclick: remove }, "Delete the copy");
  const box = (k, t) => { const i = h("input", { type: "checkbox", checked: pick[k], disabled: k === "core", onchange: () => { pick[k] = i.checked; label(); } }); return h("label", { class: "off-l" }, i, h("span", {}, t, h("small", {}, G ? mb(G[k].bytes) : ""))); };
  const label = () => { go.textContent = G ? `Save for offline use (${mb(Object.keys(pick).filter(k => pick[k]).reduce((a, k) => a + G[k].bytes, 0))})` : "Save for offline use"; };
  async function look() {
    const have = (await names()).map(n => n.slice(NAME.length)); drop.hidden = !have.length; go.disabled = !G; label();
    state.textContent = !have.length ? "" : !G || have.includes(L.version) ? "A copy is saved in this browser. Open the same address without internet and the site works from it." : "A copy of an older version is saved in this browser. Save again to renew it.";
  }
  async function remove() { for (const n of await names()) await caches.delete(n); for (const r of await navigator.serviceWorker.getRegistrations()) if (r.scope === ROOT.href) await r.unregister(); await look(); }
  go.onclick = async () => {
    go.disabled = drop.disabled = true; bar.hidden = false; bar.value = 0;
    try {
      const files = Object.keys(pick).filter(k => pick[k]).flatMap(k => G[k].files), c = await caches.open(NAME + L.version); let i = 0, done = 0;
      const one = async () => {
        while (i < files.length) {
          const u = new URL(files[i++], ROOT).href; let r;
          for (let k = 0; k < 3 && !(r && r.ok); k++) r = await fetch(u, { cache: "no-cache", headers: { "x-save": "1" } }).catch(() => null);
          if (!r || !r.ok) throw new Error("A file could not be loaded. Check the connection and press the button again.");
          await c.put(u, r); bar.value = ++done / files.length; state.textContent = `${done.toLocaleString("en")} of ${files.length.toLocaleString("en")} files`;
        }
      };
      await Promise.all(Array.from({ length: AT_ONCE }, one));
      for (const n of await names()) if (n !== NAME + L.version) await caches.delete(n);
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      await navigator.serviceWorker.register(new URL("sw.js", ROOT)); await navigator.serviceWorker.ready; await look();
    } catch (e) { state.textContent = /quota/i.test(e.name + e.message) ? "This browser has no room for the copy. Leave out the videos and try again." : e.message; }
    finally { bar.hidden = true; go.disabled = drop.disabled = false; }
  };
  root.replaceChildren(h("div", { class: "off-c" }, box("core", "The pages, all counting questions and the examples"), box("videos", "The videos"), box("photo", "The small detector for your own picture")), h("div", { class: "try-row" }, go, drop), bar, state);
  await look();
}
