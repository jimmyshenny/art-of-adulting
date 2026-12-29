import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Check, ChevronDown, Lock, Pin, Plus, Trash2, Users, X } from 'lucide-react'
import { Badge, Button, ConfirmDialog, EmptyState, ErrorState, LoadingBlock, Segmented, cx, hitArea } from '../components/ui'
import { useToast } from '../components/Toast'
import { useHousehold } from '../context/HouseholdContext'
import { toMessage } from '../lib/errors'
import { formatDateTime } from '../lib/dates'
import { labelOf } from '../lib/categoryLabels'
import { allItems } from '../lib/categories'
import { SHOP_CATEGORIES, splitQuantity, takeLifeIntent, type Note, type ShopCategory, type ShoppingItem } from '../lib/life'
import { useNotes, useShopping } from '../features/life/useLife'
import { ShoppingEditModal } from '../features/life/ShoppingEditModal'
import { useHit } from '../lib/hit'
import { onIntent, takeTabIntent } from '../lib/intent'
import { NoteForm } from '../features/life/NoteForm'
import { InfoTab } from '../features/life/InfoTab'
import { TaskSection } from '../features/tasks/TaskList'
import { useTasks } from '../features/tasks/useTasks'

type Tab = 'shopping' | 'tasks' | 'notes' | 'info'

/* ---------------- 採買清單 ---------------- */

