import { useEffect, useState } from 'react'
import { ArrowLeftRight, Pencil, Plus, Scale } from 'lucide-react'
import { Button, ErrorState, LoadingBlock, Modal } from '../../components/ui'
import { supabase } from '../../lib/supabase'
import { toMessage } from '../../lib/errors'
import { formatShort } from '../../lib/dates'
import { EXPENSE_COLUMNS, money, type Expense } from '../../lib/finance'
import { INCOME_COLUMNS, TRANSFER_COLUMNS, accountKindLabel, type Account, type Income, type Transfer } from '../../lib/accounts'
import { EntryRow, byNewest, entryDate } from './EntryRow'
import type { Entry, EntryStart } from './EntryForm'
import { InTotal } from './AccountForm'

const LIMIT = 50

/** 一個帳戶的餘額和最近的進出 */
export function AccountDetail({ account, accountOf, nameOf, onClose, onEdit, onAdd, onOpen, onInTotal, onAdjust }: { account: Account | null; onAdjust: () => void; onInTotal: (v: boolean) => Promise<void>; accountOf: (id: string | null) => Account | undefined; nameOf: (id: string | null | undefined) => string; onClose: () => void; onEdit: () => void; onAdd: (s: EntryStart) => void; onOpen: (e: Entry) => void }) {
  const [rows, setRows] = useState<Entry[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const id = account?.id

  const load = async () => {
    if (!id) return
    setErr(null)
    const [e, i, t] = await Promise.all([
      supabase.from('expenses').select(`${EXPENSE_COLUMNS}, account_id, transfer_id`).eq('account_id', id).order('spent_on', { ascending: false }).limit(LIMIT),
      supabase.from('incomes').select(INCOME_COLUMNS).eq('account_id', id).order('received_on', { ascending: false }).limit(LIMIT),
      supabase.from('transfers').select(TRANSFER_COLUMNS).or(`from_account.eq.${id},to_account.eq.${id}`).order('moved_on', { ascending: false }).limit(LIMIT),
    ])
    const bad = e.error ?? i.error ?? t.error
    if (bad) return setErr(toMessage(bad))
    setRows(
      [
        ...((e.data ?? []) as unknown as Expense[]).map((row): Entry => ({ kind: 'expense', row })),
        ...((i.data ?? []) as unknown as Income[]).map((row): Entry => ({ kind: 'income', row })),
        ...((t.data ?? []) as unknown as Transfer[]).map((row): Entry => ({ kind: 'transfer', row })),
      ]
        .sort(byNewest)
        .slice(0, LIMIT),
    )
  }
  // 打開、或餘額變了就重讀
  useEffect(() => {
    if (!id) return setRows(null)
    void load()
  }, [id, account?.balance]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!account) return null
  const card = account.kind === 'card'
  return (
    <Modal open onClose={onClose} eyebrow={`${accountKindLabel(account.kind)} · ${account.visibility === 'personal' ? '只有我看得到' : account.holder_id ? nameOf(account.holder_id) : '共用'}`} title={account.name}>
      <p className="text-xs text-ink/70">{card && account.balance <= 0 ? '還沒繳的卡費' : '現在有'}</p>
      <p className="mt-1 font-sans text-[2.25rem] font-semibold leading-none tabular-nums">{money(card && account.balance <= 0 ? -account.balance : account.balance)}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {!account.is_archived && (
          <>
            <Button className="min-h-10 px-4" onClick={() => onAdd({ kind: 'expense', account: account.id })}>
              <Plus className="size-4" /> 記一筆
            </Button>
            <Button variant="secondary" className="min-h-10 px-4" onClick={() => onAdd(card ? { kind: 'transfer', to: account.id } : { kind: 'transfer', account: account.id })}>
              <ArrowLeftRight className="size-4" /> {card ? '繳卡費' : '轉帳'}
            </Button>
            <Button variant="secondary" className="min-h-10 px-4" onClick={onAdjust}>
              <Scale className="size-4" /> 調整餘額
            </Button>
          </>
        )}
        <Button variant="ghost" className="min-h-10 px-3" onClick={onEdit}>
          <Pencil className="size-4" /> 編輯
        </Button>
      </div>
      {!account.is_archived && (
        <div className="mt-4">
          <InTotal
            value={account.in_total}
            disabled={busy}
            onChange={(v) => {
              setBusy(true)
              void onInTotal(v)
                .catch((e) => setErr(toMessage(e)))
                .finally(() => setBusy(false))
            }}
          />
        </div>
      )}
      <p className="eyebrow mb-1 mt-7">Recent · 最近的進出</p>
      {err ? (
        <ErrorState message={err} onRetry={() => void load()} />
      ) : !rows ? (
        <LoadingBlock />
      ) : rows.length === 0 ? (
        <p className="border-t hairline py-4 text-sm text-ink/65">還沒有紀錄。記帳時選這個帳戶，就會出現在這裡。</p>
      ) : (
        <ul className="divide-y divide-ink/10 border-y hairline">
          {rows.map((e) => (
            <EntryRow key={`${e.kind}${e.row.id}`} entry={e} accountOf={accountOf} nameOf={nameOf} onOpen={() => onOpen(e)} showDate={formatShort(entryDate(e))} side={e.kind === 'transfer' ? (e.row.to_account === account.id ? 'in' : 'out') : undefined} />
          ))}
        </ul>
      )}
      {rows && rows.length >= LIMIT && <p className="mt-2 text-xs text-ink/60">只顯示最近 {LIMIT} 筆，更早的到「收支」換月份看。</p>}
    </Modal>
  )
}
