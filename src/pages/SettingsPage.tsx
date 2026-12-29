import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ChevronDown, Copy, Download, Eye, EyeOff, KeyRound, LogOut, MessageCircle, Pencil, Play, Plus, ShieldCheck, Trash2, Upload } from 'lucide-react'
import { Avatar, Badge, Button, ConfirmDialog, ErrorState, Field, LoadingBlock, Modal, Segmented, cx } from '../components/ui'
import { useToast } from '../components/Toast'
import { useAuth } from '../context/AuthContext'
import { useHousehold } from '../context/HouseholdContext'
import { appUrl, supabase } from '../lib/supabase'
import { toMessage } from '../lib/errors'
import { formatDateTime } from '../lib/dates'
import { formatCode, inviteLink } from '../lib/invite'
import { buildBackup, download, expensesCsv, lastExport, markExported } from '../lib/exportData'
import { categoryLabel } from '../lib/finance'
import { allItems, CAT_KINDS, type CatItem, type CatKind } from '../lib/categories'
import { FONT_SCALES, THEMES, readAppearance, saveAppearance, type Appearance } from '../lib/appearance'
import { useHomeHero, photoToDataUrl, type HeroLayout, type PhotoFocus } from '../features/home/useHomeHero'
import { PET_SHOW, usePet } from '../features/pet/PetProvider'
import { onIntent, takeTabIntent, openSetting } from '../lib/intent'
import { disablePush, enablePush, generateVapidKeys, pushState, sendTestPush, type PushState } from '../lib/push'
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
              <p className="truncate text-[0.9375rem]">{m.display_name}</p>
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
      <p className="mb-4 text-sm leading-relaxed text-ink/75">每組邀請碼 7 天內有效、只能使用一次，最多同時 3 組。用不到的邀請碼可以撤銷。</p>
      <Button variant="secondary" className="mb-5" onClick={create} loading={creating}>
        <KeyRound className="size-4" /> 產生邀請碼
      </Button>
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

function ExportCard({ onDone }: { onDone: () => void }) {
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
        onDone()
        toast('已下載完整備份')
      } else {
        download(`art-of-adulting-expenses-${stamp}.csv`, expensesCsv(backup.tables.expenses ?? [], nameOf, categoryLabel, backup.tables.accounts ?? []), 'text/csv;charset=utf-8')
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
        <li>· 完整備份是一個 .json 檔，包含待辦、財務、採買、筆記、重要資訊、食譜、菜單、營養標準、健康、保險、成長計畫、感謝、紀念日、回憶文字、共同目標和研讀紀錄。</li>
        <li>· 只會包含共同資料和你自己的個人資料，另一半的個人資料請他自己備份。</li>
        <li>· 保單 PDF 和回憶照片不在備份檔裡，請另外保存（保單文件可以在保險頁下載）。</li>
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
              {Object.values(plan.childCounts).some(Boolean) && <li>· 新增的食譜會一起帶回食材、步驟；保單會帶回檢視項目；目標會帶回紀錄和步驟。</li>}
              {plan.partnerOnly > 0 && <li>· 有 {plan.partnerOnly} 筆是另一半寫的感謝、心得或成長計畫，請對方用自己的備份還原。</li>}
              {plan.documents > 0 && <li>· 保單文件和回憶照片不在備份檔裡，需要的話請重新上傳。</li>}
            </ul>
          </div>
        ) : null}
      </Modal>
    </section>
  )
}

