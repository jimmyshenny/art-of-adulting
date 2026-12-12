import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Copy, Download, KeyRound, LogOut, MessageCircle, ShieldCheck, Upload } from 'lucide-react'
import { Avatar, Badge, Button, ConfirmDialog, ErrorState, Field, LoadingBlock, Modal, SectionHeader, cx } from '../components/ui'
import { useToast } from '../components/Toast'
import { useAuth } from '../context/AuthContext'
import { useHousehold } from '../context/HouseholdContext'
import { appUrl, supabase } from '../lib/supabase'
import { toMessage } from '../lib/errors'
import { formatDateTime } from '../lib/dates'
import { formatCode, inviteLink } from '../lib/invite'
import { buildBackup, download, expensesCsv, lastExport, markExported } from '../lib/exportData'
import { categoryLabel } from '../lib/finance'
import { planRestore, readBackupFile, runRestore, summarize, type BackupFile, type RestorePlan, type RestoreResult } from '../lib/restore'
import { todayISO } from '../lib/dates'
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
              <p className="text-xs text-ink/65">{formatDateTime(m.joined_at)} 加入</p>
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
      <p className="mb-4 text-sm leading-relaxed text-ink/75">每組邀請碼 7 天內有效、只能使用一次，最多同時 3 組。用不到的邀請碼可以撤銷。</p>
      {loading ? (
        <LoadingBlock />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : list.length === 0 ? (
        <p className="text-sm text-ink/65">還沒有產生過邀請碼。</p>
      ) : (
        <ul className="divide-y divide-ink/10 border-y hairline">
          {list.map((inv) => {
            const s = status(inv)
            const active = s.label === '有效'
            return (
              <li key={inv.id} className="flex items-center gap-3 py-3">
                <span className="font-mono text-sm tracking-widest text-ink/80">····-{inv.code_hint}</span>
                <Badge tone={s.tone}>{s.label}</Badge>
                <span className="hidden text-xs text-ink/60 sm:inline">到期 {formatDateTime(inv.expires_at)}</span>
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
            <p className="rounded-xl border border-dashed border-wood bg-cream py-5 text-center font-mono text-2xl tracking-[0.18em] sm:text-3xl">
              {formatCode(newCode.code)}
            </p>
            <p className="text-sm leading-relaxed text-ink/80">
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
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-olive px-5 text-sm font-medium text-cream hover:bg-olive-dark"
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

function ExportCard() {
  const { household, nameOf } = useHousehold()
  const toast = useToast()
  const [busy, setBusy] = useState<'json' | 'csv' | null>(null)
  const [progress, setProgress] = useState('')
  const [last, setLast] = useState(lastExport)
  const days = last ? Math.floor((Date.now() - new Date(last).getTime()) / 86400000) : null

  async function exportAll(kind: 'json' | 'csv') {
    if (!household) return
    setBusy(kind)
    setProgress('')
    try {
      const backup = await buildBackup(household.id, (d, t) => setProgress(`${d}/${t}`))
      const stamp = todayISO()
      if (kind === 'json') {
        download(`art-of-adulting-backup-${stamp}.json`, JSON.stringify(backup, null, 2), 'application/json')
        markExported()
        setLast(lastExport())
        toast('已下載完整備份')
      } else {
        download(`art-of-adulting-expenses-${stamp}.csv`, expensesCsv(backup.tables.expenses ?? [], nameOf, categoryLabel), 'text/csv;charset=utf-8')
        toast('已下載支出 CSV')
      }
    } catch (e) {
      toast(toMessage(e), 'error')
    } finally {
      setBusy(null)
      setProgress('')
    }
  }

  return (
    <section>
      <SectionHeader eyebrow="Backup" title="匯出與備份" />
      <p className={cx('mb-4 text-sm', days === null || days > 30 ? 'text-clay' : 'text-ink/75')}>
        {last ? `上次在這台裝置備份：${formatDateTime(last)}（${days} 天前）` : '這台裝置還沒有備份過。'}
        {(days === null || days > 30) && ' 建議每個月備份一次。'}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void exportAll('json')} loading={busy === 'json'} disabled={!!busy}>
          <Download className="size-4" /> {busy === 'json' && progress ? `整理中 ${progress}` : '下載完整備份'}
        </Button>
        <Button variant="secondary" onClick={() => void exportAll('csv')} loading={busy === 'csv'} disabled={!!busy}>
          支出 CSV（Excel）
        </Button>
      </div>
      <ul className="mt-4 space-y-1.5 text-xs leading-relaxed text-ink/70">
        <li>· 完整備份是一個 .json 檔，包含待辦、財務、採買、筆記、食譜、菜單、保險、成長計畫、感謝和研讀紀錄。</li>
        <li>· 只會包含共同資料和你自己的個人資料，另一半的個人資料請他自己備份。</li>
        <li>· 保單 PDF、照片不在備份檔裡，請到保險頁個別下載保存。</li>
        <li>· 備份檔有保單號碼等個人資料，請存在自己的電腦或私人雲端，不要傳到公開的地方。</li>
      </ul>
    </section>
  )
}

function RestoreCard() {
  const { user } = useAuth()
  const { household, members } = useHousehold()
  const toast = useToast()
  const fileRef = useRef<HTMLInputElement>(null)
  const [reading, setReading] = useState(false)
  const [backup, setBackup] = useState<BackupFile | null>(null)
  const [plan, setPlan] = useState<RestorePlan | null>(null)
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState('')
  const [result, setResult] = useState<RestoreResult | null>(null)
  const memberIds = members.map((m) => m.user_id)

  async function pick(file: File | undefined) {
    if (!file || !household || !user) return
    setReading(true)
    try {
      const b = await readBackupFile(file)
      const p = await planRestore(b, household.id, user.id, memberIds)
      setBackup(b)
      setPlan(p)
      setResult(null)
    } catch (e) {
      toast(toMessage(e), 'error')
    } finally {
      setReading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function start() {
    if (!backup || !plan || !household || !user) return
    setRunning(true)
    setProgress('')
    try {
      const r = await runRestore(backup, plan, household.id, user.id, memberIds, (d, t) => setProgress(`${d}/${t}`))
      setResult(r)
      if (!r.failed) toast(`已還原 ${r.added} 筆資料`)
    } catch (e) {
      toast(toMessage(e), 'error')
    } finally {
      setRunning(false)
    }
  }

  function close() {
    if (running) return
    setPlan(null)
    setBackup(null)
    if (result?.added) window.location.reload()
  }

  const rows = plan ? summarize(plan) : []
  const addTotal = rows.reduce((n, r) => n + r.add, 0) + (plan ? Object.values(plan.childCounts).reduce((a, b) => a + b, 0) : 0)

  return (
    <section>
      <SectionHeader eyebrow="Restore" title="從備份還原" />
      <p className="mb-4 text-sm text-ink/75">選一個之前下載的備份檔，把目前沒有的資料加回來。不會刪除或覆蓋現有的資料。</p>
      <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
      <Button variant="secondary" onClick={() => fileRef.current?.click()} loading={reading}>
        <Upload className="size-4" /> {reading ? '比對中…' : '選擇備份檔'}
      </Button>

      <Modal
        open={!!plan}
        onClose={close}
        eyebrow="Restore"
        title={result ? '還原完成' : '確認要還原的內容'}
        footer={
          result ? (
            <Button onClick={close}>完成</Button>
          ) : (
            <>
              <Button variant="secondary" onClick={close} disabled={running}>
                取消
              </Button>
              <Button onClick={() => void start()} loading={running} disabled={!addTotal}>
                {running && progress ? `還原中 ${progress}` : addTotal ? `還原 ${addTotal} 筆` : '沒有要還原的資料'}
              </Button>
            </>
          )
        }
      >
        {result ? (
          <div className="space-y-2 text-sm">
            <p>
              新增了 <span className="font-semibold">{result.added}</span> 筆資料。
            </p>
            {result.failed > 0 && (
              <p className="text-clay">
                有 {result.failed} 筆沒有寫入：{toMessage(new Error(result.firstError ?? ''))}
              </p>
            )}
            <p className="text-ink/65">按「完成」會重新整理，讓各頁顯示最新資料。</p>
          </div>
        ) : plan ? (
          <div className="space-y-4 text-sm">
            <p className="text-ink/70">備份時間：{formatDateTime(plan.exportedAt)}</p>
            <table className="w-full text-left">
              <thead className="text-xs text-ink/60">
                <tr>
                  <th className="py-1 font-normal">項目</th>
                  <th className="py-1 text-right font-normal">會新增</th>
                  <th className="py-1 text-right font-normal">已經有了</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink/10">
                {rows.map((r) => (
                  <tr key={r.label}>
                    <td className="py-1.5">{r.label}</td>
                    {r.unavailable ? (
                      <td colSpan={2} className="py-1.5 text-right text-xs text-clay">
                        資料庫還沒更新，先略過
                      </td>
                    ) : (
                      <>
                        <td className={cx('py-1.5 text-right tabular-nums', r.add ? 'font-semibold text-olive' : 'text-ink/45')}>{r.add}</td>
                        <td className="py-1.5 text-right tabular-nums text-ink/55">{r.skip}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="space-y-1.5 text-xs leading-relaxed text-ink/70">
              <li>· 已經有的資料會略過，不會重複，也不會被改掉。</li>
              <li>· 新增的資料擁有者會是你，共同／個人的設定照備份檔。</li>
              {Object.values(plan.childCounts).some(Boolean) && <li>· 新增的食譜會一起帶回食材、步驟；新增的保單會一起帶回檢視項目。</li>}
              {plan.partnerOnly > 0 && <li>· 有 {plan.partnerOnly} 筆是另一半寫的感謝、心得或成長計畫，請對方用自己的備份還原。</li>}
              {plan.documents > 0 && <li>· 保單文件（PDF、照片）不在備份檔裡，需要的話請重新上傳。</li>}
            </ul>
          </div>
        ) : null}
      </Modal>
    </section>
  )
}

function OfflineStatus() {
  const [ready, setReady] = useState<boolean | null>(null)
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return setReady(false)
    navigator.serviceWorker.getRegistration().then((r) => setReady(!!r?.active && !!navigator.serviceWorker.controller)).catch(() => setReady(false))
  }, [])
  if (ready === null) return null
  return (
    <p className="text-center text-xs text-ink/55">
      {ready ? '離線可看：已啟用，這台手機會保存最近看過的資料' : '離線可看：還沒啟用，請連上網路後完全關掉 App 再打開一次'}
    </p>
  )
}

function AccountCard() {
  const { user, signOut } = useAuth()
  const toast = useToast()
  const [sending, setSending] = useState(false)
  const [confirmOut, setConfirmOut] = useState(false)

  const [pwOpen, setPwOpen] = useState(false)
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [pwSaving, setPwSaving] = useState(false)

  async function changePassword(e: FormEvent) {
    e.preventDefault()
    if (pw.length < 10 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return toast('密碼至少 10 個字元，並同時包含英文字母與數字。', 'error')
    if (pw !== pw2) return toast('兩次輸入的密碼不一樣。', 'error')
    setPwSaving(true)
    try {
      const { error } = await supabase.auth.updateUser({ password: pw })
      if (error) throw error
      toast('密碼已更新')
      setPwOpen(false)
      setPw('')
      setPw2('')
    } catch (err) {
      toast(toMessage(err), 'error')
    } finally {
      setPwSaving(false)
    }
  }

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
      <ul className="mb-5 space-y-2 text-sm leading-relaxed text-ink/80">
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
        <Button variant="secondary" onClick={() => setPwOpen(true)}>
          修改密碼
        </Button>
        <Button variant="secondary" onClick={sendReset} loading={sending}>
          寄送重設密碼信
        </Button>
        <Button variant="secondary" onClick={() => setConfirmOut(true)}>
          <LogOut className="size-4" /> 登出
        </Button>
      </div>
      <Modal open={pwOpen} onClose={() => setPwOpen(false)} eyebrow="Password" title="修改密碼">
        <form onSubmit={changePassword} className="space-y-4" noValidate>
          <Field label="新密碼" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" hint="至少 10 個字元，包含英文字母與數字。" />
          <Field label="再輸入一次" type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" />
          <Button type="submit" loading={pwSaving}>
            更新密碼
          </Button>
        </form>
      </Modal>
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
    <div>
      <h1 className="sr-only">帳號與家庭</h1>
      <div className="grid gap-10 lg:grid-cols-2 lg:gap-12">
        <ProfileCard />
        <HouseholdCard />
        <InvitationsCard />
        <ExportCard />
        <RestoreCard />
        <AccountCard />
        <OfflineStatus />
      </div>
    </div>
  )
}
