// 切菜的時候順便多切一點：這一餐和「同一天後面的餐、隔天的餐」用到一樣的菜或肉，就提醒一下
import type { Ingredient, Meal, MealPlanItem, Recipe } from './cooking'
import { cookScale, fmtQty, isAgain } from './cooking'
import { addDaysISO } from './dates'
import { groceryName } from './grocery'
import { produceOf } from './season'

const ORDER: Record<Meal, number> = { breakfast: 0, lunch: 1, dinner: 2 }
const LABEL: Record<Meal, string> = { breakfast: '早餐', lunch: '午餐', dinner: '晚餐' }
/** 要自己切的肉；絞肉、肉絲、火鍋肉片買來就是切好的 */
const MEAT = /雞胸|雞腿|五花|梅花|里肌|松阪|牛腱|牛肋|豆干(?!絲)/
const READY = /絞肉|肉絲|肉片|棒棒腿|雞腿排|冷凍/
/** 葉菜切了容易爛，只幫忙切同一天的 */
const LEAFY = /菠菜|空心菜|青江菜|小白菜|地瓜葉|油菜|茼蒿|莧菜|A菜|水蓮|豆芽/
/** 整顆用、不用先切的 */
const WHOLE = /小番茄|玉米筍|毛豆/

const cuttable = (name: string) => !READY.test(name) && !WHOLE.test(name) && (MEAT.test(name) || (produceOf(name)?.kind === 'veg' && !/蒜|薑|蔥(?!頭)|辣椒|香菜|九層塔/.test(name.replace('洋蔥', '洋'))))

export interface CutUse {
  date: string
  meal: Meal
  /** 「晚餐」「明天午餐」 */
  when: string
  title: string
  /** 「150 g，切絲」 */
  how: string
}
export interface CutAhead {
  food: string
  raw: boolean
  uses: CutUse[]
}

/** 「晚餐要用的洋蔥；隔天午餐要用的高麗菜、紅蘿蔔」 */
export function cutText(list: CutAhead[]): string {
  const by = new Map<string, string[]>()
  for (const c of list) {
    const when = [...new Set(c.uses.map((u) => u.when))].join('、')
    by.set(when, [...(by.get(when) ?? []), c.food])
  }
  return [...by].map(([when, foods]) => `${when}要用的${foods.join('、')}`).join('；')
}

/** 這一道菜的食材，後面幾餐還有誰會用到 */
export function cutAhead(item: MealPlanItem, items: MealPlanItem[], recipeOf: (id: string | null) => Recipe | undefined, ingsOf: (id: string) => Ingredient[]): CutAhead[] {
  const r = recipeOf(item.recipe_id)
  // 吃前幾天做好的，今天不用切菜
  if (!r || isAgain(item, r, items)) return []
  const mine = new Set(ingsOf(r.id).map((g) => groceryName(g.name)).filter(cuttable))
  if (!mine.size) return []
  const next = addDaysISO(item.plan_date, 1)
  const later = items
    .filter((x) => x.recipe_id && (x.plan_date === next || (x.plan_date === item.plan_date && ORDER[x.meal] > ORDER[item.meal])))
    .sort((a, b) => a.plan_date.localeCompare(b.plan_date) || ORDER[a.meal] - ORDER[b.meal])
  const out = new Map<string, CutAhead>()
  for (const x of later) {
    const q = recipeOf(x.recipe_id)
    if (!q || isAgain(x, q, items)) continue
    for (const g of ingsOf(q.id)) {
      const food = groceryName(g.name)
      if (!mine.has(food) || (LEAFY.test(food) && x.plan_date !== item.plan_date)) continue
      const cut = (g.note ?? '').match(/切[^，,；;。（(]{1,5}|磨成泥/)?.[0]
      const qty = g.quantity === null ? '' : fmtQty(g.quantity * cookScale(x, q, items), g.unit)
      const use: CutUse = { date: x.plan_date, meal: x.meal, when: `${x.plan_date === next ? '隔天' : ''}${LABEL[x.meal]}`, title: q.title, how: [qty, cut].filter(Boolean).join('，') }
      const at = out.get(food) ?? { food, raw: MEAT.test(food) && !/豆干/.test(food), uses: [] }
      if (!at.uses.some((u) => u.date === use.date && u.meal === use.meal && u.title === use.title)) at.uses.push(use)
      out.set(food, at)
    }
  }
  return [...out.values()]
}