function HomeHeroCard() {
  const { household } = useHousehold()
  const toast = useToast()
  const api = useHomeHero(household?.id)
  const [text, setText] = useState('')
  const [ref, setRef] = useState('')
  const [busy, setBusy] = useState('')
  const [synced, setSynced] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  if (api.loaded && !synced) {
    setSynced(true)
    setText(api.hero.verse_text)
    setRef(api.hero.verse_ref ?? '')
  }

  async function run(label: string, fn: () => Promise<void>, ok: string) {
    setBusy(label)
    try {
      await fn()
      toast(ok)
    } catch (e) {
      toast(toMessage(e), 'error')
    } finally {
      setBusy('')
    }
  }

  if (api.missing)
    return (
      <section>
        <p className="text-sm text-ink/70">資料庫還沒更新：請先在 Supabase 執行 phase11_home.sql。</p>
      </section>
    )

  const h = api.hero
  const dirty = text.trim() !== h.verse_text || ref.trim() !== (h.verse_ref ?? '')
  return (
    <section>
      <p className="mb-4 text-sm text-ink/75">首頁最上面的合照和經文，兩個人看到的一樣。</p>

      <div className="space-y-5">
        <div>
          <p className="mb-2 text-sm font-medium text-ink/80">合照</p>
          <div className="flex items-center gap-4">
            <div className="size-24 shrink-0 overflow-hidden rounded-2xl bg-paper">
              {h.photo && <img src={h.photo} alt="" className={cx('size-full object-cover', { top: 'object-top', center: 'object-center', bottom: 'object-bottom' }[h.photo_focus])} />}
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (f) void run('photo', async () => api.save({ photo: await photoToDataUrl(f) }), '照片換好了')
                }}
              />
              <Button variant="secondary" loading={busy === 'photo'} onClick={() => fileRef.current?.click()}>
                {h.photo ? '換一張' : '選擇照片'}
              </Button>
              {h.photo && (
                <Button variant="ghost" disabled={!!busy} onClick={() => void run('rm', () => api.save({ photo: null }), '已移除照片')}>
                  移除
                </Button>
              )}
            </div>
          </div>
          {h.photo && (
            <div className="mt-3">
              <p className="mb-1.5 text-xs text-ink/60">照片顯示哪個部分</p>
              <Segmented<PhotoFocus>
                label="照片顯示哪個部分"
                value={h.photo_focus}
                onChange={(v) => void run('focus', () => api.save({ photo_focus: v }), '已調整')}
                options={[
                  { value: 'top', label: '上面' },
                  { value: 'center', label: '中間' },
                  { value: 'bottom', label: '下面' },
                ]}
              />
            </div>
          )}
          <p className="mt-2 text-xs text-ink/55">照片會先在手機上縮小，也會去掉拍攝地點等資訊。</p>
        </div>

        <div>
          <p className="mb-2 text-sm font-medium text-ink/80">樣式</p>
          <Segmented<HeroLayout>
            label="樣式"
            value={h.layout}
            onChange={(v) => void run('layout', () => api.save({ layout: v }), '樣式已更換')}
            options={[
              { value: 'split', label: '左右並排' },
              { value: 'overlay', label: '照片滿版' },
            ]}
          />
          <p className="mt-1.5 text-xs text-ink/55">{h.layout === 'split' ? '左邊照片、右邊經文。' : '照片佔滿整張卡片，經文用白字疊在照片下方。'}</p>
        </div>

        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (!text.trim()) return toast('請輸入經文', 'error')
            void run('verse', () => api.save({ verse_text: text.trim().slice(0, 120), verse_ref: ref.trim().slice(0, 40) || null }), '經文已更新')
          }}
        >
          <Field label="經文" value={text} onChange={(e) => setText(e.target.value)} maxLength={120} placeholder="愛是永恆的" />
          <Field label="出處" value={ref} onChange={(e) => setRef(e.target.value)} maxLength={40} placeholder="林前13:8" />
          <Button type="submit" variant="secondary" loading={busy === 'verse'} disabled={!dirty}>
            儲存經文
          </Button>
        </form>
      </div>
    </section>
  )
}

