import { useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { Button, Field, Modal, SelectField, TextArea } from '../../components/ui'
import { useToast } from '../../components/Toast'
import { useHousehold } from '../../context/HouseholdContext'
import { allItems } from '../../lib/categories'
import { toMessage } from '../../lib/errors'
import type { ShopCategory, ShoppingItem } from '../../lib/life'
import type { useShopping } from './useLife'

type ShoppingApi = ReturnType<typeof useShopping>

/** 點採買項目打開：改名稱、數量、分類、備註 */
export function ShoppingEditModal({ item, api, onClose }: { item: ShoppingItem | null; api: ShoppingApi; onClose: () => void }) {
  const toast = useToast()
  const { nameOf } = useHousehold()
  const [name, setName] = useState('')
  const [qty, setQty] = useState('')
  const [cat, setCat] = useState<string>('groceries')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [lastId, setLastId] = useState<string | null>(null)
  if ((item?.id ?? null) !== lastId) {
    setLastId(item?.id ?? null)
    if (item) {
      setName(item.name)
      setQty(item.quantity ?? '')
      setCat(item.category)
      setNotes(item.notes ?? '')
    }
  }

  const cats = allItems('shopping').map((c) => ({ value: c.value, label: c.label }))
  if (item && !cats.some((c) => c.value === item.category)) cats.push({ value: item.category, label: '其他' })

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!item) return
    const n = name.trim()
    if (!n) return toast('請填要買什麼', 'error')
    setSaving(true)
    try {
      await api.update(item.id, { name: n, quantity: qty.trim() || null, category: cat as ShopCategory, notes: notes.trim() || null })
      toast('已更新')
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
      await api.remove(item.id)
      toast(`已刪除「${item.name}」`)
      onClose()
    } catch (err) {
      toast(toMessage(err), 'error')
    }
  }

  return (
    <Modal
      open={!!item}
      onClose={() => !saving && onClose()}
      eyebrow={item ? `${nameOf(item.owner_id)} 加的` : ''}
      title="編輯採買項目"
      footer={
        <>
          <Button variant="ghost" onClick={() => void remove()} className="mr-auto text-clay!">
            <Trash2 className="size-4" /> 刪除
          </Button>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            取消
          </Button>
          <Button type="submit" form="shopping-edit" loading={saving}>
            儲存
          </Button>
        </>
      }
    >
      <form id="shopping-edit" onSubmit={save} className="space-y-4" noValidate>
        <div className="grid grid-cols-[1fr_7rem] gap-3">
          <Field label="要買什麼" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
          <Field label="數量" value={qty} onChange={(e) => setQty(e.target.value)} maxLength={20} placeholder="例如 2 瓶" />
        </div>
        <SelectField label="分類" value={cat} onChange={setCat} options={cats} />
        <TextArea label="備註" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={200} rows={2} placeholder="例如：要買低脂的、全聯比較便宜" />
      </form>
    </Modal>
  )
}
