import { formatLong, parseISODate } from '../../lib/dates'
import { lastDate } from '../../lib/schedule'
import type { FixedExpense } from '../../lib/finance'

const full = (iso: string) => formatLong(parseISODate(iso))

/** 編輯固定收支時：刪掉的那幾次、什麼時候結束，都可以在這裡恢復 */
export function ScheduleNote({ item, onChange }: { item: Pick<FixedExpense, 'is_active' | 'next_due' | 'cycle' | 'due_day' | 'skipped' | 'ends_before'>; onChange: (patch: { skipped?: string[]; ends_before?: string | null }) => void }) {
  const last = lastDate(item)
  if (!item.skipped?.length && !item.ends_before) return null
  const undo = (label: string, onClick: () => void) => (
    <button type="button" onClick={onClick} aria-label={label} className="min-h-9 shrink-0 px-2 text-olive">
      恢復
    </button>
  )
  return (
    <ul className="divide-y divide-ink/10 rounded-lg bg-cream px-3 text-sm">
      {item.skipped?.map((d) => (
        <li key={d} className="flex items-center justify-between gap-3 py-1">
          <span className="text-ink/75">{full(d)} 這次刪掉了</span>
          {undo(`恢復 ${d}`, () => onChange({ skipped: item.skipped!.filter((x) => x !== d) }))}
        </li>
      ))}
      {item.ends_before && (
        <li className="flex items-center justify-between gap-3 py-1">
          <span className="text-ink/75">{last ? `到 ${full(last)} 為止` : '已經結束'}</span>
          {undo('恢復之後的', () => onChange({ ends_before: null }))}
        </li>
      )}
    </ul>
  )
}
