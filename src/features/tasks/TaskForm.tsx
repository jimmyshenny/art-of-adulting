import { useEffect, useState, type FormEvent } from 'react'
import { Lock, Trash2, Users } from 'lucide-react'
import { Button, ConfirmDialog, Field, Modal, Segmented, SelectField, TextArea } from '../../components/ui'
import { useToast } from '../../components/Toast'
import { useAuth } from '../../context/AuthContext'
import { useHousehold } from '../../context/HouseholdContext'
import { toMessage } from '../../lib/errors'
import { formatDateTime } from '../../lib/dates'
import { optionsWith } from '../../lib/categories'
import { TASK_REPEATS, type Task, type TaskCategory, type TaskPriority, type TaskRepeat, type Visibility } from '../../lib/types'
import type { TasksApi } from './useTasks'

interface Draft {
  title: string
  visibility: Visibility
  assignee_id: string
  due_date: string
  remind_on: string
  priority: TaskPriority
  notes: string
  category: TaskCategory | ''
  repeat: TaskRepeat
  repeat_days: string
}

function toDraft(task: Task | null, defaultVisibility: Visibility): Draft {
  return {
    title: task?.title ?? '',
    visibility: task?.visibility ?? defaultVisibility,
    assignee_id: task?.assignee_id ?? '',
    due_date: task?.due_date ?? '',
    remind_on: task?.remind_on ?? '',
    priority: task?.priority ?? 'normal',
    notes: task?.notes ?? '',
    category: task?.category ?? '',
    repeat: task?.repeat ?? 'none',
    repeat_days: task?.repeat_days ? String(task.repeat_days) : '7',
  }
}

