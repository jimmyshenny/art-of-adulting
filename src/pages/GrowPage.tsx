import { useEffect, useState, type FormEvent } from 'react'
import { BookOpen, Check, ExternalLink, Lock, Pencil, Plus, Sprout, Trash2, Users, X } from 'lucide-react'
import { Badge, Button, ConfirmDialog, EmptyState, ErrorState, Field, LoadingBlock, Modal, Segmented, SelectField, TextArea, cx } from '../components/ui'
import { useToast } from '../components/Toast'
import { useAuth } from '../context/AuthContext'
import { useHousehold } from '../context/HouseholdContext'
import { toMessage } from '../lib/errors'
import { formatDateTime, formatShort, todayISO } from '../lib/dates'
import { weekDays, weekStart } from '../lib/cooking'
import { RESOURCE_KINDS, lines, type PracticeRecord, type Quality, type ResourceKind } from '../lib/grow'
import type { Visibility } from '../lib/types'
import { useGrow, type GrowApi } from '../features/grow/useGrow'

type Tab = 'week' | 'qualities' | 'resources'

const visOptions = [
  { value: 'personal' as Visibility, label: '只有我', icon: <Lock className="size-3.5" /> },
  { value: 'shared' as Visibility, label: '分享給對方', icon: <Users className="size-3.5" /> },
]

/* ---------------- 本週實踐 ---------------- */

