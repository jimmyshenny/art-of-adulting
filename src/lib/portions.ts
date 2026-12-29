// 從食譜的食材估算「每個人吃到幾份」，跟營養標準（每日飲食指南）比，看一天還差什麼。
// 一份的定義照國健署的食物代換表：蛋 1 顆、雞胸 30g、魚 35g、嫩豆腐半盒、蔬菜 100g、香蕉大半根、飯 200g＝1 碗。
// 都是「大約」：食譜沒寫份量的，先抓一個常見的量（guess）。
import type { Ingredient } from './cooking'
import { targetOf, FOOD_PORTIONS, type NutritionTarget } from './nutrition'

export type Portion = 'protein' | 'veg' | 'fruit' | 'dairy' | 'starch'
export type Portions = Record<Portion, number>
export const PORTIONS: { value: Portion; label: string; unit: string; row: number }[] = [
  // row：對應 FOOD_PORTIONS 的第幾列
  { value: 'protein', label: '豆魚蛋肉', unit: '份', row: 1 },
  { value: 'veg', label: '蔬菜', unit: '份', row: 2 },
  { value: 'fruit', label: '水果', unit: '份', row: 3 },
  { value: 'dairy', label: '乳品', unit: '杯', row: 4 },
  { value: 'starch', label: '飯、麵', unit: '碗', row: 0 },
]
/** 資料庫讀回來的份量：只留看得懂的數字 */
export function readPortions(v: unknown): Portions | null {
  if (!v || typeof v !== 'object') return null
  const out = noPortions()
  for (const k of Object.keys(out) as Portion[]) {
    const n = Number((v as Record<string, unknown>)[k])
    if (Number.isFinite(n)) out[k] = Math.min(20, Math.max(0, n))
  }
  return out
}
export const noPortions = (): Portions => ({ protein: 0, veg: 0, fruit: 0, dairy: 0, starch: 0 })

