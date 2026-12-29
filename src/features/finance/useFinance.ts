import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { toMessage } from '../../lib/errors'
import { todayISO } from '../../lib/dates'
import {
  BUDGET_COLUMNS,
  EXPENSE_COLUMNS,
  FIXED_COLUMNS,
  monthRange,
  shiftMonth,
  type Budget,
  type Category,
  type Expense,
  type FixedExpense,
} from '../../lib/finance'
import type { Visibility } from '../../lib/types'
import { notifyMoney, onMoney } from '../../lib/accounts'

/** 資料庫有沒有 account_id 欄位（還沒執行 phase24 就沒有，先照舊） */
let hasAccounts = true
function fit<T extends { account_id?: string | null }>(row: T): T {
  if (hasAccounts || !('account_id' in row)) return row
  const copy = { ...row }
  delete copy.account_id
  return copy
}

export interface ExpenseInput {
  visibility: Visibility
  amount: number
  spent_on: string
  category: Category
  payer_id: string | null
  payment_method: Expense['payment_method']
  description: string
  notes: string | null
  account_id?: string | null
}

export type FixedInput = Pick<
  FixedExpense,
  'visibility' | 'name' | 'amount' | 'category' | 'cycle' | 'next_due' | 'payer_id' | 'auto_pay' | 'is_active' | 'notes'
> & { account_id?: string | null }

/**
 * 讀取某個月份的財務資料。RLS 會自動過濾：
 * 共同資料 + 自己的個人資料；另一半的個人支出不會出現。
 */