function NotificationsCard() {
  const { household } = useHousehold()
  const toast = useToast()
  const [state, setState] = useState<PushState | null>(null)
  const [busy, setBusy] = useState(false)
  const [keys, setKeys] = useState<{ publicKey: string; privateKey: string } | null>(null)
  const refresh = useCallback(() => void pushState().then(setState).catch(() => setState('unsupported')), [])
  useEffect(refresh, [refresh])

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      toast(toMessage(e), 'error')
    } finally {
      setBusy(false)
      refresh()
    }
  }

  const copy = (t: string) =>
    void navigator.clipboard
      .writeText(t)
      .then(() => toast('已複製'))
      .catch(() => toast('無法複製，請長按選取', 'error'))

  return (
    <section>
      {state === null ? null : state === 'on' ? (
        <>
          <p className="mb-4 text-sm text-ink/75">這支手機已開啟通知。對方新增、修改或刪除共同的東西時，會通知你。</p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              loading={busy}
              onClick={() =>
                void run(async () => {
                  const ok = await sendTestPush()
                  toast(ok ? '已送出測試通知，幾秒內會收到' : '找不到這支手機的通知設定，請關閉再開啟一次', ok ? 'success' : 'error')
                })
              }
            >
              傳一則測試通知
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => void run(async () => (await disablePush(), toast('已關閉這支手機的通知')))}>
              關閉通知
            </Button>
          </div>
        </>
      ) : state === 'off' ? (
        <>
          <p className="mb-4 text-sm text-ink/75">開啟後，對方新增、修改或刪除共同的東西時，這支手機會收到通知。每支手機要各自開啟。</p>
          <Button loading={busy} onClick={() => household && void run(async () => (await enablePush(household.id), toast('通知已開啟')))}>
            開啟通知
          </Button>
        </>
      ) : state === 'needs-home-screen' ? (
        <p className="text-sm leading-relaxed text-ink/75">
          iPhone 要先把 App 加到主畫面才能收通知：用 Safari 按「分享」→「加入主畫面」，再從主畫面的圖示打開，回到這裡按「開啟通知」。
        </p>
      ) : state === 'denied' ? (
        <p className="text-sm leading-relaxed text-ink/75">之前拒絕過通知。要開啟的話，請到 iPhone「設定 → 通知」，找到「鳴日之心 家庭小窩」打開「允許通知」。</p>
      ) : state === 'unsupported' ? (
        <p className="text-sm text-ink/75">這個瀏覽器不支援通知。iPhone 需要 iOS 16.4 以上，並從主畫面打開 App。</p>
      ) : (
        <>
          <p className="mb-3 text-sm leading-relaxed text-ink/75">通知還沒設定好，需要先在 Supabase 完成一次設定。第一步是產生一組通知金鑰（只在這支手機上產生，不會傳到任何地方）。</p>
          {!keys ? (
            <Button variant="secondary" onClick={() => void generateVapidKeys().then(setKeys)}>
              產生通知金鑰
            </Button>
          ) : (
            <div className="space-y-3 rounded-xl border border-ink/15 bg-paper p-3.5 text-sm">
              {[
                { name: 'VAPID_PUBLIC_KEY', value: keys.publicKey, note: '公開金鑰' },
                { name: 'VAPID_PRIVATE_KEY', value: keys.privateKey, note: '私密金鑰：只貼到 Supabase，不要傳給別人' },
              ].map((k) => (
                <div key={k.name}>
                  <p className="text-xs text-ink/60">
                    {k.name} · {k.note}
                  </p>
                  <div className="mt-1 flex items-center gap-2">
                    <code className="min-w-0 flex-1 truncate rounded bg-cream px-2 py-1.5 text-xs">{k.value}</code>
                    <Button variant="secondary" className="min-h-9 shrink-0 px-3" onClick={() => copy(k.value)}>
                      <Copy className="size-3.5" /> 複製
                    </Button>
                  </div>
                </div>
              ))}
              <p className="text-xs text-ink/60">兩個都貼到 Supabase → Edge Functions → Secrets 後，這組金鑰就不需要了。離開這頁就會消失。</p>
            </div>
          )}
        </>
      )}
    </section>
  )
}

function AppearanceCard() {
  const pet = usePet()
  const [a, setA] = useState<Appearance>(readAppearance)
  const update = (patch: Partial<Appearance>) => {
    const next = { ...a, ...patch }
    setA(next)
    saveAppearance(next)
  }
  return (
    <section>
      <div className="space-y-4">
        <div>
          <p className="mb-2 text-sm font-medium text-ink/80">字體大小</p>
          <Segmented label="字體大小" value={a.font} onChange={(v) => update({ font: v })} options={FONT_SCALES} />
        </div>
        <div>
          <p className="mb-2 text-sm font-medium text-ink/80">顏色</p>
          <Segmented label="顏色" value={a.theme} onChange={(v) => update({ theme: v })} options={THEMES} />
        </div>
        <div>
          <p className="mb-2 text-sm font-medium text-ink/80">貓咪{pet.name}出現在</p>
          <Segmented label="貓咪出現在" value={pet.show} onChange={pet.setShow} options={PET_SHOW} />
        </div>
        <p className="text-xs text-ink/60">只會改這支手機，對方的手機可以自己設定。</p>
      </div>
    </section>
  )
}

