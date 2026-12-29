/* 인터넷이 되면 항상 새 버전을 받고, 안 되면 마지막으로 받은 화면을 보여 준다. */
const CACHE = 'reviewmate-6', SHARE = 'reviewmate-share';
const FILES = ['./', 'index.html', 'styles.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'].concat(['korean', 'kb', 'kinds', 'engine', 'request', 'samples', 'import', 'extractor', 'ai', 'ui', 'app'].map((f) => 'js/' + f + '.js'));
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== SHARE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method === 'POST' && u.origin === location.origin && u.pathname === new URL('share', self.registration.scope).pathname) { e.respondWith(takeShare(e.request)); return; }
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // AI 요청과 외부 파일은 건드리지 않는다
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(CACHE).then((x) => x.put(e.request, c))); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
/* 다른 앱에서 공유한 캡처를 이 기기 안에 잠깐 두고 앱을 연다. 앱이 읽자마자 지운다. */
async function takeShare(req) {
  try {
    const form = await req.formData(), files = form.getAll('shots').filter((f) => f && f.size && /^image\//.test(f.type)).slice(0, 20), text = ['title', 'text', 'url'].map((k) => form.get(k)).filter((v) => typeof v === 'string' && v).join('\n');
    await caches.delete(SHARE); const c = await caches.open(SHARE);
    await Promise.all(files.map((f, i) => c.put('shared/' + String(i).padStart(2, '0'), new Response(f, { headers: { 'Content-Type': f.type } }))));
    if (text) await c.put('shared/text', new Response(text));
  } catch (e) { /* 앱에서 다시 올리도록 안내한다 */ }
  return Response.redirect(new URL('index.html#shared', self.registration.scope).href, 303);
}
