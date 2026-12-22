/* Keeps OpenedStudios working without internet. It stores this page's own files, and the textures the app loads from public repositories, in this browser only. */
const PAGE = 'ostudios-page-1', TEX = 'ostudios-tex-1', KEEP = [PAGE, TEX];
const OWN = ['./', 'manifest.webmanifest', 'icon.png', 'voice/mediabunny.js', 'voice/rnnoise.js']; // the last two are the voice studio's file reader and noise remover
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(PAGE);
  await Promise.all(OWN.map(async u => { const r = await fetch(u, { cache: 'no-cache' }); if (r.ok) await c.put(u, r); }));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('ostudios-') && !KEEP.includes(k)) await caches.delete(k);
  await self.clients.claim();
})()));
/* The page: the newest one when there is internet, the kept one when there is none or it takes too long */
async function page(req, wait) {
  const c = await caches.open(PAGE), old = await c.match('./');
  const net = fetch(req).then(async r => { if (r.ok && !r.redirected) await c.put('./', r.clone()); return r; });
  if (!old) return net;
  wait(net.catch(() => {}));
  const slow = new Promise(ok => setTimeout(() => ok(null), 4000));
  try { return (await Promise.race([net, slow])) || old; } catch { return old; }
}
/* This site's other files: the kept one right away, and a fresh one for next time */
async function own(req, wait) {
  const c = await caches.open(PAGE), old = await c.match(req, { ignoreSearch: true });
  const net = fetch(req).then(async r => { if (r.ok) await c.put(req, r.clone()); return r; });
  if (!old) return net;
  wait(net.catch(() => {}));
  return old;
}
/* Textures and models: they come from a fixed version, so a kept one never goes out of date */
async function tex(req) {
  const c = await caches.open(TEX), old = await c.match(req.url);
  if (old) return old;
  const r = await fetch(req);
  if (r.ok && r.type !== 'opaque') try { await c.put(req.url, r.clone()); } catch {}
  return r;
}
self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url);
  if (q.method !== 'GET' || q.headers.has('range')) return;
  const wait = p => { try { e.waitUntil(p); } catch {} };
  const home = new URL('./', self.registration.scope);
  if (u.origin === home.origin && u.pathname.startsWith(home.pathname)) {
    if (q.mode === 'navigate') { if (u.pathname === home.pathname || u.pathname === home.pathname + 'index.html') e.respondWith(page(q, wait)); return; }
    if (!u.pathname.endsWith('/sw.js')) e.respondWith(own(q, wait));
  } else if (u.hostname === 'raw.githubusercontent.com' && /^\/(Mojang|InventivetalentDev)\//.test(u.pathname)) e.respondWith(tex(q));
});
