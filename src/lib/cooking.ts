// 料理模組：型別、常數、週次、食材合併、依預算和家裡食材排菜單（對應 supabase/phase3a_cooking.sql）
import type { CustomCategory, Visibility } from './types'
import { labelOf } from './categoryLabels'
import { addDaysISO, parseISODate, todayISO } from './dates'
import type { FoodGroup } from './foodGroups'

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
  /** 有沒有蛋白質、蔬菜、澱粉（phase16）；null＝從食材自動判斷 */
  food_groups: FoodGroup[] | null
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
  /** 這道菜用到哪些家裡有的食材 */
  uses: string[]
  /** 這一餐的配菜 */
  side?: boolean
}
/** 想先用掉的食材：items 是家裡有的，usedBy 是「食譜 id → 用得到其中哪幾樣」 */
export interface PantryPlan {
  items: string[]
  usedBy: Map<string, string[]>
}

// 自訂分類和「其他」可以排進午餐、晚餐
const isExtra = (c: string) => c === 'other' || c.startsWith('c:')
const has = (r: Recipe, ...cats: string[]) => recipeCategories(r).some((c) => cats.includes(c))
/** 配菜：配菜或湯品 */
const isSide = (r: Recipe) => has(r, 'side', 'soup')
/** 能當一餐的主角：早餐，或午餐、晚餐的正餐。只標配菜的不算（例如溏心蛋是配菜＋備餐） */
const isMain = (meal: Meal, r: Recipe) =>
  meal === 'breakfast' ? has(r, 'breakfast') : has(r, 'dinner') || (!isSide(r) && recipeCategories(r).some((c) => c === 'meal_prep' || isExtra(c)))
/** 菜單上排在正餐後面的菜 */
export const isSideDish = (r: Recipe) => isSide(r) && !has(r, 'dinner')

/** 每道菜換算成 servings 人份的花費 */
export const costFor = (r: Recipe, servings: number) => ((r.est_cost ?? 0) * servings) / r.servings

const MAX_REPEAT = 2 // 同一道菜一週最多幾次

/**
 * 從食譜庫挑菜填滿空位，總花費不超過預算。早餐一道；午餐、晚餐一道正餐＋一道配菜（withSides）。
 * 優先：用得到家裡食材（還沒用過的最優先）、兩人評分高、這週還沒排過、跟前後一天不重複；同一道菜一週最多兩次。
 * 配菜會先補正餐缺的（沒有蔬菜就先找有青菜的）。
 * 沒有要排配菜時，只有「還沒用到的家裡食材」用得到的配菜會加進來。
 */
