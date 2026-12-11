import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Copy, KeyRound, LogOut, MessageCircle, ShieldCheck } from 'lucide-react'
import { Avatar, Badge, Button, ConfirmDialog, ErrorState, Field, LoadingBlock, Modal, SectionHeader } from '../components/ui'
import { useToast } from '../components/Toast'
import { useAuth } from '../context/AuthContext'
import { useHousehold } from '../context/HouseholdContext'
import { appUrl, supabase } from '../lib/supabase'
import { toMessage } from '../lib/errors'
import { formatDateTime } from '../lib/dates'
import { formatCode, inviteLink } from '../lib/invite'
import { INVITATION_COLUMNS, type Invitation } from '../lib/types'

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

function ProfileCard() {
  const { user } = useAuth()
  const { profile, reload } = useHousehold()
  const toast = useToast()
  const [name, setName] = useState(profile?.display_name ?? '')
  const [saving, setSaving] = useState(false)

  useEffect(() => setName(profile?.display_name ?? ''), [profile?.display_name])

  async function save(e: FormEvent) {
    e.preventDefault()
    const n = name.trim()
    if (!n || n.length > 40) return toast('名字需要 1–40 個字。', 'error')
    setSaving(true)
    try {
      const { error } = await supabase.from('profiles').update({ display_name: n }).eq('id', user!.id)
      if (error) throw error
      await reload()
      toast('已儲存')
    } catch (err) {
      toast(toMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section>
      <SectionHeader eyebrow="Profile" title="我的資料" />
      <form onSubmit={save} className="space-y-4">
        <Field label="顯示名稱" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} hint="另一半在待辦清單上會看到這個名字。" />
        <Field label="Email" value={user?.email ?? ''} disabled readOnly />
        <Button type="submit" loading={saving} disabled={name.trim() === (profile?.display_name ?? '')}>
          儲存
        </Button>
      </form>
    </section>
  )
}

function HouseholdCard() {
  const { household, members, role, reload } = useHousehold()
  const toast = useToast()
  const [name, setName] = useState(household?.name ?? '')
  const [saving, setSaving] = useState(false)
  const isOwner = role === 'owner'

  useEffect(() => setName(household?.name ?? ''), [household?.name])

  async function save(e: FormEvent) {
    e.preventDefault()
    const n = name.trim()
    if (!n || n.length > 60) return toast('家的名稱需要 1–60 個字。', 'error')
    setSaving(true)
    try {
      const { error } = await supabase.from('households').update({ name: n }).eq('id', household!.id)
      if (error) throw error
      await reload()
      toast('已儲存')
    } catch (err) {
      toast(toMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section>
      <SectionHeader eyebrow="Household" title="我們的家" />
      {isOwner ? (
        <form onSubmit={save} className="mb-6 flex items-end gap-2">
          <div className="flex-1">
            <Field label="家的名稱" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
          </div>
          <Button type="submit" loading={saving} disabled={name.trim() === household?.name}>
            儲存
          </Button>
        </form>
      ) : (
        <p className="mb-6 font-serif text-2xl font-semibold">{household?.name}</p>
      )}
      <p className="eyebrow mb-2">Members</p>
      <ul className="divide-y divide-ink/10 border-y hairline">
        {members.map((m) => (
          <li key={m.user_id} className="flex items-center gap-3 py-3">
            <Avatar name={m.display_name} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px]">{m.display_name}</p>
              <p className="text-xs text-ink/50">{formatDateTime(m.joined_at)} 加入</p>
            </div>
            <Badge>{m.role === 'owner' ? '建立者' : '成員'}</Badge>
          </li>
        ))}
      </ul>
    </section>
  )
}

function InvitationsCard() {
  const { household, nameOf } = useHousehold()
  const toast = useToast()
  const [list, setList] = useState<Invitation[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [newCode, setNewCode] = useState<{ code: string; expires_at: string } | null>(null)
  const [revoking, setRevoking] = useState<Invitation | null>(null)
  const [revokeBusy, setRevokeBusy] = useState(false)

  const load = useCallback(async () => {
    if (!household) return
    // 只選授權的欄位（code_hash 前端沒有讀取權限）
    const { data, error } = await supabase
      .from('household_invitations')
      .select(INVITATION_COLUMNS)
      .eq('household_id', household.id)
      .order('created_at', { ascending: false })
      .limit(10)
    if (error) setError(toMessage(error))
    else {
      setError(null)
      setList((data ?? []) as Invitation[])
    }
    setLoading(false)
  }, [household])

  useEffect(() => {
    void load()
  }, [load])

  async function create() {
    if (!household) return
    setCreating(true)
    try {
      const { data, error } = await supabase.rpc('create_invitation', { p_household_id: household.id })
      if (error) throw error
      const row = (Array.isArray(data) ? data[0] : data) as { code: string; expires_at: string } | undefined
      if (!row?.code) throw new Error('no code')
      setNewCode(row)
      await load()
    } catch (err) {
      toast(toMessage(err), 'error')
    } finally {
      setCreating(false)
    }
  }

  async function revoke() {
    if (!revoking) return
    setRevokeBusy(true)
    try {
      const { error } = await supabase.rpc('revoke_invitation', { p_invitation_id: revoking.id })
      if (error) throw error
      toast('已撤銷邀請碼')
      setRevoking(null)
      await load()
    } catch (err) {
      toast(toMessage(err), 'error')
    } finally {
      setRevokeBusy(false)
    }
  }

  function status(inv: Invitation): { label: string; tone: 'shared' | 'neutral' | 'warn' } {
    if (inv.used_at) return { label: `${nameOf(inv.used_by)} 已使用`, tone: 'neutral' }
    if (inv.revoked_at) return { label: '已撤銷', tone: 'neutral' }
    if (new Date(inv.expires_at) <= new Date()) return { label: '已過期', tone: 'warn' }
    return { label: '有效', tone: 'shared' }
  }

  const shareText = newCode
    ? `邀請你加入我們的家「${household?.name}」：\n${inviteLink(newCode.code)}\n\n邀請碼：${formatCode(newCode.code)}（7 天內有效，只能用一次）`
    : ''

  return (
    <section>
      <SectionHeader
        eyebrow="Invite"
        title="邀請另一半"
        action={
          <Button variant="secondary" className="min-h-9 px-4" onClick={create} loading={creating}>
            <KeyRound className="size-4" /> 產生邀請碼
          </Button>
        }
      />
      <p className="mb-4 text-sm leading-relaxed text-ink/65">每組邀請碼 7 天內有效、只能使用一次，最多同時 3 組。用不到的邀請碼可以撤銷。</p>
      {loading ? (
        <LoadingBlock />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : list.length === 0 ? (
        <p className="text-sm text-ink/50">還沒有產生過邀請碼。</p>
      ) : (
        <ul className="divide-y divide-ink/10 border-y hairline">
          {list.map((inv) => {
            const s = status(inv)
            const active = s.label === '有效'
            return (
              <li key={inv.id} className="flex items-center gap-3 py-3">
                <span className="font-mono text-sm tracking-widest text-ink/70">····-{inv.code_hint}</span>
                <Badge tone={s.tone}>{s.label}</Badge>
                <span className="hidden text-xs text-ink/45 sm:inline">到期 {formatDateTime(inv.expires_at)}</span>
                {active && (
                  <button type="button" onClick={() => setRevoking(inv)} className="ml-auto min-h-9 px-2 text-sm text-clay hover:underline">
                    撤銷
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <Modal open={!!newCode} onClose={() => setNewCode(null)} eyebrow="Invitation" title="邀請碼已產生">
        {newCode && (
          <div className="space-y-5">
            <p className="rounded-xl border border-dashed border-wood/40 bg-cream py-5 text-center font-mono text-2xl tracking-[0.18em] sm:text-3xl">
              {formatCode(newCode.code)}
            </p>
            <p className="text-sm leading-relaxed text-ink/70">
              <span className="font-medium text-clay">這組邀請碼只會顯示這一次</span>，資料庫不會保存原始邀請碼。請現在就傳給另一半，有效到 {formatDateTime(newCode.expires_at)}。
            </p>
            <div className="grid gap-2 sm:grid-cols-3">
              <Button
                variant="secondary"
                onClick={async () => toast((await copy(formatCode(newCode.code))) ? '已複製邀請碼' : '無法複製，請手動選取', 'success')}
              >
                <Copy className="size-4" /> 複製邀請碼
              </Button>
              <Button variant="secondary" onClick={async () => toast((await copy(shareText)) ? '已複製邀請訊息' : '無法複製，請手動選取')}>
                <Copy className="size-4" /> 複製連結
              </Button>
              <a
                href={`https://line.me/R/msg/text/?${encodeURIComponent(shareText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-olive px-5 text-sm font-medium text-paper hover:bg-olive-dark"
              >
                <MessageCircle className="size-4" /> 用 LINE 傳送
              </a>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!revoking}
        title="撤銷這組邀請碼？"
        message={`末四碼 ${revoking?.code_hint ?? ''} 的邀請碼撤銷後就不能再使用。`}
        confirmLabel="撤銷"
        danger
        loading={revokeBusy}
        onConfirm={revoke}
        onCancel={() => setRevoking(null)}
      />
    </section>
  )
}

function AccountCard() {
  const { user, signOut } = useAuth()
  const toast = useToast()
  const [sending, setSending] = useState(false)
  const [confirmOut, setConfirmOut] = useState(false)

  async function sendReset() {
    if (!user?.email) return
    setSending(true)
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(user.email, { redirectTo: appUrl() })
      if (error) throw error
      toast('已寄出重設密碼信')
    } catch (err) {
      toast(toMessage(err), 'error')
    } finally {
      setSending(false)
    }
  }

  return (
    <section>
      <SectionHeader eyebrow="Account & security" title="帳號安全" />
      <ul className="mb-5 space-y-2 text-sm leading-relaxed text-ink/70">
        <li className="flex gap-2">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-olive" aria-hidden />
          標示「只有我」的資料，另一半在資料庫層級就讀不到，不只是畫面上隱藏。
        </li>
        <li className="flex gap-2">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-olive" aria-hidden />
          請不要在任何欄位存放銀行密碼、驗證碼或信用卡號碼。
        </li>
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={sendReset} loading={sending}>
          寄送重設密碼信
        </Button>
        <Button variant="secondary" onClick={() => setConfirmOut(true)}>
          <LogOut className="size-4" /> 登出
        </Button>
      </div>
      <ConfirmDialog
        open={confirmOut}
        title="要登出嗎？"
        message="登出後需要重新輸入 Email 和密碼。"
        confirmLabel="登出"
        onConfirm={() => void signOut()}
        onCancel={() => setConfirmOut(false)}
      />
    </section>
  )
}

export function SettingsPage() {
  return (
    <div className="space-y-12">
      <div>
        <p className="eyebrow">Settings</p>
        <h1 className="mt-2 font-serif text-[40px] font-semibold">帳號與家庭</h1>
      </div>
      <div className="grid gap-12 lg:grid-cols-2">
        <ProfileCard />
        <HouseholdCard />
        <InvitationsCard />
        <AccountCard />
      </div>
    </div>
  )
}
