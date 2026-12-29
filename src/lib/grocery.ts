// 從菜單整理購買清單：同樣的食材合成一行、水不列、調味料另外放
import { foodGroupsOf } from './foodGroups'
import type { Ingredient } from './cooking'

export type GroceryGroup = 'protein' | 'veg' | 'fruit' | 'other' | 'staple'
export const GROCERY_GROUPS: { value: Exclude<GroceryGroup, 'staple'>; label: string }[] = [
  { value: 'protein', label: '肉、魚、蛋、豆腐' },
  { value: 'veg', label: '蔬菜' },
  { value: 'fruit', label: '水果' },
  { value: 'other', label: '其他' },
]
export interface GroceryLine {
  key: string
  name: string
  /** 要買多少，例如「3 顆」「270 g」「11 瓣＋10 g」 */
  amount: string
  group: GroceryGroup
  /** 來自哪些菜 */
  from: string[]
}

const WATER = /^(溫|熱|滾|冷|冰|開|白開|冷開|飲用)?水$|^冰塊$/
// 家裡通常有、不會每次買的：調味料、粉類、米
const STAPLE =
  /醬油|鹽|糖|胡椒|醋$|酒$|蠔油|太白粉|玉米粉|地瓜粉|麵粉|麵包粉|酥粉|五香|八角|月桂|花椒|七味|紅椒粉|香料|番茄醬|美乃滋|味噌$|味醂|蜂蜜|鰹魚粉|柴魚粉|芝麻|^(食用|橄欖|香|沙拉|麻)油$|^白米$/
const FRUIT = /小番茄|聖女|香蕉|木瓜|草莓|芒果|火龍果|紅龍果|酪梨|蘋果|奇異果|椪柑|柳橙|柳丁|橘子|桶柑|茂谷|芭樂|番石榴|鳳梨|葡萄(?!酒|乾)|西瓜|哈密瓜|香瓜|棗子|蜜棗|蓮霧|釋迦|柿子|文旦|荔枝|龍眼|梨子|水梨|桃子|李子|藍莓|百香果|楊桃|枇杷|^當季水果$/
/** 自己打字加的簡單東西，要買什麼：水煮蛋 → 雞蛋、鮮奶 → 牛奶 */
export function customGrocery(title: string, servings: number): Ingredient[] {
  return title
    .split(/[＋+、，]/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x, position) => {
      const egg = /蛋$/.test(x)
      const drink = /奶|豆漿|優酪乳/.test(x)
      const name = egg ? '雞蛋' : /^(燙|炒)?青菜$/.test(x) ? '青菜' : x.replace(/^(燙|炒|無糖(?=鮮奶|牛奶))/, '')
      return { position, name, quantity: servings, unit: egg ? '顆' : drink ? '杯' : '份', note: null }
    })
}
// 名稱不同、買的是同一樣東西
const ALIAS: Record<string, string[]> = {
  青蔥: ['蔥', '蔥花', '蔥段', '蔥絲'],
  蒜頭: ['蒜', '大蒜', '蒜末', '蒜片', '蒜仁'],
  薑: ['薑片', '薑絲', '薑末', '老薑', '嫩薑', '生薑'],
  雞蛋: ['蛋', '冷藏雞蛋', '水煮蛋', '蛋液', '蛋黃', '蛋白'],
  牛番茄: ['番茄', '蕃茄'],
  牛奶: ['鮮奶', '鮮乳'],
  新鮮香菇: ['香菇', '鮮香菇'],
  五花肉: ['豬五花肉', '帶皮豬五花肉', '豬五花'],
  白米: ['米', '白飯', '飯', '米飯'],
  糖: ['砂糖', '白砂糖', '細砂糖', '二砂'],
  冰糖: ['紅冰糖'],
  食用油: ['油', '炸油', '無色無味的油', '植物油'],
  黑胡椒: ['黑胡椒粉', '黑胡椒粒'],
  白胡椒粉: ['白胡椒', '白胡椒粒'],
  胡椒粉: ['胡椒'],
  奶油: ['無鹽奶油'],
}
const TO_NAME = new Map(Object.entries(ALIAS).flatMap(([name, others]) => others.map((o) => [o, name] as const)))
const UNIT: Record<string, string> = { 湯匙: '大匙', 茶匙: '小匙', 克: 'g', 公克: 'g', cc: 'ml', 毫升: 'ml', 根: '支', 粒: '顆' }

/** 統一名稱：蔥花→青蔥、牛番茄（切塊）→牛番茄 */
export function groceryName(raw: string): string {
  const n = raw.replace(/[（(].*?[）)]/g, '').trim()
  return TO_NAME.get(n) ?? n
}
export const isWater = (name: string) => WATER.test(name.trim())
export const isStaple = (name: string) => STAPLE.test(groceryName(name))
const AROMATIC = /蔥$|蒜|薑|辣椒|九層塔|香菜/
/** 一道菜主要要買的東西（不算水、調味料、蔥薑蒜和雞蛋），排菜單時用來找「同樣食材可以換道菜用」的菜 */
export const mainFoods = (names: string[]) => [...new Set(names.map(groceryName))].filter((n) => n && !isWater(n) && !STAPLE.test(n) && n !== '雞蛋' && (n === '洋蔥' || !AROMATIC.test(n)))

/** 買東西用的數量：公克取到整十，其他進位到整數 */
function shopQty(q: number, unit: string): string {
  const up = (x: number) => Math.ceil(Math.round(x * 100) / 100)
  const n = unit === 'g' || unit === 'ml' ? up(q / 10) * 10 : unit === '公斤' || unit === 'kg' ? Math.ceil(q * 10) / 10 : up(q)
  return unit ? `${n} ${unit}` : String(n)
}

export function buildGroceries(parts: { recipeTitle: string; scale: number; ingredients: Ingredient[] }[]): GroceryLine[] {
  const map = new Map<string, { name: string; sums: Map<string, number>; texts: string[]; from: string[] }>()
  for (const p of parts) {
    for (const ing of p.ingredients) {
      if (!ing.name.trim() || isWater(ing.name)) continue
      const name = groceryName(ing.name)
      const line = map.get(name) ?? { name, sums: new Map<string, number>(), texts: [], from: [] }
      const unit = ing.unit?.trim() ?? ''
      if (ing.quantity !== null) {
        const u = UNIT[unit] ?? unit
        line.sums.set(u, (line.sums.get(u) ?? 0) + ing.quantity * p.scale)
      } else if (/\d/.test(unit) && !line.texts.includes(unit)) line.texts.push(unit) // 「3～4 瓣」這種寫法
      if (p.recipeTitle && !line.from.includes(p.recipeTitle)) line.from.push(p.recipeTitle)
      map.set(name, line)
    }
  }
  return [...map.values()]
    .map((l): GroceryLine => {
      const amount = [...[...l.sums].map(([u, q]) => shopQty(q, u)), ...l.texts].join('＋') || '適量'
      const g = foodGroupsOf([l.name])
      const group: GroceryGroup = isStaple(l.name) ? 'staple' : FRUIT.test(l.name) ? 'fruit' : g.has('starch') ? 'other' : g.has('protein') ? 'protein' : g.has('veg') || /蔥|蒜|薑|辣椒|九層塔|香菜/.test(l.name) ? 'veg' : 'other'
      return { key: l.name, name: l.name, amount, group, from: l.from }
    })
    .sort((a, b) => b.from.length - a.from.length || a.name.localeCompare(b.name, 'zh-Hant'))
}
