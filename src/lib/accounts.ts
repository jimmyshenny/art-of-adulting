// 資產庫、收入、轉帳、常用範本（對應 supabase/phase24_accounts.sql）
import type { CustomCategory, Visibility } from './types'
import type { Category, Cycle, PaymentMethod } from './finance'
import { labelOf } from './categoryLabels'

export type AccountKind = 'cash' | 'bank' | 'card' | 'emoney' | 'invest' | 'other'
export const ACCOUNT_KINDS: { value: AccountKind; label: string; example: string; pay: PaymentMethod }[] = [
  { value: 'bank', label: '銀行', example: '共同帳戶', pay: 'transfer' },
  { value: 'cash', label: '現金', example: '家用錢包', pay: 'cash' },
  { value: 'card', label: '信用卡', example: '國泰信用卡', pay: 'card' },
  { value: 'emoney', label: '電子支付', example: '悠遊卡、LINE Pay', pay: 'mobile' },
  { value: 'invest', label: '投資', example: '股票、基金', pay: 'other' },
  { value: 'other', label: '其他', example: '定存、儲蓄險', pay: 'other' },
]
export const accountKindLabel = (k: AccountKind) => ACCOUNT_KINDS.find((x) => x.value === k)?.label ?? '其他'
/** 用這個帳戶付，付款方式就是什麼 */
export const payOf = (k: AccountKind): PaymentMethod => ACCOUNT_KINDS.find((x) => x.value === k)?.pay ?? 'other'

export interface Account {
  id: string
  household_id: string
  owner_id: string
  visibility: Visibility
  /** 誰的帳戶；null＝共用 */
  holder_id: string | null
  name: string
  kind: AccountKind
  opening_balance: number
  in_total: boolean
  is_archived: boolean
  position: number
  created_at: string
  /** 現在有多少（信用卡是負的＝還沒繳的） */
  balance: number
}
export const ACCOUNT_COLUMNS = 'id, household_id, owner_id, visibility, name, kind, opening_balance, in_total, is_archived, position, created_at'

export type IncomeCategory = 'salary' | 'bonus' | 'interest' | 'gift' | 'refund' | 'other' | CustomCategory
export const INCOME_CATEGORIES: { value: IncomeCategory; label: string }[] = [
  { value: 'salary', label: '薪水' },
  { value: 'bonus', label: '獎金' },
  { value: 'interest', label: '利息投資' },
  { value: 'gift', label: '禮金' },
  { value: 'refund', label: '退款' },
  { value: 'other', label: '其他' },
]
export const incomeLabel = (c: string) => labelOf('income', c) || '其他'

export interface Income {
  id: string
  household_id: string
  owner_id: string
  visibility: Visibility
  amount: number
  received_on: string
  category: IncomeCategory
  account_id: string | null
  description: string
  notes: string | null
  /** 由哪個固定收入產生 */
  fixed_income_id: string | null
  created_at: string
  updated_at: string
}
export const INCOME_COLUMNS = 'id, household_id, owner_id, visibility, amount, received_on, category, account_id, description, notes, fixed_income_id, created_at, updated_at'

/** 固定收入：薪水這種每個月固定進來的 */
export interface FixedIncome {
  id: string
  household_id: string
  owner_id: string
  visibility: Visibility
  name: string
  amount: number
  category: IncomeCategory
  cycle: Cycle
  next_due: string
  /** 到期自動記成收入 */
  auto_add: boolean
  is_active: boolean
  account_id: string | null
  notes: string | null
  /** 原本是幾號（phase25） */
  due_day?: number | null
  /** 只刪掉某一次：這些日期跳過（phase25） */
  skipped?: string[]
  /** 從這天（含）開始就沒有了（phase25） */
  ends_before?: string | null
}
export const FIXED_INCOME_COLUMNS = '*'

export interface Transfer {
  id: string
  household_id: string
  owner_id: string
  /** adjust＝調整餘額，可以只有一邊的帳戶 */
  kind: 'transfer' | 'adjust'
  from_account: string | null
  to_account: string | null
  amount: number
  moved_on: string
  description: string
  created_at: string
}
export const TRANSFER_COLUMNS = 'id, household_id, owner_id, kind, from_account, to_account, amount, moved_on, description, created_at'