export function planByBudget(
  recipes: Recipe[],
  avgRating: (id: string) => number | null,
  slots: PlanSlot[],
  budget: number,
  servings: number,
  alreadyPlanned: { date: string; recipe_id: string | null }[],
  opts: { pantry?: PantryPlan; withSides?: boolean; groupsOf?: (id: string) => Set<FoodGroup> } = {},
): { proposals: PlanProposal[]; total: number; unfilled: PlanSlot[]; noSide: number } {
  const { pantry = { items: [], usedBy: new Map<string, string[]>() }, withSides = true, groupsOf = () => new Set<FoodGroup>() } = opts
  const usable = recipes.filter((r) => r.visibility === 'shared' && r.est_cost !== null && r.est_cost > 0)
  const used = new Map<string, number>()
  const byDate = new Map<string, Set<string>>()
  const usesOf = (id: string) => pantry.usedBy.get(id) ?? []
  const covered = new Set<string>()
  const today = todayISO()
  for (const a of alreadyPlanned) {
    if (!a.recipe_id) continue
    used.set(a.recipe_id, (used.get(a.recipe_id) ?? 0) + 1)
    byDate.set(a.date, (byDate.get(a.date) ?? new Set()).add(a.recipe_id))
    if (a.date >= today) usesOf(a.recipe_id).forEach((x) => covered.add(x))
  }
  let remaining = budget
  const proposals: PlanProposal[] = []
  const unfilled: PlanSlot[] = []

  /** 排 n 道最少要多少錢（同一道最多排兩次） */
  const cheapest = (list: Recipe[], n: number) =>
    list
      .flatMap((r) => Array<number>(MAX_REPEAT).fill(costFor(r, servings)))
      .sort((a, b) => a - b)
      .slice(0, Math.max(0, n))
      .reduce((t, c) => t + c, 0)
  const mainsLater = (from: number) => {
    const rest = slots.slice(from)
    const breakfasts = rest.filter((s) => s.meal === 'breakfast').length
    return cheapest(usable.filter((r) => isMain('breakfast', r)), breakfasts) + cheapest(usable.filter((r) => isMain('dinner', r)), rest.length - breakfasts)
  }
  const sideRecipes = usable.filter(isSide)
  /** 配菜先留多少錢：只有配菜用得到的食材（例如高麗菜）一定要留 */
  const sidesLater = (n: number) => {
    const only = pantry.items.filter((x) => !covered.has(x) && !usable.some((r) => usesOf(r.id).includes(x) && slots.some((s) => isMain(s.meal, r))))
    const must = only.map((x) => Math.min(...sideRecipes.filter((r) => usesOf(r.id).includes(x)).map((r) => costFor(r, servings)))).filter(Number.isFinite)
    return must.slice(0, n).reduce((t, c) => t + c, 0) + (withSides ? cheapest(sideRecipes, n - must.length) : 0)
  }

  /** 這一天能排的菜，分數最高的那道 */
  const best = (date: string, limit: number, ok: (r: Recipe) => boolean, need: FoodGroup[] = []) => {
    const near = [-1, 0, 1].flatMap((d) => [...(byDate.get(addDaysISO(date, d)) ?? [])])
    return usable
      .filter(ok)
      .filter((r) => (used.get(r.id) ?? 0) < MAX_REPEAT && !near.includes(r.id))
      .map((r) => {
        const home = usesOf(r.id).reduce((t, x) => t + (covered.has(x) ? 0.5 : 10), 0)
        const fills = need.filter((g) => groupsOf(r.id).has(g)).length * 6
        return { r, cost: costFor(r, servings), score: home + fills + (avgRating(r.id) ?? 3.5) - (used.get(r.id) ?? 0) * 1.5 + Math.random() * 0.8 }
      })
      .filter((c) => c.cost <= limit)
      .sort((a, b) => b.score - a.score)[0]
  }
  const take = (slot: PlanSlot, pick: { r: Recipe; cost: number }, side: boolean) => {
    proposals.push({ ...slot, recipe: pick.r, cost: pick.cost, uses: usesOf(pick.r.id), ...(side ? { side } : {}) })
    remaining -= pick.cost
    used.set(pick.r.id, (used.get(pick.r.id) ?? 0) + 1)
    byDate.set(slot.date, (byDate.get(slot.date) ?? new Set<string>()).add(pick.r.id))
    usesOf(pick.r.id).forEach((x) => covered.add(x))
  }

  // 先排每一餐的主角，替後面幾餐和配菜留預算；留不起的時候先顧主角
  const sideCount = slots.filter((s) => s.meal !== 'breakfast').length
  slots.forEach((slot, idx) => {
    const spare = remaining - mainsLater(idx + 1)
    const main = (r: Recipe) => isMain(slot.meal, r)
    const pick =
      best(slot.date, spare - sidesLater(sideCount), main) ??
      best(slot.date, spare, main) ??
      // 正餐不夠排時，湯品也可以當一餐
      (slot.meal !== 'breakfast' ? best(slot.date, spare, (r) => has(r, 'soup')) : undefined)
    if (pick) take(slot, pick, false)
    else unfilled.push(slot)
  })

  // 再排配菜，一餐一道；正餐沒有蔬菜的先挑，青菜才不會被別餐用掉
  const missing = (p: PlanProposal) => (['veg', 'protein'] as FoodGroup[]).filter((g) => !groupsOf(p.recipe.id).has(g))
  const mains = proposals.filter((p) => p.meal !== 'breakfast').sort((a, b) => Number(missing(b).includes('veg')) - Number(missing(a).includes('veg')))
  let noSide = 0
  mains.forEach((m, idx) => {
    const slot = { date: m.date, meal: m.meal }
    const ok = (r: Recipe) => isSide(r) && (withSides || usesOf(r.id).some((x) => !covered.has(x)))
    const pick = best(slot.date, remaining - (withSides ? sidesLater(mains.length - idx - 1) : 0), ok, missing(m)) ?? best(slot.date, remaining, ok, missing(m))
    if (pick) take(slot, pick, true)
    else if (withSides) noSide++
  })

  const mealOrder = (m: Meal) => MEALS.findIndex((x) => x.value === m)
  proposals.sort((a, b) => a.date.localeCompare(b.date) || mealOrder(a.meal) - mealOrder(b.meal) || Number(!!a.side) - Number(!!b.side))

  return { proposals, total: budget - remaining, unfilled, noSide }
}
