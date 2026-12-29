// 料理模組：型別、常數、週次、食材合併、依預算排菜單（對應 supabase/phase3a_cooking.sql）
import type { CustomCategory, Visibility } from './types'
import { labelOf } from './categoryLabels'
import { addDaysISO, parseISODate, todayISO } from './dates'

export type RecipeCategory = 'breakfast' | 'lunch' | 'dinner' | 'soup' | 'side' | 'dessert' | 'meal_prep' | 'other' | CustomCategory
export const RECIPE_CATEGORIES: { value: RecipeCategory; label: string }[] = [
  { value: 'breakfast', label: '早餐' },
  // 午餐和晚餐合併成「正餐」（phase14），資料值沿用 dinner
  { value: 'dinner', label: '正餐' },
  { value: 'soup', label: '湯品' },
  { value: 'side', label: '配菜' },
  { value: 'dessert', label: '甜點' },
  { value: 'meal_prep', label: '備餐' },
  { value: 'other', label: '其他' },
]
export const MAX_RECIPE_CATEGORIES = 6

/** 一道菜的所有分類：第一個分類＋加選的；舊資料的午餐算正餐 */
export function recipeCategories(r: { category: string; extra_categories?: string[] | null }): string[] {
  return [...new Set([r.category, ...(r.extra_categories ?? [])].map((c) => (c === 'lunch' ? 'dinner' : c)))]
}
/** 分類名稱，照分類清單的順序排，例如「正餐、備餐」 */
export function recipeCategoryLabel(r: { category: string; extra_categories?: string[] | null }): string {
  const order = RECIPE_CATEGORIES.map((c) => c.value as string)
  const rank = (c: string) => (order.includes(c) ? order.indexOf(c) : 99)
  return recipeCategories(r)
    .sort((a, b) => rank(a) - rank(b))
    .map((c) => labelOf('recipe', c))
    .filter(Boolean)
    .join('、')
}

export type Difficulty = 'easy' | 'medium' | 'hard'
export const DIFFICULTIES: { value: Difficulty; label: string }[] = [
  { value: 'easy', label: '簡單' },
  { value: 'medium', label: '中等' },
  { value: 'hard', label: '進階' },
]
export type Heat = 'low' | 'medium' | 'high'
export const HEATS: { value: Heat; label: string }[] = [
  { value: 'low', label: '小火' },
  { value: 'medium', label: '中火' },
  { value: 'high', label: '大火' },
]

export type Meal = 'breakfast' | 'lunch' | 'dinner'
export const MEALS: { value: Meal; label: string }[] = [
  { value: 'breakfast', label: '早餐' },
  { value: 'lunch', label: '午餐' },
  { value: 'dinner', label: '晚餐' },
]

export interface Recipe {
  id: string
  household_id: string
  owner_id: string
  visibility: Visibility
  title: string
  category: RecipeCategory
  /** 加選的分類（phase14） */
  extra_categories: string[]
  difficulty: Difficulty
  prep_minutes: number | null
  cook_minutes: number | null
  servings: number
  est_cost: number | null
  tips: string | null
  notes: string | null
  source_url: string | null
  /** 使用器具（phase13） */
  tools: string[]
  /** 另外要等：醃、冷藏…（phase15），不算在準備和烹調時間裡 */
  wait_note: string | null
  updated_by: string | null
  created_at: string
  updated_at: string
}
export const RECIPE_COLUMNS =
  'id, household_id, owner_id, visibility, title, category, difficulty, prep_minutes, cook_minutes, servings, est_cost, tips, notes, source_url, updated_by, created_at, updated_at'

/** 常用器具：編輯食譜時可以直接點選，也可以自己加 */
export const COMMON_TOOLS = ['平底鍋', '炒鍋', '湯鍋', '燉鍋', '鍋蓋', '電鍋', '氣炸鍋', '烤箱', '微波爐', '6 吋烤模', '電動打蛋器', '均質機', '調理機', '濾網']
export const MAX_TOOLS = 12

export interface Ingredient {
  id?: string
  recipe_id?: string
  position: number
  name: string
  quantity: number | null
  unit: string | null
  note: string | null
}
export interface Step {
  id?: string
  recipe_id?: string
  position: number
  body: string
  minutes: number | null
  heat: Heat | null
  tip: string | null
}
export interface Rating {
  recipe_id: string
  user_id: string
  rating: number
  comment: string | null
  updated_at: string
}
export interface CookingLog {
  id: string
  recipe_id: string
  user_id: string
  cooked_on: string
  adjust: string | null
  created_at: string
}
export interface MealPlanItem {
  id: string
  household_id: string
  owner_id: string
  plan_date: string
  meal: Meal
  recipe_id: string | null
  custom_title: string | null
  servings: number
  notes: string | null
}
export const MEAL_COLUMNS = 'id, household_id, owner_id, plan_date, meal, recipe_id, custom_title, servings, notes'

/* ---------------- 週次 ---------------- */

/** 該週星期一 */
export function weekStart(iso: string = todayISO()): string {
  const d = parseISODate(iso)
  const dow = (d.getDay() + 6) % 7 // 一=0
  return addDaysISO(iso, -dow)
}
export const weekDays = (start: string) => Array.from({ length: 7 }, (_, i) => addDaysISO(start, i))

