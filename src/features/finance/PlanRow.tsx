import { Lock, Repeat, Users } from 'lucide-react'
import { Badge, Button, cx } from '../../components/ui'
import { todayISO } from '../../lib/dates'
import { money } from '../../lib/finance'
import type { Account } from '../../lib/accounts'
import type { Plan } from '../../lib/schedule'

/** 月曆上還沒記帳的固定收支 */
export function PlanRow({ plan, accountOf, busy, onOpen, onDone }: { plan: Plan; accountOf: (id: string | null) => Account | undefined; busy: boolean; onOpen: () => void; onDone: () => void }) {
  const { row, kind } = plan
  const auto = plan.kind === 'expense' ? plan.row.auto_pay : plan.row.auto_add
  const account = accountOf(row.account_id ?? null)
  const shared = row.visibility === 'shared'
  return (
    <li className="flex items-center gap-3">
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 py-2.5 text-left">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[0.9375rem] text-ink/80">{row.name}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-ink/70">
            <Badge>
              <Repeat className="size-3" aria-hidden /> 預定
            </Badge>
            {shared ? <Users className="size-3" aria-label="共同" /> : <Lock className="size-3" aria-label="只有我" />}
            <span>{auto ? '過完這天自動記' : plan.date < todayISO() ? (kind === 'expense' ? '還沒按已繳' : '還沒按收到了') : kind === 'expense' ? '繳完按「已繳」' : '收到按「收到了」'}</span>
            {account && <span>· {account.name}</span>}
          </span>
        </span>
        <span className={cx('shrink-0 font-sans text-lg font-semibold tabular-nums opacity-65', kind === 'income' && 'text-leaf')}>
          {kind === 'income' && '+'}
          {money(row.amount)}
        </span>
      </button>
      {!auto && plan.next && (
        <Button variant="secondary" className="min-h-9 shrink-0 px-3" loading={busy} onClick={onDone}>
          {kind === 'expense' ? '已繳' : '收到了'}
        </Button>
      )}
    </li>
  )
}
