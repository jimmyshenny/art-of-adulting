// 料理模組：型別、常數、週次、依預算和家裡食材排菜單（對應 supabase/phase3a_cooking.sql）
import type { CustomCategory, Visibility } from './types'
import { labelOf } from './categoryLabels'
import { addDaysISO, parseISODate, todayISO } from './dates'
import type { FoodGroup } from './foodGroups'
import type { Portions } from './portions'
import { styleMatch, type Cuisine } from './flavor'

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
  /** 料理風格、偏不偏鹹（phase18）；null＝自動判斷 */
  cuisine: Cuisine | null
  is_salty: boolean | null
  /** 自己選的配飯還是配麵（phase23）；null＝自動判斷 */
  pair_with: 'rice' | 'noodle' | 'both' | 'bread' | 'none' | null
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
  /** 備料還是煮（phase21）；沒有＝自動判斷 */
  kind?: 'prep' | 'cook' | null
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
  /** 自己打字加的那餐大約多少錢（phase20），整餐的金額 */
  custom_cost: number | null
  /** 自己打字加的那餐，一人份吃到幾份（phase22）；null＝自動估 */
  custom_portions: Portions | null
  servings: number
  notes: string | null
}
export const MEAL_COLUMNS = 'id, household_id, owner_id, plan_date, meal, recipe_id, custom_title, servings, notes'

/* ---------------- 日期 ---------------- */

/** 從 start 開始的 7 天 */
export const weekDays = (start: string) => Array.from({ length: 7 }, (_, i) => addDaysISO(start, i))

/* ---------------- 時間與份量 ---------------- */

/** 分鐘 → 「45 分鐘」「3 小時」「3 小時 15 分」 */
export function fmtMinutes(m: number): string {
  if (m < 60) return `${m} 分鐘`
  const h = Math.floor(m / 60)
  return m % 60 ? `${h} 小時 ${m % 60} 分` : `${h} 小時`
}

export function fmtQty(q: number | null, unit: string | null): string {
  if (q === null) return unit ?? ''
  const n = Math.round(q * 100) / 100
  // 半顆、1/4 根比 0.5 顆、0.25 根好懂
  if (unit && /^[\u4e00-\u9fff]/.test(unit)) {
    if (n === 0.5) return `半${unit}`
    if (n === 0.25 || n === 0.75) return `${n * 4}/4 ${unit}`
  }
  return `${n}${unit ? ` ${unit}` : ''}`
}

/** 準備＋烹調，還沒填就是 0 */
export const totalMinutes = (r: Recipe) => (r.prep_minutes ?? 0) + (r.cook_minutes ?? 0)
/** 要前一晚就開始準備（冰一晚、冰兩次…） */
export const isOvernight = (r: Recipe) => /晚|夜|兩次|凝固/.test(r.wait_note ?? '')
/** 要提早好幾個小時準備（冰一晚、醃 3 小時…），需要前一天提醒 */
export const needsAhead = (r: Recipe) => isOvernight(r) || /小時/.test(r.wait_note ?? '')

/** 一次做好放冰箱的，可以放幾天：看技巧或備註有沒有寫「冷藏 3 天內吃完」 */
export const keepDays = (r: Recipe): number | null => {
  const m = `${r.tips ?? ''}\n${r.notes ?? ''}`.match(/冷藏\s*(\d+)\s*天內/)
  return m ? Number(m[1]) : null
}

