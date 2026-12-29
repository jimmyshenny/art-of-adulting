import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { storedSession, supabase } from '../lib/supabase'
import { clearOfflineCache, setOfflineUser } from '../lib/offlineCache'
import { clearResume } from '../lib/resume'

interface AuthState {
  loading: boolean
  session: Session | null
  user: User | null
  /** 從「重設密碼」信件連結進來，需要設定新密碼 */
  recovery: boolean
  finishRecovery: () => void
  /** 驗證信連結失效等錯誤（從網址 hash 讀出） */
  linkError: string | null
  clearLinkError: () => void
  signOut: () => Promise<void>
}

const AuthCtx = createContext<AuthState | null>(null)

function readLinkError(): string | null {
  const hash = window.location.hash
  if (!hash.includes('error')) return null
  const params = new URLSearchParams(hash.slice(1))
  const code = params.get('error_code') ?? params.get('error') ?? ''
  if (/expired/i.test(code)) return '這個連結已經過期或已經用過了，請重新寄一次。'
  return '連結無效，請重新寄一次。'
}

export function AuthProvider({ children }: { children: ReactNode }) {
  // 這台裝置上次登入過：先用存著的登入狀態打開畫面，不用等網路確認；確認失敗會自動回到登入頁
  const [saved] = useState(() => (/access_token|error|type=/.test(window.location.hash) ? null : storedSession()))
  const [loading, setLoading] = useState(!saved)
  const [session, setSession] = useState<Session | null>(saved)
  const [recovery, setRecovery] = useState(() => window.location.hash.includes('type=recovery'))
  const [linkError, setLinkError] = useState<string | null>(readLinkError)

  useEffect(() => {
    let active = true
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      // 離線時 token 過期無法更新：沿用這台裝置上存的登入狀態，只用來顯示離線資料
      const s = data.session ?? (navigator.onLine ? null : storedSession())
      setOfflineUser(data.session ? null : (s?.user.id ?? null))
      setSession(s)
      setLoading(false)
    })
    // 注意：這個 callback 裡不要呼叫其他 supabase 函式，避免死結
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'SIGNED_OUT') {
        setSession(null)
        setRecovery(false)
        void clearOfflineCache()
        clearResume()
        return
      }
      const next = s ?? (navigator.onLine ? null : storedSession())
      setOfflineUser(s ? null : (next?.user.id ?? null))
      setSession(next)
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
    })
    // 清掉網址上的 token / 錯誤參數
    if (window.location.hash.includes('access_token') || window.location.hash.includes('error')) {
      window.setTimeout(() => history.replaceState(null, '', window.location.pathname + window.location.search), 0)
    }
    return () => {
      active = false
      data.subscription.unsubscribe()
    }
  }, [])

  // 每次滑回 App，supabase 都會再通知一次登入，給的是內容一樣的新物件。
  // 同一個人就沿用原本的，不然整個 App 會以為換人登入而重新載入。
  const uid = session?.user.id
  const email = session?.user.email
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const user = useMemo(() => session?.user ?? null, [uid, email])

  const value: AuthState = {
    loading,
    session,
    user,
    recovery,
    finishRecovery: () => setRecovery(false),
    linkError,
    clearLinkError: () => setLinkError(null),
    signOut: async () => {
      await supabase.auth.signOut().catch(() => undefined)
      await clearOfflineCache()
      clearResume()
    },
  }
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthCtx)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
