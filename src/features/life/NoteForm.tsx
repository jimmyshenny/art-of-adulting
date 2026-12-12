import { useEffect, useState, type FormEvent } from 'react'
import { Lock, Trash2, Users } from 'lucide-react'
import { Button, ConfirmDialog, Field, Modal, Segmented, SelectField, TextArea } from '../../components/ui'
import { useToast } from '../../components/Toast'
import { useAuth } from '../../context/AuthContext'
import { useHousehold } from '../../context/HouseholdContext'
import { toMessage } from '../../lib/errors'
import { formatDateTime } from '../../lib/dates'
import { optionsWith } from '../../lib/categories'
import { type Note, type NoteCategory } from '../../lib/life'
import type { Visibility } from '../../lib/types'
import type { NoteInput } from './useLife'

export function NoteForm({
  open,
  note,
  onClose,
  onCreate,
  onUpdate,
  onDelete,
}: {
  open: boolean
  note: Note | null
  onClose: () => void
  onCreate: (i: NoteInput) => Promise<void>
  onUpdate: (id: string, p: Partial<NoteInput>) => Promise<void>
  onDelete: (id: string) => Promise<void>
}) {
  const { user } = useAuth()
  const { nameOf } = useHousehold()
  const toast = useToast()
  const fresh = (): NoteInput => ({
    title: note?.title ?? '',
    body: note?.body ?? '',
    category: note?.category ?? 'ideas',
    visibility: note?.visibility ?? 'shared',
    pinned: note?.pinned ?? false,
  })
  const [d, setD] = useState<NoteInput>(fresh)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [confirmDel, setConfirmDel] = useState(false)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    if (open) {
      setD(fresh())
      setErr(null)
    }
  }, [open, note]) // eslint-disable-line react-hooks/exhaustive-deps

  const isOwner = !note || note.owner_id === user?.id
  const set = <K extends keyof NoteInput>(k: K, v: NoteInput[K]) => setD((x) => ({ ...x, [k]: v }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    const title = d.title.trim()
    if (!title || title.length > 80) return setErr('請輸入標題（最多 80 個字）。')
    if (d.body.length > 5000) return setErr('內容最多 5000 個字。')
    setSaving(true)
    setErr(null)
    try {
      const input = { ...d, title }
      if (note) {
        const patch: Partial<NoteInput> = { ...input }
        if (!isOwner) delete patch.visibility
        await onUpdate(note.id, patch)
        toast('已儲存')
      } else {
        await onCreate(input)
        toast('已新增筆記')
      }
      onClose()
    } catch (e2) {
      setErr(toMessage(e2)) // 保留輸入內容
    } finally {
      setSaving(false)
    }
  }

  async function doDelete() {
    if (!note) return
    setDeleting(true)
    try {
      await onDelete(note.id)
      toast('已刪除')
      setConfirmDel(false)
      onClose()
    } catch (e2) {
      toast(toMessage(e2), 'error')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <Modal
        open={open && !confirmDel}
        onClose={onClose}
        eyebrow={note ? 'Edit note' : 'New note'}
        title={note ? '編輯筆記' : '寫筆記'}
        footer={
          <div className="flex items-center justify-between gap-2">
            {note ? (
              <Button variant="ghost" className="px-3 text-clay hover:bg-clay/10" onClick={() => setConfirmDel(true)}>
                <Trash2 className="size-4" /> 刪除
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button variant="secondary" onClick={onClose} disabled={saving}>
                取消
              </Button>
              <Button type="submit" form="note-form" loading={saving}>
                儲存
              </Button>
            </div>
          </div>
        }
      >
        <form id="note-form" onSubmit={submit} className="space-y-5" noValidate>
          <Field label="標題" value={d.title} onChange={(e) => set('title', e.target.value)} maxLength={80} autoFocus={!note} placeholder="例如：過年回誰家、蜜月想去的地方" />
          <TextArea label="內容" value={d.body} onChange={(e) => set('body', e.target.value)} maxLength={5000} rows={7} placeholder="想到什麼就寫下來" />
          <SelectField label="分類" value={d.category} onChange={(v) => set('category', v as NoteCategory)} options={optionsWith('note', d.category)} />
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-ink/80">誰看得到</p>
            <Segmented<Visibility>
              label="誰看得到"
              value={d.visibility}
              onChange={(v) => set('visibility', v)}
              disabled={!isOwner}
              options={[
                { value: 'shared', label: '共同', icon: <Users className="size-3.5" /> },
                { value: 'personal', label: '只有我', icon: <Lock className="size-3.5" /> },
              ]}
            />
            {!isOwner && <p className="text-xs text-ink/65">這篇由 {nameOf(note?.owner_id)} 建立，只有建立者可以切換。</p>}
          </div>
          <label className="flex min-h-11 cursor-pointer items-center gap-3">
            <input type="checkbox" checked={d.pinned} onChange={(e) => set('pinned', e.target.checked)} className="size-5 accent-olive" />
            <span className="text-[0.9375rem]">置頂</span>
          </label>
          {note && (
            <p className="border-t hairline pt-3 text-xs text-ink/65">
              {nameOf(note.owner_id)} 建立於 {formatDateTime(note.created_at)}
              {note.updated_by && note.updated_at !== note.created_at && ` · ${nameOf(note.updated_by)} 更新於 ${formatDateTime(note.updated_at)}`}
            </p>
          )}
          {err && (
            <p className="rounded-lg bg-clay/5 px-3 py-2 text-sm text-clay" role="alert">
              {err}
            </p>
          )}
        </form>
      </Modal>
      <ConfirmDialog
        open={confirmDel}
        title="刪除這篇筆記？"
        message={`「${note?.title ?? ''}」刪除後無法復原。${note?.visibility === 'shared' ? '這是共同筆記，另一半也會看不到。' : ''}`}
        confirmLabel="刪除"
        danger
        loading={deleting}
        onConfirm={doDelete}
        onCancel={() => setConfirmDel(false)}
      />
    </>
  )
}
