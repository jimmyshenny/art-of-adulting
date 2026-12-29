// 一餐的味道搭不搭：料理風格（日式配日式）和鹹淡（醬油料理一餐一道就好）
// 先從菜名和食材自動判斷；自己在「編輯食譜」改過的，以改的為準（phase18）
import type { Ingredient } from './cooking'

export type Cuisine = 'zh' | 'jp' | 'west' | 'kr' | 'sea' | 'any'
export const CUISINES: { value: Cuisine; label: string }[] = [
  { value: 'zh', label: '中式' },
  { value: 'jp', label: '日式' },
  { value: 'west', label: '西式' },
  { value: 'kr', label: '韓式' },
  { value: 'sea', label: '東南亞' },
  { value: 'any', label: '都能搭' },
]
export const cuisineLabel = (c: Cuisine) => CUISINES.find((x) => x.value === c)?.label ?? ''

// 由上往下，先符合的先算。前面看菜名，後面看食材
const BY_TITLE: [Cuisine, RegExp][] = [
  ['sea', /泰式|越式|越南|菲律賓|印尼|打拋|椰奶|沙嗲|綠咖哩|酸辣蝦/],
  ['zh', /台式泡菜/],
  ['kr', /韓式|泡菜|部隊鍋|銅盤|大醬湯|辣炒年糕|拌飯/],
  ['jp', /日式|玉子燒|味噌|壽司|炊飯|丼|照燒|唐揚|壽喜|茶碗蒸|親子|大阪燒|天婦羅|和風|咖哩/],
  ['west', /西式|義式|法式|美式|義大利|烘蛋|歐姆蛋|牛排|焗|濃湯|沙拉|三明治|奶油|烤雞|薯泥/],
  ['zh', /中式|台式|菜脯|皮蛋|滷|紅燒|三杯|麻婆|宮保|蠔油|椒鹽|蛋花湯|老皮|乾煸|糖醋|豆豉|客家|肉燥|清蒸|涼拌/],
]
const BY_FOOD: [Cuisine, RegExp][] = [
  ['sea', /魚露|檸檬草|香茅|椰奶|南薑/],
  ['kr', /韓式辣醬|韓國|泡菜|苦椒/],
  ['jp', /味噌|味醂|鰹魚|柴魚|日本|七味|壽司|咖哩塊/],
  ['west', /巴薩米克|義式|橄欖油|起司絲|帕瑪森|迷迭香|百里香|羅勒|鮮奶油/],
  ['zh', /蠔油|八角|五香|豆瓣|烏醋|米酒|香油|紹興|菜脯|豆豉/],
]

type RecipeLike = { title: string; servings: number; cuisine?: Cuisine | null; is_salty?: boolean | null }

/** 料理風格。side＝配菜：看不出風格的（蒜炒青菜）當作都能搭；正餐看不出來就當中式 */
export function cuisineOf(r: RecipeLike, ingredients: string[], side: boolean): Cuisine {
  if (r.cuisine) return r.cuisine
  const title = BY_TITLE.find(([, re]) => re.test(r.title))
  if (title) return title[0]
  const food = BY_FOOD.find(([, re]) => ingredients.some((n) => re.test(n)))
  return food?.[0] ?? (side ? 'any' : 'zh')
}

const SALTY_TITLE = /滷|紅燒|醬燒|照燒|三杯|醬油|老皮嫩肉|麻婆|糖醋|沙茶|肉燥/
const SALTY_FOOD = /醬油|蠔油|豆瓣|沙茶|甜麵醬|豆豉/
const SPOON: Record<string, number> = { 大匙: 1, 湯匙: 1, 匙: 1, 小匙: 1 / 3, 茶匙: 1 / 3, ml: 1 / 15, cc: 1 / 15, 毫升: 1 / 15, g: 1 / 15, 克: 1 / 15, 公克: 1 / 15 }

/** 偏鹹：滷、醬燒這類，或兩人份用到 1 大匙以上的醬油、蠔油 */
export function isSalty(r: RecipeLike, ingredients: Pick<Ingredient, 'name' | 'quantity' | 'unit'>[]): boolean {
  if (r.is_salty != null) return r.is_salty
  if (SALTY_TITLE.test(r.title)) return true
  const spoons = ingredients.filter((g) => SALTY_FOOD.test(g.name)).reduce((t, g) => t + (g.quantity ?? 0) * (SPOON[(g.unit ?? '').trim()] ?? 3), 0)
  return (spoons * 2) / Math.max(1, r.servings) >= 1
}

/** 兩道菜的風格搭不搭：一樣 > 都能搭 > 不一樣 */
export const styleMatch = (main: Cuisine, side: Cuisine) => (main === side ? 1.5 : main === 'any' || side === 'any' ? 1 : -3)