interface Food {
  re: RegExp
  g: Portion
  /** 一份（一杯、一碗）是幾公克，用買來的重量算 */
  per: number
  /** 一顆、一條…大約幾公克 */
  u?: Record<string, number>
  /** 沒寫份量時，一人份先抓幾份 */
  guess: number
}
const COUNT = '顆|個|粒|條|根|支|片|朵|盒|包|把|罐|尾|隻|張|碗|杯|塊'
const same = (n: number) => Object.fromEntries(COUNT.split('|').map((x) => [x, n]))
// 由上往下，先符合的先算
export const SKIP = /醬|高湯|雞粉|鰹魚粉|柴魚|蠔油|油蔥|香油|胡椒|米酒|米醋|玉米粉|地瓜粉|太白粉|麵粉|麵包粉|酥粉|花椒|蒜|蔥(?!.*洋蔥)|薑|辣椒|檸檬|菜脯|鮮奶油|無鹽奶油|^奶油|可可|巧克力|芝麻|餅乾|香菜|九層塔|月桂|八角|八寶|養樂多|美乃滋|^水$|白蘭地|咖哩塊|味噌/
export const FOODS: Food[] = [
  // 乳品
  { re: /牛奶|鮮奶|鮮乳|牛乳/, g: 'dairy', per: 240, u: { 杯: 240 }, guess: 1 },
  { re: /優格|優酪乳/, g: 'dairy', per: 210, u: { 杯: 210, 盒: 210, 罐: 210 }, guess: 1 },
  { re: /起司片|乳酪片/, g: 'dairy', per: 45, u: same(21), guess: 0.5 },
  { re: /起司絲|乳酪絲|起司|乳酪(?!蛋糕)/, g: 'dairy', per: 35, guess: 0.4 },
  // 豆魚蛋肉
  { re: /鵪鶉蛋/, g: 'protein', per: 55, u: same(10), guess: 0.5 },
  { re: /雞蛋豆腐/, g: 'protein', per: 140, u: { 盒: 300 }, guess: 1 },
  { re: /嫩豆腐|絹豆腐/, g: 'protein', per: 140, u: { 盒: 280 }, guess: 1 },
  { re: /油豆腐/, g: 'protein', per: 55, u: same(20), guess: 1 },
  { re: /豆腐/, g: 'protein', per: 80, u: { 盒: 300, 塊: 300 }, guess: 1 },
  { re: /豆干|豆乾/, g: 'protein', per: 40, u: { 片: 35, 塊: 40 }, guess: 1 },
  { re: /豆漿/, g: 'protein', per: 260, u: { 杯: 260 }, guess: 1 },
  { re: /豆皮|豆包/, g: 'protein', per: 30, u: same(30), guess: 1 },
  { re: /毛豆/, g: 'protein', per: 50, guess: 0.5 },
  { re: /蛋(?!餅|糕|捲|黃醬)/, g: 'protein', per: 55, u: same(55), guess: 1 },
  { re: /鮪魚罐頭|鯖魚罐頭|魚罐頭/, g: 'protein', per: 30, u: { 罐: 100 }, guess: 1.5 },
  { re: /蛤|蜆/, g: 'protein', per: 160, u: { 顆: 12 }, guess: 0.7 },
  { re: /蝦仁/, g: 'protein', per: 50, u: { 隻: 12, 尾: 12 }, guess: 1.5 },
  { re: /蝦(?!米|皮)/, g: 'protein', per: 60, u: { 隻: 25, 尾: 25 }, guess: 1.5 },
  { re: /花枝|透抽|小卷|章魚|干貝|牡蠣|蚵|蟹/, g: 'protein', per: 60, guess: 1.5 },
  { re: /小魚[乾干]|丁香魚/, g: 'protein', per: 10, guess: 0.5 },
  // 整尾魚、帶骨的肉，扣掉不能吃的部分
  { re: /鱸魚|整尾|虱目魚|吳郭魚/, g: 'protein', per: 70, u: { 尾: 550, 隻: 550 }, guess: 3 },
  { re: /魚|鮭|鯖|鱈|鯛/, g: 'protein', per: 35, u: { 片: 185, 塊: 150 }, guess: 3 },
  { re: /排骨|帶骨|雞翅|棒棒腿/, g: 'protein', per: 58, u: { 盒: 400, 支: 90, 隻: 90 }, guess: 3 },
  { re: /五花|牛小排|梅花|松阪/, g: 'protein', per: 45, u: { 盒: 300, 條: 300, 片: 60 }, guess: 3 },
  { re: /培根|火腿|香腸/, g: 'protein', per: 45, u: { 片: 20, 條: 45 }, guess: 0.5 },
  { re: /肉鬆/, g: 'protein', per: 20, u: { 大匙: 5 }, guess: 0.5 },
  { re: /雞胸/, g: 'protein', per: 30, u: { 片: 200, 塊: 200, 盒: 300 }, guess: 3 },
  { re: /牛腱/, g: 'protein', per: 35, u: { 條: 300 }, guess: 3 },
  { re: /牛排/, g: 'protein', per: 35, u: { 片: 180, 塊: 180 }, guess: 4 },
  { re: /肉|雞腿|豬|牛(?!番茄|蒡)|雞|鴨|羊/, g: 'protein', per: 37, u: { 盒: 300, 片: 60, 塊: 150 }, guess: 3 },
  // 水果（酪梨算油脂，不算水果）
  { re: /小番茄|聖女/, g: 'fruit', per: 220, u: { 顆: 10, 盒: 300 }, guess: 1 },
  { re: /酪梨/, g: 'fruit', per: Infinity, guess: 0 },
  { re: /香蕉/, g: 'fruit', per: 95, u: same(150), guess: 1 },
  { re: /木瓜/, g: 'fruit', per: 120, u: same(500), guess: 1 },
  { re: /草莓/, g: 'fruit', per: 160, u: { 顆: 15, 盒: 300 }, guess: 1 },
  { re: /芒果/, g: 'fruit', per: 150, u: same(300), guess: 1 },
  { re: /火龍果|紅龍果/, g: 'fruit', per: 130, u: same(300), guess: 1 },
  { re: /蘋果/, g: 'fruit', per: 130, u: same(200), guess: 0.5 },
  { re: /奇異果/, g: 'fruit', per: 115, u: same(80), guess: 1 },
  { re: /椪柑|柳橙|柳丁|橘子|桶柑|茂谷/, g: 'fruit', per: 190, u: same(190), guess: 1 },
  { re: /芭樂|番石榴/, g: 'fruit', per: 160, u: same(300), guess: 1 },
  { re: /鳳梨/, g: 'fruit', per: 130, u: { 片: 60 }, guess: 1 },
  { re: /葡萄(?!酒|乾|柚)/, g: 'fruit', per: 110, u: { 顆: 8 }, guess: 1 },
  { re: /西瓜|哈密瓜|香瓜|洋香瓜/, g: 'fruit', per: 250, u: { 片: 250 }, guess: 1 },
  { re: /水果|棗|蓮霧|釋迦|柿|文旦|荔枝|龍眼|水梨|梨子|桃|李子|藍莓|百香果|葡萄柚|楊桃|枇杷/, g: 'fruit', per: 170, u: same(170), guess: 1 },
  // 飯麵主食
  { re: /白飯|米飯|^飯$|糙米飯/, g: 'starch', per: 200, u: { 碗: 200 }, guess: 1 },
  { re: /燕麥/, g: 'starch', per: 80, u: { 大匙: 7 }, guess: 0.5 },
  { re: /米粉|冬粉|河粉/, g: 'starch', per: 80, u: { 把: 40, 包: 40 }, guess: 1 },
  { re: /^米$|白米|糙米|糯米|胚芽米|紫米/, g: 'starch', per: 80, u: { 杯: 150, 米杯: 150, ml: 0.8 }, guess: 1 },
  { re: /蛋餅皮/, g: 'starch', per: 120, u: same(55), guess: 0.5 },
  { re: /吐司|土司|麵包|饅頭|貝果/, g: 'starch', per: 110, u: same(60), guess: 1 },
  { re: /麵(?!包)|烏龍|義大利/, g: 'starch', per: 90, u: { 包: 200, 把: 90 }, guess: 1 },
  { re: /馬鈴薯|洋芋/, g: 'starch', per: 360, u: same(180), guess: 0.3 },
  { re: /地瓜(?!葉)|番薯(?!葉)/, g: 'starch', per: 220, u: same(200), guess: 0.5 },
  { re: /芋頭|山藥|蓮藕/, g: 'starch', per: 240, guess: 0.4 },
  { re: /南瓜/, g: 'starch', per: 440, guess: 0.3 },
  { re: /玉米(?!筍)/, g: 'starch', per: 300, u: { 根: 220, 支: 220, 條: 220, 大匙: 15, 罐: 200 }, guess: 0.2 },
  // 蔬菜
  { re: /乾海帶芽/, g: 'veg', per: 100, u: { 大匙: 20 }, guess: 0.2 },
  { re: /海苔|^紫菜$/, g: 'veg', per: 100, u: { 張: 3 }, guess: 0.1 },
  { re: /乾紫菜/, g: 'veg', per: 15, guess: 0.3 },
  { re: /乾香菇/, g: 'veg', per: 100, u: { 朵: 25 }, guess: 0.3 },
  { re: /木耳|海帶/, g: 'veg', per: 100, guess: 0.7 },
  { re: /金針菇/, g: 'veg', per: 100, u: { 包: 180 }, guess: 0.7 },
  { re: /杏鮑菇/, g: 'veg', per: 100, u: same(60), guess: 0.5 },
  { re: /菇/, g: 'veg', per: 100, u: { 朵: 20, 包: 120, 盒: 150 }, guess: 0.5 },
  { re: /洋蔥/, g: 'veg', per: 110, u: same(250), guess: 0.4 },
  { re: /紅蘿蔔|胡蘿蔔/, g: 'veg', per: 110, u: same(160), guess: 0.4 },
  { re: /蘿蔔/, g: 'veg', per: 110, u: { 大條: 1000, 條: 600, 根: 600 }, guess: 0.7 },
  { re: /小黃瓜/, g: 'veg', per: 100, u: same(100), guess: 0.5 },
  { re: /玉米筍/, g: 'veg', per: 100, u: same(15), guess: 0.3 },
  { re: /絲瓜|冬瓜|苦瓜|瓠瓜|大黃瓜/, g: 'veg', per: 125, u: same(500), guess: 1.2 },
  { re: /櫛瓜/, g: 'veg', per: 100, u: same(250), guess: 1 },
  { re: /番茄|蕃茄/, g: 'veg', per: 100, u: same(130), guess: 0.7 },
  { re: /甜椒|彩椒|青椒/, g: 'veg', per: 110, u: same(150), guess: 0.5 },
  { re: /花椰菜|青花菜|花菜/, g: 'veg', per: 120, u: { 朵: 350, 顆: 350 }, guess: 1.2 },
  { re: /高麗菜|白菜|包心菜/, g: 'veg', per: 110, u: { 顆: 1000 }, guess: 1.5 },
  { re: /茄子/, g: 'veg', per: 100, u: same(200), guess: 1 },
  { re: /筍|牛蒡|秋葵|四季豆|豌豆|甜豆|荷蘭豆|豆芽|芹菜|韭菜/, g: 'veg', per: 110, u: { 把: 250, 包: 250 }, guess: 1 },
  { re: /菜|水蓮|菠菜|茼蒿|地瓜葉|番薯葉|沙拉|生菜|過貓|山蘇/, g: 'veg', per: 110, u: { 把: 300, 包: 250, 盒: 200, 碗: 110 }, guess: 1.5 },
]