/** 沒寫能放幾天的備餐，先抓 3 天 */
const KEEP = 3
/** 做好那天算第 1 天，最晚哪天要吃完 */
const eatBy = (r: Recipe, cooked: string) => addDaysISO(cooked, (keepDays(r) ?? KEEP) - 1)
/** 備餐煮一次可以吃幾餐；同一道正餐最多連吃 3 餐 */
const mealsPerBatch = (r: Recipe, servings: number, max = 3) => (has(r, 'meal_prep') ? Math.max(1, Math.min(max, Math.floor(r.servings / servings))) : 1)
/** 同一道備餐在菜單上分成幾鍋：做好那天開始，保存天數內、份量夠的都吃同一鍋 */
function potOf(i: MealPlanItem, r: Recipe, items: MealPlanItem[]): MealPlanItem[] {
  const order = (x: MealPlanItem) => `${x.plan_date}${MEALS.findIndex((m) => m.value === x.meal)}`
  const list = items.filter((x) => x.recipe_id === i.recipe_id).sort((a, b) => order(a).localeCompare(order(b)))
  let pot: MealPlanItem[] = []
  for (const x of list) {
    const full = pot.reduce((t, y) => t + y.servings, 0) + x.servings > r.servings
    if (!pot.length || full || x.plan_date > eatBy(r, pot[0].plan_date)) {
      if (pot.some((y) => y.id === i.id)) return pot
      pot = []
    }
    pot.push(x)
  }
  return pot
}
/** 菜單上這一道是不是吃前幾天做好的（備餐，還在保存天數內） */
export function isAgain(i: MealPlanItem, r: Recipe | undefined, items: MealPlanItem[]): boolean {
  if (!r || !has(r, 'meal_prep')) return false
  return potOf(i, r, items)[0]?.id !== i.id
}
/** 這次要煮幾倍的食譜：備餐連後面接著吃的一起煮；冰箱常備的小菜一次就做一整份 */
export function cookScale(i: MealPlanItem, r: Recipe, items: MealPlanItem[]): number {
  if (!has(r, 'meal_prep')) return i.servings / r.servings
  const eaten = potOf(i, r, items).reduce((t, x) => t + x.servings, 0)
  return Math.max(isStaple(r) ? 1 : 0, eaten / r.servings)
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
  /** 吃前幾天煮好的備餐，或冰箱裡已經做好的涼菜 */
  again?: boolean
  /** 冰箱常備的涼菜，每餐拿一點 */
  little?: boolean
}
/** 想先用掉的食材：items 是家裡有的，usedBy 是「食譜 id → 用得到其中哪幾樣」 */
export interface PantryPlan {
  items: string[]
  usedBy: Map<string, string[]>
}

