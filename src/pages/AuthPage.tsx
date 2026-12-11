import { useState, type FormEvent, type ReactNode } from 'react'
import { MailCheck } from 'lucide-react'
import { Brand, Ornament } from '../components/Brand'
import { Button, Field } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { appUrl, supabase } from '../lib/supabase'
import { toMessage } from '../lib/errors'
import { getPendingInvite } from '../lib/invite'

type Mode = 'signin' | 'signup' | 'forgot'

export function validatePassword(pw: string): string | null {
  if (pw.length < 10) return '密碼至少 10 個字元。'
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return '密碼需要同時包含英文字母與數字。'
  return null
}

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="pt-safe pb-safe flex min-h-dvh items-center justify-center px-5 py-10">
      <div className="w-full max-w-sm">
        <Brand size="lg" className="text-center" />
        <p className="mt-7 text-center text-[16px] leading-relaxed text-ink/75">兩個人，一個家，一輩子一起學習的生活小事。</p>
        <p className="mt-1.5 text-center font-serif text-sm italic text-olive">Two people, one home, a lifetime of little things to learn together.</p>
        <Ornament className="my-8" />
        {children}
      </div>
    </div>
  )
}

export function AuthPage() {
  const { linkError, clearLinkError } = useAuth()
  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<{ email: string; kind: 'verify' | 'reset' } | null>(null)
  const pendingInvite = getPendingInvite()

  function switchMode(m: Mode) {
    setMode(m)
    setError(null)
    clearLinkError()
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const mail = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return setError('請輸入正確的 Email。')

    if (mode === 'signup') {
      const name = displayName.trim()
      if (!name) return setError('請輸入你想顯示的名字。')
      if (name.length > 40) return setError('名字最多 40 個字。')
      const pwErr = validatePassword(password)
      if (pwErr) return setError(pwErr)
    }
    if (mode === 'signin' && !password) return setError('請輸入密碼。')

    setLoading(true)
    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email: mail, password })
        if (error) throw error
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: mail,
          password,
          options: { emailRedirectTo: appUrl(), data: { display_name: displayName.trim() } },
        })
        if (error) throw error
        // 需要 Email 驗證時不會有 session
        if (!data.session) setSentTo({ email: mail, kind: 'verify' })
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(mail, { redirectTo: appUrl() })
        if (error) throw error
        setSentTo({ email: mail, kind: 'reset' })
      }
    } catch (err) {
      setError(toMessage(err))
    } finally {
      setLoading(false)
    }
  }

  if (sentTo) {
    return (
      <AuthShell>
        <div className="space-y-4 text-center">
          <MailCheck className="mx-auto size-8 text-olive" aria-hidden />
          <h1 className="font-serif text-2xl">請到信箱收信</h1>
          <p className="text-sm leading-relaxed text-ink/70">
            {sentTo.kind === 'verify' ? '驗證連結' : '重設密碼連結'}已寄到
            <br />
            <span className="font-medium text-ink">{sentTo.email}</span>
            <br />
            點信裡的連結就會回到這裡。沒看到的話，請檢查垃圾郵件。
          </p>
          <Button
            variant="secondary"
            className="w-full"
            onClick={() => {
              setSentTo(null)
              switchMode('signin')
            }}
          >
            回到登入
          </Button>
        </div>
      </AuthShell>
    )
  }

  const titles: Record<Mode, string> = { signin: '登入', signup: '建立帳號', forgot: '忘記密碼' }

  return (
    <AuthShell>
      {pendingInvite && (
        <p className="mb-5 rounded-lg border border-sage/40 bg-sage/10 px-3.5 py-2.5 text-sm text-olive">
          你收到一個加入邀請。請先{mode === 'signup' ? '建立帳號' : '登入或建立帳號'}，接著就會帶你加入。
        </p>
      )}
      {linkError && (
        <p className="mb-5 rounded-lg bg-clay/5 px-3.5 py-2.5 text-sm text-clay" role="alert">
          {linkError}
        </p>
      )}

      <form onSubmit={submit} className="space-y-4" noValidate>
        <h1 className="sr-only">{titles[mode]}</h1>
        {mode === 'signup' && (
          <Field
            label="顯示名稱"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="例如 Jimmy 或 Shenny"
            maxLength={40}
            autoComplete="nickname"
          />
        )}
        <Field label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" />
        {mode !== 'forgot' && (
          <Field
            label="密碼"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            hint={mode === 'signup' ? '至少 10 個字元，包含英文字母與數字。' : undefined}
          />
        )}
        {mode === 'forgot' && <p className="text-sm text-ink/60">輸入註冊時的 Email，我們會寄一封重設密碼的信給你。</p>}

        {error && (
          <p className="rounded-lg bg-clay/5 px-3.5 py-2.5 text-sm text-clay" role="alert">
            {error}
          </p>
        )}

        <Button type="submit" className="w-full" loading={loading}>
          {mode === 'signin' ? '登入' : mode === 'signup' ? '建立帳號' : '寄送重設密碼信'}
        </Button>
      </form>

      <div className="mt-6 flex flex-col items-center gap-1 text-sm">
        {mode === 'signin' ? (
          <>
            <button type="button" className="min-h-10 text-olive underline-offset-4 hover:underline" onClick={() => switchMode('signup')}>
              還沒有帳號？建立一個
            </button>
            <button type="button" className="min-h-10 text-ink/55 underline-offset-4 hover:underline" onClick={() => switchMode('forgot')}>
              忘記密碼
            </button>
          </>
        ) : (
          <button type="button" className="min-h-10 text-olive underline-offset-4 hover:underline" onClick={() => switchMode('signin')}>
            已經有帳號了，回到登入
          </button>
        )}
      </div>
    </AuthShell>
  )
}