function ShoppingSection({ focus }: { focus: number }) {
  const { household, nameOf, categoryVersion } = useHousehold()
  const api = useShopping(household?.id)
  const toast = useToast()
  const [text, setText] = useState('')
  const [cat, setCat] = useState<ShopCategory>('groceries')
  const [saving, setSaving] = useState(false)
  const [showBought, setShowBought] = useState(false)
  useHit('shopping_items', () => setShowBought(true))
  const [confirmClear, setConfirmClear] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [editing, setEditing] = useState<ShoppingItem | null>(null)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (focus > 0) input.current?.focus()
  }, [focus])

  const toBuy = api.items.filter((i) => !i.is_bought)
  const bought = api.items.filter((i) => i.is_bought)
  const grouped = useMemo(
    () => {
      const known = allItems('shopping')
      const groups = known.map((c) => ({ value: c.value, label: c.label, items: toBuy.filter((i) => i.category === c.value) }))
      // 分類已被刪除的項目放到最後
      const orphan = toBuy.filter((i) => !known.some((c) => c.value === i.category))
      if (orphan.length) groups.push({ value: 'other-orphan', label: '其他', items: orphan })
      return groups.filter((g) => g.items.length > 0)
    },
    [toBuy, categoryVersion],
  )

  async function add(e: FormEvent) {
    e.preventDefault()
    const { name, quantity } = splitQuantity(text)
    if (!name) return
    if (name.length > 80) return toast('名稱最多 80 個字。', 'error')
    setSaving(true)
    try {
      await api.add(name, quantity?.slice(0, 20) ?? null, cat)
      setText('')
      input.current?.focus()
    } catch (err) {
      toast(toMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  async function toggle(i: ShoppingItem) {
    try {
      await api.toggle(i)
    } catch (err) {
      toast(toMessage(err), 'error')
    }
  }

  async function clear() {
    setClearing(true)
    try {
      await api.clearBought()
      toast('已清除買好的項目')
      setConfirmClear(false)
    } catch (err) {
      toast(toMessage(err), 'error')
    } finally {
      setClearing(false)
    }
  }

  const Row = ({ i }: { i: ShoppingItem }) => (
    <li data-hit={`shopping_items:${i.id}`} className="flex items-center gap-3 border-b hairline py-3 last:border-b-0">
      <button
        type="button"
        onClick={() => void toggle(i)}
        aria-label={i.is_bought ? `把「${i.name}」改回還沒買` : `買好「${i.name}」`}
        className={cx(
          hitArea,
          'grid size-6 shrink-0 place-items-center rounded-md border transition-colors',
          i.is_bought ? 'border-olive bg-olive text-cream' : 'border-ink/30 hover:border-olive',
        )}
      >
        {i.is_bought && <Check className="size-3.5" strokeWidth={3} />}
      </button>
      <button type="button" onClick={() => setEditing(i)} className="min-w-0 flex-1 text-left" aria-label={`編輯「${i.name}」`}>
        <p className={cx('text-[0.9375rem]', i.is_bought && 'text-ink/60 line-through decoration-ink/30')}>
          {i.name}
          {i.quantity && <span className="ml-1.5 text-sm text-ink/70">× {i.quantity}</span>}
        </p>
        {i.notes && !i.is_bought && <p className="mt-0.5 line-clamp-1 text-xs text-ink/70">{i.notes}</p>}
        <p className="mt-0.5 text-xs text-ink/60">
          {i.is_bought && i.bought_by ? `${nameOf(i.bought_by)} 買了 · ${i.bought_at ? formatDateTime(i.bought_at) : ''}` : `${nameOf(i.owner_id)} 加的`}
        </p>
      </button>
      <button
        type="button"
        onClick={() => void api.remove(i.id).catch((err) => toast(toMessage(err), 'error'))}
        className="grid size-9 place-items-center rounded-full text-ink/50 hover:bg-ink/5 hover:text-clay"
        aria-label={`刪除「${i.name}」`}
      >
        <X className="size-4" />
      </button>
    </li>
  )

  return (
    <section aria-label="採買清單">
      <ShoppingEditModal item={editing} api={api} onClose={() => setEditing(null)} />
      <form onSubmit={add} className="rounded-xl border border-ink/12 bg-paper p-2 focus-within:border-olive">
        <div className="flex items-center gap-2 pl-1.5">
          <input
            ref={input}
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={100}
            placeholder="要買什麼？例如：牛奶 x2"
            className="min-w-0 flex-1 bg-transparent py-2 placeholder:text-ink/50 focus:outline-none"
            aria-label="新增採買項目"
            enterKeyHint="done"
          />
          <Button type="submit" className="min-h-10 shrink-0 px-3" loading={saving} disabled={!text.trim()} aria-label="加入">
            {!saving && <Plus className="size-4" />}
          </Button>
        </div>
        <div className="mt-1.5 flex gap-1.5 overflow-x-auto">
          {SHOP_CATEGORIES.map((c) => (
            <button
              key={c.value}
              type="button"
              onClick={() => setCat(c.value)}
              aria-pressed={cat === c.value}
              className={cx('min-h-8 shrink-0 rounded-full px-3 text-xs', cat === c.value ? 'bg-olive/15 font-medium text-sage-dark' : 'text-ink/70')}
            >
              {c.label}
            </button>
          ))}
        </div>
      </form>
      <p className="mt-2 text-xs text-ink/60">兩個人加的都會即時出現在這裡。點項目可以改名稱和數量。</p>

      <div className="mt-6">
        {api.loading ? (
          <LoadingBlock />
        ) : api.error ? (
          <ErrorState message={api.error} onRetry={() => void api.reload()} />
        ) : toBuy.length === 0 ? (
          <EmptyState title="採買清單是空的" en="Nothing on the shopping list." body="想到要買什麼，隨手加進來。" />
        ) : (
          <div className="space-y-6">
            {grouped.map((g) => (
              <div key={g.value}>
                <p className="eyebrow mb-1">
                  {g.label} · {g.items.length}
                </p>
                <ul>
                  {g.items.map((i) => (
                    <Row key={i.id} i={i} />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>

      {bought.length > 0 && (
        <div className="mt-6">
          <div className="flex items-center justify-between">
            <button type="button" onClick={() => setShowBought((v) => !v)} className="flex min-h-10 items-center gap-1 text-sm text-ink/70" aria-expanded={showBought}>
              <ChevronDown className={cx('size-4 transition-transform', showBought && 'rotate-180')} />
              已買好（{bought.length}）
            </button>
            <button type="button" onClick={() => setConfirmClear(true)} className="inline-flex min-h-10 items-center gap-1 text-sm text-ink/70 hover:text-clay">
              <Trash2 className="size-3.5" /> 清除已買
            </button>
          </div>
          {showBought && (
            <ul>
              {bought.map((i) => (
                <Row key={i.id} i={i} />
              ))}
            </ul>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirmClear}
        title="清除已買好的項目？"
        message={`會刪除 ${bought.length} 個已勾選的項目，另一半的清單也會一起更新。`}
        confirmLabel="清除"
        danger
        loading={clearing}
        onConfirm={clear}
        onCancel={() => setConfirmClear(false)}
      />
    </section>
  )
}

/* ---------------- 筆記 ---------------- */

function NotesSection({ openNew }: { openNew: number }) {
  const { household, nameOf } = useHousehold()
  const api = useNotes(household?.id)
  const [filter, setFilter] = useState<'all' | 'shared' | 'personal'>('all')
  useHit('household_notes', () => setFilter('all'))
  const [creating, setCreating] = useState(openNew > 0)
  useEffect(() => {
    if (openNew > 0) setCreating(true)
  }, [openNew])
  const [editing, setEditing] = useState<Note | null>(null)

  const list = api.notes.filter((n) => filter === 'all' || n.visibility === filter)

  return (
    <section aria-label="筆記">
      <div className="mb-4 flex items-center justify-between gap-3">
        <Segmented
          label="篩選"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: '全部' },
            { value: 'shared', label: '共同' },
            { value: 'personal', label: '我的' },
          ]}
        />
        <Button className="min-h-10 px-4" onClick={() => setCreating(true)}>
          <Plus className="size-4" /> 寫筆記
        </Button>
      </div>
      {api.loading ? (
        <LoadingBlock />
      ) : api.error ? (
        <ErrorState message={api.error} onRetry={() => void api.reload()} />
      ) : list.length === 0 ? (
        <EmptyState title="還沒有筆記" en="Notes & ideas" body="討論過的事、未來計畫、想一起完成的事，都可以記在這裡。" />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {list.map((n) => (
            <li key={n.id} data-hit={`household_notes:${n.id}`} className="rounded-xl">
              <button type="button" onClick={() => setEditing(n)} className="block h-full w-full rounded-xl border border-ink/10 bg-paper p-4 text-left hover:border-olive/40">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-medium leading-snug">{n.title}</p>
                  {n.pinned && <Pin className="size-4 shrink-0 text-olive" aria-label="置頂" />}
                </div>
                {n.body && <p className="mt-1.5 line-clamp-3 whitespace-pre-line text-sm leading-relaxed text-ink/75">{n.body}</p>}
                <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-ink/65">
                  {n.visibility === 'shared' ? (
                    <Badge tone="shared">
                      <Users className="size-3" /> 共同
                    </Badge>
                  ) : (
                    <Badge tone="personal">
                      <Lock className="size-3" /> 只有我
                    </Badge>
                  )}
                  <span>{labelOf('note', n.category) || '其他'}</span>
                  <span>· {nameOf(n.updated_by ?? n.owner_id)} {formatDateTime(n.updated_at)}</span>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
      <NoteForm
        open={creating || !!editing}
        note={editing}
        onClose={() => {
          setCreating(false)
          setEditing(null)
        }}
        onCreate={api.create}
        onUpdate={api.update}
        onDelete={api.remove}
      />
    </section>
  )
}

/* ---------------- 頁面 ---------------- */

function TasksTab() {
  const { household } = useHousehold()
  const api = useTasks(household?.id)
  const [formOpen, setFormOpen] = useState(false)
  return <TaskSection api={api} formOpen={formOpen} setFormOpen={setFormOpen} withCategories />
}

export function LifePage() {
  const [first] = useState(() => ({ life: takeLifeIntent(), tab: takeTabIntent<Tab>('life', ['shopping', 'tasks', 'notes', 'info']) }))
  const [tab, setTab] = useState<Tab>(first.tab ?? (first.life === 'note' ? 'notes' : 'shopping'))
  const [focusShop, setFocusShop] = useState(first.life === 'grocery' ? 1 : 0)
  const [newNote, setNewNote] = useState(first.life === 'note' ? 1 : 0)
  // 分頁開過就一直留著，切回來不用重新載入
  const [seen, setSeen] = useState<Set<Tab>>(() => new Set([tab]))
  useEffect(() => setSeen((s) => (s.has(tab) ? s : new Set(s).add(tab))), [tab])

  // 頁面一直開著：從首頁、搜尋、鈴鐺跳過來時切到指定分頁
  useEffect(
    () =>
      onIntent('life', () => {
        const life = takeLifeIntent()
        const t = takeTabIntent<Tab>('life', ['shopping', 'tasks', 'notes', 'info'])
        if (t) setTab(t)
        if (life === 'grocery') {
          setTab('shopping')
          setFocusShop((n) => n + 1)
        }
        if (life === 'note') {
          setTab('notes')
          setNewNote((n) => n + 1)
        }
      }),
    [],
  )

  return (
    <div>
      <h1 className="sr-only">共同生活</h1>
      <div className="-mx-5 mb-6 overflow-x-auto px-5 sm:mx-0 sm:px-0">
        <Segmented<Tab>
          label="生活"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'shopping', label: '採買清單' },
            { value: 'tasks', label: '家庭任務' },
            { value: 'notes', label: '筆記' },
            { value: 'info', label: '重要資訊' },
          ]}
        />
      </div>
      {seen.has('shopping') && (
        <div hidden={tab !== 'shopping'}>
          <ShoppingSection focus={focusShop} />
        </div>
      )}
      {seen.has('tasks') && (
        <div hidden={tab !== 'tasks'}>
          <TasksTab />
        </div>
      )}
      {seen.has('notes') && (
        <div hidden={tab !== 'notes'}>
          <NotesSection openNew={newNote} />
        </div>
      )}
      {seen.has('info') && (
        <div hidden={tab !== 'info'}>
          <InfoTab />
        </div>
      )}
    </div>
  )
}
