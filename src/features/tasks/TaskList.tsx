import { useMemo, useState, type FormEvent } from 'react'
import { Check, ChevronDown, Lock, Plus, Repeat, SlidersHorizontal, Users } from 'lucide-react'
import { Badge, Button, EmptyState, ErrorState, LoadingBlock, Segmented, SectionHeader, cx, hitArea } from '../../components/ui'
import { useToast } from '../../components/Toast'
import { useHousehold } from '../../context/HouseholdContext'
import { toMessage } from '../../lib/errors'
import { daysFromToday, formatDateTime, relativeDue } from '../../lib/dates'
import { labelOf } from '../../lib/categoryLabels'
import { TASK_CATEGORIES, repeatLabel, type Task, type Visibility } from '../../lib/types'
import { useHit } from '../../lib/hit'
import { TaskForm } from './TaskForm'
import type { TasksApi } from './useTasks'

type Filter = 'all' | 'shared' | 'personal'

function TaskRow({ task, api, onOpen }: { task: Task; api: TasksApi; onOpen: (t: Task) => void }) {
  const { nameOf } = useHousehold()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const overdue = !task.is_done && task.due_date && daysFromToday(task.due_date) < 0

  async function toggle() {
    setBusy(true)
    try {
      await api.toggleDone(task)
      toast(task.is_done ? '已改回未完成' : task.repeat !== 'none' ? '完成了！下一次已排好' : '完成了！')
    } catch (e) {
      toast(toMessage(e), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <li data-hit={`household_tasks:${task.id}`} className="group flex items-start gap-3 border-b hairline py-3.5 last:border-b-0">
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        aria-label={task.is_done ? `把「${task.title}」改回未完成` : `完成「${task.title}」`}
        className={cx(
          hitArea,
          'mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border transition-colors',
          task.is_done ? 'border-olive bg-olive text-cream' : 'border-ink/30 hover:border-olive hover:bg-olive/10',
          busy && 'opacity-50',
        )}
      >
        {task.is_done && <Check className="size-3.5" strokeWidth={3} />}
      </button>

      <button type="button" onClick={() => onOpen(task)} className="min-w-0 flex-1 text-left">
        <p className={cx('text-[0.9375rem] leading-snug', task.is_done && 'text-ink/60 line-through decoration-ink/30')}>
          {task.priority === 'high' && !task.is_done && <span className="mr-1 text-clay">●</span>}
          {task.title}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-ink/70">
          {task.visibility === 'shared' ? (
            <Badge tone="shared">
              <Users className="size-3" /> 共同
            </Badge>
          ) : (
            <Badge tone="personal">
              <Lock className="size-3" /> 只有我
            </Badge>
          )}
          {task.is_done ? (
            <span>
              {nameOf(task.completed_by)} 完成於 {task.completed_at ? formatDateTime(task.completed_at) : ''}
            </span>
          ) : (
            <>
              {task.repeat !== 'none' && (
                <span className="inline-flex items-center gap-0.5">
                  <Repeat className="size-3" />
                  {repeatLabel(task.repeat, task.repeat_days)}
                </span>
              )}
              {task.category && labelOf('task', task.category) && <span>{labelOf('task', task.category)}</span>}
              {task.assignee_id && <span>負責：{nameOf(task.assignee_id)}</span>}
              {task.due_date && <span className={cx(overdue && 'font-medium text-clay')}>· {relativeDue(task.due_date)}</span>}
              {task.visibility === 'shared' && <span className="text-ink/55">· {nameOf(task.owner_id)} 新增</span>}
            </>
          )}
        </div>
      </button>
    </li>
  )
}

export function TaskSection({
  api,
  formOpen,
  setFormOpen,
  withCategories = false,
  limit,
  onMore,
}: {
  api: TasksApi
  formOpen: boolean
  setFormOpen: (v: boolean) => void
  /** 生活頁：顯示分類篩選 */
  withCategories?: boolean
  /** 首頁：最多顯示幾件，其他的到「家庭任務」看 */
  limit?: number
  onMore?: () => void
}) {
  const { household } = useHousehold()
  const toast = useToast()
  const [filter, setFilter] = useState<Filter>('all')
  const [editing, setEditing] = useState<Task | null>(null)
  const [quick, setQuick] = useState('')
  const [quickVis, setQuickVis] = useState<Visibility>('shared')
  const [quickSaving, setQuickSaving] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [cat, setCat] = useState<string>('all')
  useHit('household_tasks', () => {
    if (limit) return
    setFilter('all')
    setCat('all')
    setShowHistory(true)
  })

  const match = (t: Task) =>
    (filter === 'all' || t.visibility === filter) &&
    (cat === 'all' || (cat === 'repeat' ? t.repeat !== 'none' : (t.category ?? 'none') === cat))
  const openList = useMemo(() => api.open.filter(match), [api.open, filter, cat])
  const doneList = useMemo(() => api.done.filter(match), [api.done, filter, cat])

  async function quickAdd(e: FormEvent) {
    e.preventDefault()
    const title = quick.trim()
    if (!title || !household) return
    setQuickSaving(true)
    try {
      await api.create({
        household_id: household.id,
        visibility: quickVis,
        title: title.slice(0, 120),
        notes: null,
        assignee_id: null,
        due_date: null,
        remind_on: null,
        priority: 'normal',
      })
      setQuick('')
      toast(quickVis === 'shared' ? '已新增共同待辦' : '已新增個人待辦')
    } catch (err) {
      toast(toMessage(err), 'error') // 保留輸入內容
    } finally {
      setQuickSaving(false)
    }
  }

  return (
    <section className="min-w-0" aria-label="待辦清單">
      <SectionHeader
        eyebrow="Shared to-do"
        title="待辦清單"
        action={
          <Button variant="ghost" className="min-h-9 px-3" onClick={() => setFormOpen(true)}>
            <SlidersHorizontal className="size-4" /> 詳細新增
          </Button>
        }
      />

      <form onSubmit={quickAdd} className="mb-3 flex items-center gap-2 rounded-xl border border-ink/12 bg-paper p-1.5 pl-3 focus-within:border-olive">
        <button
          type="button"
          onClick={() => setQuickVis((v) => (v === 'shared' ? 'personal' : 'shared'))}
          className={cx(
            'inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-xs',
            quickVis === 'shared' ? 'border-olive/40 bg-olive/12 text-sage-dark' : 'border-linen bg-linen/50 text-ink/80',
          )}
          aria-label={`目前：${quickVis === 'shared' ? '共同' : '只有我'}，點一下切換`}
        >
          {quickVis === 'shared' ? <Users className="size-3" /> : <Lock className="size-3" />}
          {quickVis === 'shared' ? '共同' : '只有我'}
        </button>
        <input
          value={quick}
          onChange={(e) => setQuick(e.target.value)}
          maxLength={120}
          placeholder="快速新增一件事…"
          className="min-w-0 flex-1 bg-transparent py-1.5 placeholder:text-ink/50 focus:outline-none"
          aria-label="快速新增待辦"
          enterKeyHint="done"
        />
        <Button type="submit" className="min-h-9 shrink-0 px-3" loading={quickSaving} disabled={!quick.trim()} aria-label="新增">
          {!quickSaving && <Plus className="size-4" />}
        </Button>
      </form>

      {withCategories && (
        <div className="-mx-5 mb-3 flex gap-1.5 overflow-x-auto px-5 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          {[{ value: 'all', label: '全部分類' }, { value: 'repeat', label: '重複的' }, ...TASK_CATEGORIES, { value: 'none', label: '未分類' }].map((c) => (
            <button
              key={c.value}
              type="button"
              onClick={() => setCat(c.value)}
              aria-pressed={cat === c.value}
              className={cx(
                'min-h-9 shrink-0 rounded-full border px-3 text-[0.8125rem]',
                cat === c.value ? 'border-olive bg-olive text-cream' : 'border-ink/15 bg-paper text-ink/75',
              )}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}

      <div className="mb-1 flex justify-end">
        <Segmented<Filter>
          label="篩選"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: '全部' },
            { value: 'shared', label: '共同' },
            { value: 'personal', label: '我的' },
          ]}
        />
      </div>

      {api.loading ? (
        <LoadingBlock />
      ) : api.error ? (
        <ErrorState message={api.error} onRetry={() => void api.reload()} />
      ) : openList.length === 0 ? (
        <EmptyState
          title={api.open.length === 0 ? '清單上還沒有事情' : '這個分類沒有待辦'}
          en={api.open.length === 0 ? 'Nothing on the list.' : undefined}
          body={api.open.length === 0 ? '把今天想一起完成的小事寫下來，從一件開始就好。' : undefined}
        />
      ) : (
        <ul>
          {openList.slice(0, limit).map((t) => (
            <TaskRow key={t.id} task={t} api={api} onOpen={setEditing} />
          ))}
        </ul>
      )}
      {limit && openList.length > limit && (
        <button type="button" onClick={onMore} className="mt-1 inline-flex min-h-10 items-center text-sm text-olive">
          還有 {openList.length - limit} 件，看全部 →
        </button>
      )}

      {!limit && doneList.length > 0 && (
        <div className="mt-4">
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="flex min-h-10 items-center gap-1 text-sm text-ink/70 hover:text-ink"
            aria-expanded={showHistory}
          >
            <ChevronDown className={cx('size-4 transition-transform', showHistory && 'rotate-180')} />
            已完成紀錄（最近 {doneList.length} 筆）
          </button>
          {showHistory && (
            <ul className="mt-1">
              {doneList.map((t) => (
                <TaskRow key={t.id} task={t} api={api} onOpen={setEditing} />
              ))}
            </ul>
          )}
        </div>
      )}

      <TaskForm
        open={formOpen || !!editing}
        task={editing}
        defaultVisibility={filter === 'personal' ? 'personal' : 'shared'}
        api={api}
        onClose={() => {
          setEditing(null)
          setFormOpen(false)
        }}
      />
    </section>
  )
}
