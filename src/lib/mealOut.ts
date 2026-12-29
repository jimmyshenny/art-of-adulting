// 自己打字的外食（雞腿便當、牛肉麵、水餃 10 顆…），照一般店家的份量抓一人份大約幾份。
// 想加新的外食或改份量，改下面的 DISHES 就好；由上往下，先符合的先算。
// 份量：protein 豆魚蛋肉（份）、veg 蔬菜（份）、starch 飯麵（碗）、dairy 乳品（杯）、fruit 水果（份）
import { SKIP, FOODS, noPortions, simplePortions, type Portion, type Portions } from './portions'

interface Dish {
  re: RegExp
  p: Partial<Portions>
  /** p 是幾顆（個、片）的份量；有寫「15 顆」就照比例算 */
  per?: number
  /** 主菜看名字決定：雞腿、排骨、魚…；數字是最多算到幾份 */
  main?: number
}
const DISHES: Dish[] = [
  // 店名
  { re: /麥當勞|漢堡王|摩斯/, p: { protein: 2, veg: 0.3, starch: 1.5 } },
  { re: /肯德基|頂呱呱|炸雞/, p: { protein: 4, starch: 0.5 } },
  { re: /八方雲集|四海遊龍/, p: { protein: 2.5, veg: 0.5, starch: 1 } },
  { re: /壽司郎|藏壽司|爭鮮/, p: { protein: 3, starch: 1.25 } },
  { re: /鼎泰豐/, p: { protein: 2.5, veg: 0.5, starch: 1 } },
  // 便當、飯
  { re: /健康餐|水煮餐|舒肥|低卡餐/, p: { protein: 3.5, veg: 2.5, starch: 1 } },
  { re: /菜飯/, p: { protein: 1, veg: 2, starch: 1.25 } },
  { re: /便當|餐盒|盒飯|飯包|自助餐|鐵路/, p: { protein: 3, veg: 1.5, starch: 1.25 }, main: 4 },
  { re: /燒臘|三寶|叉燒飯|油雞飯|烤鴨飯/, p: { protein: 3, veg: 1, starch: 1.5 }, main: 4 },
  { re: /[滷魯]肉飯|肉燥飯/, p: { protein: 1, starch: 1 } },
  { re: /雞肉飯|雞絲飯/, p: { protein: 1.5, starch: 1 } },
  { re: /[焢爌炕控]肉飯/, p: { protein: 2.5, veg: 0.5, starch: 1.25 } },
  { re: /炒飯/, p: { protein: 1.5, starch: 1.5 } },
  { re: /石鍋|拌飯/, p: { protein: 2, veg: 1.5, starch: 1.25 } },
  { re: /燴飯/, p: { protein: 2, veg: 1, starch: 1.5 } },
  { re: /咖[哩喱]|蛋包飯/, p: { protein: 2, veg: 0.5, starch: 1.5 } },
  { re: /燉飯|焗烤|焗飯/, p: { protein: 1.5, veg: 0.5, starch: 1.25, dairy: 0.5 } },
  { re: /丼/, p: { protein: 3, veg: 0.5, starch: 1.5 }, main: 3 },
  { re: /三角飯糰|御飯糰/, p: { protein: 0.5, starch: 0.6 }, per: 1 },
  { re: /飯[糰團]/, p: { protein: 1, starch: 1 }, per: 1 },
  { re: /油飯|米糕|粽/, p: { protein: 1, starch: 1 } },
  { re: /粥|稀飯/, p: { protein: 1, veg: 0.3, starch: 0.75 } },
  // 餃子、包子
  { re: /餛飩麵/, p: { protein: 1.5, veg: 0.5, starch: 1.5 } },
  { re: /餛飩|抄手|扁食/, p: { protein: 1.5, veg: 0.3, starch: 0.5 } },
  { re: /[水蒸煎湯]餃|鍋貼|餃子/, p: { protein: 2.5, veg: 0.5, starch: 1 }, per: 10 },
  { re: /小籠包|湯包/, p: { protein: 1.5, starch: 0.8 }, per: 8 },
  { re: /包子|肉包|菜包/, p: { protein: 1, starch: 0.75 }, per: 1 },
  // 鍋、排餐、聚餐
  { re: /鍋燒/, p: { protein: 2, veg: 1, starch: 1.25 } },
  { re: /麻辣燙|滷味/, p: { protein: 2, veg: 1.5, starch: 0.75 } },
  { re: /薑母鴨|羊肉爐|麻油雞/, p: { protein: 4, veg: 1, starch: 0.3 } },
  { re: /部隊鍋|臭臭鍋/, p: { protein: 3, veg: 1.5, starch: 1 } },
  { re: /火鍋|涮涮|鍋物|小鍋|白肉鍋|麻辣鍋|壽喜|石二鍋|.鍋$/, p: { protein: 4, veg: 3, starch: 1 } },
  { re: /吃到飽|buffet/i, p: { protein: 6, veg: 1.5, starch: 1.5 } },
  { re: /燒肉店|烤肉|燒烤/, p: { protein: 5, veg: 1, starch: 1 } },
  { re: /熱炒|合菜|桌菜|喜宴|婚宴|辦桌/, p: { protein: 4, veg: 1.5, starch: 1 } },
  { re: /牛排(?!.*飯)|排餐/, p: { protein: 5, veg: 1, starch: 0.75 } },
  // 麵、米粉
  { re: /牛肉麵/, p: { protein: 3, veg: 0.5, starch: 1.5 } },
  { re: /拉麵/, p: { protein: 2, veg: 0.5, starch: 1.5 } },
  { re: /泡麵/, p: { starch: 1 } },
  { re: /陽春麵|乾麵|麻醬麵|涼麵|傻瓜麵/, p: { veg: 0.3, starch: 1.5 } },
  { re: /炒(麵|米粉|烏龍|板條|粄條|河粉|泡麵|年糕|冬粉)/, p: { protein: 1, veg: 0.5, starch: 1.5 } },
  { re: /擔仔|切仔|麵線/, p: { protein: 1, veg: 0.3, starch: 1 } },
  { re: /義大利麵|義麵/, p: { protein: 1.5, veg: 0.5, starch: 1.5 } },
  { re: /麵包|可頌|貝果|饅頭/, p: { starch: 0.75 }, per: 1 },
  { re: /麵|烏龍|河粉|米粉|冬粉|粿仔|[粄板]條|米苔目|米干/, p: { protein: 1, veg: 0.5, starch: 1.5 }, main: 2 },
  // 早餐店、速食
  { re: /漢堡|[^潛艇]堡$/, p: { protein: 1.5, veg: 0.3, starch: 0.75 }, per: 1 },
  { re: /潛艇|subway/i, p: { protein: 2, veg: 1, starch: 1 } },
  { re: /三明治|吐司|土司|帕尼尼/, p: { protein: 1.5, veg: 0.3, starch: 0.75 } },
  { re: /蛋餅|抓餅|蘿蔔糕|蔥油餅/, p: { protein: 1, starch: 0.75 } },
  { re: /燒餅/, p: { protein: 0.5, starch: 1.25 } },
  { re: /捲餅|塔可|墨西哥/, p: { protein: 2, veg: 0.5, starch: 0.75 } },
  { re: /披薩|pizza/i, p: { protein: 1.5, veg: 0.3, starch: 1, dairy: 0.5 }, per: 2 },
  { re: /薯條/, p: { starch: 0.6 } },
  // 小吃、單點
  { re: /[壽寿]司|手捲|加州捲/, p: { protein: 3, starch: 1.25 }, per: 10 },
  { re: /生魚片/, p: { protein: 3 } },
  { re: /雞排/, p: { protein: 4, starch: 0.4 } },
  { re: /[鹹鹽]酥雞|雞塊/, p: { protein: 3, starch: 0.4 } },
  { re: /[鹹鹽]水雞/, p: { protein: 3, veg: 1.5 } },
  { re: /沙拉/, p: { veg: 2 }, main: 2 },
  { re: /蚵仔煎|大阪燒/, p: { protein: 1.5, veg: 0.7, starch: 0.6 } },
  { re: /肉圓|章魚燒|碗粿/, p: { protein: 0.7, starch: 0.7 } },
  { re: /臭豆腐/, p: { protein: 2, veg: 0.5 } },
  { re: /關東煮/, p: { protein: 1.5, veg: 0.5, starch: 0.3 } },
  { re: /車輪餅|雞蛋糕|鯛魚燒|蔥油餅|銅鑼燒/, p: { starch: 0.5 } },
  { re: /[貢魚]丸湯/, p: { protein: 0.5 } },
  { re: /(雞|排骨|牛肉|羊肉|魚|海鮮)湯/, p: { protein: 2 } },
  { re: /套餐|定食/, p: { protein: 3, veg: 1, starch: 1 }, main: 4 },
  { re: /(雞腿|排骨|豬排|魚|鴨|鵝|雞|牛|豬|羊|蝦|肉).{0,2}飯/, p: { protein: 3, veg: 1, starch: 1.25 }, main: 4 },
  { re: /(?<![吃煮做])飯$/, p: { protein: 2, veg: 0.5, starch: 1.25 }, main: 4 },
]
/** 主菜大約幾份 */
const MAINS: [RegExp, number][] = [
  [/雙主菜|雙拼|三寶|雞排/, 4],
  [/[焢爌炕控]肉/, 2.5],
  [/雞腿|排骨|豬排|里肌|魚|鮭|鯖|鱈|鴨|鵝|油雞|叉燒|燒肉|牛|羊|豬|雞|肉/, 3],
  [/蝦|海鮮|花枝|素|蔬食|豆腐/, 2],
]
/** 喝的、點心：知道是什麼，但六大類裡幾乎不算 */
const NOTHING = /(茶|咖啡|美式|可樂|汽水|果汁|氣泡水|蛋糕|甜點|冰|豆花|湯)$/

