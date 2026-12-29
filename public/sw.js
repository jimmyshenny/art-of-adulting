// 離線可看：快取 App 本身（網頁、程式、圖示）。
// 不處理任何 Supabase 請求——資料的離線快取由 App 內 offlineCache.ts 負責（依使用者分開、登出清除）。
const SHELL = 'aoa-shell-v3'
const SCOPE = new URL('./', self.location).pathname

const filesIn = (html) => [...html.matchAll(/(?:src|href)="(\.\/[^"#?]+)"/g)].map((m) => new URL(m[1], self.location).href)

// 存一份網頁：它用到的程式檔都存好了，才換成新的網頁，離線打開才不會缺檔
async function store(res) {
  const cache = await caches.open(SHELL)
  const files = filesIn(await res.clone().text())
  const old = await cache.match('./')
  const before = old ? filesIn(await old.text()) : []
  for (const u of files) if (!(await cache.match(u))) await cache.add(u)
  await cache.put('./', res)
  // 刪掉更舊的程式檔；上一版先留著，現在開著的畫面可能還在用
  const keep = new Set([...files, ...before])
  for (const req of await cache.keys()) {
    if (req.url.includes('/assets/') && !keep.has(req.url)) await cache.delete(req)
  }
}
async function precache() {
  const res = await fetch('./', { cache: 'no-store' })
  if (res.ok) await store(res)
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().catch(() => undefined))
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name.startsWith('aoa-shell-') && name !== SHELL) await caches.delete(name)
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE)) return

  if (req.mode === 'navigate') {
    // 網頁：有網路就拿最新版；沒網路、或等超過 1.5 秒，先用上次的打開（新版背景存好，下次就是新的）
    let saving
    const fresh = fetch(req).then((res) => {
      if (res.ok) saving = store(res.clone()).catch(() => undefined)
      return res
    })
    event.waitUntil(fresh.then(() => saving).catch(() => undefined))
    event.respondWith(
      (async () => {
        const saved = await caches.match('./')
        if (!saved) return fresh.catch(() => Response.error())
        const late = new Promise((done) => setTimeout(() => done(saved), 1500))
        return Promise.race([fresh.catch(() => saved), late])
      })(),
    )
    return
  }

  // 程式檔（檔名有版本號）與圖示：先用快取
  event.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ??
        fetch(req).then((res) => {
          if (res.ok && url.pathname.includes('/assets/')) {
            const copy = res.clone()
            caches.open(SHELL).then((c) => c.put(req, copy))
          }
          return res
        }),
    ),
  )
})

// ---------------------------------------------------------------------
// 推播通知：收到就顯示（iPhone 規定一定要顯示），點了打開對應的頁面
// ---------------------------------------------------------------------
self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { title: '鳴日之心 家庭小窩', body: event.data ? event.data.text() : '' }
  }
  const title = data.title || '鳴日之心 家庭小窩'
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      tag: data.tag || undefined,
      icon: './icon-v3-192.png',
      badge: './icon-v3-192.png',
      data: { url: data.url || './' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL((event.notification.data && event.notification.data.url) || './', self.location).href
  event.waitUntil(
    (async () => {
      const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const c of list) {
        if (c.url.startsWith(new URL('./', self.location).href)) {
          await c.focus()
          c.postMessage({ type: 'open', url })
          return
        }
      }
      await self.clients.openWindow(url)
    })(),
  )
})
