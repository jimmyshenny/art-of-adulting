import { createClient } from '@supabase/supabase-js'
import { cachingFetch } from './offlineCache'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

function detectConfigError(): string | null {
  if (!url || !key) return '缺少 Supabase 設定（VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY）。'
  // 防呆：前端絕對不能使用 Secret / service_role key
  if (key.startsWith('sb_secret_') || /service_role/i.test(key)) {
    return '偵測到 Secret key。前端只能使用 Publishable key，請立刻到 Supabase 重新產生（rotate）這把 Secret key。'
  }
  return null
}

export const configError = detectConfigError()

export const supabase = createClient(
  configError ? 'https://invalid.localhost' : url!,
  configError ? 'invalid' : key!,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      // implicit：驗證信在不同瀏覽器（例如 LINE 內建瀏覽器）開啟也能完成
      flowType: 'implicit',
    },
    // 沒網路時，讀取改用這台裝置上次存的資料
    global: { fetch: cachingFetch },
  },
)

/** 這台裝置上存的登入狀態（離線、token 無法更新時用來繼續顯示快取資料） */
export function storedSession(): import('@supabase/supabase-js').Session | null {
  if (configError) return null
  try {
    const ref = new URL(url!).hostname.split('.')[0]
    const raw = localStorage.getItem(`sb-${ref}-auth-token`)
    if (!raw) return null
    const s = JSON.parse(raw)
    return s && s.user && s.user.id ? s : null
  } catch {
    return null
  }
}

/** 目前網站的網址（不含 query / hash），給驗證信與重設密碼信導回用 */
export function appUrl(): string {
  return window.location.origin + window.location.pathname
}