const DIGIT: Record<string, number> = { 半: 0.5, 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 十二: 12, 十五: 15, 二十: 20 }
function countIn(x: string): number | null {
  const m = x.match(/(\d+(?:\.\d+)?|十[二五]|二十|[半一二兩三四五六七八九十])\s*(?:顆|個|粒|貫|片)/)
  return m ? (DIGIT[m[1]] ?? Number(m[1])) : null
}

/** 一樣東西；看不出來回傳 null */
function one(raw: string): Partial<Portions> | null {
  const x = raw.replace(/^(外食|外帶|外送|叫外送|內用|去吃|吃(?!到)|買|點(?!心))+[：:\s]*/, '').trim()
  if (!x) return null
  const simple = simplePortions(x)
  if (simple) return simple
  const d = DISHES.find((k) => k.re.test(x))
  if (d) {
    const k = d.per ? (countIn(x) ?? d.per) / d.per : 1
    const out: Partial<Portions> = {}
    for (const [g, n] of Object.entries(d.p)) out[g as Portion] = n * k
    const main = d.main && MAINS.find(([re]) => re.test(x))?.[1]
    if (main) out.protein = Math.min(main, d.main!)
    if (/加[1一顆個]*蛋|滷蛋|荷包蛋|加蛋/.test(x) && !/蛋包/.test(x)) out.protein = (out.protein ?? 0) + 1
    if (/大碗|大份|大盤|加大/.test(x)) out.starch = (out.starch ?? 0) * 1.3
    if (/小碗|小份/.test(x)) for (const g of Object.keys(out)) out[g as Portion]! *= 0.7
    if (/多菜|菜多|加菜/.test(x)) out.veg = (out.veg ?? 0) + 1
    if (/(不要|不加|去|無)[飯麵]/.test(x)) out.starch = 0
    else if (/半[飯麵]|[飯麵](減半|一半|少)|少[飯麵]/.test(x)) out.starch = (out.starch ?? 0) * 0.5
    return out
  }
  // 只寫店名、去誰家，猜不出吃什麼
  if (/(館|餐廳|小館|店|家|市場|百貨|夜市)$/.test(x)) return null
  // 沒列到的菜，看名字裡有什麼：青椒牛肉 → 蔬菜＋肉
  const plain = x.replace(new RegExp(SKIP.source, 'g'), '')
  const out: Partial<Portions> = {}
  for (const f of FOODS) if (f.guess >= 0.4 && out[f.g] === undefined && f.re.test(plain)) out[f.g] = f.guess
  if (Object.keys(out).length) return out
  return NOTHING.test(x) ? {} : null
}

