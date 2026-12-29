// 這道菜適合配飯還是配麵。先看「編輯食譜」自己選的，沒選就從菜名、食材、技巧和備註判斷
import type { Ingredient, Recipe } from './cooking'
import { isDrink, isSideDish, isSoup } from './cooking'
import { recipePortions } from './portions'

export type Pair = 'rice' | 'noodle' | 'both' | 'bread'
export const PAIR_TEXT: Record<Pair, string> = { rice: '配飯', noodle: '配麵', both: '配飯或麵', bread: '配飯、義大利麵或麵包' }

const BREAD = /牛排|牛小排|豬排|雞腿排|漢堡排|奶油|焗/
/** 「編輯食譜」可以選的 */
export const PAIR_OPTIONS: { value: Pair | 'none'; label: string }[] = [
  { value: 'rice', label: '配飯' },
  { value: 'noodle', label: '配麵' },
  { value: 'both', label: '飯、麵都可以' },
  { value: 'bread', label: '飯、義大利麵或麵包' },
  { value: 'none', label: '不用配' },
]

/** 有醬汁、有湯汁，拌麵也好吃 */
const SAUCY = /麻婆|肉燥|滷肉|滷|紅燒|燉|燒(?!烤)|番茄|咖哩|三杯|宮保|打拋|醬|薑燒|豆干|泡菜|鍋|炒牛肉/

/** 這道菜本身就是飯、麵（炒飯、炒麵…）；食材裡列的白飯是要另外配的，不算 */
export const hasStaple = (r: Recipe, ingredients: Pick<Ingredient, 'name' | 'quantity' | 'unit'>[]): boolean =>
  r.pair_with ? r.pair_with === 'none' && !isSideDish(r) : /炒飯|炒麵|炊飯|燉飯|丼|義大利麵|炒米粉|粥/.test(r.title) || recipePortions(r, ingredients.filter((g) => !/^(白|糙米)?飯$/.test(g.name.trim()))).total.starch / r.servings >= 0.7

/** null＝本身就有飯、麵，或是配菜、湯、早餐這種不用配的 */
export function pairOf(r: Recipe, ingredients: Pick<Ingredient, 'name' | 'quantity' | 'unit'>[]): Pair | null {
  if (r.pair_with) return r.pair_with === 'none' ? null : r.pair_with
  if (r.category === 'breakfast' || r.category === 'dessert' || isDrink(r) || isSideDish(r) || isSoup(r)) return null
  const own = `${r.tips ?? ''}${r.notes ?? ''}`
  const rice = /(配|拌|蓋)(白)?飯|下飯/.test(own)
  const noodle = /(配|拌)(乾|湯)?麵/.test(own)
  if (hasStaple(r, ingredients)) return null
  if (noodle && rice) return 'both'
  if (noodle) return 'noodle'
  if (/飯$/.test(r.title.replace(/[（(].*$/, '').trim())) return 'rice'
  if (BREAD.test(r.title) && !/椒鹽|滷/.test(r.title)) return 'bread'
  return SAUCY.test(r.title) ? 'both' : 'rice'
}
