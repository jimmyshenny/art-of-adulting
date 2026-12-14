// iPhone／瀏覽器推播通知（對應 supabase/phase10_push.sql 與 Edge Function send-push）
import { supabase } from './supabase'

const FUNCTION_URL = `${import.meta.env.VITE_SUPABASE_URL as string}/functions/v1/send-push`

export type PushState =
  | 'unsupported' // 這個瀏覽器不支援
  | 'needs-home-screen' // iPhone 要先加到主畫面
  | 'not-configured' // Supabase 那邊還沒設定好
  | 'denied' // 使用者拒絕過
  | 'off' // 可以開啟
  | 'on' // 這支手機已開啟

export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent)
export const isStandalone = () =>
  !!(window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone)

let cachedKey: string | null | undefined
export async function getPublicKey(): Promise<string | null> {
  if (cachedKey !== undefined) return cachedKey
  try {
    const res = await fetch(FUNCTION_URL, { method: 'GET' })
    if (!res.ok) return (cachedKey = null)
    const j = (await res.json()) as { publicKey?: string | null }
    cachedKey = j.publicKey && /^[A-Za-z0-9_-]{60,120}$/.test(j.publicKey) ? j.publicKey : null
  } catch {
    cachedKey = null
  }
  return cachedKey
}

function b64urlToBytes(s: string): Uint8Array {
  const pad = '='.repeat((4 - (s.length % 4)) % 4)
  const raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null
  return (await navigator.serviceWorker.getRegistration()) ?? null
}

export async function pushState(): Promise<PushState> {
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  if (!supported) return isIOS() && !isStandalone() ? 'needs-home-screen' : 'unsupported'
  if (isIOS() && !isStandalone()) return 'needs-home-screen'
  if (Notification.permission === 'denied') return 'denied'
  const reg = await registration()
  if (!reg) return 'unsupported'
  const sub = await reg.pushManager.getSubscription()
  if (sub && Notification.permission === 'granted') {
    // 手機答應了，還要確認資料庫裡真的有這支手機，才算開啟
    const { data } = await supabase.from('push_subscriptions').select('id').eq('endpoint', sub.endpoint).limit(1)
    if (data && data.length) return 'on'
  }
  return (await getPublicKey()) ? 'off' : 'not-configured'
}

/** 一定要在按鈕的點擊裡呼叫（iPhone 規定） */
export async function enablePush(householdId: string): Promise<void> {
  const key = await getPublicKey()
  if (!key) throw new Error('通知還沒設定好：請先完成 Supabase 的通知設定。')
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error(permission === 'denied' ? '你拒絕了通知。要開啟的話，請到 iPhone 設定 → 通知 裡找到這個 App。' : '沒有開啟通知。')
  const reg = await registration()
  if (!reg) throw new Error('App 還在準備中，請完全關掉再打開一次後再試。')
  let sub = await reg.pushManager.getSubscription()
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlToBytes(key) as BufferSource })
  const j = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } }
  if (!j.endpoint || !j.keys?.p256dh || !j.keys?.auth) throw new Error('這支手機無法開啟通知。')
  const device = `${isIOS() ? 'iPhone' : navigator.platform || '裝置'}`.slice(0, 120)
  // 先刪掉自己這支手機舊的紀錄（只刪得到自己的），再新增
  await supabase.from('push_subscriptions').delete().eq('endpoint', j.endpoint)
  const { error } = await supabase
    .from('push_subscriptions')
    .insert({ household_id: householdId, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, device })
  if (error) {
    if (error.code === '23505' || /duplicate key/i.test(error.message)) throw new Error('這支手機已經被另一個帳號開啟通知了，請那個帳號先關閉通知。')
    throw error
  }
}

export async function disablePush(): Promise<void> {
  const reg = await registration()
  const sub = await reg?.pushManager.getSubscription()
  if (sub) {
    await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
    await sub.unsubscribe().catch(() => undefined)
  }
}

export async function sendTestPush(): Promise<boolean> {
  const { data, error } = await supabase.rpc('push_test')
  if (error) throw error
  return data === true
}

/** 只在你自己的手機上產生 VAPID 金鑰，不會傳到任何地方 */
export async function generateVapidKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey)
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))
  const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  return { publicKey: b64url(raw), privateKey: jwk.d ?? '' }
}