/* ---------------- 份量與食材合併 ---------------- */

/** 分鐘 → 「45 分鐘」「3 小時」「3 小時 15 分」 */
export function fmtMinutes(m: number): string {
  if (m < 60) return `${m} 分鐘`
  const h = Math.floor(m / 60)
  return m % 60 ? `${h} 小時 ${m % 60} 分` : `${h} 小時`
}

export function fmtQty(q: number | null, unit: string | null): string {
  if (q === null) return unit ?? ''
  const n = Math.round(q * 100) / 100
  return `${n}${unit ? ` ${unit}` : ''}`
}

export interface GroceryLine {
  key: string
  name: string
  quantity: number | null
  unit: string | null
  extra: string[] // 無法相加的份量
  from: string[] // 來自哪些菜
}

/** 把多道菜的食材合併：同名同單位的數量相加 */
export function mergeIngredients(parts: { recipeTitle: string; scale: number; ingredients: Ingredient[] }[]): GroceryLine[] {
  const map = new Map<string, GroceryLine>()
  for (const p of parts) {
    for (const ing of p.ingredients) {
      const name = ing.name.trim()
      const unit = ing.unit?.trim() || null
      const key = `${name.toLowerCase()}|${unit ?? ''}`
      const line = map.get(key) ?? { key, name, quantity: null, unit, extra: [], from: [] }
      if (ing.quantity !== null) line.quantity = (line.quantity ?? 0) + ing.quantity * p.scale
      if (!line.from.includes(p.recipeTitle)) line.from.push(p.recipeTitle)
      map.set(key, line)
    }
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'))
}

/* ---------------- 依預算排菜單 ---------------- */

export interface PlanSlot {
  date: string
  meal: Meal
}
export interface PlanProposal extends PlanSlot {
  recipe: Recipe
  cost: number
}

const FITS_BASE: Record<Meal, RecipeCategory[]> = {
  breakfast: ['breakfast'],
  lunch: ['dinner', 'meal_prep', 'soup'],
  dinner: ['dinner', 'meal_prep', 'soup'],
}
// 自訂分類和「其他」可以排進午餐、晚餐
const fits = (meal: Meal, r: Recipe) =>
  (recipeCategories(r) as RecipeCategory[]).some((c) => FITS_BASE[meal].includes(c) || (meal !== 'breakfast' && (c === 'other' || c.startsWith('c:'))))

/** 每道菜換算成 servings 人份的花費 */
export const costFor = (r: Recipe, servings: number) => ((r.est_cost ?? 0) * servings) / r.servings

/**
 * 從食譜庫挑菜填滿空位，總花費不超過預算。
 * 優先：兩人評分高、這週還沒排過、跟前一天不重複；同一道菜一週最多兩次。
 */
export function planByBudget(
  recipes: Recipe[],
  avgRating: (id: string) => number | null,
  slots: PlanSlot[],
  budget: number,
  servings: number,
  alreadyPlanned: { date: string; recipe_id: string | null }[],
): { proposals: PlanProposal[]; total: number; unfilled: PlanSlot[] } {
  const usable = recipes.filter((r) => r.visibility === 'shared' && r.est_cost !== null && r.est_cost > 0)
  const used = new Map<string, number>()
  const byDate = new Map<string, Set<string>>()
  for (const a of alreadyPlanned) {
    if (!a.recipe_id) continue
    used.set(a.recipe_id, (used.get(a.recipe_id) ?? 0) + 1)
    byDate.set(a.date, (byDate.get(a.date) ?? new Set()).add(a.recipe_id))
  }
  let remaining = budget
  const proposals: PlanProposal[] = []
  const unfilled: PlanSlot[] = []

  const minCost = (meal: Meal) => {
    const c = usable.filter((r) => fits(meal, r)).map((r) => costFor(r, servings))
    return c.length ? Math.min(...c) : 0
  }

  slots.forEach((slot, idx) => {
    const reserve = slots.slice(idx + 1).reduce((t, s) => t + minCost(s.meal), 0)
    const prevDay = byDate.get(addDaysISO(slot.date, -1)) ?? new Set<string>()
    const sameDay = byDate.get(slot.date) ?? new Set<string>()
    const candidates = usable
      .filter((r) => fits(slot.meal, r))
      .filter((r) => (used.get(r.id) ?? 0) < 2 && !prevDay.has(r.id) && !sameDay.has(r.id))
      .map((r) => {
        const cost = costFor(r, servings)
        const rating = avgRating(r.id) ?? 3.5
        const score = rating - (used.get(r.id) ?? 0) * 1.5 + Math.random() * 0.8
        return { r, cost, score }
      })
      .filter((c) => c.cost <= remaining - reserve)
      .sort((a, b) => b.score - a.score)
    const pick = candidates[0]
    if (!pick) {
      unfilled.push(slot)
      return
    }
    proposals.push({ ...slot, recipe: pick.r, cost: pick.cost })
    remaining -= pick.cost
    used.set(pick.r.id, (used.get(pick.r.id) ?? 0) + 1)
    byDate.set(slot.date, sameDay.add(pick.r.id))
  })

  return { proposals, total: budget - remaining, unfilled }
}
