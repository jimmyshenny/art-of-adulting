import { useMemo, useRef, useState, type FormEvent } from 'react'
import { CalendarHeart, ChevronLeft, ChevronRight, ImagePlus, Lock, MapPin, Pencil, Plus, Trash2, Users, X } from 'lucide-react'
import { Badge, Button, ConfirmDialog, EmptyState, ErrorState, Field, LoadingBlock, Modal, Segmented, TextArea, cx } from '../../components/ui'
import { useToast } from '../../components/Toast'
import { useAuth } from '../../context/AuthContext'
import { useHousehold } from '../../context/HouseholdContext'
import { toMessage } from '../../lib/errors'
import { parseISODate, todayISO } from '../../lib/dates'
import {
  ANNIVERSARY_KINDS,
  MAX_PHOTOS,
  SOON_DAYS,
  countdownText,
  sortUpcoming,
  yearsText,
  type Anniversary,
  type AnniversaryKind,
  type Memory,
  type MemoryPhoto,
} from '../../lib/memories'
import type { Visibility } from '../../lib/types'
import type { MemoriesApi } from './useMemories'

const visOptions = [
  { value: 'shared' as Visibility, label: '共同', icon: <Users className="size-3.5" /> },
  { value: 'personal' as Visibility, label: '只有我', icon: <Lock className="size-3.5" /> },
]

