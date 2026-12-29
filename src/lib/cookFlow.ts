// 把食譜分成「先備料」和「開始煮」。燉很久的步驟中間，會放「等的時候再備」。
// 每一步是備料還是煮，先看文字自動判斷；在「編輯食譜」改過的（step.kind）以改的為準。
import { fmtQty, type Ingredient, type Step } from './cooking'

export type StepKind = 'prep' | 'cook'
/** 燉多久以上，算有空檔可以備料 */
const LONG = 15

export interface PrepItem {
  text: string
  amount?: string
  tip?: string | null
  minutes?: number | null
}
export interface CookStep {
  step: Step
  /** 這一步在燉、在烤的時候，可以順便準備的 */
  meanwhile: PrepItem[]
}
export interface CookFlow {
  prep: PrepItem[]
  cook: CookStep[]
}

const HEAT = /下鍋|熱鍋|冷鍋|起鍋|回鍋|原鍋|另起一鍋|鍋裡|鍋中|鍋子|鍋蓋|電鍋|平底鍋|氣炸|烤|煮|煎|炒|炸|燉|滷|燜|悶|蒸|爆香|加熱|融化|關火|[大中小]火|油溫|水滾/
/** 不用火、但已經是最後組合的步驟 */
const SERVE = /捲起來|盛盤|盛碗|盛起|果汁機|完成|就可以吃|撒上|淋上|鋪上/
const PREP = /切|洗|去皮|去籽|去頭尾|削|剝|泡|醃|抓|擦乾|壓乾|吸乾|瀝乾|打散|打勻|拌|攪|調|刨|拍|撕|備用|過篩|軟化|分成|捏|壓成|打碎|剪|沾/
/** 煮到一半才寫、但其實可以先做好的：調醬、切東西 */
const AHEAD = /[調做]好?醬|醬汁先|[調做].{0,3}醬[：:]|勾芡水|脆粉[：:]|^[^，。]{1,10}切(末|絲|片|丁|塊|段|碎|粒|薄片|成蔥花)/
// 名字裡有「煮、炒」，但不是在煮的
const clean = (s: string) => s.replace(/水煮蛋|水煮鮪魚|炒鍋|煎的時候|要炸之前|[起下]鍋前|炒過|糖融化/g, '')

/** 每一步是備料還是煮 */
export function stepKinds(steps: Pick<Step, 'body' | 'heat' | 'kind'>[]): StepKind[] {
  let started = false
  return steps.map((s) => {
    if (s.kind) {
      if (s.kind === 'cook') started = true
      return s.kind
    }
    const t = clean(s.body)
    const hot = !!s.heat || HEAT.test(t) || SERVE.test(t)
    if (!started) {
      if (!hot && PREP.test(t)) return 'prep'
      started = true
      return 'cook'
    }
    return !hot && AHEAD.test(t) && PREP.test(t) ? 'prep' : 'cook'
  })
}

/* ---------------- 食材要先怎麼處理 ---------------- */

/** 要早一點開始的：吐沙、泡軟、退冰 */
const LEAD = /吐沙|泡軟|退冰|解凍|回溫|軟化/
const MEAT = /肉|雞|豬|牛|排骨|魚|蝦/
const CUT = /切|拍|壓碎|磨|剝|泡|去皮|去籽|打散|吐沙|退冰|解凍|軟化|回溫|洗|撕|刨/
/** 名字本身就是切好的樣子 */
const READY: Record<string, string> = { 蔥花: '青蔥切成蔥花', 蔥段: '青蔥切段', 蔥絲: '青蔥切絲', 薑絲: '薑切絲', 薑片: '薑切片', 薑末: '薑切末', 蒜末: '蒜頭切末', 蒜片: '蒜頭切片' }
/** 步驟裡出現這些字，就知道食材要先切成什麼樣子 */
const HINT: [RegExp, [RegExp, string][]][] = [
  [/蒜頭|大蒜/, [[/蒜末/, '切末'], [/蒜片/, '切片'], [/拍扁/, '拍扁'], [/蒜頭切粒/, '切粒']]],
  [/青蔥|^蔥$/, [[/蔥花/, '切成蔥花'], [/蔥段/, '切段'], [/蔥絲/, '切絲']]],
  [/^薑$|老薑|嫩薑/, [[/薑絲/, '切絲'], [/薑片/, '切片']]],
  [/洋蔥/, [[/洋蔥絲/, '切絲'], [/洋蔥丁/, '切丁']]],
  [/^雞蛋$|^蛋$/, [[/蛋液|打散的蛋/, '打散']]],
]

/** 一句話切成小段，看有沒有哪一段講到「這個食材要切」 */
const clauses = (t: string) => t.split(/[，。；、：\n]/)
const mentions = (t: string, re: RegExp, how: RegExp) => clauses(t).some((c) => re.test(c) && how.test(c))

