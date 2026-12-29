import { ArrowLeftRight, Lock, Users } from 'lucide-react'
import { Badge, cx } from '../../components/ui'
import { categoryLabel, money } from '../../lib/finance'
import { incomeLabel, type Account } from '../../lib/accounts'
import type { Entry } from './EntryForm'

export const entryDate = (e: Entry) => (e.kind === 'expense' ? e.row.spent_on : e.kind === 'income' ? e.row.received_on : e.row.moved_on)
/** 最新的在上面 */
export const byNewest = (a: Entry, b: Entry) => entryDate(b).localeCompare(entryDate(a)) || b.row.created_at.localeCompare(a.row.created_at)
const TABLE = { expense: 'expenses', income: 'incomes', transfer: 'transfers' }

/** 一筆收支。side：在某個帳戶裡看的時候，轉帳是轉進還是轉出 */
export function EntryRow({ entry, accountOf, nameOf, onOpen, side, showDate }: { entry: Entry; accountOf: (id: string | null) => Account | undefined; nameOf: (id: string | null | undefined) => string; onOpen: () => void; side?: 'in' | 'out'; showDate?: string }) {
  const { kind, row } = entry
  const acct = (id: string | null) => (id ? (accountOf(id)?.name ?? '另一半的帳戶') : '')
  const shared = kind !== 'transfer' && row.visibility === 'shared'
  const title = row.description || (kind === 'expense' ? categoryLabel(row.category) : kind === 'income' ? incomeLabel(row.category) : row.kind === 'adjust' ? '餘額調整' : '轉帳')
  /** 只有一邊的餘額調整 */
  const single = entry.kind === 'transfer' && entry.row.kind === 'adjust' && !(entry.row.from_account && entry.row.to_account)
  const plus = kind === 'income' || side === 'in' || (single && !side && entry.kind === 'transfer' && !!entry.row.to_account)
  const from = entry.kind === 'transfer' ? null : entry.row.account_id
  return (
    <li data-hit={`${TABLE[kind]}:${row.id}`}>
      <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 py-2.5 text-left">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[0.9375rem]">{title}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-ink/70">
            {showDate && <span className="tabular-nums">{showDate}</span>}
            {entry.kind === 'transfer' ? (
              single ? <span>{acct(entry.row.to_account ?? entry.row.from_account)}</span> :
              <span className="inline-flex items-center gap-1">
                <ArrowLeftRight className="size-3" aria-hidden /> {acct(entry.row.from_account) || '已刪除的帳戶'} → {acct(entry.row.to_account) || '已刪除的帳戶'}
              </span>
            ) : (
              <>
                <Badge tone={shared ? 'shared' : 'personal'}>
                  {shared ? <Users className="size-3" /> : <Lock className="size-3" />} {shared ? '共同' : '只有我'}
                </Badge>
                <span>{entry.kind === 'expense' ? categoryLabel(entry.row.category) : incomeLabel(entry.row.category)}</span>
                {from && accountOf(from) ? <span>· {acct(from)}</span> : entry.kind === 'expense' && shared && entry.row.payer_id ? <span>· {nameOf(entry.row.payer_id)} 付</span> : null}
                {entry.kind === 'expense' && entry.row.fixed_expense_id && <span>· 固定支出</span>}
              </>
            )}
          </p>
        </div>
        <span className={cx('shrink-0 font-sans text-lg font-semibold tabular-nums', plus && kind === 'income' ? 'text-leaf' : plus && side ? 'text-leaf' : kind === 'transfer' && !side && 'text-ink/60')}>
          {plus ? '+' : single && '−'}
          {money(row.amount)}
        </span>
      </button>
    </li>
  )
}