export interface MoneyTemplate {
  id: string
  household_id: string
  owner_id: string
  visibility: Visibility
  kind: 'expense' | 'income'
  name: string
  amount: number | null
  category: Category | IncomeCategory
  account_id: string | null
  position: number
}
export const TEMPLATE_COLUMNS = 'id, household_id, owner_id, visibility, kind, name, amount, category, account_id, position'
export const MAX_TEMPLATES = 20

/** 用這個帳戶付，算誰付的：共用帳戶不算在誰頭上 */
export const payerOf = (a: Account) => (a.visibility === 'personal' ? a.owner_id : a.holder_id)

/** 排順序：共用的先、再來是自己的、另一半的；不計入餘額的（保險、定存）排最後 */
export const sortForPicking = (list: Account[], me: string) => {
  const rank = (a: Account) => (a.in_total ? 0 : 10) + (payerOf(a) === null ? 0 : payerOf(a) === me ? 1 : 2)
  return [...list].sort((a, b) => rank(a) - rank(b) || a.position - b.position)
}

export interface Totals {
  assets: number
  debts: number
  net: number
}
/** 資產、負債、淨額；「不再使用」的不算。only＝只算「計入餘額」的 */
export function totalsOf(list: Account[], only = false): Totals {
  const on = list.filter((a) => !a.is_archived && (!only || a.in_total))
  const assets = on.reduce((t, a) => t + Math.max(0, a.balance), 0)
  const debts = on.reduce((t, a) => t + Math.max(0, -a.balance), 0)
  return { assets, debts, net: assets - debts }
}

/** 記這種帳可以選哪些帳戶：個人的收支只能用自己的帳戶（共同帳戶付的一定是共同支出） */
export const accountsFor = (list: Account[], visibility: Visibility, keep?: string | null) =>
  list.filter((a) => (a.id === keep || !a.is_archived) && (visibility === 'shared' || a.visibility === 'personal'))

const lastKey = (kind: string, v: Visibility) => `aoa.lastAcct.${kind}.${v}`
export function rememberAccount(kind: string, v: Visibility, id: string) {
  try {
    localStorage.setItem(lastKey(kind, v), id)
  } catch {
    /* ignore */
  }
}
const KIND_RANK: Record<AccountKind, number> = { bank: 0, cash: 1, card: 2, emoney: 3, invest: 9, other: 9 }
/** 先選上次用的；沒有就選共用的銀行帳戶（只有我的帳就選自己的） */
export function defaultAccount(list: Account[], kind: string, v: Visibility): string {
  const can = accountsFor(list, v)
  let last: string | null = null
  try {
    last = localStorage.getItem(lastKey(kind, v))
  } catch {
    /* ignore */
  }
  if (last !== null && (last === '' || can.some((a) => a.id === last))) return last
  const rank = (a: Account) => (a.in_total ? 0 : 100) + (v === 'shared' && payerOf(a) !== null ? 20 : 0) + KIND_RANK[a.kind]
  const first = [...can].sort((a, b) => rank(a) - rank(b) || a.position - b.position)[0]
  return first && rank(first) < 100 ? first.id : ''
}

/** 名稱裡有 8 碼以上的數字，很可能是帳號或卡號 */
export const looksLikeNumber = (name: string) => name.replace(/\D/g, '').length >= 8

/** 帳有變動時，同一頁其他區塊一起更新 */
const EVENT = 'aoa:money'
export const notifyMoney = (from: symbol) => window.dispatchEvent(new CustomEvent(EVENT, { detail: from }))
export function onMoney(me: symbol, fn: () => void): () => void {
  const h = (e: Event) => (e as CustomEvent<symbol>).detail !== me && fn()
  window.addEventListener(EVENT, h)
  return () => window.removeEventListener(EVENT, h)
}

/** 月曆格子裡放得下的金額：12,800、12.8萬 */
export function shortMoney(n: number): string {
  if (n < 100000) return n.toLocaleString('zh-TW')
  const w = n / 10000
  return `${w >= 100 ? Math.round(w).toLocaleString('zh-TW') : (Math.round(w * 10) / 10).toString()}萬`
}