const UNIT_G: Record<string, number> = { g: 1, 克: 1, 公克: 1, ml: 1, cc: 1, 毫升: 1, kg: 1000, 公斤: 1000, 斤: 600, 大匙: 15, 湯匙: 15, 小匙: 5, 茶匙: 5, 匙: 15 }
/** 「200～240 g」「4～6 條」「2/3 支」寫在單位欄的數量 */
function readAmount(g: Pick<Ingredient, 'quantity' | 'unit'>): { n: number; unit: string } | null {
  const unit = (g.unit ?? '').trim()
  if (g.quantity !== null) return { n: g.quantity, unit }
  const range = unit.match(/^(\d+(?:\.\d+)?)\s*[～~\-–]\s*(\d+(?:\.\d+)?)\s*(\S*)/)
  if (range) return { n: (Number(range[1]) + Number(range[2])) / 2, unit: range[3] }
  const part = unit.match(/^(\d+)\s*\/\s*(\d+)\s*(\S*)/)
  if (part) return { n: Number(part[1]) / Number(part[2]), unit: part[3] }
  return null
}
const alias = (u: string) => (u === '湯匙' ? '大匙' : u === '茶匙' ? '小匙' : u)

/** 一道菜（整份食譜）換算成幾份；guessed＝有主要食材沒寫份量 */
export function recipePortions(r: { title: string; servings: number }, ingredients: Pick<Ingredient, 'name' | 'quantity' | 'unit'>[]): { total: Portions; guessed: boolean; unsure: string[] } {
  const total = noPortions()
  /** 主要食材沒寫份量、先用猜的 */
  const unsure: string[] = []
  for (const ing of ingredients) {
    const name = ing.name.replace(/[（(].*?[）)]/g, '').trim()
    if (!name || (SKIP.test(name) && !/洋蔥|咖哩飯/.test(name))) continue
    const f = FOODS.find((x) => x.re.test(name))
    if (!f) continue
    const a = readAmount(ing)
    const unit = a ? alias(a.unit) : ''
    const each = a ? (f.u?.[unit] ?? UNIT_G[unit] ?? null) : null
    if (a && each !== null) total[f.g] += (a.n * each) / f.per
    else if (!/少許|一點點/.test(ing.unit ?? '')) {
      total[f.g] += f.guess * r.servings
      if (f.guess >= 0.5) unsure.push(name)
    }
  }
  return { total, guessed: unsure.length > 0, unsure }
}

