import { useState, type ReactNode } from 'react'
import { ArrowLeftRight, Lock, Plus, Users } from 'lucide-react'
import { Avatar, Button, EmptyState, ErrorState, LoadingBlock, SectionHeader, cx } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useHousehold } from '../../context/HouseholdContext'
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
  const { user } = useAuth()
  const { members } = useHousehold()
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
  const usable = totalsOf(on, true).net
  // 自己、另一半、共用；名單外的（已離開的成員）歸到共用
  const ids = members.map((m) => m.user_id).sort((a, b) => Number(b === user?.id) - Number(a === user?.id))
  const row = (a: Account) => (
    <li key={a.id} data-hit={`accounts:${a.id}`}>
      <button type="button" onClick={() => setViewing(a.id)} className="flex min-h-14 w-full items-center gap-3 py-2 text-left">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-linen/45 text-wood">
          <AccountIcon kind={a.kind} className="size-[1.125rem]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-[0.9375rem]">
            <span className="truncate">{a.name}</span>
            {a.visibility === 'personal' && <Lock className="size-3 shrink-0 text-ink/55" aria-label="只有我看得到" />}
          </span>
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
  const group = (key: string, title: string, icon: ReactNode, list: Account[]) =>
    list.length > 0 && (
      <div key={key} role="group" aria-label={title}>
        <div className="flex items-center justify-between border-b hairline pb-2 text-sm">
          <span className="inline-flex items-center gap-2 font-medium">
            {icon} {title}
          </span>
          <span className="font-medium tabular-nums text-ink/80">{money(totalsOf(list).net)}</span>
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
          <div className="rounded-2xl bg-olive px-5 py-5 text-cream">
            <p className="text-center text-sm opacity-85">淨資產</p>
            <p className="mt-1 text-center font-sans text-[min(2.25rem,9vw)] font-semibold leading-tight tabular-nums">{money(t.net)}</p>
            <div className="mt-4 grid grid-cols-2 divide-x divide-cream/25 border-t border-cream/25 pt-3 text-center">
              <div>
                <p className="text-xs opacity-85">總資產</p>
                <p className="mt-0.5 font-sans text-lg font-semibold tabular-nums">{money(t.assets)}</p>
              </div>
              <div>
                <p className="text-xs opacity-85">負債</p>
                <p className="mt-0.5 font-sans text-lg font-semibold tabular-nums">{money(t.debts)}</p>
              </div>
            </div>
          </div>
          {usable !== t.net && (
            <p className="mt-3 flex items-baseline justify-between gap-3 px-1 text-sm text-ink/75">
              <span>計入餘額的</span>
              <span className="font-semibold tabular-nums text-ink">{money(usable)}</span>
            </p>
          )}
          <div className="mt-7 grid gap-7 lg:grid-cols-2 lg:gap-12">
            {ids.map((id) => group(id, nameOf(id), <Avatar name={nameOf(id)} size="sm" />, on.filter((a) => a.holder_id === id)))}
            {group('all', '共用', <span className="grid size-6 place-items-center rounded-full bg-linen/45 text-wood"><Users className="size-3.5" aria-hidden /></span>, on.filter((a) => !a.holder_id || !ids.includes(a.holder_id)))}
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
      <p className="mt-5 text-xs text-ink/60">有鎖頭的帳戶只有自己看得到。另一半設成「只有我」的，不會出現在這裡，也不會算進來。</p>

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
