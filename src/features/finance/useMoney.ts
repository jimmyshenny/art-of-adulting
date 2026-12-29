import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { toMessage } from '../../lib/errors'
import { monthRange } from '../../lib/finance'
import {
  ACCOUNT_COLUMNS,
  INCOME_COLUMNS,
  TEMPLATE_COLUMNS,
  TRANSFER_COLUMNS,
  notifyMoney,
  onMoney,
  type Account,
  type Income,
  type MoneyTemplate,
  type Transfer,
} from '../../lib/accounts'

export type AccountInput = Pick<Account, 'visibility' | 'name' | 'kind' | 'opening_balance' | 'in_total' | 'is_archived'>
export type IncomeInput = Pick<Income, 'visibility' | 'amount' | 'received_on' | 'category' | 'account_id' | 'description' | 'notes'>
export type TransferInput = Pick<Transfer, 'from_account' | 'to_account' | 'amount' | 'moved_on' | 'description'>
export type TemplateInput = Pick<MoneyTemplate, 'visibility' | 'kind' | 'name' | 'amount' | 'category' | 'account_id'>

const notReady = (msg: string) => /does not exist|Could not find|schema cache/i.test(msg)

/**
 * 資產庫、收入、轉帳、常用範本。
 * month 給 null＝只要帳戶和範本（記一筆的畫面用），不讀收入和轉帳。
 * 另一半的個人帳戶、個人收入不會出現（RLS）。
 */
export function useMoney(householdId: string | undefined, month: string | null) {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [incomes, setIncomes] = useState<Income[]>([])
  const [transfers, setTransfers] = useState<Transfer[]>([])
  const [templates, setTemplates] = useState<MoneyTemplate[]>([])
  /** null＝還在讀；false＝資料庫還沒執行 phase24 */
  const [ready, setReady] = useState<boolean | null>(null)
  const [error, setError] = useState<string | null>(null)
  const me = useRef(Symbol('money')).current
  const timer = useRef<number | undefined>(undefined)

  const load = useCallback(async () => {
    if (!householdId) return
    const r = month ? monthRange(month) : null
    const [a, b, t, i, m] = await Promise.all([
      supabase.from('accounts').select(ACCOUNT_COLUMNS).eq('household_id', householdId).order('position', { ascending: true }).order('created_at', { ascending: true }),
      supabase.from('account_balances').select('account_id, balance').eq('household_id', householdId),
      supabase.from('money_templates').select(TEMPLATE_COLUMNS).eq('household_id', householdId).order('position', { ascending: true }),
      r ? supabase.from('incomes').select(INCOME_COLUMNS).eq('household_id', householdId).gte('received_on', r.start).lt('received_on', r.end).order('received_on', { ascending: false }) : null,
      r ? supabase.from('transfers').select(TRANSFER_COLUMNS).eq('household_id', householdId).gte('moved_on', r.start).lt('moved_on', r.end).order('moved_on', { ascending: false }) : null,
    ])
    const err = a.error ?? b.error ?? t.error ?? i?.error ?? m?.error
    if (err) {
      if (notReady(err.message)) setReady(false)
      else setError(toMessage(err))
      return
    }
    const bal = new Map(((b.data ?? []) as unknown as { account_id: string; balance: number }[]).map((x) => [x.account_id, Number(x.balance)]))
    setAccounts(((a.data ?? []) as unknown as Account[]).map((x) => ({ ...x, balance: bal.get(x.id) ?? x.opening_balance })))
    setTemplates((t.data ?? []) as unknown as MoneyTemplate[])
    if (i) setIncomes((i.data ?? []) as unknown as Income[])
    if (m) setTransfers((m.data ?? []) as unknown as Transfer[])
    setError(null)
    setReady(true)
  }, [householdId, month])

  useEffect(() => {
    void load()
  }, [load])
  useEffect(() => onMoney(me, () => void load()), [me, load])

  // 另一半記帳時即時更新
  useEffect(() => {
    if (!householdId || !month || !ready) return
    const refresh = () => {
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => void load(), 300)
    }
    const filter = `household_id=eq.${householdId}`
    let ch = supabase.channel(`money:${householdId}:${Math.random().toString(36).slice(2, 8)}`)
    for (const table of ['accounts', 'incomes', 'transfers', 'expenses']) ch = ch.on('postgres_changes', { event: '*', schema: 'public', table, filter }, refresh)
    ch.subscribe()
    return () => {
      window.clearTimeout(timer.current)
      void supabase.removeChannel(ch)
    }
  }, [householdId, month, ready, load])

  /** 寫入 → 重新讀 → 通知同一頁其他區塊 */
  const run = useCallback(
    async (work: PromiseLike<{ error: { message: string } | null }>) => {
      const { error: e } = await work
      if (e) throw e
      await load()
      notifyMoney(me)
    },
    [load, me],
  )
  const insert = (table: string, row: object) => run(supabase.from(table).insert({ ...row, household_id: householdId }))
  const update = (table: string, id: string, patch: object) => run(supabase.from(table).update(patch).eq('id', id))
  const remove = (table: string, id: string) => run(supabase.from(table).delete().eq('id', id))

  return {
    accounts,
    incomes,
    transfers,
    templates,
    ready,
    error,
    reload: load,
    accountOf: (id: string | null) => accounts.find((a) => a.id === id),
    addAccount: (x: AccountInput) => insert('accounts', { ...x, position: Math.min(1000, Math.max(0, ...accounts.map((a) => a.position)) + 10) }),
    updateAccount: (id: string, x: Partial<AccountInput>) => update('accounts', id, x),
    removeAccount: (id: string) => remove('accounts', id),
    addIncome: (x: IncomeInput) => insert('incomes', x),
    updateIncome: (id: string, x: Partial<IncomeInput>) => update('incomes', id, x),
    removeIncome: (id: string) => remove('incomes', id),
    addTransfer: (x: TransferInput) => insert('transfers', x),
    updateTransfer: (id: string, x: Partial<TransferInput>) => update('transfers', id, x),
    removeTransfer: (id: string) => remove('transfers', id),
    /** 同名的常用範本就更新，不會重複 */
    saveTemplate: (x: TemplateInput) => {
      const old = templates.find((t) => t.kind === x.kind && t.name === x.name)
      return old ? update('money_templates', old.id, x) : insert('money_templates', { ...x, position: Math.min(1000, Math.max(0, ...templates.map((t) => t.position)) + 10) })
    },
    removeTemplate: (id: string) => remove('money_templates', id),
  }
}

export type MoneyApi = ReturnType<typeof useMoney>