/** 自己打字加的簡單東西（水煮蛋、椪柑、鮮奶）：一人一份；外食、牛肉麵這種一整餐的在 mealOut.ts */
const SIMPLE: [RegExp, Partial<Portions>][] = [
  [/^(水煮|茶葉|滷|荷包|溫泉)?(雞)?蛋$/, { protein: 1 }],
  [/^(無糖)?豆漿$/, { protein: 1 }],
  [/^(嫩|涼拌)?豆腐$/, { protein: 1 }],
  [/^(低脂|全脂)?(鮮奶|牛奶|鮮乳)$/, { dairy: 1 }],
  [/^(無糖)?(優格|優酪乳)$/, { dairy: 1 }],
  [/^(熱|冰|大|中|小)*(拿鐵|鮮奶茶|咖啡歐蕾)$/, { dairy: 0.8 }],
  [/^(燙|炒)?(青菜|菠菜|空心菜|地瓜葉|高麗菜|青江菜|小白菜|A菜|大白菜|花椰菜|青花菜|茼蒿|莧菜)$/, { veg: 1.5 }],
  [/^(白|糙米)?飯$|^烤?地瓜$/, { starch: 1 }],
]
export const simplePortions = (x: string): Partial<Portions> | null =>
  SIMPLE.find(([re]) => re.test(x))?.[1] ?? (FOODS.some((f) => f.g === 'fruit' && f.guess > 0 && new RegExp(`^.{0,2}(${f.re.source})子?$`).test(x)) ? { fruit: 1 } : null)
export function customPortions(title: string): Portions | null {
  const out = noPortions()
  for (const x of title.trim().split(/[＋+、，]/).map((t) => t.trim()).filter(Boolean)) {
    const hit = simplePortions(x)
    if (!hit) return null
    for (const [k, n] of Object.entries(hit)) out[k as Portion] += n
  }
  return out
}

/** 「豆魚蛋肉 2 份・蔬菜 1 份半」；不到半份的不寫 */
export const portionText = (total: Portions, servings: number) =>
  PORTIONS.filter((p) => total[p.value] / servings >= 0.4)
    .map((p) => `${p.label} ${fmtPortion(Math.max(0.5, total[p.value] / servings), p.unit)}`)
    .join('・')

/* ---------------- 一天夠不夠 ---------------- */

/** 一個人一天的標準 */
export function dayNeed(t: NutritionTarget): Portions {
  const { level } = targetOf(t)
  const out = noPortions()
  for (const p of PORTIONS) out[p.value] = FOOD_PORTIONS[p.row].amount[level]
  return out
}
/** 半份為單位：3.5 → 「3 份半」 */
export function fmtPortion(n: number, unit: string): string {
  const h = Math.round(n * 2) / 2
  if (h === 0.5) return `半${unit}`
  return h % 1 ? `${Math.floor(h)} ${unit}半` : `${h} ${unit}`
}
