import { useState, type FormEvent } from 'react'
import { Button, Field } from '../components/ui'
import { useToast } from '../components/Toast'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import { toMessage } from '../lib/errors'
import { AuthShell, validatePassword } from './AuthPage'

export function ResetPasswordPage() {
  const { finishRecovery, session } = useAuth()
  const toast = useToast()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const err = validatePassword(pw)
    if (err) return setError(err)
    if (pw !== pw2) return setError('兩次輸入的密碼不一樣。')
    setLoading(true)
    setError(null)
    try {
      const { error } = await supabase.auth.updateUser({ password: pw })
      if (error) throw error
      toast('密碼已更新')
      finishRecovery()
    } catch (e2) {
      setError(toMessage(e2))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell>
      <h1 className="mb-4 font-serif text-2xl">設定新密碼</h1>
      {!session ? (
        <p className="text-sm text-ink/70">連結已失效，請回到登入頁重新寄一次重設密碼信。</p>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field label="新密碼" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" hint="至少 10 個字元，包含英文字母與數字。" />
          <Field label="再輸入一次" type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" />
          {error && (
            <p className="rounded-lg bg-clay/5 px-3.5 py-2.5 text-sm text-clay" role="alert">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full" loading={loading}>
            更新密碼
          </Button>
        </form>
      )}
      {!session && (
        <Button variant="secondary" className="mt-5 w-full" onClick={finishRecovery}>
          回到登入
        </Button>
      )}
    </AuthShell>
  )
}
