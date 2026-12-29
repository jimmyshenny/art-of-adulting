// 固定收支排在月曆上的「預定」：還沒記帳的，照下次日期往後推算。
// 真的記帳（那天過完自動記，或自己按「已繳」「收到了」）之後，下次日期會往後移，就不會重複。
import { CYCLES, type Cycle, type FixedExpense } from './finance'
import type { FixedIncome } from './accounts'

export type Plan = { date: string; /** 最近的一期：可以直接按「已繳」「收到了」 */ next: boolean } & ({ kind: 'expense'; row: FixedExpense } | { kind: 'income'; row: FixedIncome })

const pad = (n: number) => String(n).padStart(2, '0')

/** 第 n 期的日期；那個月沒有這一天，就用月底（跟資料庫的 next_due_on 一樣） */
export function occurrence(first: string, cycle: Cycle, n: number, dueDay?: number | null): string {
  if (n === 0) return first
  const [y, m, d] = first.split('-').map(Number)
  const step = CYCLES.find((c) => c.value === cycle)?.months ?? 1
  const at = new Date(y, m - 1 + n * step, 1)
  const last = new Date(at.getFullYear(), at.getMonth() + 1, 0).getDate()
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(Math.min(dueDay ?? d, last))}`
}

/** 這個月（YYYY-MM）有哪些預定的固定收支 */
export function plansIn(month: string, expenses: FixedExpense[], incomes: FixedIncome[]): Plan[] {
  const out: Plan[] = []
  const add = (row: { is_active: boolean; next_due: string; cycle: Cycle; due_day?: number | null }, push: (date: string, next: boolean) => void) => {
    if (!row.is_active) return
    for (let n = 0; n < 600; n++) {
      const date = occurrence(row.next_due, row.cycle, n, row.due_day)
      if (date.slice(0, 7) > month) return
      if (date.startsWith(month)) push(date, n === 0)
    }
  }
  for (const row of expenses) add(row, (date, next) => out.push({ kind: 'expense', row, date, next }))
  for (const row of incomes) add(row, (date, next) => out.push({ kind: 'income', row, date, next }))
  return out.sort((a, b) => a.date.localeCompare(b.date) || b.row.amount - a.row.amount)
}