function CategoriesCard() {
  const { household, categoryVersion, reloadCategories } = useHousehold()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<CatKind>('expense')
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [editLabel, setEditLabel] = useState('')
  const [newLabel, setNewLabel] = useState('')
  const [removing, setRemoving] = useState<CatItem | null>(null)
  const items = allItems(kind)
  void categoryVersion

  async function act(fn: () => PromiseLike<{ error: unknown } | void>, ok?: string) {
    if (!household) return
    setBusy(true)
    try {
      const r = await fn()
      if (r && r.error) throw r.error
      await reloadCategories()
      if (ok) toast(ok)
    } catch (e) {
      toast(toMessage(e), 'error')
    } finally {
      setBusy(false)
    }
  }

  /** 內建分類第一次修改時建立設定，之後更新 */
  const upsert = async (it: CatItem, patch: { label?: string; hidden?: boolean; position?: number }): Promise<{ error: unknown }> => {
    if (it.setting) return await supabase.from('category_settings').update(patch).eq('id', it.setting.id)
    return supabase.from('category_settings').insert({
      household_id: household!.id,
      kind,
      builtin: it.value,
      label: patch.label ?? it.label,
      hidden: patch.hidden ?? it.hidden,
      position: patch.position ?? it.position,
    })
  }

  const clean = (t: string) => t.trim().slice(0, 12)
  const dup = (label: string, except?: string) => items.some((i) => i.value !== except && i.label === label)

  function rename(it: CatItem) {
    const label = clean(editLabel)
    setEditing(null)
    if (!label || label === it.label) return
    if (dup(label, it.value)) return toast('已經有同名的分類了', 'error')
    void act(() => upsert(it, { label }))
  }

  function toggle(it: CatItem) {
    if (!it.hidden && items.filter((i) => !i.hidden).length <= 1) return toast('至少要留一個分類', 'error')
    void act(() => upsert(it, { hidden: !it.hidden }), it.hidden ? `已顯示「${it.label}」` : `已隱藏「${it.label}」`)
  }

  function move(i: number, dir: -1 | 1) {
    const a = items[i]
    const b = items[i + dir]
    if (!a || !b) return
    void act(async () => {
      const r1 = await upsert(a, { position: b.position })
      if (r1.error) return r1
      return upsert(b, { position: a.position })
    })
  }

  function add() {
    const label = clean(newLabel)
    if (!label) return
    if (dup(label)) return toast('已經有同名的分類了', 'error')
    const position = Math.min(1000, Math.max(0, ...items.map((i) => i.position)) + 10)
    void act(async () => {
      const r = await supabase.from('category_settings').insert({ household_id: household!.id, kind, label, position })
      if (!r.error) setNewLabel('')
      return r
    }, `已新增「${label}」`)
  }

  function restore(it: CatItem) {
    if (!it.setting) return
    void act(() => supabase.from('category_settings').delete().eq('id', it.setting!.id), '已還原成原本的設定')
  }

  async function remove() {
    const it = removing
    setRemoving(null)
    if (!it?.setting) return
    await act(() => supabase.from('category_settings').delete().eq('id', it.setting!.id), `已刪除「${it.label}」`)
  }

  const iconBtn = 'grid size-9 shrink-0 place-items-center rounded-full text-ink/65 hover:bg-ink/5 disabled:opacity-30'

  return (
    <section>
      <p className="mb-4 text-sm text-ink/75">新增、改名、隱藏或調整順序。改了之後兩個人看到的都一樣。</p>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        管理分類
      </Button>

      <Modal open={open} onClose={() => setOpen(false)} eyebrow="Categories" title="管理分類">
        <div className="space-y-4">
          <div className="overflow-x-auto">
            <Segmented label="分類種類" value={kind} onChange={(v) => { setKind(v); setEditing(null) }} options={CAT_KINDS} />
          </div>
          <ul className="divide-y divide-ink/10">
            {items.map((it, i) => (
              <li key={it.value} className="flex items-center gap-1 py-1.5">
                {editing === it.value ? (
                  <input
                    autoFocus
                    value={editLabel}
                    maxLength={12}
                    onChange={(e) => setEditLabel(e.target.value)}
                    onBlur={() => rename(it)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') rename(it)
                      if (e.key === 'Escape') setEditing(null)
                    }}
                    className="min-w-0 flex-1 rounded-lg border border-olive bg-paper px-2 py-1.5"
                    aria-label="分類名稱"
                  />
                ) : (
                  <div className={cx('min-w-0 flex-1', it.hidden && 'opacity-45')}>
                    <p className="truncate text-[0.9375rem]">{it.label}</p>
                    <p className="text-xs text-ink/55">
                      {it.defaultLabel === null ? '自訂' : it.label !== it.defaultLabel ? `原本：${it.defaultLabel}` : '內建'}
                      {it.hidden && ' · 已隱藏'}
                    </p>
                  </div>
                )}
                <button type="button" className={iconBtn} disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label={`把「${it.label}」往上移`}>
                  <ArrowUp className="size-4" />
                </button>
                <button type="button" className={iconBtn} disabled={busy || i === items.length - 1} onClick={() => move(i, 1)} aria-label={`把「${it.label}」往下移`}>
                  <ArrowDown className="size-4" />
                </button>
                <button type="button" className={iconBtn} disabled={busy} onClick={() => { setEditing(it.value); setEditLabel(it.label) }} aria-label={`改「${it.label}」的名稱`}>
                  <Pencil className="size-4" />
                </button>
                <button type="button" className={iconBtn} disabled={busy} onClick={() => toggle(it)} aria-label={it.hidden ? `顯示「${it.label}」` : `隱藏「${it.label}」`}>
                  {it.hidden ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
                {it.defaultLabel === null ? (
                  <button type="button" className={cx(iconBtn, 'text-clay')} disabled={busy} onClick={() => setRemoving(it)} aria-label={`刪除「${it.label}」`}>
                    <Trash2 className="size-4" />
                  </button>
                ) : (
                  <span className="size-9 shrink-0" />
                )}
              </li>
            ))}
          </ul>
          {items.some((i) => i.defaultLabel !== null && i.setting && (i.label !== i.defaultLabel || i.hidden)) && (
            <div className="flex flex-wrap gap-1.5">
              {items
                .filter((i) => i.defaultLabel !== null && i.setting && (i.label !== i.defaultLabel || i.hidden))
                .map((i) => (
                  <button key={i.value} type="button" disabled={busy} onClick={() => restore(i)} className="rounded-full border border-ink/15 px-2.5 py-1 text-xs text-ink/70">
                    還原「{i.defaultLabel}」
                  </button>
                ))}
            </div>
          )}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              add()
            }}
          >
            <input
              value={newLabel}
              maxLength={12}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="新增分類，例如：寵物"
              className="min-w-0 flex-1 rounded-xl border border-ink/15 bg-paper px-3 py-2.5 placeholder:text-ink/45 focus:border-olive focus:outline-none"
              aria-label="新增分類名稱"
            />
            <Button type="submit" disabled={busy || !newLabel.trim()}>
              <Plus className="size-4" /> 新增
            </Button>
          </form>
          <p className="text-xs leading-relaxed text-ink/60">隱藏的分類不會出現在選單裡，但舊資料還是會顯示原本的分類。刪除自訂分類時，用到它的資料會改成「其他」。</p>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!removing}
        title={`刪除「${removing?.label ?? ''}」？`}
        message="用到這個分類的資料會改成「其他」（待辦會變成未分類，這個分類的預算會一起刪除）。"
        confirmLabel="刪除"
        danger
        loading={busy}
        onConfirm={() => void remove()}
        onCancel={() => setRemoving(null)}
      />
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

