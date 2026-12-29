import { useState, type FormEvent } from 'react'
import { Check, ChevronRight, Plus } from 'lucide-react'
import { Button, SectionHeader, cx, hitArea } from '../../components/ui'
import { useToast } from '../../components/Toast'
import { useHousehold } from '../../context/HouseholdContext'
import { toMessage } from '../../lib/errors'
import { SHOP_CATEGORIES, splitQuantity, type ShoppingItem } from '../../lib/life'
import { useShopping } from './useLife'
import { ShoppingEditModal } from './ShoppingEditModal'

const SHOW = 5

/** 首頁的購買清單：還沒買的東西、快速新增、打勾買好 */
export function HomeShopping({ onOpenAll }: { onOpenAll: () => void }) {
  const { household, nameOf } = useHousehold()
  const api = useShopping(household?.id)
  const toast = useToast()
  const [text, setText] = useState('')
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState<ShoppingItem | null>(null)
  const toBuy = api.items.filter((i) => !i.is_bought)

  async function add(e: FormEvent) {
    e.preventDefault()
    const { name, quantity } = splitQuantity(text)
    if (!name) return
    if (name.length > 80) return toast('名稱最多 80 個字。', 'error')
    setSaving(true)
    try {
      await api.add(name, quantity?.slice(0, 20) ?? null, SHOP_CATEGORIES[0]?.value ?? 'groceries')
      setText('')
    } catch (err) {
      toast(toMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  async function bought(i: ShoppingItem) {
    try {
      await api.toggle(i)
      toast(`買好了「${i.name}」`)
    } catch (err) {
      toast(toMessage(err), 'error')
    }
  }

  return (
    <section aria-label="購買清單">
      <ShoppingEditModal item={editing} api={api} onClose={() => setEditing(null)} />
      <SectionHeader
        eyebrow="Shopping"
        title="購買清單"
        action={
          <button type="button" onClick={onOpenAll} className="inline-flex items-center gap-0.5 text-sm text-olive">
            全部 <ChevronRight className="size-4" />
          </button>
        }
      />
      <form onSubmit={add} className="mb-2 flex items-center gap-2 rounded-xl border border-ink/12 bg-paper p-1.5 pl-3 focus-within:border-olive">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={100}
          placeholder="要買什麼？例如：牛奶 x2"
          className="min-w-0 flex-1 bg-transparent py-2 placeholder:text-ink/50 focus:outline-none"
          aria-label="首頁新增採買項目"
          enterKeyHint="done"
        />
        <Button type="submit" className="min-h-10 shrink-0 px-3" loading={saving} disabled={!text.trim()} aria-label="加入購買清單">
          {!saving && <Plus className="size-4" />}
        </Button>
      </form>

      {api.loading ? null : toBuy.length === 0 ? (
        <p className="py-3 text-sm text-ink/60">目前沒有要買的東西。</p>
      ) : (
        <ul>
          {toBuy.slice(0, SHOW).map((i) => (
            <li key={i.id} className="flex items-center gap-3 border-b hairline py-2.5 last:border-b-0">
              <button
                type="button"
                onClick={() => void bought(i)}
                aria-label={`買好「${i.name}」`}
                className={cx(hitArea, 'grid size-6 shrink-0 place-items-center rounded-md border border-ink/30 hover:border-olive')}
              >
                <Check className="size-3.5 opacity-0" strokeWidth={3} />
              </button>
              <button type="button" onClick={() => setEditing(i)} className="min-w-0 flex-1 text-left" aria-label={`編輯「${i.name}」`}>
                <p className="truncate text-[0.9375rem]">
                  {i.name}
                  {i.quantity && <span className="ml-1.5 text-sm text-ink/70">× {i.quantity}</span>}
                </p>
              </button>
              <span className="shrink-0 text-xs text-ink/50">{nameOf(i.owner_id)}</span>
            </li>
          ))}
        </ul>
      )}
      {toBuy.length > SHOW && (
        <button type="button" onClick={onOpenAll} className="mt-2 text-sm text-olive">
          還有 {toBuy.length - SHOW} 項，看全部
        </button>
      )}
    </section>
  )
}