const WEEK = ['日', '一', '二', '三', '四', '五', '六']
const ymd = (iso: string) => {
  const d = parseISODate(iso)
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}（${WEEK[d.getDay()]}）`
}

/* ---------------- 紀念日 ---------------- */

function AnniversaryForm({ open, item, api, onClose }: { open: boolean; item: Anniversary | null; api: MemoriesApi; onClose: () => void }) {
  const toast = useToast()
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<AnniversaryKind>('anniversary')
  const [date, setDate] = useState(todayISO())
  const [yearly, setYearly] = useState(true)
  const [remind, setRemind] = useState(true)
  const [note, setNote] = useState('')
  const [vis, setVis] = useState<Visibility>('shared')
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [lastOpen, setLastOpen] = useState(false)

  if (open !== lastOpen) {
    setLastOpen(open)
    if (open) {
      setTitle(item?.title ?? '')
      setKind(item?.kind ?? 'anniversary')
      setDate(item?.event_date ?? todayISO())
      setYearly(item?.yearly ?? true)
      setRemind(item?.remind ?? true)
      setNote(item?.note ?? '')
      setVis(item?.visibility ?? 'shared')
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    const t = title.trim()
    if (!t) return toast('請輸入名稱', 'error')
    if (!date) return toast('請選日期', 'error')
    setSaving(true)
    try {
      await api.saveAnniversary({ title: t.slice(0, 40), kind, event_date: date, yearly, note: note.trim().slice(0, 300) || null, visibility: vis, remind }, item ?? undefined)
      toast(item ? '已更新' : '已新增紀念日')
      onClose()
    } catch (err) {
      toast(toMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    if (!item) return
    try {
      await api.removeAnniversary(item)
      toast('已刪除')
      setDeleting(false)
      onClose()
    } catch (err) {
      toast(toMessage(err), 'error')
    }
  }

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        eyebrow="Anniversary"
        title={item ? '編輯紀念日' : '新增紀念日'}
        footer={
          <>
            {item && (
              <Button variant="ghost" onClick={() => setDeleting(true)} className="mr-auto text-clay!">
                <Trash2 className="size-4" /> 刪除
              </Button>
            )}
            <Button variant="secondary" onClick={onClose}>
              取消
            </Button>
            <Button type="submit" form="anniversary-form" loading={saving}>
              儲存
            </Button>
          </>
        }
      >
        <form id="anniversary-form" onSubmit={save} className="space-y-4">
          <Field label="名稱" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={40} placeholder="例如：結婚紀念日、Jimmy 生日" required />
          <div>
            <p className="mb-2 text-sm font-medium text-ink/80">種類</p>
            <Segmented<AnniversaryKind> label="種類" value={kind} onChange={setKind} options={ANNIVERSARY_KINDS} />
          </div>
          <Field label={kind === 'birthday' ? '出生日期' : '日期'} type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" checked={yearly} onChange={(e) => setYearly(e.target.checked)} className="size-5 accent-[var(--color-olive)]" />
            每年都有（週年、生日）
          </label>
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" checked={!remind} onChange={(e) => setRemind(!e.target.checked)} className="size-5 shrink-0 accent-[var(--color-olive)]" />
            <span>
              不提醒
              <span className="block text-xs text-ink/65">{remind ? `沒勾的話，${SOON_DAYS} 天前開始在首頁倒數` : '首頁不會倒數，只留在紀念日清單'}</span>
            </span>
          </label>
          <TextArea label="備註（選填）" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="例如：想一起去的餐廳" />
          <div>
            <p className="mb-2 text-sm font-medium text-ink/80">誰看得到</p>
            <Segmented<Visibility> label="誰看得到" value={vis} onChange={setVis} options={visOptions} />
            {vis === 'personal' && <p className="mt-1.5 text-xs text-ink/60">適合準備驚喜：只有你看得到，首頁倒數也只有你看得到。</p>}
          </div>
        </form>
      </Modal>
      <ConfirmDialog open={deleting} title={`刪除「${item?.title ?? ''}」？`} message="刪除後無法復原。" confirmLabel="刪除" danger onConfirm={() => void remove()} onCancel={() => setDeleting(false)} />
    </>
  )
}

/* ---------------- 回憶 ---------------- */

function MemoryForm({ open, memory, api, onClose, onSaved }: { open: boolean; memory: Memory | null; api: MemoriesApi; onClose: () => void; onSaved: (id: string) => void }) {
  const toast = useToast()
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(todayISO())
  const [place, setPlace] = useState('')
  const [body, setBody] = useState('')
  const [vis, setVis] = useState<Visibility>('shared')
  const [files, setFiles] = useState<File[]>([])
  const [saving, setSaving] = useState(false)
  const [progress, setProgress] = useState('')
  const [lastOpen, setLastOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  if (open !== lastOpen) {
    setLastOpen(open)
    if (open) {
      setTitle(memory?.title ?? '')
      setDate(memory?.memory_date ?? todayISO())
      setPlace(memory?.place ?? '')
      setBody(memory?.body ?? '')
      setVis(memory?.visibility ?? 'shared')
      setFiles([])
      setProgress('')
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    const t = title.trim()
    if (!t) return toast('請輸入標題', 'error')
    setSaving(true)
    try {
      const id = await api.saveMemory(
        { title: t.slice(0, 60), memory_date: date || todayISO(), place: place.trim().slice(0, 60) || null, body: body.trim().slice(0, 2000) || null, visibility: vis },
        memory ?? undefined,
      )
      if (files.length) {
        try {
          await api.addPhotos(id, files, (d, n) => setProgress(`上傳照片 ${d}/${n}`))
        } catch (err) {
          toast(toMessage(err), 'error')
        }
      }
      toast(memory ? '已更新' : '記下這段回憶了')
      onClose()
      onSaved(id)
    } catch (err) {
      toast(toMessage(err), 'error')
    } finally {
      setSaving(false)
      setProgress('')
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose()}
      eyebrow="Memory"
      title={memory ? '編輯回憶' : '新增回憶'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            取消
          </Button>
          <Button type="submit" form="memory-form" loading={saving}>
            {progress || '儲存'}
          </Button>
        </>
      }
    >
      <form id="memory-form" onSubmit={save} className="space-y-4">
        <Field label="標題" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder="例如：第一次一起去墾丁" required />
        <div className="grid grid-cols-2 gap-3">
          <Field label="日期" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          <Field label="地點（選填）" value={place} onChange={(e) => setPlace(e.target.value)} maxLength={60} placeholder="例如：墾丁" />
        </div>
        <TextArea label="想記下的事（選填）" value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} rows={5} placeholder="那天發生了什麼、你們說了什麼、當時的心情…" />
        {!memory && (
          <div>
            <p className="mb-2 text-sm font-medium text-ink/80">照片（選填，最多 {MAX_PHOTOS} 張）</p>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                setFiles(Array.from(e.target.files ?? []).slice(0, MAX_PHOTOS))
                e.target.value = ''
              }}
            />
            <Button variant="secondary" onClick={() => fileRef.current?.click()}>
              <ImagePlus className="size-4" /> {files.length ? `已選 ${files.length} 張，重新選擇` : '選擇照片'}
            </Button>
            <p className="mt-1.5 text-xs text-ink/60">照片會先在手機上縮小，也會去掉拍攝地點等資訊，只有你們兩個看得到。</p>
          </div>
        )}
        <div>
          <p className="mb-2 text-sm font-medium text-ink/80">誰看得到</p>
          <Segmented<Visibility> label="誰看得到" value={vis} onChange={setVis} options={visOptions} />
        </div>
      </form>
    </Modal>
  )
}

function PhotoViewer({ list, index, urls, onClose, onIndex }: { list: MemoryPhoto[]; index: number | null; urls: Record<string, string>; onClose: () => void; onIndex: (i: number) => void }) {
  if (index === null || !list[index]) return null
  const p = list[index]
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90" role="dialog" aria-modal="true" aria-label="照片" onClick={onClose}>
      {urls[p.file_path] ? (
        <img src={urls[p.file_path]} alt="" className="max-h-full max-w-full object-contain" />
      ) : (
        <p className="text-sm text-white/70">照片載入中…（沒有網路時看不到照片）</p>
      )}
      <button type="button" onClick={onClose} className="pt-safe absolute right-3 top-3 grid size-11 place-items-center rounded-full bg-black/40 text-white" aria-label="關閉">
        <X className="size-5" />
      </button>
      {index > 0 && (
        <button type="button" onClick={(e) => (e.stopPropagation(), onIndex(index - 1))} className="absolute left-2 grid size-11 place-items-center rounded-full bg-black/40 text-white" aria-label="上一張">
          <ChevronLeft className="size-6" />
        </button>
      )}
      {index < list.length - 1 && (
        <button type="button" onClick={(e) => (e.stopPropagation(), onIndex(index + 1))} className="absolute right-2 grid size-11 place-items-center rounded-full bg-black/40 text-white" aria-label="下一張">
          <ChevronRight className="size-6" />
        </button>
      )}
      <p className="pb-safe absolute bottom-4 text-xs text-white/70">
        {index + 1} / {list.length}
      </p>
    </div>
  )
}

function Thumb({ p, url, onClick, className }: { p: MemoryPhoto; url?: string; onClick?: () => void; className?: string }) {
  return (
    <button type="button" onClick={onClick} className={cx('overflow-hidden rounded-lg bg-paper', className)} aria-label="看大圖">
      {url ? <img src={url} alt="" loading="lazy" className="size-full object-cover" /> : <span className="block size-full animate-pulse bg-ink/5" />}
      <span className="sr-only">{p.id}</span>
    </button>
  )
}

function MemoryDetail({ memory, api, onClose, onEdit }: { memory: Memory | null; api: MemoriesApi; onClose: () => void; onEdit: (m: Memory) => void }) {
  const toast = useToast()
  const { user } = useAuth()
  const { nameOf } = useHousehold()
  const [viewer, setViewer] = useState<number | null>(null)
  const [busy, setBusy] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [removingPhoto, setRemovingPhoto] = useState<MemoryPhoto | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  if (!memory) return null
  const list = api.photosOf(memory.id)

  async function add(files: File[]) {
    if (!memory || !files.length) return
    setBusy('上傳中…')
    try {
      await api.addPhotos(memory.id, files, (d, n) => setBusy(`上傳照片 ${d}/${n}`))
      toast('照片加好了')
    } catch (err) {
      toast(toMessage(err), 'error')
    } finally {
      setBusy('')
    }
  }

  async function removeMemory() {
    if (!memory) return
    try {
      await api.removeMemory(memory)
      toast('已刪除')
      setDeleting(false)
      onClose()
    } catch (err) {
      toast(toMessage(err), 'error')
    }
  }

  async function removePhoto() {
    const p = removingPhoto
    setRemovingPhoto(null)
    if (!p) return
    try {
      await api.removePhoto(p)
      toast('已刪除照片')
    } catch (err) {
      toast(toMessage(err), 'error')
    }
  }

  return (
    <>
      <Modal
        open={!!memory}
        onClose={onClose}
        eyebrow={ymd(memory.memory_date)}
        title={memory.title}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleting(true)} className="mr-auto text-clay!">
              <Trash2 className="size-4" /> 刪除
            </Button>
            <Button variant="secondary" onClick={() => onEdit(memory)}>
              <Pencil className="size-4" /> 編輯
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-ink/65">
            <Badge tone={memory.visibility === 'shared' ? 'shared' : 'personal'}>{memory.visibility === 'shared' ? '共同' : '只有我'}</Badge>
            {memory.place && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3.5" /> {memory.place}
              </span>
            )}
            <span>{memory.owner_id === user?.id ? '你寫的' : `${nameOf(memory.owner_id)} 寫的`}</span>
          </div>
          {memory.body && <p className="whitespace-pre-wrap text-[0.9375rem] leading-relaxed">{memory.body}</p>}
          {list.length > 0 && (
            <div className="grid grid-cols-3 gap-1.5">
              {list.map((p, i) => (
                <div key={p.id} className="relative">
                  <Thumb p={p} url={api.urls[p.file_path]} onClick={() => setViewer(i)} className="aspect-square w-full" />
                  <button
                    type="button"
                    onClick={() => setRemovingPhoto(p)}
                    className="absolute right-1 top-1 grid size-7 place-items-center rounded-full bg-black/50 text-white"
                    aria-label="刪除這張照片"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
          {list.length < MAX_PHOTOS && (
            <>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  void add(Array.from(e.target.files ?? []))
                  e.target.value = ''
                }}
              />
              <Button variant="secondary" onClick={() => fileRef.current?.click()} loading={!!busy}>
                <ImagePlus className="size-4" /> {busy || `加照片（還可以加 ${MAX_PHOTOS - list.length} 張）`}
              </Button>
            </>
          )}
        </div>
      </Modal>
      <PhotoViewer list={list} index={viewer} urls={api.urls} onClose={() => setViewer(null)} onIndex={setViewer} />
      <ConfirmDialog open={deleting} title={`刪除「${memory.title}」？`} message="文字和照片都會一起刪除，無法復原。" confirmLabel="刪除" danger onConfirm={() => void removeMemory()} onCancel={() => setDeleting(false)} />
      <ConfirmDialog open={!!removingPhoto} title="刪除這張照片？" message="刪除後無法復原。" confirmLabel="刪除" danger onConfirm={() => void removePhoto()} onCancel={() => setRemovingPhoto(null)} />
    </>
  )
}

/* ---------------- 分頁 ---------------- */

export function MemoriesTab({ api }: { api: MemoriesApi }) {
  const [annForm, setAnnForm] = useState<{ open: boolean; item: Anniversary | null }>({ open: false, item: null })
  const [memForm, setMemForm] = useState<{ open: boolean; item: Memory | null }>({ open: false, item: null })
  const [viewingId, setViewingId] = useState<string | null>(null)
  const viewing = api.memories.find((m) => m.id === viewingId) ?? null
  const upcoming = useMemo(() => sortUpcoming(api.anniversaries), [api.anniversaries])
  const byYear = useMemo(() => {
    const map = new Map<string, Memory[]>()
    for (const m of api.memories) {
      const y = m.memory_date.slice(0, 4)
      map.set(y, [...(map.get(y) ?? []), m])
    }
    return [...map.entries()]
  }, [api.memories])

  if (api.missing) return <ErrorState message="資料庫還沒更新：請先在 Supabase 執行 phase7_memories.sql。" />
  if (api.loading) return <LoadingBlock />
  if (api.error) return <ErrorState message={api.error} onRetry={() => void api.reload()} />

  return (
    <div className="space-y-10">
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">紀念日</h2>
          <Button variant="ghost" onClick={() => setAnnForm({ open: true, item: null })}>
            <Plus className="size-4" /> 新增
          </Button>
        </div>
        {upcoming.length === 0 ? (
          <EmptyState title="還沒有紀念日" body="加上結婚紀念日、生日，首頁會在 10 天前開始倒數。" />
        ) : (
          <ul className="divide-y divide-ink/10 border-y hairline">
            {upcoming.map(({ a, u }) => (
              <li key={a.id} data-hit={`anniversaries:${a.id}`}>
                <button type="button" onClick={() => setAnnForm({ open: true, item: a })} className="flex w-full items-center gap-3 py-3 text-left">
                  <div className={cx('grid size-12 shrink-0 place-items-center rounded-xl text-center', u.days <= SOON_DAYS && !u.past && a.remind !== false ? 'bg-olive text-cream' : 'bg-paper text-ink/70')}>
                    {u.past ? (
                      <CalendarHeart className="size-5" />
                    ) : (
                      <span className="leading-none">
                        <span className="block text-lg font-semibold tabular-nums">{u.days}</span>
                        <span className="text-[0.625rem]">天</span>
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.9375rem] font-medium">
                      {a.title}
                      {a.visibility === 'personal' && <Lock className="ml-1 inline size-3.5 text-ink/50" aria-label="只有我" />}
                    </p>
                    <p className="text-xs text-ink/65">
                      {ymd(u.date)}
                      {yearsText(a.kind, u.years) && ` · ${yearsText(a.kind, u.years)}`} · {countdownText(u)}
                      {a.remind === false && ' · 不提醒'}
                    </p>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">回憶</h2>
          <Button variant="ghost" onClick={() => setMemForm({ open: true, item: null })}>
            <Plus className="size-4" /> 新增
          </Button>
        </div>
        {byYear.length === 0 ? (
          <EmptyState title="還沒有回憶" body="把想記住的日子寫下來，也可以放照片。" action={<Button onClick={() => setMemForm({ open: true, item: null })}>寫下第一段回憶</Button>} />
        ) : (
          <div className="space-y-8">
            {byYear.map(([year, list]) => (
              <div key={year}>
                <p className="eyebrow mb-3">{year}</p>
                <ol className="space-y-3 border-l-2 border-linen pl-4">
                  {list.map((m) => {
                    const ps = api.photosOf(m.id)
                    return (
                      <li key={m.id} data-hit={`memories:${m.id}`} className="relative rounded-xl">
                        <span className="absolute -left-[1.4rem] top-2 size-2.5 rounded-full bg-olive" aria-hidden />
                        <button type="button" onClick={() => setViewingId(m.id)} className="block w-full rounded-xl bg-paper p-3.5 text-left">
                          <p className="text-xs text-ink/60">
                            {ymd(m.memory_date)}
                            {m.place && ` · ${m.place}`}
                            {m.visibility === 'personal' && ' · 只有我'}
                          </p>
                          <p className="mt-0.5 text-[0.9375rem] font-medium">{m.title}</p>
                          {m.body && <p className="mt-1 line-clamp-2 text-sm text-ink/75">{m.body}</p>}
                          {ps.length > 0 && (
                            <div className="mt-2.5 flex gap-1.5">
                              {ps.slice(0, 4).map((p, i) => (
                                <span key={p.id} className="relative size-16 overflow-hidden rounded-lg bg-ink/5">
                                  {api.urls[p.file_path] && <img src={api.urls[p.file_path]} alt="" loading="lazy" className="size-full object-cover" />}
                                  {i === 3 && ps.length > 4 && (
                                    <span className="absolute inset-0 grid place-items-center bg-black/45 text-sm font-medium text-white">+{ps.length - 4}</span>
                                  )}
                                </span>
                              ))}
                            </div>
                          )}
                        </button>
                      </li>
                    )
                  })}
                </ol>
              </div>
            ))}
          </div>
        )}
      </section>

      <AnniversaryForm open={annForm.open} item={annForm.item} api={api} onClose={() => setAnnForm({ open: false, item: null })} />
      <MemoryForm
        open={memForm.open}
        memory={memForm.item}
        api={api}
        onClose={() => setMemForm({ open: false, item: null })}
        onSaved={(id) => setViewingId(id)}
      />
      <MemoryDetail
        memory={viewing}
        api={api}
        onClose={() => setViewingId(null)}
        onEdit={(m) => {
          setViewingId(null)
          setMemForm({ open: true, item: m })
        }}
      />
    </div>
  )
}
