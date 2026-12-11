import { useState, type FormEvent } from 'react'
import { Home, KeyRound, LogOut } from 'lucide-react'
import { Brand, Ornament } from '../components/Brand'
import { Button, Field } from '../components/ui'
import { useToast } from '../components/Toast'
import { useAuth } from '../context/AuthContext'
import { useHousehold } from '../context/HouseholdContext'
import { supabase } from '../lib/supabase'
import { toMessage } from '../lib/errors'
import { clearPendingInvite, formatCode, getPendingInvite, normalizeCode } from '../lib/invite'

export function OnboardingPage() {
  const { signOut, user } = useAuth()
  const { reload, profile } = useHousehold()
  const toast = useToast()
  const pending = getPendingInvite()

  const [name, setName] = useState('Jimmy & Shenny')
  const [code, setCode] = useState(pending ? formatCode(pending) : '')
  const [creating, setCreating] = useState(false)
  const [joining, setJoining] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [joinError, setJoinError] = useState<string | null>(null)

  async function create(e: FormEvent) {
    e.preventDefault()
    const n = name.trim()
    if (!n || n.length > 60) return setCreateError('家的名稱需要 1–60 個字。')
    setCreating(true)
    setCreateError(null)
    try {
      const { error } = await supabase.rpc('create_household', { p_name: n })
      if (error) throw error
      toast('我們的家建立好了')
      await reload()
    } catch (err) {
      setCreateError(toMessage(err))
    } finally {
      setCreating(false)
    }
  }

  async function join(e: FormEvent) {
    e.preventDefault()
    const c = normalizeCode(code)
    if (c.length !== 12) return setJoinError('邀請碼是 12 個英文與數字，請再確認一次。')
    setJoining(true)
    setJoinError(null)
    try {
      const { error } = await supabase.rpc('accept_invitation', { p_code: c })
      if (error) throw error
      clearPendingInvite()
      toast('加入成功，歡迎回家')
      await reload()
    } catch (err) {
      setJoinError(toMessage(err))
    } finally {
      setJoining(false)
    }
  }

  const joinCard = (
    <form onSubmit={join} className="space-y-4 rounded-2xl border border-ink/10 bg-paper p-5 sm:p-6">
      <div className="flex items-center gap-2">
        <KeyRound className="size-5 text-wood" aria-hidden />
        <h2 className="font-serif text-[22px] font-semibold">用邀請碼加入</h2>
      </div>
      <p className="text-sm leading-relaxed text-ink/65">另一半已經建立好了？輸入對方給你的邀請碼。</p>
      <Field
        label="邀請碼"
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase())}
        placeholder="XXXX-XXXX-XXXX"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        className="w-full rounded-lg border border-ink/15 bg-paper px-3.5 py-2.5 font-mono tracking-[0.15em] focus:border-olive focus:outline-none focus:ring-2 focus:ring-olive/15"
      />
      {joinError && (
        <p className="text-sm text-clay" role="alert">
          {joinError}
        </p>
      )}
      <Button type="submit" className="w-full" loading={joining}>
        加入
      </Button>
    </form>
  )

  const createCard = (
    <form onSubmit={create} className="space-y-4 rounded-2xl border border-ink/10 bg-paper p-5 sm:p-6">
      <div className="flex items-center gap-2">
        <Home className="size-5 text-wood" aria-hidden />
        <h2 className="font-serif text-[22px] font-semibold">建立我們的家</h2>
      </div>
      <p className="text-sm leading-relaxed text-ink/65">第一次使用的人先建立，再產生邀請碼給另一半。</p>
      <Field label="家的名稱" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
      {createError && (
        <p className="text-sm text-clay" role="alert">
          {createError}
        </p>
      )}
      <Button type="submit" variant={pending ? 'secondary' : 'primary'} className="w-full" loading={creating}>
        建立
      </Button>
    </form>
  )

  return (
    <div className="pt-safe pb-safe mx-auto flex min-h-dvh max-w-3xl flex-col px-5 py-10">
      <Brand size="md" />
      <div className="mt-10">
        <p className="eyebrow">Welcome · Let’s set up our home</p>
        <h1 className="mt-2 font-serif text-4xl font-semibold leading-tight">
          {profile?.display_name ? `${profile.display_name}，` : ''}一起設定我們的家
        </h1>
        <p className="mt-3 max-w-md text-[15px] leading-relaxed text-ink/70">
          兩個人只需要一個「家」。一個人建立，另一個人用邀請碼加入，之後共同的待辦和資料都會放在這裡。
        </p>
      </div>
      <Ornament className="my-8" />
      <div className="grid gap-4 sm:grid-cols-2">
        {pending ? (
          <>
            {joinCard}
            {createCard}
          </>
        ) : (
          <>
            {createCard}
            {joinCard}
          </>
        )}
      </div>
      <p className="mt-4 text-xs text-ink/50">提醒：每個帳號目前只能屬於一個家。如果另一半已經建立了，請直接用邀請碼加入，不要再建立一個新的。</p>
      <div className="mt-auto flex items-center justify-between pt-10 text-sm text-ink/55">
        <span className="truncate">{user?.email}</span>
        <button type="button" onClick={() => void signOut()} className="inline-flex min-h-10 items-center gap-1.5 hover:text-ink">
          <LogOut className="size-4" /> 登出
        </button>
      </div>
    </div>
  )
}
