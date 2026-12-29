import { useHit } from '../../lib/hit'
import { useMemo, useState, type FormEvent } from 'react'
import { Archive, Check, Lock, PartyPopper, Pencil, Plus, RotateCcw, Trash2, Users, X } from 'lucide-react'
import { Badge, Button, ConfirmDialog, EmptyState, ErrorState, Field, LoadingBlock, Modal, Segmented, TextArea, cx, hitArea } from '../../components/ui'
import { useToast } from '../../components/Toast'
import { useAuth } from '../../context/AuthContext'
import { useHousehold } from '../../context/HouseholdContext'
import { toMessage } from '../../lib/errors'
import { formatShort, todayISO } from '../../lib/dates'
import { money, parseAmount } from '../../lib/finance'
import { GOAL_KINDS, goalTarget, progressOf, quickActionLabel, type Goal, type GoalKind, type GoalProgress, type HabitPeriod } from '../../lib/goals'
import type { Visibility } from '../../lib/types'
import type { GoalsApi } from './useGoals'

const visOptions = [
  { value: 'shared' as Visibility, label: '共同', icon: <Users className="size-3.5" /> },
  { value: 'personal' as Visibility, label: '只有我', icon: <Lock className="size-3.5" /> },
]

export function ProgressBar({ p, className }: { p: GoalProgress; className?: string }) {
  return (
    <div className={cx('h-2 overflow-hidden rounded-full bg-ink/10', className)} role="progressbar" aria-valuenow={Math.round(p.ratio * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cx('h-full rounded-full transition-all', p.reached ? 'bg-sage' : 'bg-olive')} style={{ width: `${Math.round(p.ratio * 100)}%` }} />
    </div>
  )
}

/* ---------------- 新增／編輯目標 ---------------- */

function GoalForm({ open, goal, api, onClose, onSaved }: { open: boolean; goal: Goal | null; api: GoalsApi; onClose: () => void; onSaved: (id: string) => void }) {
  const toast = useToast()
  const [kind, setKind] = useState<GoalKind>('count')
  const [title, setTitle] = useState('')
  const [why, setWhy] = useState('')
  const [count, setCount] = useState('1')
  const [unit, setUnit] = useState('')
  const [amount, setAmount] = useState('')
  const [period, setPeriod] = useState<HabitPeriod>('week')
  const [times, setTimes] = useState('1')
  const [due, setDue] = useState('')
  const [vis, setVis] = useState<Visibility>('shared')
  const [stepsText, setStepsText] = useState('')
  const [saving, setSaving] = useState(false)
  const [lastOpen, setLastOpen] = useState(false)

  if (open !== lastOpen) {
    setLastOpen(open)
    if (open) {
      setKind(goal?.kind ?? 'count')
      setTitle(goal?.title ?? '')
      setWhy(goal?.why ?? '')
      setCount(String(goal?.target_count ?? 1))
      setUnit(goal?.unit ?? '')
      setAmount(goal?.target_amount ? String(goal.target_amount) : '')
      setPeriod(goal?.habit_period ?? 'week')
      setTimes(String(goal?.habit_times ?? 1))
      setDue(goal?.due_date ?? '')
      setVis(goal?.visibility ?? 'shared')
      setStepsText('')
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    const t = title.trim()
    if (!t) return toast('請輸入目標名稱', 'error')
    const n = (v: string) => Math.floor(Number(v.replace(/[^\d]/g, '')))
    const amt = parseAmount(amount)
    if (kind === 'count' && !(n(count) >= 1)) return toast('目標次數至少 1', 'error')
    if (kind === 'money' && !(amt && amt >= 1)) return toast('請輸入目標金額', 'error')
    if (kind === 'habit' && !(n(times) >= 1)) return toast('次數至少 1', 'error')
    setSaving(true)
    try {
      const id = await api.saveGoal(
        {
          kind,
          title: t.slice(0, 40),
          why: why.trim().slice(0, 300) || null,
          target_count: kind === 'count' ? Math.min(n(count), 10000) : null,
          unit: kind === 'count' ? unit.trim().slice(0, 6) || null : null,
          target_amount: kind === 'money' ? Math.min(amt ?? 0, 100000000) : null,
          habit_period: kind === 'habit' ? period : null,
          habit_times: kind === 'habit' ? Math.min(n(times), 100) : null,
          due_date: due || null,
          visibility: vis,
        },
        goal ?? undefined,
      )
      if (!goal) {
        for (const line of stepsText.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 30)) {
          await api.addStep(id, line.slice(0, 60))
        }
      }
      toast(goal ? '已更新' : '目標立好了，一起加油')
      onClose()
      if (!goal) onSaved(id)
    } catch (err) {
      toast(toMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  const hint = GOAL_KINDS.find((k) => k.value === kind)?.hint

  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose()}
      eyebrow="Goal"
      title={goal ? '編輯目標' : '立一個目標'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            取消
          </Button>
          <Button type="submit" form="goal-form" loading={saving}>
            儲存
          </Button>
        </>
      }
    >
      <form id="goal-form" onSubmit={save} className="space-y-4">
        {!goal && (
          <div>
            <p className="mb-2 text-sm font-medium text-ink/80">怎麼記錄進度</p>
            <Segmented<GoalKind> label="目標種類" value={kind} onChange={setKind} options={GOAL_KINDS} />
            {hint && <p className="mt-1.5 text-xs text-ink/60">{hint}</p>}
          </div>
        )}
        <Field label="目標" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={40} placeholder={kind === 'count' ? '例如：多 1 個聖經學生' : kind === 'money' ? '例如：蜜月基金' : kind === 'habit' ? '例如：一起散步' : '例如：婚禮前準備'} required />

        {kind === 'count' && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="目標次數" inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} />
            <Field label="單位（選填）" value={unit} onChange={(e) => setUnit(e.target.value)} maxLength={6} placeholder="個、次、本" />
          </div>
        )}
        {kind === 'money' && <Field label="目標金額" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="例如：100000" />}
        {kind === 'habit' && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="mb-1.5 text-sm font-medium text-ink/80">頻率</p>
              <Segmented<HabitPeriod> label="頻率" value={period} onChange={setPeriod} options={[{ value: 'week', label: '每週' }, { value: 'month', label: '每月' }]} />
            </div>
            <Field label="幾次" inputMode="numeric" value={times} onChange={(e) => setTimes(e.target.value)} />
          </div>
        )}

        <Field label="期限（選填）" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        <TextArea label="為什麼想做（選填）" value={why} onChange={(e) => setWhy(e.target.value)} maxLength={300} rows={2} placeholder="寫下動機，提醒自己為什麼開始" />
        {!goal && (
          <TextArea
            label="步驟（選填，一行一個）"
            value={stepsText}
            onChange={(e) => setStepsText(e.target.value)}
            rows={3}
            placeholder={'例如：\n傳道時留意有興趣的人\n安排回訪\n開始研讀'}
          />
        )}
        <div>
          <p className="mb-2 text-sm font-medium text-ink/80">誰看得到</p>
          <Segmented<Visibility> label="誰看得到" value={vis} onChange={setVis} options={visOptions} />
        </div>
      </form>
    </Modal>
  )
}