/** 同一種外食的名字：不管有沒有寫「外食」、空格 */
export const mealKey = (title: string) => title.replace(/^(外食|外帶|外送|內用)+/, '').replace(/[\s：:]/g, '').toLowerCase()

export interface MealOut {
  /** 一人份大約幾份 */
  total: Portions
  /** 看不出份量、沒算進去的 */
  missed: string[]
}
/** 「雞腿便當、燙青菜」「牛肉麵加滷蛋」；完全看不出來（只寫「外食」）回傳 null */
export function mealOutPortions(title: string): MealOut | null {
  const total = noPortions()
  const missed: string[] = []
  let known = 0
  // 「飯一半」「多菜」是說明，不是另一道，接回前一樣
  const parts = title
    .replace(/\s*(\d+)\s*(?=(?:顆|個|粒|貫|片))/g, '$1')
    .split(/[＋+、，,；;／/（）()]|\s+|(?<=.)[配和](?=.)|(?<=[^不])加(?=[^大辣飯麵])/)
    .map((t) => t.trim())
    .filter((t) => t && !/^(外食|外帶|外送|內用)$/.test(t))
    .reduce<string[]>((l, t) => (l.length && /^(少|半|不要|不加|去|無|多)?[飯麵菜](減半|一半|少|多)?$/.test(t) && !/^[飯麵菜]$/.test(t) ? [...l.slice(0, -1), l[l.length - 1] + t] : l.length && /^\d+\s*(顆|個|粒|貫|片)$/.test(t) ? [...l.slice(0, -1), l[l.length - 1] + t] : [...l, t]), [])
  for (const x of parts) {
    const p = one(x)
    if (!p) {
      missed.push(x)
      continue
    }
    known++
    for (const [g, n] of Object.entries(p)) total[g as Portion] += n
  }
  return known ? { total, missed } : null
}