function DayEditor({ date, record, api, onClose }: { date: string | null; record?: PracticeRecord; api: GrowApi; onClose: () => void }) {
  const toast = useToast()
  const [practiced, setPracticed] = useState(true)
  const [text, setText] = useState('')
  const [vis, setVis] = useState<Visibility>('personal')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!date) return
    setPracticed(record?.practiced ?? true)
    setText(record?.reflection ?? '')
    setVis(record?.visibility ?? 'personal')
  }, [date, record])

  async function save() {
    if (!date) return
    setSaving(true)
    try {
      await api.saveRecord(record, date, practiced, text.trim().slice(0, 1000) || null, vis)
      toast('記下來了')
      onClose()
    } catch (e) {
      toast(toMessage(e), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={!!date}
      onClose={onClose}
      eyebrow="Reflection"
      title={date ? `${formatShort(date)} 的實踐` : ''}
      footer={
        <div className="flex items-center justify-between gap-2">
          {record ? (
            <Button
              variant="ghost"
              className="px-3 text-clay hover:bg-clay/10"
              onClick={() =>
                void api
                  .removeRecord(record.id)
                  .then(onClose)
                  .catch((e) => toast(toMessage(e), 'error'))
              }
            >
              <Trash2 className="size-4" /> 清除
            </Button>
          ) : (
            <span />
          )}
          <Button onClick={() => void save()} loading={saving}>
            儲存
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <Segmented<'yes' | 'no'>
          label="今天"
          value={practiced ? 'yes' : 'no'}
          onChange={(v) => setPracticed(v === 'yes')}
          options={[
            { value: 'yes', label: '有做到' },
            { value: 'no', label: '還在學習' },
          ]}
        />
        <TextArea label="想記下的心得（選填）" value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} rows={5} placeholder="今天發生了什麼？下次想怎麼做？" />
        <div className="space-y-1.5">
          <p className="text-sm font-medium text-ink/80">誰看得到</p>
          <Segmented<Visibility> label="誰看得到" value={vis} onChange={setVis} options={visOptions} />
          <p className="text-xs text-ink/50">預設只有你看得到。想讓另一半知道，再選「分享給對方」。</p>
        </div>
      </div>
    </Modal>
  )
}

function WeekTab({ api, start, onOpenQuality }: { api: GrowApi; start: string; onOpenQuality: (q: Quality) => void }) {
  const { user } = useAuth()
  const { nameOf } = useHousehold()
  const toast = useToast()
  const [editing, setEditing] = useState<string | null>(null)
  const [choosing, setChoosing] = useState(false)
  const [seeding, setSeeding] = useState(false)
  const today = todayISO()
  const mine = api.records.filter((r) => r.owner_id === user?.id)
  const sharedOthers = api.records.filter((r) => r.owner_id !== user?.id && r.reflection)
  const myShared = mine.filter((r) => r.visibility === 'shared' && r.reflection)
  const quality = api.qualities.find((q) => q.id === api.challenge?.quality_id)

  async function choose(q: Quality) {
    try {
      await api.setChallenge(q, q.title, q.practice ?? '')
      toast(`這週一起練習「${q.title}」`)
      setChoosing(false)
    } catch (e) {
      toast(toMessage(e), 'error')
    }
  }

  async function seed() {
    setSeeding(true)
    try {
      await api.seedQualities()
      toast('已加入 10 個特質')
    } catch (e) {
      toast(toMessage(e), 'error')
    } finally {
      setSeeding(false)
    }
  }

  if (!api.challenge || choosing) {
    return (
      <section aria-label="選擇本週主題">
        <p className="mb-4 text-[15px] text-ink/75">這週想一起練習哪一個特質？</p>
        {api.qualities.length === 0 ? (
          <EmptyState
            title="特質庫還是空的"
            en="Grow together"
            body="可以先加入建議的 10 個特質（愛心、耐心、仁慈…），只有名稱、經文出處和簡單的實踐提醒，之後可以自己修改。"
            action={
              <Button onClick={() => void seed()} loading={seeding}>
                <Sprout className="size-4" /> 加入建議的特質
              </Button>
            }
          />
        ) : (
          <div className="flex flex-wrap gap-2">
            {api.qualities.map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => void choose(q)}
                className={cx('min-h-11 rounded-full border px-4 text-[15px]', q.id === api.challenge?.quality_id ? 'border-olive bg-olive text-cream' : 'border-ink/15 bg-paper hover:border-olive')}
              >
                {q.title}
                {q.en_title && <span className="ml-1.5 font-serif text-sm italic opacity-70">{q.en_title}</span>}
              </button>
            ))}
          </div>
        )}
        {choosing && (
          <Button variant="ghost" className="mt-4" onClick={() => setChoosing(false)}>
            取消
          </Button>
        )}
      </section>
    )
  }

  return (
    <section aria-label="本週實踐" className="space-y-8">
      <div className="border-y hairline py-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="eyebrow">This week · 本週主題</p>
            <p className="mt-1 font-serif text-[32px] font-semibold leading-tight">
              {api.challenge.theme}
              {quality?.en_title && <span className="ml-2 font-serif text-lg font-normal italic text-olive">{quality.en_title}</span>}
            </p>
          </div>
          <button type="button" onClick={() => setChoosing(true)} className="inline-flex min-h-9 shrink-0 items-center gap-1 text-sm text-olive">
            <Pencil className="size-3.5" /> 換主題
          </button>
        </div>
        {lines(api.challenge.prompts).length > 0 && (
          <ul className="mt-4 space-y-2">
            {lines(api.challenge.prompts).map((p) => (
              <li key={p} className="flex gap-2.5 text-[16px] leading-relaxed">
                <span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-wood" />
                {p}
              </li>
            ))}
          </ul>
        )}
        {quality && (
          <button type="button" onClick={() => onOpenQuality(quality)} className="mt-4 inline-flex min-h-9 items-center gap-1 text-sm text-olive">
            <BookOpen className="size-4" /> 看經文、討論問題和研讀資料
          </button>
        )}
      </div>

      <div>
        <p className="eyebrow mb-3">My week · 我的這一週</p>
        <div className="grid grid-cols-7 gap-1.5">
          {weekDays(start).map((d) => {
            const r = mine.find((x) => x.record_date === d)
            const future = d > today
            return (
              <button
                key={d}
                type="button"
                disabled={future}
                onClick={() => setEditing(d)}
                className={cx('flex flex-col items-center gap-1.5 rounded-xl py-2 disabled:opacity-35', d === today && 'bg-olive/8')}
                aria-label={`${formatShort(d)}${r ? (r.practiced ? '，有做到' : '，還在學習') : ''}`}
              >
                <span className="text-xs text-ink/55">{formatShort(d).slice(-2, -1)}</span>
                <span
                  className={cx(
                    'grid size-9 place-items-center rounded-full border',
                    r?.practiced ? 'border-olive bg-olive text-cream' : r ? 'border-wood bg-wood/15 text-wood' : 'border-ink/20',
                  )}
                >
                  {r?.practiced ? <Check className="size-4" strokeWidth={3} /> : r ? '·' : ''}
                </span>
                <span className="text-[11px] text-ink/45">{formatShort(d).split('（')[0].split('/')[1]}</span>
              </button>
            )
          })}
        </div>
        <p className="mt-2 text-xs text-ink/45">點某一天記下有沒有做到和心得。這只是給自己的提醒，不是分數。</p>
      </div>

      {(sharedOthers.length > 0 || myShared.length > 0) && (
        <div>
          <p className="eyebrow mb-3">Shared · 分享的心得</p>
          <ul className="space-y-3">
            {[...sharedOthers, ...myShared]
              .sort((a, b) => b.record_date.localeCompare(a.record_date))
              .map((r) => (
                <li key={r.id} className="rounded-xl border border-ink/10 bg-paper p-3.5">
                  <p className="text-xs text-ink/50">
                    {nameOf(r.owner_id)} · {formatShort(r.record_date)}
                  </p>
                  <p className="mt-1 whitespace-pre-line text-[15px] leading-relaxed">{r.reflection}</p>
                </li>
              ))}
          </ul>
        </div>
      )}

      <DayEditor date={editing} record={mine.find((r) => r.record_date === editing)} api={api} onClose={() => setEditing(null)} />
    </section>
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

function QualityDetail({ quality, api, onClose, onEdit, start }: { quality: Quality | null; api: GrowApi; onClose: () => void; onEdit: (q: Quality) => void; start: string }) {
  const { user } = useAuth()
  const { nameOf } = useHousehold()
  const toast = useToast()
  const [note, setNote] = useState('')
  const [vis, setVis] = useState<Visibility>('personal')
  const [saving, setSaving] = useState(false)
  if (!quality) return null
  const res = api.resources.filter((r) => r.quality_id === quality.id)
  const notes = api.notes.filter((n) => n.quality_id === quality.id)
  const isCurrent = api.challenge?.quality_id === quality.id && api.challenge.week_start === start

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

  const Block = ({ label, items, numbered }: { label: string; items: string[]; numbered?: boolean }) =>
    items.length ? (
      <section>
        <p className="eyebrow mb-2">{label}</p>
        <ul className="space-y-1.5">
          {items.map((t, i) => (
            <li key={i} className="flex gap-2.5 text-[16px] leading-relaxed">
              <span className="w-5 shrink-0 font-serif text-wood">{numbered ? i + 1 : '·'}</span>
              {t}
            </li>
          ))}
        </ul>
      </section>
    ) : null

  return (
    <Modal open={!!quality} onClose={onClose} eyebrow={quality.en_title ?? 'Quality'} title={quality.title}>
      <div className="space-y-7">
        <div className="flex items-center justify-between gap-2">
          {isCurrent ? (
            <Badge tone="shared">本週主題</Badge>
          ) : (
            <Button
              variant="secondary"
              className="min-h-9 px-3"
              onClick={() =>
                void api
                  .setChallenge(quality, quality.title, quality.practice ?? '')
                  .then(() => toast(`這週一起練習「${quality.title}」`))
                  .catch((e) => toast(toMessage(e), 'error'))
              }
            >
              <Sprout className="size-4" /> 設成本週主題
            </Button>
          )}
          <button type="button" onClick={() => onEdit(quality)} className="inline-flex min-h-9 items-center gap-1 text-sm text-olive">
            <Pencil className="size-3.5" /> 編輯
          </button>
        </div>
        {quality.intro && <p className="whitespace-pre-line text-[16px] leading-relaxed text-ink/80">{quality.intro}</p>}
        <Block label="Scriptures · 相關經文" items={lines(quality.scriptures)} />
        {quality.examples && (
          <section>
            <p className="eyebrow mb-2">Examples · 生活中的例子</p>
            <p className="whitespace-pre-line text-[15px] leading-relaxed text-ink/80">{quality.examples}</p>
          </section>
        )}
        <Block label="Discuss · 一起討論" items={lines(quality.questions)} numbered />
        <Block label="Practice · 實踐提醒" items={lines(quality.practice)} />

        <section>
          <p className="eyebrow mb-2">Resources · 研讀資料</p>
          {res.length === 0 ? (
            <p className="text-sm text-ink/50">還沒有資料，可以到「研讀資料」分頁加入 JW.org 文章連結。</p>
          ) : (
            <ul className="divide-y divide-ink/10 border-y hairline">
              {res.map((r) => (
                <li key={r.id} className="py-2.5">
                  {r.url ? (
                    <a href={r.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[15px] text-olive underline-offset-2 hover:underline">
                      {r.title} <ExternalLink className="size-3.5" />
                    </a>
                  ) : (
                    <p className="text-[15px]">{r.title}</p>
                  )}
                  {r.source && <p className="text-xs text-ink/50">{r.source}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <p className="eyebrow mb-2">Notes · 研讀心得</p>
          {notes.length > 0 && (
            <ul className="mb-3 space-y-2.5">
              {notes.map((n) => (
                <li key={n.id} className="rounded-xl border border-ink/10 bg-paper p-3">
                  <p className="flex items-center gap-1.5 text-xs text-ink/50">
                    {n.visibility === 'personal' ? <Lock className="size-3" /> : <Users className="size-3" />}
                    {nameOf(n.owner_id)} · {formatDateTime(n.created_at)}
                    {n.owner_id === user?.id && (
                      <button type="button" onClick={() => void api.removeNote(n.id).catch((e) => toast(toMessage(e), 'error'))} className="ml-auto grid size-7 place-items-center text-ink/30 hover:text-clay" aria-label="刪除心得">
                        <X className="size-3.5" />
                      </button>
                    )}
                  </p>
                  <p className="mt-1 whitespace-pre-line text-[15px] leading-relaxed">{n.body}</p>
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
                  <p className="text-[18px] font-medium">{q.title}</p>
                  {q.en_title && <p className="font-serif text-sm italic text-olive">{q.en_title}</p>}
                  <p className="mt-2 text-xs text-ink/50">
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

function ResourcesTab({ api }: { api: GrowApi }) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [f, setF] = useState({ title: '', url: '', source: '', kind: 'article' as ResourceKind, quality_id: '', note: '' })
  const [saving, setSaving] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!f.title.trim()) return toast('請輸入標題。', 'error')
    const url = f.url.trim()
    if (url && !/^https:\/\//i.test(url)) return toast('連結要以 https:// 開頭。', 'error')
    setSaving(true)
    try {
      await api.addResource({
        title: f.title.trim().slice(0, 120),
        url: url.slice(0, 500) || null,
        source: f.source.trim().slice(0, 120) || null,
        kind: f.kind,
        quality_id: f.quality_id || null,
        note: f.note.trim().slice(0, 1000) || null,
      })
      toast('已加入研讀資料')
      setOpen(false)
      setF({ title: '', url: '', source: '', kind: 'article', quality_id: '', note: '' })
    } catch (e2) {
      toast(toMessage(e2), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section aria-label="研讀資料">
      <div className="mb-4 flex justify-end">
        <Button className="min-h-10 px-4" onClick={() => setOpen(true)}>
          <Plus className="size-4" /> 加入資料
        </Button>
      </div>
      {api.resources.length === 0 ? (
        <EmptyState title="還沒有研讀資料" en="Study resources" body="把 JW.org 文章、影片連結或經文出處存在這裡，之後可以從特質頁直接打開。" />
      ) : (
        <ul className="divide-y divide-ink/10 border-y hairline">
          {api.resources.map((r) => (
            <li key={r.id} className="flex items-start gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs text-ink/50">
                  {RESOURCE_KINDS.find((k) => k.value === r.kind)?.label}
                  {r.quality_id && ` · ${api.qualities.find((q) => q.id === r.quality_id)?.title ?? ''}`}
                </p>
                {r.url ? (
                  <a href={r.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[15px] text-olive underline-offset-2 hover:underline">
                    {r.title} <ExternalLink className="size-3.5 shrink-0" />
                  </a>
                ) : (
                  <p className="text-[15px]">{r.title}</p>
                )}
                {r.source && <p className="text-xs text-ink/55">出處：{r.source}</p>}
                {r.note && <p className="mt-1 whitespace-pre-line text-sm text-ink/70">{r.note}</p>}
              </div>
              <button type="button" onClick={() => void api.removeResource(r.id).catch((e) => toast(toMessage(e), 'error'))} className="grid size-9 place-items-center text-ink/30 hover:text-clay" aria-label={`刪除 ${r.title}`}>
                <X className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-xs leading-relaxed text-ink/45">請保留原始連結與出處，筆記用自己的話整理，不要整段複製文章內容。</p>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        eyebrow="Add resource"
        title="加入研讀資料"
        footer={
          <div className="flex justify-end">
            <Button type="submit" form="resource-form" loading={saving}>
              儲存
            </Button>
          </div>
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
          <TextArea label="自己的筆記" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} maxLength={1000} placeholder="選填" />
        </form>
      </Modal>
    </section>
  )
}

/* ---------------- 頁面 ---------------- */

export function GrowPage() {
  const { household } = useHousehold()
  const start = weekStart()
  const api = useGrow(household?.id, start)
  const [tab, setTab] = useState<Tab>('week')
  const [viewingId, setViewingId] = useState<string | null>(null)
  const [editing, setEditing] = useState<Quality | null>(null)
  const viewing = api.qualities.find((q) => q.id === viewingId) ?? null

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
            { value: 'week', label: '本週實踐' },
            { value: 'qualities', label: '特質庫' },
            { value: 'resources', label: '研讀資料' },
          ]}
        />
      </div>
      {tab === 'week' && <WeekTab api={api} start={start} onOpenQuality={(q) => setViewingId(q.id)} />}
      {tab === 'qualities' && <QualitiesTab api={api} onOpen={(q) => setViewingId(q.id)} />}
      {tab === 'resources' && <ResourcesTab api={api} />}

      <QualityDetail
        quality={viewing}
        api={api}
        start={start}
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