/** 一列一列的設定，點開才看內容 */
function Fold({ title, summary, warn, tour, defaultOpen = false, children }: { title: string; summary: string; warn?: boolean; tour?: string; defaultOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen)
  // 打開過就留著，收合時不會丟掉打到一半的內容
  const [opened, setOpened] = useState(defaultOpen)
  // 從首頁、通知點過來時自動打開
  useEffect(() => {
    if (!tour) return
    const on = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== tour) return
      setOpened(true)
      setOpen(true)
    }
    window.addEventListener('aoa:open-setting', on)
    return () => window.removeEventListener('aoa:open-setting', on)
  }, [tour])
  return (
    <section data-tour={tour} className="scroll-mt-20 border-b hairline">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => {
            setOpened(true)
            setOpen((v) => !v)
          }}
          className="flex min-h-16 w-full items-center gap-3 py-3 text-left"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-[1rem] font-medium">{title}</span>
            <span className={cx('block truncate text-xs', warn ? 'text-clay' : 'text-ink/60')}>{summary}</span>
          </span>
          <ChevronDown className={cx('size-4 shrink-0 text-ink/50 transition-transform', open && 'rotate-180')} aria-hidden />
        </button>
      </h2>
      {opened && (
        <div hidden={!open} className="pb-7 pt-2">
          {children}
        </div>
      )}
    </section>
  )
}

