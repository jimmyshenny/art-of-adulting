// 自訂分類：把家庭的分類設定套用到各模組的分類清單（對應 supabase/phase6_categories.sql）
// 各模組的 CATEGORIES 陣列會「就地更新」成目前可選的分類，畫面不用個別改。
import { CATEGORIES } from './finance'
import { INCOME_CATEGORIES } from './accounts'
import { TASK_CATEGORIES } from './types'
import { NOTE_CATEGORIES, SHOP_CATEGORIES } from './life'
import { RECIPE_CATEGORIES } from './cooking'
import { setLabels, type CatKind } from './categoryLabels'

export type { CatKind }

export interface CategorySetting {
  id: string
  household_id: string
  kind: CatKind
  builtin: string | null
  label: string
  hidden: boolean
  position: number
}
export const CATEGORY_COLUMNS = 'id, household_id, kind, builtin, label, hidden, position'

export interface CatItem {
  value: string
  label: string
  defaultLabel: string | null // 內建分類的原本名稱；自訂分類為 null
  hidden: boolean
  position: number
  setting: CategorySetting | null
}

export const CAT_KINDS: { value: CatKind; label: string }[] = [
  { value: 'expense', label: '支出' },
  { value: 'income', label: '收入' },
  { value: 'task', label: '待辦' },
  { value: 'shopping', label: '採買' },
  { value: 'note', label: '筆記' },
  { value: 'recipe', label: '食譜' },
]

type Opt = { value: string; label: string }
const TARGETS = {
  expense: CATEGORIES,
  income: INCOME_CATEGORIES,
  task: TASK_CATEGORIES,
  shopping: SHOP_CATEGORIES,
  note: NOTE_CATEGORIES,
  recipe: RECIPE_CATEGORIES,
} as unknown as Record<CatKind, Opt[]>

// 內建分類的原始清單（只在載入時拍一次快照）
const BASE: Record<CatKind, Opt[]> = Object.fromEntries(
  (Object.keys(TARGETS) as CatKind[]).map((k) => [k, TARGETS[k].map((o) => ({ ...o }))]),
) as Record<CatKind, Opt[]>

let current: Record<CatKind, CatItem[]> = { expense: [], income: [], task: [], shopping: [], note: [], recipe: [] }

export function customValue(id: string) {
  return `c:${id}`
}

function compute(kind: CatKind, rows: CategorySetting[]): CatItem[] {
  const mine = rows.filter((r) => r.kind === kind)
  const items: CatItem[] = BASE[kind].map((b, i) => {
    const s = mine.find((r) => r.builtin === b.value) ?? null
    return { value: b.value, label: s?.label || b.label, defaultLabel: b.label, hidden: s?.hidden ?? false, position: s ? s.position : i * 10, setting: s }
  })
  for (const s of mine.filter((r) => !r.builtin)) {
    items.push({ value: customValue(s.id), label: s.label, defaultLabel: null, hidden: s.hidden, position: s.position, setting: s })
  }
  return items.sort((a, b) => a.position - b.position)
}

export function applyCategorySettings(rows: CategorySetting[]) {
  for (const kind of Object.keys(TARGETS) as CatKind[]) {
    const items = compute(kind, rows)
    current[kind] = items
    const visible = items.filter((i) => !i.hidden).map((i) => ({ value: i.value, label: i.label }))
    TARGETS[kind].splice(0, TARGETS[kind].length, ...visible)
    setLabels(kind, new Map(items.map((i) => [i.value, i.label])))
  }
  current = { ...current }
}

/** 全部分類（含隱藏的），給設定頁和「有資料就要顯示」的地方用 */
export function allItems(kind: CatKind): CatItem[] {
  return current[kind]
}

/** 下拉選單用：可選的分類，加上目前這筆資料正在用的（即使已隱藏） */
export function optionsWith(kind: CatKind, currentValue: string | null | undefined): Opt[] {
  const list = TARGETS[kind]
  if (!currentValue || list.some((o) => o.value === currentValue)) return list
  const hit = current[kind].find((i) => i.value === currentValue)
  return hit ? [...list, { value: hit.value, label: hit.label }] : list
}

applyCategorySettings([])
