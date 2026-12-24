// 앱 화면은 미리 저장하고, 음원은 한 번 들은 것을 저장한다. 다른 주소(Supabase)의 요청은 건드리지 않는다.
const SHELL = 'haru-shell-__VERSION__', AUDIO = 'haru-audio'
const shell = __SHELL__, audio = new Set(__AUDIO__)
self.addEventListener('install', e => e.waitUntil(caches.open(SHELL).then(c => c.addAll(shell.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())))
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('english-study-') || (k.startsWith('haru-shell-') && k !== SHELL)) await caches.delete(k)
  const c = await caches.open(AUDIO)
  for (const r of await c.keys()) if (!audio.has(r.url.split('/').pop())) await c.delete(r)
  await self.clients.claim()
})()))
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin) return
  if (e.request.mode === 'navigate') {
    // 새 버전을 먼저 확인하되, 느리거나 끊기면 저장본으로 바로 연다
    e.respondWith((async () => {
      const cached = await (await caches.open(SHELL)).match('./')
      const net = fetch(e.request)
      if (!cached) return net
      return Promise.race([net.then(r => r.ok ? r : cached), new Promise(ok => setTimeout(() => ok(cached), 2500))]).catch(() => cached)
    })())
  } else if (url.pathname.includes('/audio/')) {
    e.respondWith((async () => {
      const c = await caches.open(AUDIO), hit = await c.match(url.href)
      if (hit) return hit
      const r = await fetch(e.request)
      if (r.status === 200 && /audio/.test(r.headers.get('content-type') || '')) await c.put(url.href, r.clone())
      return r
    })())
  } else e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request)))
})
