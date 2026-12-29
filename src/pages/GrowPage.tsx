import { useEffect, useState, type FormEvent } from 'react'
import { ExternalLink, Lock, Pencil, Plus, Sprout, Trash2, Users, X } from 'lucide-react'
import { Badge, Button, ConfirmDialog, EmptyState, ErrorState, Field, LoadingBlock, Modal, Segmented, SelectField, TextArea, cx } from '../components/ui'
import { useToast } from '../components/Toast'
import { useAuth } from '../context/AuthContext'
import { useHousehold } from '../context/HouseholdContext'
import { toMessage } from '../lib/errors'
import { formatDateTime, formatShort, todayISO } from '../lib/dates'
import { PROGRESS, type GratitudeKind, RESOURCE_KINDS, lines, monthName, monthStart, prevMonthStart, type GrowthPlan, type Progress, type Quality, type ResourceKind } from '../lib/grow'
import type { Visibility } from '../lib/types'
import { useGrow, type GrowApi } from '../features/grow/useGrow'
import { useHit } from '../lib/hit'
import { onIntent, takeTabIntent } from '../lib/intent'
import { useMemories } from '../features/grow/useMemories'
import { MemoriesTab } from '../features/grow/MemoriesTab'
import { useGoals } from '../features/grow/useGoals'
import { GoalsTab } from '../features/grow/GoalsTab'

type Tab = 'month' | 'goals' | 'thanks' | 'memories' | 'study'
type StudyTab = 'qualities' | 'resources'

const visOptions = [
  { value: 'personal' as Visibility, label: '只有我', icon: <Lock className="size-3.5" /> },
  { value: 'shared' as Visibility, label: '分享給對方', icon: <Users className="size-3.5" /> },
]

/* ---------------- 這個月 ---------------- */