export function TaskForm({
  open,
  task,
  defaultVisibility = 'shared',
  api,
  onClose,
}: {
  open: boolean
  /** null = 新增 */
  task: Task | null
  defaultVisibility?: Visibility
  api: TasksApi
  onClose: () => void
}) {
  const { user } = useAuth()
  const { household, members, nameOf } = useHousehold()
  const toast = useToast()
  const [draft, setDraft] = useState<Draft>(() => toDraft(task, defaultVisibility))
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    if (open) {
      setDraft(toDraft(task, defaultVisibility))
      setFormError(null)
    }
  }, [open, task, defaultVisibility])

  const isOwner = !task || task.owner_id === user?.id
  const canDelete = !task ? false : isOwner || task.visibility === 'shared'
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    const title = draft.title.trim()
    if (!title) return setFormError('請輸入事項名稱。')
    if (title.length > 120) return setFormError('事項名稱最多 120 個字。')
    if (draft.notes.length > 2000) return setFormError('備註最多 2000 個字。')
    if (!household) return
    const days = Number(draft.repeat_days)
    if (draft.repeat === 'custom' && (!Number.isInteger(days) || days < 1 || days > 365)) return setFormError('自訂天數請填 1–365。')
    if (draft.repeat !== 'none' && !draft.due_date) return setFormError('重複的待辦請填「截止日期」，才知道下一次是哪天。')

    // 個人任務不能指派給別人（對方看不到）
    const assignee = draft.visibility === 'shared' && draft.assignee_id ? draft.assignee_id : null
    const payload = {
      title,
      notes: draft.notes.trim() || null,
      assignee_id: assignee,
      due_date: draft.due_date || null,
      remind_on: draft.remind_on || null,
      priority: draft.priority,
      category: draft.category || null,
      repeat: draft.repeat,
      repeat_days: draft.repeat === 'custom' ? days : null,
    }

    setSaving(true)
    setFormError(null)
    try {
      if (task) {
        await api.update(task.id, isOwner ? { ...payload, visibility: draft.visibility } : payload)
        toast('已儲存變更')
      } else {
        await api.create({ ...payload, household_id: household.id, visibility: draft.visibility })
        toast('已新增待辦')
      }
      onClose()
    } catch (err) {
      // 保留表單內容，避免輸入的資料遺失
      setFormError(toMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function doDelete() {
    if (!task) return
    setDeleting(true)
    try {
      await api.remove(task.id)
      toast('已刪除')
      setConfirmDelete(false)
      onClose()
    } catch (err) {
      toast(toMessage(err), 'error')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <Modal
        open={open && !confirmDelete}
        onClose={onClose}
        eyebrow={task ? 'Edit task' : 'New task'}
        title={task ? '編輯待辦' : '新增待辦'}
        footer={
          <div className="flex items-center justify-between gap-2">
            {canDelete ? (
              <Button variant="ghost" className="px-3 text-clay hover:bg-clay/10" onClick={() => setConfirmDelete(true)}>
                <Trash2 className="size-4" /> 刪除
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button variant="secondary" onClick={onClose} disabled={saving}>
                取消
              </Button>
              <Button type="submit" form="task-form" loading={saving}>
                儲存
              </Button>
            </div>
          </div>
        }
      >
        <form id="task-form" onSubmit={submit} className="space-y-5" noValidate>
          <Field
            label="事項"
            value={draft.title}
            onChange={(e) => set('title', e.target.value)}
            placeholder="例如：繳水電費、買衛生紙"
            maxLength={120}
            autoFocus={!task}
            required
          />

          <div className="space-y-1.5">
            <p className="text-sm font-medium text-ink/80">誰看得到</p>
            <Segmented<Visibility>
              label="誰看得到"
              value={draft.visibility}
              onChange={(v) => set('visibility', v)}
              disabled={!isOwner}
              options={[
                { value: 'shared', label: '共同', icon: <Users className="size-3.5" /> },
                { value: 'personal', label: '只有我', icon: <Lock className="size-3.5" /> },
              ]}
            />
            <p className="text-xs text-ink/65">
              {!isOwner
                ? `這筆由 ${nameOf(task?.owner_id)} 建立，只有建立者可以切換。`
                : draft.visibility === 'shared'
                  ? '家裡的成員都看得到，也都可以編輯。'
                  : '只有你看得到，另一半不會看到這筆。'}
            </p>
          </div>

          {draft.visibility === 'shared' && (
            <SelectField
              label="負責人"
              value={draft.assignee_id}
              onChange={(v) => set('assignee_id', v)}
              options={[{ value: '', label: '還沒決定' }, ...members.map((m) => ({ value: m.user_id, label: m.display_name }))]}
            />
          )}

          <div className="grid grid-cols-2 gap-3">
            <Field label="截止日期" type="date" value={draft.due_date} onChange={(e) => set('due_date', e.target.value)} />
            <Field label="提醒日期" type="date" value={draft.remind_on} onChange={(e) => set('remind_on', e.target.value)} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <SelectField
              label="分類"
              value={draft.category}
              onChange={(v) => set('category', v as TaskCategory | '')}
              options={[{ value: '', label: '未分類' }, ...optionsWith('task', draft.category)]}
            />
            <SelectField label="重複" value={draft.repeat} onChange={(v) => set('repeat', v as TaskRepeat)} options={TASK_REPEATS} />
          </div>
          {draft.repeat === 'custom' && (
            <Field label="每幾天一次" inputMode="numeric" value={draft.repeat_days} onChange={(e) => set('repeat_days', e.target.value.replace(/\D/g, ''))} />
          )}
          {draft.repeat !== 'none' && <p className="-mt-2 text-xs text-ink/65">完成後會自動建立下一次，日期依截止日期往後推。</p>}

          <div className="space-y-1.5">
            <p className="text-sm font-medium text-ink/80">優先程度</p>
            <Segmented<TaskPriority>
              label="優先程度"
              value={draft.priority}
              onChange={(v) => set('priority', v)}
              options={[
                { value: 'low', label: '低' },
                { value: 'normal', label: '一般' },
                { value: 'high', label: '重要' },
              ]}
            />
          </div>

          <TextArea label="備註" value={draft.notes} onChange={(e) => set('notes', e.target.value)} maxLength={2000} placeholder="選填" />

          {task && (
            <p className="border-t hairline pt-3 text-xs leading-relaxed text-ink/65">
              由 {nameOf(task.owner_id)} 建立於 {formatDateTime(task.created_at)}
              {task.updated_by && task.updated_at !== task.created_at && (
                <>
                  <br />
                  最近由 {nameOf(task.updated_by)} 更新於 {formatDateTime(task.updated_at)}
                </>
              )}
            </p>
          )}

          {formError && (
            <p className="rounded-lg bg-clay/5 px-3 py-2 text-sm text-clay" role="alert">
              {formError}
            </p>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmDelete}
        title="刪除這筆待辦？"
        message={
          <>
            「{task?.title}」刪除後無法復原。
            {task?.visibility === 'shared' && <> 這是共同待辦，另一半也會看不到。</>}
          </>
        }
        confirmLabel="刪除"
        danger
        loading={deleting}
        onConfirm={doDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  )
}