export function useFinance(householdId: string | undefined, month: string) {
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [prevTotal, setPrevTotal] = useState(0)
  const [fixed, setFixed] = useState<FixedExpense[]>([])
  const [budgets, setBudgets] = useState<Budget[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const me = useRef(Symbol('finance')).current

  const load = useCallback(async (): Promise<void> => {
    if (!householdId) return
    const acct = hasAccounts ? ', account_id' : ''
    const extra = hasAccounts ? ', account_id, transfer_id' : ''
    const cur = monthRange(month)
    const prev = monthRange(shiftMonth(month, -1))
    const [eRes, pRes, fRes, bRes] = await Promise.all([
      supabase
        .from('expenses')
        .select(EXPENSE_COLUMNS + extra)
        .eq('household_id', householdId)
        .gte('spent_on', cur.start)
        .lt('spent_on', cur.end)
        .order('spent_on', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase.from('expenses').select('amount').eq('household_id', householdId).gte('spent_on', prev.start).lt('spent_on', prev.end),
      supabase.from('fixed_expenses').select(FIXED_COLUMNS + acct).eq('household_id', householdId).order('next_due', { ascending: true }),
      supabase.from('budgets').select(BUDGET_COLUMNS).eq('household_id', householdId),
    ])
    const err = eRes.error ?? pRes.error ?? fRes.error ?? bRes.error
    if (err && acct && /account_id|transfer_id/.test(err.message)) {
      hasAccounts = false
      return load()
    }
    if (err) {
      setError(toMessage(err))
    } else {
      setError(null)
      setExpenses((eRes.data ?? []) as unknown as Expense[])
      setPrevTotal(((pRes.data ?? []) as { amount: number }[]).reduce((s, r) => s + r.amount, 0))
      setFixed((fRes.data ?? []) as unknown as FixedExpense[])
      setBudgets((bRes.data ?? []) as Budget[])
    }
    setLoading(false)
  }, [householdId, month])

  // 換月份時保留畫面，背景重新載入
  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => onMoney(me, () => void load()), [me, load])

  // 另一半記帳時即時更新
  useEffect(() => {
    if (!householdId) return
    const refresh = () => {
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => void load(), 300)
    }
    const filter = `household_id=eq.${householdId}`
    const channel = supabase
      .channel(`finance:${householdId}:${month}:${Math.random().toString(36).slice(2, 8)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses', filter }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'fixed_expenses', filter }, refresh)
      .subscribe()
    return () => {
      window.clearTimeout(timer.current)
      void supabase.removeChannel(channel)
    }
  }, [householdId, month, load])

  const addExpense = useCallback(
    async (input: ExpenseInput) => {
      const { error } = await supabase.from('expenses').insert({ ...fit(input), household_id: householdId })
      if (error) throw error
      await load()
      notifyMoney(me)
    },
    [householdId, load, me],
  )

  const updateExpense = useCallback(
    async (id: string, patch: Partial<ExpenseInput>) => {
      const { error } = await supabase.from('expenses').update(fit(patch)).eq('id', id)
      if (error) throw error
      await load()
      notifyMoney(me)
    },
    [load, me],
  )

  const removeExpense = useCallback(
    async (id: string) => {
      const { error } = await supabase.from('expenses').delete().eq('id', id)
      if (error) throw error
      await load()
      notifyMoney(me)
    },
    [load, me],
  )

  const addFixed = useCallback(
    async (input: FixedInput) => {
      const { error } = await supabase.from('fixed_expenses').insert({ ...fit(input), household_id: householdId })
      if (error) throw error
      if (input.auto_pay && input.is_active && input.next_due <= todayISO()) await settleNow(householdId)
      await load()
      notifyMoney(me)
    },
    [householdId, load, me],
  )

  const updateFixed = useCallback(
    async (id: string, patch: Partial<FixedInput>) => {
      const { error } = await supabase.from('fixed_expenses').update(fit(patch)).eq('id', id)
      if (error) throw error
      await load()
      notifyMoney(me)
    },
    [load, me],
  )

  const removeFixed = useCallback(
    async (id: string) => {
      const { error } = await supabase.from('fixed_expenses').delete().eq('id', id)
      if (error) throw error
      await load()
      notifyMoney(me)
    },
    [load, me],
  )

  const payFixed = useCallback(
    async (id: string, paidOn: string, amount: number) => {
      const { error } = await supabase.rpc('pay_fixed_expense', { p_fixed_id: id, p_paid_on: paidOn, p_amount: amount })
      if (error) throw error
      await load()
      notifyMoney(me)
    },
    [load, me],
  )

  /** 設定預算：amount 為 null 代表刪除 */
  const saveBudget = useCallback(
    async (visibility: Visibility, category: Category | null, amount: number | null, existing: Budget | undefined) => {
      if (existing) {
        const res =
          amount === null
            ? await supabase.from('budgets').delete().eq('id', existing.id)
            : await supabase.from('budgets').update({ amount }).eq('id', existing.id)
        if (res.error) throw res.error
      } else if (amount !== null) {
        const { error } = await supabase.from('budgets').insert({ household_id: householdId, visibility, category, amount })
        if (error) throw error
      }
    },
    [householdId],
  )

  return {
    expenses,
    prevTotal,
    fixed,
    budgets,
    loading,
    error,
    reload: load,
    addExpense,
    updateExpense,
    removeExpense,
    addFixed,
    updateFixed,
    removeFixed,
    payFixed,
    saveBudget,
  }
}

export type FinanceApi = ReturnType<typeof useFinance>

/** 打開 App 時，把到期的自動扣款補記成支出（每天每個裝置執行一次） */
/** 剛新增、今天就到期的：馬上記，不用等明天 */
export async function settleNow(householdId: string | undefined) {
  if (householdId) await supabase.rpc('settle_auto_payments', { p_household_id: householdId })
}

export async function settleAutoPaymentsOnce(householdId: string): Promise<number> {
  const key = `aoa.autopay.${householdId}`
  const today = new Date().toDateString()
  try {
    if (localStorage.getItem(key) === today) return 0
  } catch {
    /* 無法使用 localStorage 時照常執行 */
  }
  const { data, error } = await supabase.rpc('settle_auto_payments', { p_household_id: householdId })
  if (error) return 0
  try {
    localStorage.setItem(key, today)
  } catch {
    /* ignore */
  }
  return typeof data === 'number' ? data : 0
}
