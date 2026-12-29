// 匯出資料：用目前登入者的權限讀取（RLS），所以只會包含「共同資料＋自己的個人資料」
import { supabase } from './supabase'

const PAGE = 1000

/** 分頁讀完整張表（Supabase 預設一次最多回傳 1000 筆） */
async function fetchAll(table: string, householdId: string | null): Promise<Record<string, unknown>[]> {
  const out: Record<string, unknown>[] = []
  for (let from = 0; ; from += PAGE) {
    let q = supabase.from(table).select('*').range(from, from + PAGE - 1)
    if (householdId) q = q.eq('household_id', householdId)
    const { data, error } = await q
    if (error) {
      // 還沒建立的資料表（例如還沒執行某個階段的 SQL）就略過
      if (/does not exist|Could not find the table|schema cache/i.test(error.message)) return []
      throw error
    }
    out.push(...((data ?? []) as Record<string, unknown>[]))
    if (!data || data.length < PAGE) return out
  }
}

// 有 household_id 的表
const HOUSEHOLD_TABLES = [
  'household_tasks',
  'accounts',
  'incomes',
  'fixed_incomes',
  'transfers',
  'money_templates',
  'expenses',
  'fixed_expenses',
  'budgets',
  'shopping_items',
  'household_notes',
  'household_info',
  'household_pet',
  'household_messages',
  'recipes',
  'meal_plan_items',
  'insurance_policies',
  'qualities',
  'study_resources',
  'study_notes',
  'growth_plans',
  'gratitude_entries',
  'anniversaries',
  'memories',
  'goals',
  'nutrition_targets',
  'health_profiles',
  'medications',
  'health_visits',
  'health_checkups',
  'practice_challenges',
  'practice_records',
]
// 沒有 household_id、靠上層資料表權限保護的表
const CHILD_TABLES = ['recipe_ingredients', 'recipe_steps', 'recipe_ratings', 'cooking_logs', 'insurance_review_items', 'insurance_documents', 'memory_photos', 'goal_entries', 'goal_steps']

export async function buildBackup(householdId: string, onProgress?: (done: number, total: number) => void) {
  const total = HOUSEHOLD_TABLES.length + CHILD_TABLES.length + 2
  let done = 0
  const tick = () => onProgress?.(++done, total)

  const tables: Record<string, Record<string, unknown>[]> = {}
  const hh = await supabase.from('households').select('id, name, created_at').eq('id', householdId)
  tables.households = (hh.data ?? []) as Record<string, unknown>[]
  tick()
  const mem = await supabase.from('household_members').select('household_id, user_id, role, joined_at').eq('household_id', householdId)
  tables.household_members = (mem.data ?? []) as Record<string, unknown>[]
  tick()
  for (const t of HOUSEHOLD_TABLES) {
    tables[t] = await fetchAll(t, householdId)
    tick()
  }
  for (const t of CHILD_TABLES) {
    tables[t] = await fetchAll(t, null)
    tick()
  }
  const counts = Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.length]))
  return {
    app: 'THE ART OF ADULTING',
    format: 1,
    exported_at: new Date().toISOString(),
    note: '只包含共同資料和匯出者自己的個人資料。保單文件（PDF、照片）和回憶照片本身不在這個檔案裡，請另外保存。',
    counts,
    tables,
  }
}

/** 支出 CSV（加 BOM，Excel 開中文不會亂碼） */
export function expensesCsv(rows: Record<string, unknown>[], nameOf: (id: string | null) => string, categoryLabel: (c: string) => string, accounts: Record<string, unknown>[] = []): string {
  const acct = new Map(accounts.map((a) => [String(a.id), String(a.name)]))
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const head = ['日期', '金額', '類別', '說明', '共同／個人', '付款人', '付款方式', '帳戶', '備註']
  const pm: Record<string, string> = { cash: '現金', card: '信用卡', mobile: '行動支付', transfer: '轉帳', other: '其他' }
  const body = [...rows]
    .sort((a, b) => String(a.spent_on).localeCompare(String(b.spent_on)))
    .map((r) =>
      [
        r.spent_on,
        r.amount,
        categoryLabel(String(r.category)),
        r.description,
        r.visibility === 'shared' ? '共同' : '個人',
        nameOf((r.payer_id as string) ?? null),
        pm[String(r.payment_method)] ?? '',
        r.account_id ? (acct.get(String(r.account_id)) ?? '另一半的帳戶') : '',
        r.notes,
      ]
        .map(esc)
        .join(','),
    )
  return '﻿' + [head.join(','), ...body].join('\n')
}

export function download(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10000)
}

const KEY = 'aoa.lastExport'
export function lastExport(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}
export function markExported() {
  try {
    localStorage.setItem(KEY, new Date().toISOString())
  } catch {
    /* ignore */
  }
}
