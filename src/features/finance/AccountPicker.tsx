import type { ReactNode } from 'react'
import { Banknote, CreditCard, Landmark, Lock, PiggyBank, Smartphone, TrendingUp } from 'lucide-react'
import { cx } from '../../components/ui'
import type { Account, AccountKind } from '../../lib/accounts'
import { money } from '../../lib/finance'

const ICONS = { bank: Landmark, cash: Banknote, card: CreditCard, emoney: Smartphone, invest: TrendingUp, other: PiggyBank }
export function AccountIcon({ kind, className }: { kind: AccountKind; className?: string }) {
  const I = ICONS[kind] ?? PiggyBank
  return <I className={className} aria-hidden />
}

/** 點選帳戶：名稱＋現在剩多少 */
export function AccountPicker({ label, accounts, value, onChange, hidden, none }: { label: string; accounts: Account[]; value: string; onChange: (id: string) => void; /** 選到的是另一半的個人帳戶：只寫是誰的 */ hidden?: string; none?: string }) {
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
        {accounts.map((a) =>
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
      </div>
    </div>
  )
}
