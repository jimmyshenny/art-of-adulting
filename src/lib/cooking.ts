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
  return `${n}${unit ? ` ${unit}` : ''}`
}

/** 準備＋烹調，還沒填就是 0 */
export const totalMinutes = (r: Recipe) => (r.prep_minutes ?? 0) + (r.cook_minutes ?? 0)
/** 要前一晚就開始準備（冰一晚、冰兩次…） */
export const isOvernight = (r: Recipe) => /晚|夜|兩次|凝固/.test(r.wait_note ?? '')
/** 要提早好幾個小時準備（冰一晚、醃 3 小時…），需要前一天提醒 */
export const needsAhead = (r: Recipe) => isOvernight(r) || /小時/.test(r.wait_note ?? '')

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
const isSide = (r: Recipe) => has(r, 'side', 'soup') && !isDrink(r)
/** 湯：不會自動排，想喝再自己加 */
export const isSoup = (r: Recipe) => has(r, 'soup') && !has(r, 'dinner')
/** 排菜單時可以當配菜的：配菜，不含湯 */
const isPlanSide = (r: Recipe) => has(r, 'side') && !isSoup(r) && !isDrink(r)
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
 * 沒有要排配菜時，只有「還沒用到的家裡食材」用得到的配菜會加進來。
 */
export function planByBudget(
  recipes: Recipe[],
  avgRating: (id: string) => number | null,
  slots: PlanSlot[],
  budget: number,
  servings: number,
  alreadyPlanned: { date: string; recipe_id: string | null }[],
  opts: { pantry?: PantryPlan; withSides?: boolean; groupsOf?: (id: string) => Set<FoodGroup>; foodsOf?: (id: string) => string[]; flavorOf?: (id: string) => { cuisine: Cuisine; salty: boolean }; seasonOf?: (id: string) => -1 | 0 | 1; withDrink?: boolean; quickWeekdays?: boolean; needSide?: (PlanSlot & { recipe: Recipe })[] } = {},
): { proposals: PlanProposal[]; total: number; unfilled: PlanSlot[]; noSide: number } {
  const { pantry = { items: [], usedBy: new Map<string, string[]>() }, withSides = true, groupsOf = () => new Set<FoodGroup>(), foodsOf = () => [], flavorOf = () => PLAIN, seasonOf = () => 0, withDrink = false, quickWeekdays = true, needSide = [] } = opts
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
  const take = (slot: PlanSlot, pick: { r: Recipe; cost: number }, side: boolean) => {
    proposals.push({ ...slot, recipe: pick.r, cost: pick.cost, uses: usesOf(pick.r.id), ...(side ? { side } : {}) })
    remaining -= pick.cost
    used.set(pick.r.id, (used.get(pick.r.id) ?? 0) + 1)
    byDate.set(slot.date, (byDate.get(slot.date) ?? new Set<string>()).add(pick.r.id))
    usesOf(pick.r.id).forEach((x) => covered.add(x))
    foodsOf(pick.r.id).forEach((x) => buying.add(x))
  }

  // 先排每一餐的主角，替後面幾餐和配菜留預算；留不起的時候先顧主角
  const sideCount = slots.filter((s) => s.meal !== 'breakfast').length + needSide.length
  slots.forEach((slot, idx) => {
    const spare = remaining - mainsLater(idx + 1)
    const main = (r: Recipe) => isMain(slot.meal, r)
    // 預算緊的時候，配菜的錢一點一點放掉，不要一次被一道貴的正餐用完
    const keep = sidesLater(sideCount)
    // 多出來的錢平均分給每一餐（最多用到三餐的份），才不會前幾天吃得好、後幾天沒錢
    const least = cheapest(usable.filter(main), 1)
    const extra = spare - keep - least
    const paced = extra > 0 ? least + (extra * 3) / Math.max(3, slots.length - idx) : 0
    let pick = (paced && best(slot.date, paced, main)) || best(slot.date, spare - keep, main)
    for (let k = 0.8; !pick && k > -0.1; k -= 0.2) pick = best(slot.date, spare - keep * Math.max(0, k), main)
    if (pick) take(slot, pick, false)
    else unfilled.push(slot)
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

  const mealOrder = (m: Meal) => MEALS.findIndex((x) => x.value === m)
  proposals.sort((a, b) => a.date.localeCompare(b.date) || mealOrder(a.meal) - mealOrder(b.meal) || Number(!!a.side) - Number(!!b.side))

  return { proposals, total: budget - remaining, unfilled, noSide }
}
