// 離線可看：把「讀取」到的資料存在這台裝置，沒網路時改用上次的資料顯示。
// - 只存讀取（GET /rest/v1/），不存登入、RPC、檔案下載網址。
// - 不存任何含保單號碼的查詢。
// - 依登入者分開存；登出時整個清掉。
const CACHE = 'aoa-data-v1'
const KEY_HOST = 'https://offline-cache.invalid'

let servedFromCache = false
const listeners = new Set<(v: boolean) => void>()
function setServed(v: boolean) {
  if (servedFromCache === v) return
  servedFromCache = v
  listeners.forEach((l) => l(v))
}
export function onOfflineServed(fn: (v: boolean) => void): () => void {
  listeners.add(fn)
  fn(servedFromCache)
  return () => listeners.delete(fn)
}

function userIdFromAuth(headers: Headers): string | null {
  const auth = headers.get('Authorization') ?? ''
  const token = auth.replace(/^Bearer\s+/i, '')
  const part = token.split('.')[1]
  if (!part) return null
  try {
    const json = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/')))
    return typeof json.sub === 'string' && json.role === 'authenticated' ? json.sub : null
  } catch {
    return null
  }
}

function cacheKey(url: URL, sub: string, headers: Headers): string {
  const accept = headers.get('Accept') ?? ''
  return `${KEY_HOST}/${sub}${url.pathname}${url.search}${url.search ? '&' : '?'}__accept=${encodeURIComponent(accept)}`
}

// token 過期又離線時，Authorization 裡拿不到使用者；改用裝置上存的登入者 id 讀快取（只讀不寫）
let offlineUserId: string | null = null
export function setOfflineUser(id: string | null) {
  offlineUserId = id
}

export const cachingFetch: typeof fetch = async (input, init) => {
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
  const rawUrl = input instanceof Request ? input.url : String(input)
  const url = new URL(rawUrl)
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined))
  const sub = userIdFromAuth(headers)
  const readable = method === 'GET' && url.pathname.startsWith('/rest/v1/') && !/policy_number/i.test(decodeURIComponent(url.search)) && typeof caches !== 'undefined'
  const owner = sub ?? offlineUserId
  if (!readable || !owner) return fetch(input, init)

  const key = cacheKey(url, owner, headers)
  try {
    const res = await fetch(input, init)
    // 只有確定是這位使用者的回應才存（206 不能存進 Cache Storage）
    if (res.status === 200 && sub) {
      setServed(false)
      const copy = res.clone()
      caches
        .open(CACHE)
        .then((c) => c.put(key, copy))
        .catch(() => undefined)
    }
    return res
  } catch (err) {
    const hit = await caches
      .open(CACHE)
      .then((c) => c.match(key))
      .catch(() => undefined)
    if (hit) {
      setServed(true)
      return hit
    }
    throw err
  }
}

export async function clearOfflineCache() {
  setServed(false)
  offlineUserId = null
  try {
    await caches.delete(CACHE)
  } catch {
    /* ignore */
  }
}