export function SettingsPage() {
  const { profile, household, members } = useHousehold()
  const [, refresh] = useState(0)
  // 從首頁點「放一張合照」「備份一下」過來時，直接打開那一區
  useEffect(() => {
    const go = () => {
      const tab = takeTabIntent('settings', ['home-hero', 'backup'] as const)
      if (tab) openSetting(tab)
    }
    go()
    return onIntent('settings', go)
  }, [])
  const joined = members.length >= 2
  const last = lastExport()
  const days = last ? Math.floor((Date.now() - new Date(last).getTime()) / 86400000) : null
  return (
    <div>
      <h1 className="sr-only">帳號與家庭</h1>
      <div className="mx-auto max-w-2xl border-t hairline">
        <Fold title="我的資料" summary={profile?.display_name ?? '名字、Email'}>
          <ProfileCard />
        </Fold>
        <Fold title="我們的家" summary={`${household?.name ?? ''} · ${members.length} 人`}>
          <HouseholdCard />
        </Fold>
        <Fold title="邀請另一半" summary={joined ? '兩個人都加入了' : '產生邀請碼，傳給對方'} tour="invite" defaultOpen={!joined}>
          <InvitationsCard />
        </Fold>
        <Fold title="通知" summary="對方更新共同的東西時，這支手機會收到" tour="notify">
          <NotificationsCard />
        </Fold>
        <Fold title="外觀" summary="字體大小、淺色或深色、貓咪" tour="appearance">
          <AppearanceCard />
        </Fold>
        <Fold title="首頁照片與經文" summary="首頁最上面的合照和經文" tour="home-hero">
          <HomeHeroCard />
        </Fold>
        <Fold title="分類" summary="支出、待辦、採買、筆記、食譜的分類" tour="categories">
          <CategoriesCard />
        </Fold>
        <Fold title="匯出與備份" summary={days === null ? '這台裝置還沒有備份過' : days === 0 ? '今天備份過' : `${days} 天前備份過`} warn={days === null || days > 30} tour="backup">
          <ExportCard onDone={() => refresh((n) => n + 1)} />
        </Fold>
        <Fold title="從備份還原" summary="把缺少的資料補回來" tour="restore">
          <RestoreCard />
        </Fold>
        <Fold title="帳號安全" summary="改密碼、登出">
          <AccountCard />
        </Fold>
        <section data-tour="guide" className="border-b hairline">
          <button type="button" onClick={() => window.dispatchEvent(new Event('aoa:tour'))} className="flex min-h-16 w-full items-center gap-3 py-3 text-left">
            <span className="min-w-0 flex-1">
              <span className="block text-[1rem] font-medium">使用導覽</span>
              <span className="block text-xs text-ink/60">再看一次各頁面的功能介紹</span>
            </span>
            <Play className="size-4 shrink-0 text-ink/50" aria-hidden />
          </button>
        </section>
      </div>
      <div className="mt-8">
        <OfflineStatus />
      </div>
    </div>
  )
}
