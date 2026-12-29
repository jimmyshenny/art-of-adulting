import { useEffect, useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { Button, Modal } from '../../components/ui'
import { formatShort } from '../../lib/dates'
import { cycleLabel, money } from '../../lib/finance'
import { endPatch, type Plan } from '../../lib/schedule'

/** 點月曆上的「預定」：編輯，或刪除（只刪這次／這次和之後都刪） */
export function PlanSheet({ plan, onClose, onEdit, onSkip, onEnd }: { plan: Plan | null; onClose: () => void; onEdit: () => void; onSkip: () => Promise<void>; onEnd: () => Promise<void> }) {
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState<'skip' | 'end' | null>(null)
  useEffect(() => setAsking(false), [plan])
  if (!plan) return null
  const { row, kind, date } = plan
  const what = kind === 'expense' ? '固定支出' : '固定收入'
  const run = async (which: 'skip' | 'end', work: () => Promise<void>) => {
    setBusy(which)
    try {
      await work()
    } finally {
      setBusy(null)
    }
  }
  const choice = (which: 'skip' | 'end', title: string, note: string, work: () => Promise<void>) => (
    <button type="button" disabled={!!busy} onClick={() => void run(which, work)} className="block w-full rounded-xl border border-clay/35 px-4 py-3 text-left transition-colors hover:bg-clay/5 disabled:opacity-60">
      <span className="block text-[0.9375rem] font-medium text-clay">{busy === which ? '刪除中…' : title}</span>
      <span className="mt-0.5 block text-xs leading-relaxed text-ink/70">{note}</span>
    </button>
  )
  return (
    <Modal open onClose={onClose} eyebrow={`${what} · ${cycleLabel(row.cycle)}`} title={row.name}>
      <p className="text-sm text-ink/70">{formatShort(date)} 預定</p>
      <p className="mt-1 font-sans text-[2rem] font-semibold leading-tight tabular-nums">{money(row.amount)}</p>
      {!asking ? (
        <div className="mt-6 grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={onEdit}>
            <Pencil className="size-4" /> 編輯
          </Button>
          <Button variant="secondary" className="text-clay" onClick={() => setAsking(true)}>
            <Trash2 className="size-4" /> 刪除
          </Button>
        </div>
      ) : (
        <div className="mt-6 space-y-2.5" role="group" aria-label="要刪哪些">
          <p className="text-sm font-medium">要刪哪些？</p>
          {choice('skip', `只刪 ${formatShort(date)} 這一次`, '其他月份照舊。', onSkip)}
          {choice('end', `${formatShort(date)} 和之後的都刪`, endPatch(row, date) ? '這天之前的還會留著，之後就沒有了。' : `之後都沒有了，會從「固定收支」移除。已經記下的${kind === 'expense' ? '支出' : '收入'}會保留。`, onEnd)}
          <Button variant="ghost" className="w-full" disabled={!!busy} onClick={() => setAsking(false)}>
            不刪了
          </Button>
        </div>
      )}
    </Modal>
  )
}