function PlanForm({ plan, month, api, onDone }: { plan?: GrowthPlan; month: string; api: GrowApi; onDone: () => void }) {
  const toast = useToast()
  const [weak, setWeak] = useState(plan?.weaknesses ?? '')
  const [qid, setQid] = useState<string>(plan?.quality_id ?? '')
  const [custom, setCustom] = useState(plan && !plan.quality_id ? plan.quality_title : '')
  const [goal, setGoal] = useState(plan?.goal ?? '')
  const [vis, setVis] = useState<Visibility>(plan?.visibility ?? 'personal')
  const [saving, setSaving] = useState(false)
  const picked = api.qualities.find((q) => q.id === qid)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const title = (picked?.title ?? custom).trim()
    if (!title) return toast('請選一個這個月想培養的特質。', 'error')
    setSaving(true)
    try {
      await api.savePlan(plan, month, {
        weaknesses: weak.trim().slice(0, 2000) || null,
        quality_id: picked?.id ?? null,
        quality_title: title.slice(0, 40),
        goal: goal.trim().slice(0, 1000) || null,
        visibility: vis,
      })
      toast(plan ? '已更新' : `這個月一起加油：${title}`)
      onDone()
    } catch (e2) {
      toast(toMessage(e2), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-7" noValidate>
      <div>
        <p className="mb-1.5 flex items-baseline gap-2 font-medium">
          <span className="font-sans font-semibold tabular-nums text-xl text-wood">1</span> 我想改進的地方
        </p>
        <TextArea label="寫下自己的弱點" value={weak} onChange={(e) => setWeak(e.target.value)} maxLength={2000} rows={4} placeholder="例如：累的時候說話比較衝、容易拖延、不太會表達感謝…" />
      </div>

      <div>
        <p className="mb-2 flex items-baseline gap-2 font-medium">
          <span className="font-sans font-semibold tabular-nums text-xl text-wood">2</span> 這個月要培養的特質
        </p>
        <div className="flex flex-wrap gap-2">
          {api.qualities.map((q) => (
            <button
              key={q.id}
              type="button"
              onClick={() => {
                setQid(q.id)
                setCustom('')
              }}
              aria-pressed={qid === q.id}
              className={cx('min-h-10 rounded-full border px-3.5 text-[0.9375rem]', qid === q.id ? 'border-olive bg-olive text-cream' : 'border-ink/15 bg-paper hover:border-olive')}
            >
              {q.title}
            </button>
          ))}
        </div>
        <div className="mt-2">
          <Field
            label="或自己寫"
            value={custom}
            onChange={(e) => {
              setCustom(e.target.value)
              if (e.target.value) setQid('')
            }}
            maxLength={40}
            placeholder="例如：溫和、勤奮"
          />
        </div>
      </div>

      <div>
        <p className="mb-1.5 flex items-baseline gap-2 font-medium">
          <span className="font-sans font-semibold tabular-nums text-xl text-wood">3</span> 具體想怎麼做（選填）
        </p>
        <TextArea
          label="這個月的小目標"
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          maxLength={1000}
          rows={3}
          placeholder={lines(picked?.practice)[0] ? `例如：${lines(picked?.practice)[0]}` : '例如：生氣時先停 10 秒再說話'}
        />
      </div>

      <div className="space-y-1.5">
        <p className="text-sm font-medium text-ink/80">誰看得到</p>
        <Segmented<Visibility> label="誰看得到" value={vis} onChange={setVis} options={visOptions} />
        <p className="text-xs text-ink/65">{vis === 'personal' ? '只有你看得到，包括弱點和回顧。' : '另一半會看到這整份計畫（包括弱點和回顧），但不能修改。'}</p>
      </div>

      <div className="flex gap-2">
        <Button type="submit" loading={saving}>
          {plan ? '儲存' : '開始這個月'}
        </Button>
        {plan && (
          <Button variant="secondary" onClick={onDone}>
            取消
          </Button>
        )}
      </div>
    </form>
  )
}

function ReviewCard({ plan, api, title, onDone, onCancel }: { plan: GrowthPlan; api: GrowApi; title: string; onDone?: () => void; onCancel?: () => void }) {
  const toast = useToast()
  const [progress, setProgress] = useState<Progress | null>(plan.review_progress)
  const [note, setNote] = useState(plan.review_note ?? '')
  const [saving, setSaving] = useState(false)

  async function save() {
    if (!progress) return toast('先選一個最接近的感覺。', 'error')
    setSaving(true)
    try {
      await api.reviewPlan(plan.id, progress, note.trim().slice(0, 2000) || null)
      toast(plan.review_progress ? '回顧已更新' : '回顧完成，辛苦了！記錄在「我的計畫」裡。')
      onDone?.()
    } catch (e) {
      toast(toMessage(e), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section aria-label="回顧" className="rounded-2xl border border-olive/30 bg-paper p-5">
      <p className="eyebrow">Look back · 回顧</p>
      <p className="mt-1.5 text-[1.0625rem] font-medium">{title}</p>
      <p className="mt-1 text-[0.9375rem] text-ink/80">
        你想培養「<span className="font-medium text-olive">{plan.quality_title}</span>」
      </p>
      {plan.weaknesses && <p className="mt-2 whitespace-pre-line rounded-lg bg-cream px-3 py-2 text-sm text-ink/80">當時寫下的弱點：{plan.weaknesses}</p>}
      {plan.goal && <p className="mt-2 text-sm text-ink/75">小目標：{plan.goal}</p>}
      <p className="mb-2 mt-5 text-sm font-medium text-ink/80">這一個月，你覺得…</p>
      <div className="flex flex-wrap gap-2">
        {PROGRESS.map((p) => (
          <button
            key={p.value}
            type="button"
            onClick={() => setProgress(p.value)}
            aria-pressed={progress === p.value}
            className={cx('min-h-11 rounded-full border px-4 text-[0.9375rem]', progress === p.value ? 'border-olive bg-olive text-cream' : 'border-ink/15 bg-cream hover:border-olive')}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="mt-4">
        <TextArea label="有什麼改變？下個月想繼續或換一個方向？" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} rows={4} />
      </div>
      <div className="mt-3 flex gap-2">
        <Button onClick={() => void save()} loading={saving}>
          {plan.review_progress ? '儲存' : '完成回顧'}
        </Button>
        {onCancel && (
          <Button variant="secondary" onClick={onCancel} disabled={saving}>
            取消
          </Button>
        )}
      </div>
    </section>
  )
}

function MonthTab({ api }: { api: GrowApi }) {
  const { user } = useAuth()
  const { nameOf, members } = useHousehold()
  const partners = members.filter((m) => m.user_id !== user?.id)
  const [editing, setEditing] = useState(false)
  const [seeding, setSeeding] = useState(false)
  const [revising, setRevising] = useState(false)
  const toast = useToast()
  const month = monthStart()
  const prev = prevMonthStart(month)
  const day = new Date().getDate()
  const mine = api.plans.filter((p) => p.owner_id === user?.id)
  const current = mine.find((p) => p.month === month)
  const last = mine.find((p) => p.month === prev && !p.review_progress)
  const reviewNow = current && ((!current.review_progress && day >= 25) || revising)
  const others = api.plans.filter((p) => p.owner_id !== user?.id && p.month === month)
  const history = mine.filter((p) => p.month < month)

  return (
    <div className="space-y-10">
      {last && <ReviewCard plan={last} api={api} title={`${monthName(prev)}結束了`} />}

      <section aria-label="這個月">
        <p className="eyebrow mb-1">{monthName(month)} · This month</p>
        <h2 className="mb-3 text-lg font-semibold">我的計畫</h2>
        {api.qualities.length === 0 && !current && (
          <div className="mb-5 rounded-xl border border-dashed border-ink/20 p-4 text-sm text-ink/75">
            特質庫還是空的，可以先加入建議的 10 個特質，再從裡面挑。
            <Button
              variant="secondary"
              className="mt-3 min-h-9 px-3"
              loading={seeding}
              onClick={() => {
                setSeeding(true)
                void api
                  .seedQualities()
                  .then(() => toast('已加入 10 個特質'))
                  .catch((e) => toast(toMessage(e), 'error'))
                  .finally(() => setSeeding(false))
              }}
            >
              <Sprout className="size-4" /> 加入建議的特質
            </Button>
          </div>
        )}
        {!current || editing ? (
          <PlanForm plan={current} month={month} api={api} onDone={() => setEditing(false)} />
        ) : (
          <div data-hit={`growth_plans:${current.id}`} className="border-y hairline py-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm text-ink/70">這個月要培養</p>
                <p className="mt-1 font-serif text-[2.125rem] font-semibold leading-tight">{current.quality_title}</p>
              </div>
              <button type="button" onClick={() => setEditing(true)} className="inline-flex min-h-9 shrink-0 items-center gap-1 text-sm text-olive">
                <Pencil className="size-3.5" /> 修改
              </button>
            </div>
            {current.goal && <p className="mt-3 whitespace-pre-line text-[1rem] leading-relaxed">{current.goal}</p>}
            {current.weaknesses && (
              <div className="mt-4 rounded-lg bg-paper px-3.5 py-3">
                <p className="flex items-center gap-1 text-xs text-ink/65">
                  {current.visibility === 'personal' ? <Lock className="size-3" /> : <Users className="size-3" />} 我想改進的地方
                </p>
                <p className="mt-1 whitespace-pre-line text-[0.9375rem] text-ink/80">{current.weaknesses}</p>
              </div>
            )}
            {current.quality_id && (
              <p className="mt-4 text-sm text-ink/70">
                到「特質庫」可以看「{current.quality_title}」的經文、討論問題和研讀資料。
              </p>
            )}
            {current.review_progress && !revising ? (
              <div className="mt-4 rounded-lg border border-olive/25 bg-paper px-3.5 py-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-2 text-xs text-ink/65">
                    這個月的回顧 <Badge tone="shared">{PROGRESS.find((x) => x.value === current.review_progress)?.label}</Badge>
                  </p>
                  <button type="button" onClick={() => setRevising(true)} className="inline-flex min-h-8 items-center gap-1 text-xs text-olive">
                    <Pencil className="size-3" /> 修改
                  </button>
                </div>
                {current.review_note && <p className="mt-1.5 whitespace-pre-line text-[0.9375rem] text-ink/80">{current.review_note}</p>}
              </div>
            ) : (
              !reviewNow && <p className="mt-3 text-xs text-ink/60">每月 25 號之後，這裡會出現回顧；下個月一開始也會提醒你回顧。</p>
            )}
          </div>
        )}
      </section>

      {reviewNow && current && (
        <ReviewCard
          key={current.review_progress ?? 'new'}
          plan={current}
          api={api}
          title={revising ? `修改${monthName(month)}的回顧` : `${monthName(month)}快結束了`}
          onDone={() => setRevising(false)}
          onCancel={revising ? () => setRevising(false) : undefined}
        />
      )}

      {(others.length > 0 || partners.length > 0) && (
        <section aria-label="另一半的計畫">
          <p className="eyebrow mb-1">Together</p>
          <h2 className="mb-3 text-lg font-semibold">{partners.length === 1 ? `${nameOf(partners[0].user_id)} 的計畫` : '對方的計畫'}</h2>
          {/* 每個人各寫一份：對方還沒寫（或設成只有自己看得到）時顯示提示 */}
          {partners
            .filter((m) => !others.some((p) => p.owner_id === m.user_id))
            .map((m) => (
              <div key={m.user_id} className="mb-3 rounded-xl border border-dashed border-ink/20 px-4 py-5 text-center">
                <p className="text-[0.9375rem] text-ink/75">{nameOf(m.user_id)} 還沒寫這個月的計畫</p>
                <p className="mt-1 text-xs text-ink/55">每個人用自己的帳號，在「成長 → 這個月」寫自己的一份。設成「只有我」的計畫這裡不會顯示。</p>
              </div>
            ))}
          <ul className="space-y-3">
            {others.map((p) => (
              <li key={p.id} data-hit={`growth_plans:${p.id}`} className="rounded-xl border border-ink/10 bg-paper p-4">
                <p className="text-xs text-ink/65">{nameOf(p.owner_id)} 這個月在培養</p>
                <p className="mt-0.5 text-[1.125rem] font-medium">{p.quality_title}</p>
                {p.goal && <p className="mt-1 text-sm text-ink/80">{p.goal}</p>}
                {p.weaknesses && <p className="mt-2 text-sm text-ink/72">想改進：{p.weaknesses}</p>}
                {p.review_progress && (
                  <div className="mt-3 border-t hairline pt-2.5">
                    <p className="flex items-center gap-2 text-xs text-ink/65">
                      這個月的回顧 <Badge tone="shared">{PROGRESS.find((x) => x.value === p.review_progress)?.label}</Badge>
                    </p>
                    {p.review_note && <p className="mt-1 whitespace-pre-line text-sm text-ink/80">{p.review_note}</p>}
                  </div>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-ink/60">用鼓勵代替提醒：看到對方有在努力，說一句「我有感覺到」就很夠了。</p>
        </section>
      )}

      {history.length > 0 && (
        <section aria-label="過去的月份">
          <p className="eyebrow mb-3">Looking back · 一路走來</p>
          <ol className="border-t hairline">
            {history.map((p) => (
              <li key={p.id} data-hit={`growth_plans:${p.id}`} className="flex gap-4 border-b hairline py-3">
                <span className="w-20 shrink-0 text-sm text-ink/70">{monthName(p.month).replace(' 年 ', '/').replace(' 月', '')}</span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-[0.9375rem]">
                    {p.quality_title}
                    {p.review_progress && <Badge tone="shared">{PROGRESS.find((x) => x.value === p.review_progress)?.label}</Badge>}
                    {!p.review_progress && <span className="text-xs text-ink/55">還沒回顧</span>}
                  </p>
                  {p.review_note && <p className="mt-1 whitespace-pre-line text-sm text-ink/75">{p.review_note}</p>}
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  )
}

/* ---------------- 感謝 ---------------- */

function ThanksTab({ api }: { api: GrowApi }) {
  const { user } = useAuth()
  const { members, nameOf } = useHousehold()
  const toast = useToast()
  const partner = members.find((m) => m.user_id !== user?.id)
  const partnerName = partner?.display_name ?? '對方'
  const [kind, setKind] = useState<GratitudeKind>('jehovah')
  const [text, setText] = useState('')
  const [date, setDate] = useState(todayISO())
  const [vis, setVis] = useState<Visibility>('personal')
  const [saving, setSaving] = useState(false)
  const [filter, setFilter] = useState<'all' | GratitudeKind>('all')
  useHit('gratitude_entries', () => setFilter('all'))

  // 感謝對方預設分享給對方；感謝耶和華預設只有自己
  const pickKind = (k: GratitudeKind) => {
    setKind(k)
    setVis(k === 'partner' ? 'shared' : 'personal')
  }

  async function add(e: FormEvent) {
    e.preventDefault()
    const body = text.trim()
    if (!body) return
    setSaving(true)
    try {
      await api.addGratitude(kind, body.slice(0, 500), date || todayISO(), vis)
      setText('')
      toast(kind === 'partner' && vis === 'shared' ? `已分享給 ${partnerName}` : '記下來了')
    } catch (err) {
      toast(toMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  const month = todayISO().slice(0, 7)
  const mineThisMonth = api.gratitude.filter((g) => g.owner_id === user?.id && g.entry_date.startsWith(month)).length
  const list = api.gratitude.filter((g) => filter === 'all' || g.kind === filter)
  const groups: [string, typeof list][] = []
  for (const g of list) {
    const last = groups[groups.length - 1]
    if (last && last[0] === g.entry_date) last[1].push(g)
    else groups.push([g.entry_date, [g]])
  }
  const label = (g: (typeof list)[number]) => {
    const mine = g.owner_id === user?.id
    if (g.kind === 'jehovah') return mine ? '感謝耶和華' : `${nameOf(g.owner_id)} 感謝耶和華`
    return mine ? `感謝 ${partnerName}` : `${nameOf(g.owner_id)} 感謝你`
  }

  return (
    <div className="space-y-8">
      <form onSubmit={add} className="space-y-4 rounded-2xl border border-ink/10 bg-paper p-4">
        <Segmented<GratitudeKind>
          label="感謝誰"
          value={kind}
          onChange={pickKind}
          options={[
            { value: 'jehovah', label: '感謝耶和華' },
            { value: 'partner', label: `感謝 ${partnerName}` },
          ]}
        />
        <TextArea
          label={kind === 'jehovah' ? '今天想感謝耶和華的事' : `今天想謝謝 ${partnerName} 的事`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={500}
          rows={3}
          placeholder={kind === 'jehovah' ? '例如：謝謝今天出門平安' : '例如：謝謝你下班還幫忙洗碗'}
        />
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="w-40">
            <Field label="日期" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <Segmented<Visibility> label="誰看得到" value={vis} onChange={setVis} options={visOptions} />
        </div>
        <Button type="submit" loading={saving} disabled={!text.trim()}>
          記下來
        </Button>
      </form>

      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-ink/70">這個月你記了 {mineThisMonth} 件感謝的事</p>
          <Segmented<'all' | GratitudeKind>
            label="篩選"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: '全部' },
              { value: 'jehovah', label: '耶和華' },
              { value: 'partner', label: '彼此' },
            ]}
          />
        </div>
        {list.length === 0 ? (
          <EmptyState title="還沒有感謝紀錄" en="Count your blessings" body="每天記一件小事就好，久了回頭看會很溫暖。" />
        ) : (
          <div className="space-y-5">
            {groups.map(([d, items]) => (
              <div key={d}>
                <p className="mb-1.5 border-b hairline pb-1 text-xs text-ink/65">{formatShort(d)}</p>
                <ul className="space-y-2">
                  {items.map((g) => (
                    <li key={g.id} data-hit={`gratitude_entries:${g.id}`} className={cx('rounded-xl border p-3', g.owner_id === user?.id ? 'border-ink/10 bg-paper' : 'border-olive/30 bg-olive/5')}>
                      <p className="flex items-center gap-1.5 text-xs text-ink/65">
                        {g.visibility === 'personal' ? <Lock className="size-3" /> : <Users className="size-3" />}
                        {label(g)}
                        {g.owner_id === user?.id && (
                          <button
                            type="button"
                            onClick={() => void api.removeGratitude(g.id).catch((e) => toast(toMessage(e), 'error'))}
                            className="ml-auto grid size-7 place-items-center text-ink/45 hover:text-clay"
                            aria-label="刪除"
                          >
                            <X className="size-3.5" />
                          </button>
                        )}
                      </p>
                      <p className="mt-1 whitespace-pre-line text-[0.9375rem] leading-relaxed">{g.body}</p>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

/* ---------------- 特質 ---------------- */

function QualityForm({ open, quality, api, onClose }: { open: boolean; quality: Quality | null; api: GrowApi; onClose: () => void }) {
  const toast = useToast()
  const [f, setF] = useState({ title: '', en_title: '', intro: '', scriptures: '', examples: '', questions: '', practice: '' })
  const [saving, setSaving] = useState(false)
  const [confirmDel, setConfirmDel] = useState(false)

  useEffect(() => {
    if (open)
      setF({
        title: quality?.title ?? '',
        en_title: quality?.en_title ?? '',
        intro: quality?.intro ?? '',
        scriptures: quality?.scriptures ?? '',
        examples: quality?.examples ?? '',
        questions: quality?.questions ?? '',
        practice: quality?.practice ?? '',
      })
  }, [open, quality])

  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }))
  const n = (s: string) => s.trim() || null

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!f.title.trim()) return toast('請輸入特質名稱。', 'error')
    setSaving(true)
    try {
      await api.saveQuality(quality?.id ?? null, {
        title: f.title.trim().slice(0, 40),
        en_title: n(f.en_title)?.slice(0, 40) ?? null,
        intro: n(f.intro),
        scriptures: n(f.scriptures),
        examples: n(f.examples),
        questions: n(f.questions),
        practice: n(f.practice),
      })
      toast('已儲存')
      onClose()
    } catch (e2) {
      toast(toMessage(e2), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Modal
        open={open && !confirmDel}
        onClose={onClose}
        eyebrow={quality ? 'Edit quality' : 'New quality'}
        title={quality ? '編輯特質' : '新增特質'}
        footer={
          <div className="flex items-center justify-between gap-2">
            {quality ? (
              <Button variant="ghost" className="px-3 text-clay hover:bg-clay/10" onClick={() => setConfirmDel(true)}>
                <Trash2 className="size-4" /> 刪除
              </Button>
            ) : (
              <span />
            )}
            <Button type="submit" form="quality-form" loading={saving}>
              儲存
            </Button>
          </div>
        }
      >
        <form id="quality-form" onSubmit={submit} className="space-y-5" noValidate>
          <div className="grid grid-cols-2 gap-3">
            <Field label="特質" value={f.title} onChange={(e) => set('title', e.target.value)} maxLength={40} />
            <Field label="英文（選填）" value={f.en_title} onChange={(e) => set('en_title', e.target.value)} maxLength={40} />
          </div>
          <TextArea label="簡短介紹" value={f.intro} onChange={(e) => set('intro', e.target.value)} maxLength={1000} placeholder="用自己的話寫" />
          <TextArea label="相關經文（一行一個出處）" value={f.scriptures} onChange={(e) => set('scriptures', e.target.value)} maxLength={1000} placeholder="例如：加拉太書 5:22" />
          <TextArea label="生活中的例子" value={f.examples} onChange={(e) => set('examples', e.target.value)} maxLength={2000} />
          <TextArea label="可以一起討論的問題（一行一題）" value={f.questions} onChange={(e) => set('questions', e.target.value)} maxLength={2000} />
          <TextArea label="實踐提醒（一行一項，會變成每週主題的提醒）" value={f.practice} onChange={(e) => set('practice', e.target.value)} maxLength={2000} />
        </form>
      </Modal>
      <ConfirmDialog
        open={confirmDel}
        title="刪除這個特質？"
        message={`「${quality?.title ?? ''}」的研讀心得也會一起刪除；研讀資料和每週主題會保留。`}
        confirmLabel="刪除"
        danger
        onConfirm={() =>
          void api
            .removeQuality(quality!.id)
            .then(() => {
              setConfirmDel(false)
              onClose()
            })
            .catch((e) => toast(toMessage(e), 'error'))
        }
        onCancel={() => setConfirmDel(false)}
      />
    </>
  )
}

function QualityDetail({ quality, api, onClose, onEdit }: { quality: Quality | null; api: GrowApi; onClose: () => void; onEdit: (q: Quality) => void }) {
  const { user } = useAuth()
  const { nameOf } = useHousehold()
  const toast = useToast()
  const [note, setNote] = useState('')
  const [vis, setVis] = useState<Visibility>('personal')
  const [saving, setSaving] = useState(false)
  const [editingNote, setEditingNote] = useState<string | null>(null)
  const [editBody, setEditBody] = useState('')
  const [editVis, setEditVis] = useState<Visibility>('personal')
  const [removingNote, setRemovingNote] = useState<string | null>(null)
  const [resForm, setResForm] = useState<{ open: boolean; resource: Resource | null }>({ open: false, resource: null })
  if (!quality) return null
  const res = api.resources.filter((r) => r.quality_id === quality.id)
  const notes = api.notes.filter((n) => n.quality_id === quality.id)
  const isCurrent = api.plans.some((p) => p.owner_id === user?.id && p.month === monthStart() && p.quality_id === quality.id)

  async function addNote(e: FormEvent) {
    e.preventDefault()
    if (!note.trim()) return
    setSaving(true)
    try {
      await api.addNote(quality!.id, note.trim().slice(0, 3000), vis)
      setNote('')
      toast('已記下心得')
    } catch (e2) {
      toast(toMessage(e2), 'error')
    } finally {
      setSaving(false)
    }
  }

  async function saveEdit(id: string, mine: boolean) {
    const n = api.notes.find((x) => x.id === id)
    if (!n || !editBody.trim()) return
    setSaving(true)
    try {
      await api.updateNote(id, editBody.trim().slice(0, 3000), mine ? editVis : n.visibility)
      setEditingNote(null)
      toast('已更新心得')
    } catch (e2) {
      toast(toMessage(e2), 'error')
    } finally {
      setSaving(false)
    }
  }

  const Block = ({ label, items, numbered }: { label: string; items: string[]; numbered?: boolean }) =>
    items.length ? (
      <section>
        <p className="eyebrow mb-2">{label}</p>
        <ul className="space-y-1.5">
          {items.map((t, i) => (
            <li key={i} className="flex gap-2.5 text-[1rem] leading-relaxed">
              <span className="w-5 shrink-0 font-sans font-semibold tabular-nums text-wood">{numbered ? i + 1 : '·'}</span>
              {t}
            </li>
          ))}
        </ul>
      </section>
    ) : null

  return (
    <>
    <Modal open={!!quality} onClose={onClose} eyebrow={quality.en_title ?? 'Quality'} title={quality.title}>
      <div className="space-y-7">
        <div className="flex items-center justify-between gap-2">
          {isCurrent ? <Badge tone="shared">這個月在培養</Badge> : <span />}
          <button type="button" onClick={() => onEdit(quality)} className="inline-flex min-h-9 items-center gap-1 text-sm text-olive">
            <Pencil className="size-3.5" /> 編輯
          </button>
        </div>
        {quality.intro && <p className="whitespace-pre-line text-[1rem] leading-relaxed text-ink/80">{quality.intro}</p>}
        <Block label="Scriptures · 相關經文" items={lines(quality.scriptures)} />
        {quality.examples && (
          <section>
            <p className="eyebrow mb-2">Examples · 生活中的例子</p>
            <p className="whitespace-pre-line text-[0.9375rem] leading-relaxed text-ink/80">{quality.examples}</p>
          </section>
        )}
        <Block label="Discuss · 一起討論" items={lines(quality.questions)} numbered />
        <Block label="Practice · 實踐提醒" items={lines(quality.practice)} />

        <section>
          <p className="eyebrow mb-2">Resources · 研讀資料</p>
          {res.length > 0 && (
            <ul className="mb-2 divide-y divide-ink/10 border-y hairline">
              {res.map((r) => (
                <ResourceItem key={r.id} r={r} api={api} onEdit={(x) => setResForm({ open: true, resource: x })} />
              ))}
            </ul>
          )}
          <button type="button" onClick={() => setResForm({ open: true, resource: null })} className="inline-flex min-h-9 items-center gap-1 text-sm text-olive">
            <Plus className="size-4" /> 加入這個特質的研讀資料
          </button>
        </section>

        <section>
          <p className="eyebrow mb-2">Notes · 研讀心得</p>
          {notes.length > 0 && (
            <ul className="mb-3 space-y-2.5">
              {notes.map((n) => (
                <li key={n.id} data-hit={`study_notes:${n.id}`} className="rounded-xl border border-ink/10 bg-paper p-3">
                  <p className="flex items-center gap-1.5 text-xs text-ink/65">
                    {n.visibility === 'personal' ? <Lock className="size-3" /> : <Users className="size-3" />}
                    {nameOf(n.owner_id)} · {formatDateTime(n.created_at)}
                    {(n.owner_id === user?.id || n.visibility === 'shared') && editingNote !== n.id && (
                      <span className="ml-auto flex">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNote(n.id)
                            setEditBody(n.body)
                            setEditVis(n.visibility)
                          }}
                          className="grid size-7 place-items-center text-ink/55 hover:text-olive"
                          aria-label="編輯心得"
                        >
                          <Pencil className="size-3.5" />
                        </button>
                        {n.owner_id === user?.id && (
                          <button type="button" onClick={() => setRemovingNote(n.id)} className="grid size-7 place-items-center text-ink/45 hover:text-clay" aria-label="刪除心得">
                            <X className="size-3.5" />
                          </button>
                        )}
                      </span>
                    )}
                  </p>
                  {editingNote === n.id ? (
                    <div className="mt-2 space-y-2">
                      <TextArea label="修改心得" value={editBody} onChange={(e) => setEditBody(e.target.value)} maxLength={3000} rows={5} />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {n.owner_id === user?.id ? <Segmented<Visibility> label="誰看得到" value={editVis} onChange={setEditVis} options={visOptions} /> : <span />}
                        <div className="flex gap-2">
                          <Button variant="secondary" onClick={() => setEditingNote(null)}>
                            取消
                          </Button>
                          <Button onClick={() => void saveEdit(n.id, n.owner_id === user?.id)} loading={saving} disabled={!editBody.trim()}>
                            儲存
                          </Button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-1 whitespace-pre-line text-[0.9375rem] leading-relaxed">{n.body}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
          <form onSubmit={addNote} className="space-y-2">
            <TextArea label="寫下我的想法" value={note} onChange={(e) => setNote(e.target.value)} maxLength={3000} rows={4} />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Segmented<Visibility> label="誰看得到" value={vis} onChange={setVis} options={visOptions} />
              <Button type="submit" loading={saving} disabled={!note.trim()}>
                儲存
              </Button>
            </div>
          </form>
        </section>
      </div>
    </Modal>
      <ResourceForm open={resForm.open} resource={resForm.resource} defaultQuality={quality.id} api={api} onClose={() => setResForm({ open: false, resource: null })} />
      <ConfirmDialog
        open={!!removingNote}
        title="刪除這則心得？"
        message="刪除後無法復原。"
        confirmLabel="刪除"
        danger
        onConfirm={() => {
          const id = removingNote
          setRemovingNote(null)
          if (id) void api.removeNote(id).then(() => toast('已刪除')).catch((e) => toast(toMessage(e), 'error'))
        }}
        onCancel={() => setRemovingNote(null)}
      />
    </>
  )
}

function QualitiesTab({ api, onOpen }: { api: GrowApi; onOpen: (q: Quality) => void }) {
  const toast = useToast()
  const [creating, setCreating] = useState(false)
  return (
    <section aria-label="特質庫">
      <div className="mb-4 flex justify-end gap-2">
        {api.qualities.length < 10 && (
          <Button variant="secondary" className="min-h-10 px-4" onClick={() => void api.seedQualities().then(() => toast('已加入建議的特質')).catch((e) => toast(toMessage(e), 'error'))}>
            <Sprout className="size-4" /> 加入建議的特質
          </Button>
        )}
        <Button className="min-h-10 px-4" onClick={() => setCreating(true)}>
          <Plus className="size-4" /> 新增
        </Button>
      </div>
      {api.qualities.length === 0 ? (
        <EmptyState title="特質庫還是空的" en="A library of good qualities" />
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {api.qualities.map((q) => {
            const count = api.notes.filter((n) => n.quality_id === q.id).length
            return (
              <li key={q.id}>
                <button type="button" onClick={() => onOpen(q)} className="block h-full w-full rounded-xl border border-ink/10 bg-paper p-4 text-left hover:border-olive/40">
                  <p className="text-[1.125rem] font-medium">{q.title}</p>
                  {q.en_title && <p className="font-serif text-sm italic text-olive">{q.en_title}</p>}
                  <p className="mt-2 text-xs text-ink/65">
                    {lines(q.scriptures).length} 個經文出處{count ? ` · ${count} 篇心得` : ''}
                  </p>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <QualityForm open={creating} quality={null} api={api} onClose={() => setCreating(false)} />
    </section>
  )
}

/* ---------------- 研讀資料 ---------------- */

type Resource = GrowApi['resources'][number]
const emptyRes = { title: '', url: '', source: '', kind: 'article' as ResourceKind, quality_id: '', note: '' }

/** 新增／編輯研讀資料（研讀資料分頁和特質頁共用） */
function ResourceForm({ open, resource, defaultQuality, api, onClose }: { open: boolean; resource: Resource | null; defaultQuality?: string; api: GrowApi; onClose: () => void }) {
  const toast = useToast()
  const [f, setF] = useState(emptyRes)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [lastOpen, setLastOpen] = useState(false)
  if (open !== lastOpen) {
    setLastOpen(open)
    if (open)
      setF(
        resource
          ? { title: resource.title, url: resource.url ?? '', source: resource.source ?? '', kind: resource.kind, quality_id: resource.quality_id ?? '', note: resource.note ?? '' }
          : { ...emptyRes, quality_id: defaultQuality ?? '' },
      )
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!f.title.trim()) return toast('請輸入標題。', 'error')
    const url = f.url.trim()
    if (url && !/^https:\/\//i.test(url)) return toast('連結要以 https:// 開頭。', 'error')
    setSaving(true)
    try {
      const input = {
        title: f.title.trim().slice(0, 120),
        url: url.slice(0, 500) || null,
        source: f.source.trim().slice(0, 120) || null,
        kind: f.kind,
        quality_id: f.quality_id || null,
        note: f.note.trim().slice(0, 1000) || null,
      }
      if (resource) await api.updateResource(resource.id, input)
      else await api.addResource(input)
      toast(resource ? '已更新' : '已加入研讀資料')
      onClose()
    } catch (e2) {
      toast(toMessage(e2), 'error')
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    if (!resource) return
    try {
      await api.removeResource(resource.id)
      toast('已刪除')
      setDeleting(false)
      onClose()
    } catch (e2) {
      toast(toMessage(e2), 'error')
    }
  }

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        eyebrow={resource ? 'Edit resource' : 'Add resource'}
        title={resource ? '編輯研讀資料' : '加入研讀資料'}
        footer={
          <>
            {resource && (
              <Button variant="ghost" onClick={() => setDeleting(true)} className="mr-auto text-clay!">
                <Trash2 className="size-4" /> 刪除
              </Button>
            )}
            <Button variant="secondary" onClick={onClose}>
              取消
            </Button>
            <Button type="submit" form="resource-form" loading={saving}>
              儲存
            </Button>
          </>
        }
      >
        <form id="resource-form" onSubmit={submit} className="space-y-4" noValidate>
          <Field label="標題" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={120} />
          <Field label="連結" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} inputMode="url" placeholder="https://www.jw.org/…（選填）" />
          <Field label="出處" value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} maxLength={120} placeholder="例如：《守望台》研讀版（選填）" />
          <div className="grid grid-cols-2 gap-3">
            <SelectField label="類型" value={f.kind} onChange={(v) => setF({ ...f, kind: v as ResourceKind })} options={RESOURCE_KINDS} />
            <SelectField label="相關特質" value={f.quality_id} onChange={(v) => setF({ ...f, quality_id: v })} options={[{ value: '', label: '不指定' }, ...api.qualities.map((q) => ({ value: q.id, label: q.title }))]} />
          </div>
          <TextArea label="自己的筆記" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} maxLength={1000} rows={6} placeholder="選填" />
        </form>
      </Modal>
      <ConfirmDialog open={deleting} title={`刪除「${resource?.title ?? ''}」？`} message="連同自己的筆記一起刪除，無法復原。" confirmLabel="刪除" danger onConfirm={() => void remove()} onCancel={() => setDeleting(false)} />
    </>
  )
}

/** 一筆研讀資料：點整列可以看完整筆記和編輯，連結另外點 */
function ResourceItem({ r, api, showQuality, onEdit }: { r: Resource; api: GrowApi; showQuality?: boolean; onEdit: (r: Resource) => void }) {
  return (
    <li data-hit={`study_resources:${r.id}`} className="flex items-start gap-2 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-xs text-ink/65">
          {RESOURCE_KINDS.find((k) => k.value === r.kind)?.label}
          {showQuality && r.quality_id && ` · ${api.qualities.find((q) => q.id === r.quality_id)?.title ?? ''}`}
        </p>
        {r.url ? (
          <a href={r.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[0.9375rem] text-olive underline-offset-2 hover:underline">
            {r.title} <ExternalLink className="size-3.5 shrink-0" />
          </a>
        ) : (
          <p className="text-[0.9375rem]">{r.title}</p>
        )}
        {r.source && <p className="text-xs text-ink/70">出處：{r.source}</p>}
        {r.note && <p className="mt-1.5 whitespace-pre-line rounded-lg bg-paper px-3 py-2 text-sm leading-relaxed text-ink/80">{r.note}</p>}
      </div>
      <button type="button" onClick={() => onEdit(r)} className="grid size-9 shrink-0 place-items-center rounded-full text-ink/55 hover:bg-ink/5" aria-label={`編輯「${r.title}」`}>
        <Pencil className="size-4" />
      </button>
    </li>
  )
}

function ResourcesTab({ api }: { api: GrowApi }) {
  const [form, setForm] = useState<{ open: boolean; resource: Resource | null }>({ open: false, resource: null })
  return (
    <section aria-label="研讀資料">
      <div className="mb-4 flex justify-end">
        <Button className="min-h-10 px-4" onClick={() => setForm({ open: true, resource: null })}>
          <Plus className="size-4" /> 加入資料
        </Button>
      </div>
      {api.resources.length === 0 ? (
        <EmptyState title="還沒有研讀資料" en="Study resources" body="把 JW.org 文章、影片連結或經文出處存在這裡，之後可以從特質頁直接打開。" />
      ) : (
        <ul className="divide-y divide-ink/10 border-y hairline">
          {api.resources.map((r) => (
            <ResourceItem key={r.id} r={r} api={api} showQuality onEdit={(x) => setForm({ open: true, resource: x })} />
          ))}
        </ul>
      )}
      <p className="mt-4 text-xs leading-relaxed text-ink/60">請保留原始連結與出處，筆記用自己的話整理，不要整段複製文章內容。按右邊的筆可以修改或刪除。</p>
      <ResourceForm open={form.open} resource={form.resource} api={api} onClose={() => setForm({ open: false, resource: null })} />
    </section>
  )
}

/* ---------------- 頁面 ---------------- */

export function GrowPage() {
  const { household } = useHousehold()
  const api = useGrow(household?.id)
  const memApi = useMemories(household?.id)
  const goalsApi = useGoals(household?.id)
  const [intent] = useState(() => takeTabIntent('grow', ['month', 'goals', 'thanks', 'memories', 'study', 'qualities', 'resources'] as const))
  const [tab, setTab] = useState<Tab>(intent === 'qualities' || intent === 'resources' ? 'study' : (intent ?? 'month'))
  const [study, setStudy] = useState<StudyTab>(intent === 'resources' ? 'resources' : 'qualities')
  useEffect(
    () =>
      onIntent('grow', () => {
        const t = takeTabIntent('grow', ['month', 'goals', 'thanks', 'memories', 'study', 'qualities', 'resources'] as const)
        if (!t) return
        if (t === 'qualities' || t === 'resources') {
          setTab('study')
          setStudy(t)
        } else setTab(t)
      }),
    [],
  )
  const [viewingId, setViewingId] = useState<string | null>(null)
  const [editing, setEditing] = useState<Quality | null>(null)
  const viewing = api.qualities.find((q) => q.id === viewingId) ?? null
  useHit('qualities', (h) => setViewingId(h.id))
  // 研讀心得寫在特質裡面：打開那個特質
  const [noteHit, setNoteHit] = useState<string | null>(null)
  useHit('study_notes', (h) => setNoteHit(h.id))
  useEffect(() => {
    const n = noteHit && api.notes.find((x) => x.id === noteHit)
    if (!n) return
    setViewingId(n.quality_id)
    setNoteHit(null)
  }, [noteHit, api.notes])

  if (api.loading) return <LoadingBlock />
  if (api.error) return <ErrorState message={api.error} onRetry={() => void api.reload()} />

  return (
    <div>
      <h1 className="sr-only">一起成長</h1>
      <div className="mb-6">
        <Segmented<Tab>
          label="成長"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'month', label: '這個月' },
            { value: 'goals', label: '目標' },
            { value: 'thanks', label: '感謝' },
            { value: 'memories', label: '回憶' },
            { value: 'study', label: '研讀' },
          ]}
        />
      </div>
      {tab === 'month' && <MonthTab api={api} />}
      {tab === 'goals' && <GoalsTab api={goalsApi} />}
      {tab === 'thanks' && <ThanksTab api={api} />}
      {tab === 'memories' && <MemoriesTab api={memApi} />}
      {tab === 'study' && (
        <>
          <div className="mb-5">
            <Segmented<StudyTab>
              label="研讀"
              value={study}
              onChange={setStudy}
              options={[
                { value: 'qualities', label: '特質庫' },
                { value: 'resources', label: '研讀資料' },
              ]}
            />
          </div>
          {study === 'qualities' ? <QualitiesTab api={api} onOpen={(q) => setViewingId(q.id)} /> : <ResourcesTab api={api} />}
        </>
      )}

      <QualityDetail
        quality={viewing}
        api={api}
        onClose={() => setViewingId(null)}
        onEdit={(q) => {
          setViewingId(null)
          setEditing(q)
        }}
      />
      <QualityForm open={!!editing} quality={editing} api={api} onClose={() => setEditing(null)} />
    </div>
  )
}
