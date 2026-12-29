import { useState, type ReactNode } from 'react'
import { ArrowLeftRight, Lock, Plus, Users } from 'lucide-react'
import { Button, EmptyState, ErrorState, LoadingBlock, SectionHeader, cx } from '../../components/ui'
import { useHit } from '../../lib/hit'
import { money } from '../../lib/finance'
import { accountKindLabel, totalsOf, type Account, type AccountKind } from '../../lib/accounts'
import { AccountDetail } from './AccountDetail'
import { AccountForm, type AccountStart } from './AccountForm'
import { AccountIcon } from './AccountPicker'
import { AdjustForm } from './AdjustForm'
import type { Entry, EntryStart } from './EntryForm'
import type { MoneyApi } from './useMoney'

const QUICK: { name: string; kind: AccountKind }[] = [
  { name: '共同帳戶', kind: 'bank' },
  { name: '家用錢包', kind: 'cash' },
  { name: '信用卡', kind: 'card' },
]

/** 資產庫：錢放在哪裡、各剩多少 */
export function AssetsTab({ api, nameOf, onAdd, onOpen }: { api: MoneyApi; nameOf: (id: string | null | undefined) => string; onAdd: (s: EntryStart) => void; onOpen: (e: Entry) => void }) {
  const [viewing, setViewing] = useState<string | null>(null)
  const [form, setForm] = useState<{ account: Account | null; start?: AccountStart } | null>(null)
  const [adjusting, setAdjusting] = useState<string | null>(null)
  const [showOld, setShowOld] = useState(false)
  useHit('accounts', (h) => setShowOld(!!api.accountOf(h.id)?.is_archived))

  if (api.error) return <ErrorState message={api.error} onRetry={() => void api.reload()} />
  if (api.ready === null) return <LoadingBlock />
  if (!api.ready)
    return <EmptyState title="資產庫還沒開通" body="到 Supabase 的 SQL Editor 執行一次 phase24_accounts.sql，再重新打開 App 就可以用。" />

  const on = api.accounts.filter((a) => !a.is_archived)
  const old = api.accounts.filter((a) => a.is_archived)
  const t = totalsOf(on)
  const aside = on.filter((a) => !a.in_total)
  const row = (a: Account) => (
    <li key={a.id} data-hit={`accounts:${a.id}`}>
      <button type="button" onClick={() => setViewing(a.id)} className="flex min-h-14 w-full items-center gap-3 py-2 text-left">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-linen/45 text-wood">
          <AccountIcon kind={a.kind} className="size-[1.125rem]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[0.9375rem]">{a.name}</span>
          <span className="block text-xs text-ink/65">
            {accountKindLabel(a.kind)}
            {!a.in_total && ' · 不計入餘額'}
          </span>
        </span>
        <span className={cx('shrink-0 text-right font-sans text-lg font-semibold tabular-nums', a.balance < 0 && 'text-clay')}>
          {a.kind === 'card' && a.balance < 0 && <span className="mr-1.5 text-xs font-normal">未繳</span>}
          {money(a.kind === 'card' && a.balance < 0 ? -a.balance : a.balance)}
        </span>
      </button>
    </li>
  )
  const group = (title: string, icon: ReactNode, list: Account[]) =>
    list.length > 0 && (
      <div>
        <div className="flex items-baseline justify-between border-b hairline pb-1 text-xs text-ink/70">
          <span className="inline-flex items-center gap-1">
            {icon} {title}
          </span>
          <span className="tabular-nums">{money(totalsOf(list).net)}</span>
        </div>
        <ul className="divide-y divide-ink/10">{list.map(row)}</ul>
      </div>
    )

  return (
    <section aria-label="資產庫">
      <SectionHeader
        eyebrow="Accounts"
        title="資產庫"
        action={
          <div className="flex">
            {on.length > 1 && (
              <Button variant="ghost" className="min-h-9 px-3" onClick={() => onAdd({ kind: 'transfer' })}>
                <ArrowLeftRight className="size-4" /> 轉帳
              </Button>
            )}
            <Button variant="ghost" className="min-h-9 px-3" onClick={() => setForm({ account: null })}>
              <Plus className="size-4" /> 新增
            </Button>
          </div>
        }
      />
      {on.length === 0 ? (
        <EmptyState
          title="把放錢的地方加進來"
          en="Where the money lives"
          body="加好之後，記帳時選用哪個付，餘額就會自動扣掉。先從常用的開始："
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {QUICK.map((q) => (
                <Button key={q.name} variant="secondary" className="min-h-10 px-4" onClick={() => setForm({ account: null, start: q })}>
                  <Plus className="size-4" /> {q.name}
                </Button>
              ))}
            </div>
          }
        />
      ) : (
        <>
          <p className="text-xs text-ink/70">餘額</p>
          <p className={cx('mt-1 font-sans text-[2.25rem] font-semibold leading-none tabular-nums', t.net < 0 && 'text-clay')}>{money(t.net)}</p>
          {t.debts > 0 && (
            <p className="mt-2 text-sm text-ink/70">
              有 {money(t.assets)}，要繳 {money(t.debts)}
            </p>
          )}
          {aside.length > 0 && <p className="mt-1 text-sm text-ink/70">不計入餘額的另外有 {money(aside.reduce((n, a) => n + a.balance, 0))}</p>}
          <div className="mt-6 grid gap-7 lg:grid-cols-2 lg:gap-12">
            {group('共同', <Users className="size-3" />, on.filter((a) => a.visibility === 'shared'))}
            {group('只有我', <Lock className="size-3" />, on.filter((a) => a.visibility === 'personal'))}
          </div>
        </>
      )}
      {old.length > 0 && (
        <div className="mt-5">
          <button type="button" onClick={() => setShowOld((v) => !v)} className="min-h-10 text-sm text-ink/65">
            {showOld ? '收起' : '看'}不再使用的帳戶（{old.length}）
          </button>
          {showOld && <ul className="divide-y divide-ink/10 opacity-70">{old.map(row)}</ul>}
        </div>
      )}
      <p className="mt-5 text-xs text-ink/60">另一半的個人帳戶只有他自己看得到，不會出現在這裡，也不會算進餘額。</p>

      <AccountDetail
        account={api.accountOf(viewing) ?? null}
        accountOf={api.accountOf}
        nameOf={nameOf}
        onClose={() => setViewing(null)}
        onEdit={() => setForm({ account: api.accountOf(viewing) ?? null })}
        onAdd={onAdd}
        onOpen={onOpen}
        onAdjust={() => setAdjusting(viewing)}
        onInTotal={(v) => api.updateAccount(viewing!, { in_total: v })}
      />
      <AdjustForm account={api.accountOf(adjusting) ?? null} api={api} onClose={() => setAdjusting(null)} />
      <AccountForm open={!!form} account={form?.account ?? null} start={form?.start} api={api} onClose={() => setForm(null)} />
    </section>
  )
}
