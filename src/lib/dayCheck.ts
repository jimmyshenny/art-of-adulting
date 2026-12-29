// 一天的菜單夠不夠：把菜單換算成份量，跟兩個人的營養標準比
import type { Meal, MealPlanItem, Recipe } from './cooking'
import { isDrink, isSideDish } from './cooking'
import { mealKey, mealOutPortions } from './mealOut'
import { PORTIONS, customPortions, dayNeed, noPortions, type Portion, type Portions } from './portions'
import type { NutritionTarget } from './nutrition'

export interface DayCheck {
  /** 全家這天吃到的、需要的 */
  have: Portions
  need: Portions
  people: number
  /** 還沒排的餐 */
  missing: Meal[]
  /** 外食這種算不出來的 */
  unknown: string[]
  /** 有食材沒寫份量，用猜的 */
  guessed: boolean
  /** 有菜沒有飯、麵的餐 */
  noRice: Meal[]
}
/** 自己打字的那餐一人份幾份：自己調過的 → 同名調過的 → 照名字估 */
export function customMeal(i: Pick<MealPlanItem, 'custom_title' | 'custom_portions'>, learned: Map<string, Portions>): { total: Portions; missed: string[]; mine: boolean } | null {
  const title = i.custom_title ?? ''
  const mine = i.custom_portions ?? learned.get(mealKey(title))
  if (mine) return { total: mine, missed: [], mine: true }
  const auto = mealOutPortions(title)
  return auto && { ...auto, mine: false }
}
export type PortionsOf = (recipeId: string) => { total: Portions; guessed: boolean } | null

/** 只是加一點東西（水煮蛋、椪柑、奶昔），不算排好一餐 */
export const isExtraItem = (i: MealPlanItem, r: Recipe | undefined) => (r ? isDrink(r) : !i.recipe_id && customPortions(i.custom_title ?? '') !== null)

/** 同一餐裡的順序：正餐、配菜、另外加的水果飲料 */
export const dishOrder = (i: MealPlanItem, r: Recipe | undefined) => (isExtraItem(i, r) ? 2 : r && isSideDish(r) ? 1 : 0)

export function checkDay(items: MealPlanItem[], recipeOf: (id: string | null) => Recipe | undefined, portionsOf: PortionsOf, targets: NutritionTarget[], people: number, learned: Map<string, Portions> = new Map()): DayCheck {
  const have = noPortions()
  const need = noPortions()
  for (const t of targets) for (const p of PORTIONS) need[p.value] += (dayNeed(t)[p.value] * people) / targets.length
  const unknown: string[] = []
  let guessed = false
  const starch = new Map<Meal, number>()
  const planned = new Set<Meal>()
  /** 自己選了「不用配」的餐，不提醒配飯 */
  const noNeed = new Set<Meal>()
  for (const i of items) {
    const r = recipeOf(i.recipe_id)
    if (r?.pair_with === 'none' && !isSideDish(r)) noNeed.add(i.meal)
    const eaters = Math.min(i.servings, people)
    if (!isExtraItem(i, r)) planned.add(i.meal)
    let one: Portions | null = null
    if (r) {
      const p = portionsOf(r.id)
      if (p) {
        one = noPortions()
        for (const x of PORTIONS) one[x.value] = p.total[x.value] / r.servings
        guessed ||= p.guessed
      }
    } else {
      const m = customMeal(i, learned)
      one = m?.total ?? null
      if (m) unknown.push(...m.missed)
    }
    if (!one) {
      unknown.push(r?.title ?? i.custom_title ?? '')
      continue
    }
    for (const x of PORTIONS) have[x.value] += one[x.value] * eaters
    starch.set(i.meal, (starch.get(i.meal) ?? 0) + one.starch)
  }
  return {
    have,
    need,
    people,
    missing: (['breakfast', 'lunch', 'dinner'] as Meal[]).filter((m) => !planned.has(m)),
    unknown,
    guessed,
    noRice: (['lunch', 'dinner'] as Meal[]).filter((m) => planned.has(m) && !noNeed.has(m) && starch.has(m) && starch.get(m)! < 0.4),
  }
}
/** 平均一個人還少多少；差不到半份就算夠 */
export function shortOf(c: DayCheck, g: Portion): number {
  const gap = (c.need[g] - c.have[g]) / Math.max(1, c.people)
  return gap >= 0.5 ? gap : 0
}
/** 提醒的四類；飯另外提醒「記得配飯」 */
export const WATCH: Exclude<Portion, 'starch'>[] = ['protein', 'veg', 'fruit', 'dairy']
