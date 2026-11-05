/* Service worker: makes the panel installable and keeps the built files cached so it opens fast.
 * Data is never cached here: Supabase calls (another origin) and pages always go to the network. */
const CACHE = "painel-estaticos-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("painel-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const OFFLINE = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sem conexão</title><body style="font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#f5f7fa;color:#14191c">
<div style="max-width:22rem;padding:1.5rem;text-align:center"><h1 style="font-size:1.25rem">Sem conexão com a internet</h1>
<p style="color:#5b6570">O painel precisa de internet para carregar e salvar seus dados. Verifique a conexão e tente de novo.</p>
<button onclick="location.reload()" style="background:#1f9b62;color:#fff;border:0;border-radius:.6rem;padding:.6rem 1.2rem;font-weight:600">Tentar de novo</button></div></body></html>`;

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).catch(() => new Response(OFFLINE, { headers: { "Content-Type": "text/html; charset=utf-8" } })));
    return;
  }
  // Hashed build files never change: serve from cache, fill the cache on first use.
  if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/icons/")) {
    e.respondWith(caches.open(CACHE).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    }));
  }
});
