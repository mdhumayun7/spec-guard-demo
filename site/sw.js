// Offline copy of the site. Registered only when a visitor presses "Save for offline use" (static/offline.js).
// The network comes first; the saved copy answers when there is no connection, or when it takes longer than 2.5 s.
const SLOW = 2500, HOLE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="#4a5b67"/><text x="200" y="154" text-anchor="middle" font-family="sans-serif" font-size="17" fill="#fff">This picture is not in the offline copy</text></svg>';
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

async function saved(req) {
  const hit = await caches.match(req.mode === "navigate" && !/\.html$/.test(new URL(req.url).pathname) ? new URL("index.html", self.registration.scope).href : req.url, { ignoreSearch: true });
  const range = hit && /bytes=(\d+)-(\d*)/.exec(req.headers.get("range") || ""); if (!range) return hit;
  const b = await hit.blob(), a = +range[1], z = Math.min(range[2] ? +range[2] : b.size - 1, b.size - 1);           // a video asks for parts of the file
  return new Response(b.slice(a, z + 1), { status: 206, headers: { "Content-Type": hit.headers.get("Content-Type") || "video/mp4", "Content-Range": `bytes ${a}-${z}/${b.size}`, "Content-Length": String(z - a + 1), "Accept-Ranges": "bytes" } });
}
self.addEventListener("fetch", e => {
  const { request: r } = e, u = new URL(r.url); if (r.method !== "GET" || u.origin !== location.origin || r.headers.get("x-save")) return;
  e.respondWith((async () => {
    const net = fetch(r), wait = new Promise(ok => setTimeout(ok, SLOW));
    try { const first = await Promise.race([net, wait]); if (first) return first; const c = await saved(r); return c || await net; }
    catch { net.catch(() => {}); const c = await saved(r); if (c) return c; return r.destination === "image" ? new Response(HOLE, { headers: { "Content-Type": "image/svg+xml" } }) : new Response("Not in the offline copy", { status: 504 }); }
  })());
});
