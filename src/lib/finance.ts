// 財務模組：型別、常數與格式化（對應 supabase/phase2a_finances.sql）
import type { CustomCategory, Visibility } from './types'
import { todayISO } from './dates'
import { labelOf } from './categoryLabels'

export type Category =
  | 'food' | 'dining' | 'transport' | 'household' | 'shopping' | 'entertainment'
  | 'medical' | 'insurance' | 'bills' | 'gifts' | 'travel' | 'other' | CustomCategory

export const CATEGORIES: { value: Category; label: string }[] = [
  { value: 'food', label: '食材雜貨' },
  { value: 'dining', label: '外食' },
  { value: 'transport', label: '交通' },
  { value: 'household', label: '居家' },
  { value: 'shopping', label: '購物' },
  { value: 'entertainment', label: '娛樂' },
  { value: 'medical', label: '醫療' },
  { value: 'insurance', label: '保險與年金' },
  { value: 'bills', label: '帳單與通訊' },
  { value: 'gifts', label: '禮物' },
  { value: 'travel', label: '旅行' },
  { value: 'other', label: '其他' },
]
export const categoryLabel = (c: string | null) => (c ? labelOf('expense', c) || '其他' : '總預算')

export type PaymentMethod = 'cash' | 'card' | 'transfer' | 'mobile' | 'other'
export const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'cash', label: '現金' },
  { value: 'card', label: '信用卡' },
  { value: 'mobile', label: '行動支付' },
  { value: 'transfer', label: '轉帳' },
  { value: 'other', label: '其他' },
]

export type Cycle = 'monthly' | 'bimonthly' | 'quarterly' | 'semiannual' | 'yearly'
export const CYCLES: { value: Cycle; label: string; months: number }[] = [
  { value: 'monthly', label: '每月', months: 1 },
  { value: 'bimonthly', label: '每兩個月', months: 2 },
  { value: 'quarterly', label: '每季', months: 3 },
  { value: 'semiannual', label: '每半年', months: 6 },
  { value: 'yearly', label: '每年', months: 12 },
]
export const cycleLabel = (c: Cycle) => CYCLES.find((x) => x.value === c)?.label ?? ''
export const monthlyAverage = (amount: number, c: Cycle) => amount / (CYCLES.find((x) => x.value === c)?.months ?? 1)

export interface Expense {
  id: string
  household_id: string
  owner_id: string
  visibility: Visibility
  amount: number
  spent_on: string
  category: Category
  payer_id: string | null
  payment_method: PaymentMethod
  description: string
  notes: string | null
  fixed_expense_id: string | null
  /** 從哪個帳戶付（phase24） */
  account_id: string | null
  /** 這是哪一筆轉帳的手續費（phase24） */
  transfer_id?: string | null
  updated_by: string | null
  created_at: string
  updated_at: string
}
export const EXPENSE_COLUMNS =
  'id, household_id, owner_id, visibility, amount, spent_on, category, payer_id, payment_method, description, notes, fixed_expense_id, updated_by, created_at, updated_at'

export interface FixedExpense {
  id: string
  household_id: string
  owner_id: string
  visibility: Visibility
  name: string
  amount: number
  category: Category
  cycle: Cycle
  next_due: string
  payer_id: string | null
  auto_pay: boolean
  is_active: boolean
  notes: string | null
  /** 從哪個帳戶扣（phase24） */
  account_id: string | null
  /** 原本是幾號（phase25）：小月用月底，下個月回到這一天 */
  due_day?: number | null
  /** 只刪掉某一次：這些日期跳過（phase25） */
  skipped?: string[]
  /** 從這天（含）開始就沒有了（phase25） */
  ends_before?: string | null
  updated_by: string | null
  created_at: string
  updated_at: string
}
/** 全部欄位：比較新的欄位資料庫還沒有也不會出錯 */
export const FIXED_COLUMNS = '*'

export interface Budget {
  id: string
  household_id: string
  owner_id: string
  visibility: Visibility
  category: Category | null
  amount: number
}
export const BUDGET_COLUMNS = 'id, household_id, owner_id, visibility, category, amount'

/** NT$1,234 */
export function money(n: number): string {
  return `NT$${Math.round(n).toLocaleString('zh-TW')}`
}

/** 'YYYY-MM' → 該月第一天 / 下個月第一天 */
export function monthRange(ym: string): { start: string; end: string } {
  const [y, m] = ym.split('-').map(Number)
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
  return { start: `${ym}-01`, end: `${next}-01` }
}

export function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export const thisMonth = () => todayISO().slice(0, 7)

export function monthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number)
  return `${y} 年 ${m} 月`
}

/** 輸入的金額字串 → 正整數，不合法回傳 null */
export function parseAmount(s: string): number | null {
  const n = Number(s.replace(/[,\s]/g, ''))
  if (!Number.isFinite(n) || n <= 0 || n > 10_000_000) return null
  return Math.round(n)
}
