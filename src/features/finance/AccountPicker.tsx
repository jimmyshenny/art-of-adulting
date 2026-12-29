import { useState, type ReactNode } from 'react'
import { Banknote, CreditCard, Landmark, Lock, PiggyBank, Smartphone, TrendingUp } from 'lucide-react'
import { cx } from '../../components/ui'
import { sortForPicking, type Account, type AccountKind } from '../../lib/accounts'
import { useAuth } from '../../context/AuthContext'
import { money } from '../../lib/finance'

const ICONS = { bank: Landmark, cash: Banknote, card: CreditCard, emoney: Smartphone, invest: TrendingUp, other: PiggyBank }
export function AccountIcon({ kind, className }: { kind: AccountKind; className?: string }) {
  const I = ICONS[kind] ?? PiggyBank
  return <I className={className} aria-hidden />
}

/** 一開始先露出幾個，其他按「更多」 */
const FIRST = 5

/** 點選帳戶：名稱＋現在剩多少。共用的排前面，再來是自己的 */
export function AccountPicker({ label, accounts, value, onChange, hidden, none }: { label: string; accounts: Account[]; value: string; onChange: (id: string) => void; /** 選到的是另一半的個人帳戶：只寫是誰的 */ hidden?: string; none?: string }) {
  const { user } = useAuth()
  const [all, setAll] = useState(false)
  const sorted = sortForPicking(accounts, user?.id ?? '')
  // 只多一個就不用收起來；選到的一定看得到
  const shown = all || sorted.length <= FIRST + 1 ? sorted : sorted.filter((a, i) => i < FIRST || a.id === value)
  const chip = (id: string, on: boolean, body: ReactNode) => (
    <button
      key={id || 'none'}
      type="button"
      onClick={() => onChange(id)}
      aria-pressed={on}
      className={cx('flex min-h-11 items-center gap-2 rounded-xl border px-3 py-1.5 text-left text-[0.8125rem] transition-colors', on ? 'border-olive bg-olive text-cream' : 'border-ink/15 bg-paper text-ink/80')}
    >
      {body}
    </button>
  )
  return (
    <div>
      <p className="mb-2 text-sm font-medium text-ink/80">{label}</p>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
        {hidden && chip(value, true, hidden)}
        {shown.map((a) =>
          chip(
            a.id,
            a.id === value,
            <>
              <AccountIcon kind={a.kind} className="size-4 shrink-0" />
              <span className="leading-tight">
                <span className="flex items-center gap-1">
                  {a.name}
                  {a.visibility === 'personal' && <Lock className="size-3 shrink-0 opacity-70" aria-label="只有我" />}
                </span>
                <span className={cx('block text-[0.6875rem] tabular-nums', a.id === value ? 'text-cream/80' : 'text-ink/60')}>
                  {a.kind === 'card' && a.balance <= 0 ? `未繳 ${money(-a.balance)}` : money(a.balance)}
                </span>
              </span>
            </>,
          ),
        )}
        {none && chip('', value === '', none)}
        {shown.length < sorted.length && (
          <button type="button" onClick={() => setAll(true)} className="min-h-11 px-2 text-[0.8125rem] text-olive">
            更多（{sorted.length - shown.length}）
          </button>
        )}
      </div>
    </div>
  )
}