/* ---------------- 記錄一次 ---------------- */

function EntryForm({ goal, api, onClose, onReached }: { goal: Goal | null; api: GoalsApi; onClose: () => void; onReached: (g: Goal) => void }) {
  const toast = useToast()
  const [date, setDate] = useState(todayISO())
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [withdraw, setWithdraw] = useState(false)
  const [saving, setSaving] = useState(false)
  const [lastId, setLastId] = useState<string | null>(null)
  if ((goal?.id ?? null) !== lastId) {
    setLastId(goal?.id ?? null)
    setDate(todayISO())
    setAmount('')
    setNote('')
    setWithdraw(false)
  }
  if (!goal) return null

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!goal) return
    const amt = parseAmount(amount)
    if (goal.kind === 'money' && !(amt && amt >= 1)) return toast('請輸入金額', 'error')
    const before = progressOf(goal, api.entriesOf(goal.id), api.stepsOf(goal.id))
    setSaving(true)
    try {
      await api.addEntry(goal.id, {
        entry_date: date || todayISO(),
        amount: goal.kind === 'money' ? (withdraw ? -(amt ?? 0) : amt) : null,
        count: 1,
        note: note.trim().slice(0, 200) || null,
      })
      const delta = goal.kind === 'money' ? (withdraw ? -(amt ?? 0) : (amt ?? 0)) : 1
      onClose()
      if (!before.reached && before.value + delta >= before.target && goal.kind !== 'habit') onReached(goal)
      else toast(goal.kind === 'money' ? (withdraw ? '已記錄領出' : `存了 ${money(amt ?? 0)}，離目標更近了`) : goal.kind === 'habit' ? '打卡成功' : '記下來了')
    } catch (err) {
      toast(toMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      eyebrow={goal.title}
      title={goal.kind === 'money' ? '存一筆' : goal.kind === 'habit' ? '打卡' : `+1 ${goal.unit || '次'}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            取消
          </Button>
          <Button type="submit" form="entry-form" loading={saving}>
            記錄
          </Button>
        </>
      }
    >
      <form id="entry-form" onSubmit={save} className="space-y-4">
        {goal.kind === 'money' && (
          <>
            <Segmented<'in' | 'out'> label="存入或領出" value={withdraw ? 'out' : 'in'} onChange={(v) => setWithdraw(v === 'out')} options={[{ value: 'in', label: '存入' }, { value: 'out', label: '領出' }]} />
            <Field label="金額" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="例如：5000" autoFocus />
          </>
        )}
        <Field label="日期" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <Field
          label="備註（選填）"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={200}
          placeholder={goal.kind === 'count' ? '例如：邀了王弟兄一家來吃飯' : goal.kind === 'habit' ? '例如：河堤走了 40 分鐘' : '例如：年終獎金'}
        />
      </form>
    </Modal>
  )
}

/* ---------------- 目標詳細 ---------------- */

function GoalDetail({ goal, api, onClose, onEdit, onRecord }: { goal: Goal | null; api: GoalsApi; onClose: () => void; onEdit: (g: Goal) => void; onRecord: (g: Goal) => void }) {
  const toast = useToast()
  const { user } = useAuth()
  const { nameOf } = useHousehold()
  const [stepText, setStepText] = useState('')
  const [deleting, setDeleting] = useState(false)
  if (!goal) return null
  const entries = api.entriesOf(goal.id)
  const steps = api.stepsOf(goal.id)
  const p = progressOf(goal, entries, steps)
  const who = (id: string | null) => (id === user?.id ? '你' : nameOf(id))

  const act = async (fn: () => Promise<void>, ok?: string) => {
    try {
      await fn()
      if (ok) toast(ok)
    } catch (err) {
      toast(toMessage(err), 'error')
    }
  }

  async function addStep(e: FormEvent) {
    e.preventDefault()
    const t = stepText.trim()
    if (!t || !goal) return
    setStepText('')
    await act(() => api.addStep(goal.id, t.slice(0, 60)))
  }

  return (
    <>
      <Modal
        open
        onClose={onClose}
        eyebrow={goalTarget(goal)}
        title={goal.title}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleting(true)} className="mr-auto text-clay!">
              <Trash2 className="size-4" /> 刪除
            </Button>
            <Button variant="secondary" onClick={() => onEdit(goal)}>
              <Pencil className="size-4" /> 編輯
            </Button>
          </>
        }
      >
        <div className="space-y-6">
          <div>
            <div className="mb-2 flex items-end justify-between gap-3">
              <p className="text-xl font-semibold tabular-nums">{p.label}</p>
              <Badge tone={goal.visibility === 'shared' ? 'shared' : 'personal'}>{goal.visibility === 'shared' ? '共同' : '只有我'}</Badge>
            </div>
            <ProgressBar p={p} />
            <p className="mt-1.5 text-xs text-ink/65">
              {[p.sub, goal.due_date && `期限 ${formatShort(goal.due_date)}${goal.due_date.slice(0, 4) !== todayISO().slice(0, 4) ? ` ${goal.due_date.slice(0, 4)}` : ''}`].filter(Boolean).join(' · ')}
            </p>
            {goal.why && <p className="mt-3 rounded-xl bg-paper px-3.5 py-3 text-sm leading-relaxed text-ink/80">{goal.why}</p>}
          </div>

          {goal.status === 'active' && goal.kind !== 'steps' && (
            <Button onClick={() => onRecord(goal)} className="w-full">
              <Plus className="size-4" /> {quickActionLabel(goal)}
            </Button>
          )}

          <section>
            <p className="eyebrow mb-2">步驟</p>
            {steps.length > 0 && (
              <ul className="mb-2 divide-y divide-ink/10">
                {steps.map((s) => (
                  <li key={s.id} className="flex items-center gap-2 py-1.5">
                    <button
                      type="button"
                      onClick={() => void act(() => api.toggleStep(s))}
                      className={cx(hitArea, 'grid size-7 shrink-0 place-items-center rounded-md border', s.is_done ? 'border-olive bg-olive text-cream' : 'border-ink/30')}
                      aria-label={s.is_done ? `取消完成「${s.title}」` : `完成「${s.title}」`}
                    >
                      {s.is_done && <Check className="size-4" />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className={cx('text-[0.9375rem]', s.is_done && 'text-ink/50 line-through')}>{s.title}</p>
                      {s.is_done && s.done_by && <p className="text-xs text-ink/50">{who(s.done_by)} 完成</p>}
                    </div>
                    <button type="button" onClick={() => void act(() => api.removeStep(s))} className="grid size-8 place-items-center text-ink/45" aria-label={`刪除步驟「${s.title}」`}>
                      <X className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <form onSubmit={addStep} className="flex gap-2">
              <input
                value={stepText}
                onChange={(e) => setStepText(e.target.value)}
                maxLength={60}
                placeholder="加一個步驟"
                className="min-w-0 flex-1 rounded-xl border border-ink/15 bg-paper px-3 py-2.5 placeholder:text-ink/45 focus:border-olive focus:outline-none"
                aria-label="新步驟"
              />
              <Button type="submit" variant="secondary" disabled={!stepText.trim()}>
                加入
              </Button>
            </form>
          </section>

          {goal.kind !== 'steps' && (
            <section>
              <p className="eyebrow mb-2">紀錄 · {entries.length}</p>
              {entries.length === 0 ? (
                <p className="text-sm text-ink/60">還沒有紀錄。</p>
              ) : (
                <ul className="divide-y divide-ink/10">
                  {entries.slice(0, 50).map((e) => (
                    <li key={e.id} className="flex items-center gap-3 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm">
                          {goal.kind === 'money' ? (
                            <span className={cx('font-medium tabular-nums', (e.amount ?? 0) < 0 && 'text-clay')}>{(e.amount ?? 0) < 0 ? `領出 ${money(-(e.amount ?? 0))}` : `存入 ${money(e.amount ?? 0)}`}</span>
                          ) : (
                            <span className="font-medium">{goal.kind === 'habit' ? '打卡' : `+1 ${goal.unit || '次'}`}</span>
                          )}
                          {e.note && <span className="text-ink/75"> · {e.note}</span>}
                        </p>
                        <p className="text-xs text-ink/55">
                          {formatShort(e.entry_date)} · {who(e.created_by)}
                        </p>
                      </div>
                      <button type="button" onClick={() => void act(() => api.removeEntry(e), '已刪除這筆紀錄')} className="grid size-8 place-items-center text-ink/45" aria-label="刪除這筆紀錄">
                        <X className="size-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <div className="flex flex-wrap gap-2">
            {goal.status === 'active' ? (
              <>
                <Button variant="secondary" onClick={() => void act(() => api.setStatus(goal, 'done'), '恭喜完成！')}>
                  <PartyPopper className="size-4" /> 標記完成
                </Button>
                <Button variant="ghost" onClick={() => void act(() => api.setStatus(goal, 'archived'), '已封存')}>
                  <Archive className="size-4" /> 封存
                </Button>
              </>
            ) : (
              <Button variant="secondary" onClick={() => void act(() => api.setStatus(goal, 'active'), '已移回進行中')}>
                <RotateCcw className="size-4" /> 移回進行中
              </Button>
            )}
          </div>
          <p className="text-xs text-ink/50">
            {goal.owner_id === user?.id ? '你' : nameOf(goal.owner_id)} 在 {formatShort(goal.created_at.slice(0, 10))} 立下的目標
          </p>
        </div>
      </Modal>
      <ConfirmDialog
        open={deleting}
        title={`刪除「${goal.title}」？`}
        message="紀錄和步驟都會一起刪除，無法復原。想留著當回憶的話，可以改用「封存」。"
        confirmLabel="刪除"
        danger
        onConfirm={() =>
          void act(async () => {
            await api.removeGoal(goal)
            setDeleting(false)
            onClose()
          }, '已刪除')
        }
        onCancel={() => setDeleting(false)}
      />
    </>
  )
}

/* ---------------- 分頁 ---------------- */

export function GoalsTab({ api }: { api: GoalsApi }) {
  const [form, setForm] = useState<{ open: boolean; goal: Goal | null }>({ open: false, goal: null })
  const [viewingId, setViewingId] = useState<string | null>(null)
  const [recordingId, setRecordingId] = useState<string | null>(null)
  const [celebrate, setCelebrate] = useState<Goal | null>(null)
  const [showPast, setShowPast] = useState(false)
  const viewing = api.goals.find((g) => g.id === viewingId) ?? null
  const recording = api.goals.find((g) => g.id === recordingId) ?? null
  useHit('goals', () => setShowPast(true))
  const active = useMemo(() => api.goals.filter((g) => g.status === 'active'), [api.goals])
  const past = useMemo(() => api.goals.filter((g) => g.status !== 'active'), [api.goals])
  const toast = useToast()

  if (api.missing) return <ErrorState message="資料庫還沒更新：請先在 Supabase 執行 phase8_goals.sql。" />
  if (api.loading) return <LoadingBlock />
  if (api.error) return <ErrorState message={api.error} onRetry={() => void api.reload()} />

  const card = (g: Goal) => {
    const p = progressOf(g, api.entriesOf(g.id), api.stepsOf(g.id))
    return (
      <li key={g.id} data-hit={`goals:${g.id}`} className="rounded-2xl bg-paper p-4">
        <button type="button" onClick={() => setViewingId(g.id)} className="block w-full text-left">
          <div className="flex items-start justify-between gap-3">
            <p className="text-[0.9375rem] font-medium">
              {g.title}
              {g.visibility === 'personal' && <Lock className="ml-1 inline size-3.5 text-ink/50" aria-label="只有我" />}
            </p>
            <p className="shrink-0 text-sm font-semibold tabular-nums text-olive">{p.label}</p>
          </div>
          <ProgressBar p={p} className="mt-2.5" />
          {(p.sub || g.due_date) && (
            <p className="mt-1.5 text-xs text-ink/60">{[p.sub, g.due_date && `期限 ${formatShort(g.due_date)}`].filter(Boolean).join(' · ')}</p>
          )}
        </button>
        {g.status === 'active' && g.kind !== 'steps' && (
          <div className="mt-3">
            <Button variant="secondary" onClick={() => setRecordingId(g.id)} className="min-h-9! px-4">
              <Plus className="size-4" /> {quickActionLabel(g)}
            </Button>
          </div>
        )}
      </li>
    )
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold">共同目標</h2>
        <Button variant="ghost" onClick={() => setForm({ open: true, goal: null })}>
          <Plus className="size-4" /> 立目標
        </Button>
      </div>

      {active.length === 0 ? (
        <EmptyState
          title="還沒有目標"
          body="一起立個目標吧，例如多 1 個聖經學生、今年在家辦 3 次交往、存蜜月基金。"
          action={<Button onClick={() => setForm({ open: true, goal: null })}>立第一個目標</Button>}
        />
      ) : (
        <ul className="space-y-3">{active.map(card)}</ul>
      )}

      {past.length > 0 && (
        <div className="mt-8">
          <button type="button" onClick={() => setShowPast((v) => !v)} className="text-sm text-olive">
            {showPast ? '收起' : `看已完成和封存的目標（${past.length}）`}
          </button>
          {showPast && (
            <ul className="mt-3 space-y-3 opacity-80">
              {past.map((g) => (
                <li key={g.id} data-hit={`goals:${g.id}`} className="rounded-xl">
                  <button type="button" onClick={() => setViewingId(g.id)} className="flex w-full items-center justify-between gap-3 rounded-xl border border-ink/10 px-4 py-3 text-left">
                    <span className="min-w-0">
                      <span className="block truncate text-[0.9375rem]">{g.title}</span>
                      <span className="text-xs text-ink/55">{g.status === 'done' ? `${g.done_at ? formatShort(g.done_at.slice(0, 10)) + ' ' : ''}完成` : '已封存'}</span>
                    </span>
                    {g.status === 'done' && <PartyPopper className="size-4 shrink-0 text-olive" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <GoalForm open={form.open} goal={form.goal} api={api} onClose={() => setForm({ open: false, goal: null })} onSaved={(id) => setViewingId(id)} />
      {viewing && (
        <GoalDetail
          goal={viewing}
          api={api}
          onClose={() => setViewingId(null)}
          onEdit={(g) => {
            setViewingId(null)
            setForm({ open: true, goal: g })
          }}
          onRecord={(g) => setRecordingId(g.id)}
        />
      )}
      <EntryForm goal={recording} api={api} onClose={() => setRecordingId(null)} onReached={(g) => setCelebrate(g)} />

      <Modal
        open={!!celebrate}
        onClose={() => setCelebrate(null)}
        eyebrow="Goal reached"
        title="達成了！"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCelebrate(null)}>
              先不要
            </Button>
            <Button
              onClick={() => {
                const g = celebrate
                setCelebrate(null)
                if (g)
                  void api
                    .setStatus(g, 'done')
                    .then(() => toast('已標記完成'))
                    .catch((e) => toast(toMessage(e), 'error'))
              }}
            >
              標記完成
            </Button>
          </>
        }
      >
        <div className="py-2 text-center">
          <PartyPopper className="mx-auto mb-3 size-10 text-olive" />
          <p className="text-lg font-medium">「{celebrate?.title}」</p>
          <p className="mt-2 text-sm text-ink/70">你們做到了。要把它標記為完成嗎？之後還是可以在「已完成」裡看到所有紀錄。</p>
        </div>
      </Modal>
    </div>
  )
}