// 自訂分類和「其他」可以排進午餐、晚餐
const isExtra = (c: string) => c === 'other' || c.startsWith('c:')
const has = (r: Recipe, ...cats: string[]) => recipeCategories(r).some((c) => cats.includes(c))
/** 只是煮飯、煮麵的做法（白飯、煮麵條）：可以自己加進菜單，但不會自動排，也不算一道菜 */
export const isPlainRice = (r: Recipe) => /^(煮?白飯|煮飯|煮?(糙米|五穀|十穀|胚芽|紫米)飯|煮(白|烏龍)?麵條?)$/.test(r.title.replace(/[（(].*$/, '').trim())
/** 配菜：配菜、湯品，或白飯、白麵 */
const isSide = (r: Recipe) => (has(r, 'side', 'soup') || isPlainRice(r)) && !isDrink(r)
/** 湯：不會自動排，想喝再自己加 */
export const isSoup = (r: Recipe) => has(r, 'soup') && !has(r, 'dinner')
/** 冰箱常備的小菜（配菜＋備餐）：每餐拿一點，不當一餐唯一的配菜 */
export const isStaple = (r: Recipe) => has(r, 'side') && has(r, 'meal_prep') && !has(r, 'dinner', 'soup')
/** 排菜單時可以當配菜的：配菜，不含湯和冰箱常備的小菜 */
const isPlanSide = (r: Recipe) => has(r, 'side') && !isPlainRice(r) && !isSoup(r) && !isDrink(r) && !isStaple(r)
/** 水果牛奶、奶昔這類喝的：當早餐的搭配，不會自己當一餐 */
export const isDrink = (r: Recipe) => /(奶昔|果昔|冰沙|優格飲|牛奶|果汁|拿鐵)$/.test(r.title.replace(/[（(].*$/, '').trim())
/** 能當一餐的主角：早餐，或午餐、晚餐的正餐。只標配菜的不算（例如溏心蛋是配菜＋備餐） */
const isMain = (meal: Meal, r: Recipe) =>
  isDrink(r) ? false : meal === 'breakfast' ? has(r, 'breakfast') : has(r, 'dinner') || (!isSide(r) && recipeCategories(r).some((c) => c === 'meal_prep' || isExtra(c)))
/** 菜單上排在正餐後面的菜 */
export const isSideDish = (r: Recipe) => isSide(r) && !has(r, 'dinner')

/** 風格和鹹淡，看不出來時的預設：都能搭、不鹹 */
const PLAIN = { cuisine: 'any' as Cuisine, salty: false }

/** 每道菜換算成 servings 人份的花費 */
export const costFor = (r: Recipe, servings: number) => ((r.est_cost ?? 0) * servings) / r.servings

/** 菜單上這一道多少錢；沒填就是 null */
export const mealItemCost = (i: MealPlanItem, r: Recipe | undefined): number | null =>
  i.recipe_id ? (r && r.est_cost !== null ? costFor(r, i.servings) : null) : (i.custom_cost ?? null)

const MAX_REPEAT = 2 // 同一道正餐一週最多幾次
const MAX_SIDE_REPEAT = 3 // 配菜可以多排幾次：同一道青菜配不同主菜，吃起來不一樣，菜也不會剩
const relaxed = (r: Recipe) => isSideDish(r) || isDrink(r)
const maxRepeat = (r: Recipe) => (isDrink(r) ? 7 : isSideDish(r) ? MAX_SIDE_REPEAT : MAX_REPEAT)
const VEG_BONUS = 4 // 配菜先挑青菜
const SHARE_BONUS = 2 // 跟別道菜用到同樣食材的加分，少買幾樣、也比較不會剩
export const QUICK_MINUTES = 60 // 平日的菜，一道最多幾分鐘
const isWeekday = (iso: string) => [1, 2, 3, 4, 5].includes(parseISODate(iso).getDay())

/**
 * 從食譜庫挑菜填滿空位，總花費不超過預算。早餐一道；午餐、晚餐一道正餐＋一道配菜（withSides）。
 * 優先：用得到家裡食材（還沒用過的最優先）、兩人評分高、這週還沒排過、跟前後一天不重複；同一道正餐一週最多兩次。
 * 平日先排 1 小時內的菜（quickWeekdays），真的沒有才放寬；要冰一晚的不排在今天。
 * 會多挑食材跟別道菜一樣的（同一顆洋蔥換道菜用），少買幾樣。
 * 配菜以青菜為主，正餐缺蛋白質才會換成蛋、豆腐；湯不會自動排，風格跟正餐一致、不會兩道都偏鹹；同一道配菜可以重複。
 * 當季的蔬果優先；早餐可以配一杯水果牛奶（withDrink）。
 * 備餐的菜煮一次吃 2～3 餐（batch），一週一道；預算有剩，再配冰箱常備的涼菜（staples），做一次吃好幾餐。
 * 沒有要排配菜時，只有「還沒用到的家裡食材」用得到的配菜會加進來。
 */
export function planByBudget(
  recipes: Recipe[],
  avgRating: (id: string) => number | null,
  slots: PlanSlot[],
  budget: number,
  servings: number,
  alreadyPlanned: { date: string; recipe_id: string | null }[],
  opts: { pantry?: PantryPlan; withSides?: boolean; groupsOf?: (id: string) => Set<FoodGroup>; foodsOf?: (id: string) => string[]; flavorOf?: (id: string) => { cuisine: Cuisine; salty: boolean }; seasonOf?: (id: string) => -1 | 0 | 1; withDrink?: boolean; quickWeekdays?: boolean; needSide?: (PlanSlot & { recipe: Recipe })[]; batch?: boolean; staples?: boolean } = {},
): { proposals: PlanProposal[]; total: number; unfilled: PlanSlot[]; noSide: number } {
  const { pantry = { items: [], usedBy: new Map<string, string[]>() }, withSides = true, groupsOf = () => new Set<FoodGroup>(), foodsOf = () => [], flavorOf = () => PLAIN, seasonOf = () => 0, withDrink = false, quickWeekdays = true, needSide = [], batch = false, staples = false } = opts
  const usable = recipes.filter((r) => r.visibility === 'shared' && r.est_cost !== null && r.est_cost > 0)
  const used = new Map<string, number>()
  const byDate = new Map<string, Set<string>>()
  const usesOf = (id: string) => pantry.usedBy.get(id) ?? []
  const covered = new Set<string>()
  /** 這次菜單已經會買的主要食材 */
  const buying = new Set<string>()
  const today = todayISO()
  for (const a of alreadyPlanned) {
    if (!a.recipe_id) continue
    used.set(a.recipe_id, (used.get(a.recipe_id) ?? 0) + 1)
    byDate.set(a.date, (byDate.get(a.date) ?? new Set()).add(a.recipe_id))
    if (a.date < today) continue
    usesOf(a.recipe_id).forEach((x) => covered.add(x))
    foodsOf(a.recipe_id).forEach((x) => buying.add(x))
  }
  let remaining = budget
  const proposals: PlanProposal[] = []
  const unfilled: PlanSlot[] = []

  /** 排 n 道最少要多少錢 */
  const cheapest = (list: Recipe[], n: number) =>
    list
      .flatMap((r) => Array<number>(MAX_REPEAT).fill(costFor(r, servings)))
      .sort((a, b) => a - b)
      .slice(0, Math.max(0, n))
      .reduce((t, c) => t + c, 0)
  // 早餐的水果牛奶先留預算，不會被別的菜用掉
  const drinks = withDrink ? usable.filter((r) => isDrink(r) && seasonOf(r.id) >= 0) : []
  const drinkMoney = drinks.length ? Math.min(budget * 0.2, cheapest(drinks, slots.filter((s) => s.meal === 'breakfast').length)) : 0
  remaining -= drinkMoney
  const mainsLater = (from: number) => {
    const rest = slots.slice(from)
    const breakfasts = rest.filter((s) => s.meal === 'breakfast').length
    return cheapest(usable.filter((r) => isMain('breakfast', r)), breakfasts) + cheapest(usable.filter((r) => isMain('dinner', r)), rest.length - breakfasts)
  }
  const sideRecipes = usable.filter(isPlanSide)
  const greens = sideRecipes.filter((r) => groupsOf(r.id).has('veg') && seasonOf(r.id) >= 0)
  /** 配菜先留多少錢：只有配菜用得到的食材（例如高麗菜）一定要留 */
  const sidesLater = (n: number) => {
    const only = pantry.items.filter((x) => !covered.has(x) && !usable.some((r) => usesOf(r.id).includes(x) && slots.some((s) => isMain(s.meal, r))))
    const must = only.map((x) => Math.min(...sideRecipes.filter((r) => usesOf(r.id).includes(x)).map((r) => costFor(r, servings)))).filter(Number.isFinite)
    return must.slice(0, n).reduce((t, c) => t + c, 0) + (withSides ? cheapest(greens.length ? greens : sideRecipes, n - must.length) : 0)
  }

  /** 這一天能排的菜，分數最高的那道 */
  const best = (date: string, limit: number, ok: (r: Recipe) => boolean, need: FoodGroup[] = [], main?: Recipe) => {
    const near = [-1, 0, 1].flatMap((d) => [...(byDate.get(addDaysISO(date, d)) ?? [])])
    const sameDay = byDate.get(date)
    const flavor = main && flavorOf(main.id)
    const list = usable
      .filter(ok)
      .filter((r) => (used.get(r.id) ?? 0) < maxRepeat(r) && !(relaxed(r) ? sameDay?.has(r.id) : near.includes(r.id)) && !(date <= today && isOvernight(r)))
      .map((r) => {
        const home = usesOf(r.id).reduce((t, x) => t + (covered.has(x) ? 0.5 : 10), 0)
        const fills = need.filter((g) => groupsOf(r.id).has(g)).length * 6
        // 配菜先挑青菜；正餐已經有肉有蛋，就不用再配一道蛋
        const green = !main || !groupsOf(r.id).has('veg') ? 0 : groupsOf(r.id).has('protein') && groupsOf(main.id).has('protein') ? 1 : VEG_BONUS
        // 看「要另外買的有幾樣」，不是看共用幾樣，不然材料很多的菜會一直被選到；同一道正餐再排一次不加分
        const foods = foodsOf(r.id)
        const shared = foods.length && (isSideDish(r) || !used.get(r.id)) ? (foods.filter((x) => buying.has(x)).length / foods.length) * SHARE_BONUS : 0
        // 配菜用到當季蔬菜加一點分；不是產季的都扣分。正餐不加分，才不會老是那幾道
        const season = seasonOf(r.id) < 0 ? -1.5 : relaxed(r) && seasonOf(r.id) > 0 ? 0.6 : 0
        // 配菜要搭這餐的正餐：風格一致、不要兩道都偏鹹
        const f = flavorOf(r.id)
        const match = flavor ? styleMatch(flavor.cuisine, f.cuisine) - (flavor.salty && f.salty ? 8 : 0) : 0
        return { r, cost: costFor(r, servings), score: home + fills + green + shared + match + season + (avgRating(r.id) ?? 3.5) - (used.get(r.id) ?? 0) * 1.5 + Math.random() * 0.8 }
      })
      .filter((c) => c.cost <= limit)
      .sort((a, b) => b.score - a.score)
    return (quickWeekdays && isWeekday(date) && list.find((c) => totalMinutes(c.r) <= QUICK_MINUTES)) || list[0]
  }
  const take = (slot: PlanSlot, pick: { r: Recipe; cost: number }, side: boolean, more: { again?: boolean; little?: boolean } = {}) => {
    proposals.push({ ...slot, recipe: pick.r, cost: pick.cost, uses: usesOf(pick.r.id), ...(side ? { side } : {}), ...more })
    remaining -= pick.cost
    used.set(pick.r.id, (used.get(pick.r.id) ?? 0) + 1)
    byDate.set(slot.date, (byDate.get(slot.date) ?? new Set<string>()).add(pick.r.id))
    usesOf(pick.r.id).forEach((x) => covered.add(x))
    foodsOf(pick.r.id).forEach((x) => buying.add(x))
  }

  // 先排每一餐的主角，替後面幾餐和配菜留預算；留不起的時候先顧主角
  const sideCount = slots.filter((s) => s.meal !== 'breakfast').length + needSide.length
  // 備餐：早就排好的，或這次排到的，後面幾天接著吃
  const pot: { r: Recipe; left: number; last: string; until: string }[] = []
  if (batch) {
    for (const r of recipes) {
      if (!has(r, 'dinner') || mealsPerBatch(r, servings) < 2) continue
      const days = alreadyPlanned.filter((a) => a.recipe_id === r.id).map((a) => a.date).sort()
      if (days.length) pot.push({ r, left: mealsPerBatch(r, servings) - days.length, last: days[days.length - 1], until: eatBy(r, days[0]) })
    }
  }
  slots.forEach((slot, idx) => {
    const spare = remaining - mainsLater(idx + 1)
    // 一週排一道備餐就好，不然會一直吃一樣的
    const main = (r: Recipe) => isMain(slot.meal, r) && !(batch && slot.meal !== 'breakfast' && pot.length > 0 && mealsPerBatch(r, servings) > 1)
    const ready = slot.meal === 'breakfast' ? undefined : pot.find((b) => b.left > 0 && slot.date > b.last && slot.date <= b.until && costFor(b.r, servings) <= spare)
    if (ready) {
      take(slot, { r: ready.r, cost: costFor(ready.r, servings) }, false, { again: true })
      ready.left--
      ready.last = slot.date
      return
    }
    // 預算緊的時候，配菜的錢一點一點放掉，不要一次被一道貴的正餐用完
    const keep = sidesLater(sideCount)
    // 多出來的錢平均分給每一餐（最多用到三餐的份），才不會前幾天吃得好、後幾天沒錢
    const least = cheapest(usable.filter(main), 1)
    const extra = spare - keep - least
    const paced = extra > 0 ? least + (extra * 3) / Math.max(3, slots.length - idx) : 0
    let pick = (paced && best(slot.date, paced, main)) || best(slot.date, spare - keep, main)
    for (let k = 0.8; !pick && k > -0.1; k -= 0.2) pick = best(slot.date, spare - keep * Math.max(0, k), main)
    if (!pick) {
      unfilled.push(slot)
      return
    }
    take(slot, pick, false)
    if (batch && slot.meal !== 'breakfast' && mealsPerBatch(pick.r, servings) > 1) pot.push({ r: pick.r, left: mealsPerBatch(pick.r, servings) - 1, last: slot.date, until: eatBy(pick.r, slot.date) })
  })

  // 再排配菜，一餐一道；正餐沒有蔬菜的先挑，青菜才不會被別餐用掉
  const missing = (p: { recipe: Recipe }) => (['veg', 'protein'] as FoodGroup[]).filter((g) => !groupsOf(p.recipe.id).has(g))
  // needSide 是早就排好、但還沒有配菜的正餐
  const mains: (PlanSlot & { recipe: Recipe })[] = [...proposals.filter((p) => p.meal !== 'breakfast'), ...needSide].sort((a, b) => Number(missing(b).includes('veg')) - Number(missing(a).includes('veg')))
  let noSide = 0
  mains.forEach((m, idx) => {
    const slot = { date: m.date, meal: m.meal }
    const ok = (r: Recipe) => isPlanSide(r) && (withSides || usesOf(r.id).some((x) => !covered.has(x)))
    const pick = best(slot.date, remaining - (withSides ? sidesLater(mains.length - idx - 1) : 0), ok, missing(m), m.recipe) ?? best(slot.date, remaining, ok, missing(m), m.recipe)
    if (pick) take(slot, pick, true)
    else if (withSides) noSide++
  })

  // 早餐配一杯水果牛奶，補水果和乳品；不是產季的水果不排
  remaining += drinkMoney
  if (drinks.length) {
    for (const b of proposals.filter((p) => p.meal === 'breakfast')) {
      const pick = best(b.date, remaining, (r) => drinks.includes(r))
      if (pick) take({ date: b.date, meal: 'breakfast' }, pick, true)
    }
  }

  // 預算有剩：配冰箱常備的涼菜。挑一道做好，保存天數內的午餐、晚餐都拿一點，吃完再換一道
  if (staples) {
    const all = usable.filter((r) => isStaple(r) && !used.has(r.id) && seasonOf(r.id) >= 0)
    const table = [...proposals.filter((p) => !p.side && p.meal !== 'breakfast'), ...needSide].sort((a, b) => a.date.localeCompare(b.date) || (a.meal === 'lunch' ? -1 : 1))
    const fits = (r: Recipe, m: { recipe: Recipe }) => {
      const [a, b] = [flavorOf(m.recipe.id), flavorOf(r.id)]
      return styleMatch(a.cuisine, b.cuisine) >= 1 && !(a.salty && b.salty)
    }
    const done = new Set<PlanSlot>()
    for (const start of table) {
      if (done.has(start) || (start.date <= today && all.every(isOvernight))) continue
      const choice = all
        .filter((r) => !used.has(r.id) && !(start.date <= today && isOvernight(r)) && fits(r, start))
        .map((r) => {
          const n = mealsPerBatch(r, servings, 6)
          const at = table.filter((m) => !done.has(m) && m.date >= start.date && m.date <= eatBy(r, start.date) && fits(r, m)).slice(0, n)
          return { r, at, cost: costFor(r, servings) * at.length, score: Math.min(4, at.length) + usesOf(r.id).length * 3 + (avgRating(r.id) ?? 3.5) + Math.random() * 2 }
        })
        // 做一次至少吃得到兩餐才划算（最後一天除外）
        .filter((c) => c.cost <= remaining && (c.at.length > 1 || start.date === table[table.length - 1].date))
        .sort((a, b) => b.score - a.score)[0]
      if (!choice) continue
      choice.at.forEach((m, i) => {
        take({ date: m.date, meal: m.meal }, { r: choice.r, cost: costFor(choice.r, servings) }, true, { little: true, ...(i ? { again: true } : {}) })
        done.add(m)
      })
    }
  }

  const mealOrder = (m: Meal) => MEALS.findIndex((x) => x.value === m)
  proposals.sort((a, b) => a.date.localeCompare(b.date) || mealOrder(a.meal) - mealOrder(b.meal) || Number(!!a.side) - Number(!!b.side) || Number(!!a.little) - Number(!!b.little))

  return { proposals, total: budget - remaining, unfilled, noSide }
}
