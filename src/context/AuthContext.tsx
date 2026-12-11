import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'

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
  const [loading, setLoading] = useState(true)
  const [session, setSession] = useState<Session | null>(null)
  const [recovery, setRecovery] = useState(() => window.location.hash.includes('type=recovery'))
  const [linkError, setLinkError] = useState<string | null>(readLinkError)

  useEffect(() => {
    let active = true
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setSession(data.session)
      setLoading(false)
    })
    // 注意：這個 callback 裡不要呼叫其他 supabase 函式，避免死結
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      if (event === 'SIGNED_OUT') setRecovery(false)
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

  const value: AuthState = {
    loading,
    session,
    user: session?.user ?? null,
    recovery,
    finishRecovery: () => setRecovery(false),
    linkError,
    clearLinkError: () => setLinkError(null),
    signOut: async () => {
      await supabase.auth.signOut()
    },
  }
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthCtx)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