function ingredientPrep(g: Ingredient, bodies: string, cookText: string): string | null {
  const name = g.name.trim()
  if (READY[name]) return READY[name]
  const note = (g.note ?? '').split(/[，,；;。]/).map((x) => x.trim()).find((x) => CUT.test(x) && !/影片|貼文|攤商|請/.test(x))
  if (note) return `${name}${note}`
  const hint = HINT.find(([n]) => n.test(name))?.[1].find(([h]) => h.test(bodies))
  // 煮的步驟裡已經寫「雞蛋打散，加入…」，就不用再講一次
  return hint && !(hint[1] === '打散' && /蛋[^，。；]{0,8}打散/.test(cookText)) ? `${name}${hint[1]}` : null
}
/** 這個食材在步驟裡會怎麼被叫：蒜頭 → 蒜，青蔥 → 蔥，豬五花肉 → 五花肉、豬肉 */
function called(name: string): RegExp {
  if (/蒜/.test(name)) return /蒜/
  if (/蔥(?!頭)/.test(name) && !/洋蔥|大蔥/.test(name)) return /(?<!洋|大)蔥/
  if (/薑/.test(name)) return /薑/
  if (/^雞蛋$|^蛋$|水煮蛋/.test(name)) return /蛋/
  if (/蛤/.test(name)) return /蛤/
  if (/香菇|鮮菇|菇$/.test(name)) return /菇/
  const words = name
    .split(/或|、/)
    .map((x) => x.replace(/[（(].*$/, '').replace(/^(乾|新鮮|冷藏|牛(?=番茄)|嫩|帶皮|去骨|帶骨|無鹽|白(?=花椰)|豬(?=[^肉]))/g, '').trim())
    .filter((x) => x.length >= 2)
  if (/肉/.test(name)) words.push('切肉', /雞/.test(name) ? '雞肉' : /牛/.test(name) ? '牛肉' : '豬肉')
  return new RegExp((words.length ? words : [name]).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'))
}
/** 0.5 顆 → 半顆 */
const amountText = (g: Ingredient) => {
  if (g.quantity === null) return /\d/.test(g.unit ?? '') ? (g.unit ?? undefined) : undefined
  const t = fmtQty(g.quantity, g.unit)
  return g.quantity === 0.5 && g.unit ? `半${g.unit}` : g.quantity === 0.25 && g.unit ? `1/4 ${g.unit}` : t
}

/** split＝false：打果汁、涼拌、甜點這種照順序做就好的。甜點自己標過「備料」就會分段 */
export function cookFlow(ingredients: Ingredient[], steps: Step[], dessert = false): CookFlow & { split: boolean } {
  const kinds = stepKinds(steps)
  const cook: CookStep[] = []
  const prep: PrepItem[] = []
  const cookIndex: number[] = []
  /** 第 i 步之前，最後一個有空檔的煮的步驟 */
  const gapBefore = (i: number) => {
    let at = -1
    cook.forEach((c, k) => {
      if (cookIndex[k] < i && (c.step.minutes ?? 0) >= LONG) at = k
    })
    return at
  }
  steps.forEach((s, i) => {
    if (kinds[i] === 'cook') {
      cook.push({ step: s, meanwhile: [] })
      cookIndex.push(i)
      return
    }
    const item: PrepItem = { text: s.body.replace(/^等的時候/, ''), tip: s.tip, minutes: s.minutes }
    const gap = gapBefore(i)
    if (gap >= 0) cook[gap].meanwhile.push(item)
    else prep.push(item)
  })
  const hot = cook.some((c) => !!c.step.heat || HEAT.test(clean(c.step.body)))

  // 食材的切法：步驟已經講過的不重複；要燉很久之後才用到的，放到那段空檔
  const textOf = (k: StepKind) => steps.filter((_, i) => kinds[i] === k).map((s) => s.body).join('\n')
  const prepText = textOf('prep')
  const cookText = textOf('cook')
  const lead: PrepItem[] = []
  const meat: PrepItem[] = []
  const rest: PrepItem[] = []
  const seen = new Set<string>()
  for (const g of ingredients) {
    const name = g.name.trim()
    const re = called(name)
    const text = ingredientPrep(g, `${prepText}\n${cookText}`, cookText)
    if (!text || seen.has(text) || (/蛋/.test(name) ? re.test(prepText) : mentions(prepText, re, CUT))) continue
    seen.add(text)
    const item: PrepItem = { text, amount: amountText(g) }
    if (LEAD.test(text)) {
      lead.push(item)
      continue
    }
    const first = steps.findIndex((s, i) => kinds[i] === 'cook' && re.test(s.body))
    const gap = first > 0 && !re.test(prepText) ? gapBefore(first) : -1
    if (gap >= 0) cook[gap].meanwhile.push(item)
    else (MEAT.test(name) ? meat : rest).push(item)
  }
  // 有要醃、要泡的，先弄那個，等的時候再切其他的
  const wait = prep.findIndex((p) => (p.minutes ?? 0) >= 10)
  const after = wait >= 0 ? wait + 1 : 0
  const all = [...lead, ...meat, ...prep.slice(0, after), ...rest, ...prep.slice(after)]
  return { prep: all, cook, split: hot && cook.length > 0 && all.length > 0 && (!dessert || steps.some((s) => s.kind)) }
}
