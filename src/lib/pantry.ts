// 家裡有的食材：記在這支手機、比對食譜食材名稱（「蔥」＝「青蔥」、「豬肉」包含「五花肉」…）
import { addDaysISO, todayISO } from './dates'
import { isStaple } from './grocery'

const KEY = 'aoa.pantry'
export const MAX_PANTRY = 30
/** 填完後保留幾天，過期就當作吃完了，免得之後誤以為家裡還有 */
const KEEP_DAYS = 7

export function loadPantry(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { on?: string; items?: unknown } | null
    if (!v?.on || !Array.isArray(v.items) || v.on < addDaysISO(todayISO(), -KEEP_DAYS)) return []
    return v.items.filter((x): x is string => typeof x === 'string').slice(0, MAX_PANTRY)
  } catch {
    return []
  }
}
export function savePantry(items: string[]) {
  try {
    if (items.length) localStorage.setItem(KEY, JSON.stringify({ on: todayISO(), items }))
    else localStorage.removeItem(KEY)
  } catch {
    /* 無法使用 localStorage 時，這次照樣可以排 */
  }
}

/** 「高麗菜、雞蛋 5 顆，豆腐」→ 三項 */
export function parsePantry(text: string): string[] {
  return text
    .split(/[、,，;；\n]+/)
    .map((s) => s.trim().slice(0, 20))
    .filter(Boolean)
}

/* ---------------- 名稱比對 ---------------- */

// 互相通用的說法
const SAME: string[][] = [
  ['蔥', '青蔥', '蔥花', '蔥段'],
  ['蒜', '蒜頭', '大蒜', '蒜仁'],
  ['薑', '老薑', '嫩薑', '生薑'],
  ['蛋', '雞蛋', '蛋液', '蛋黃', '蛋白', '水煮蛋'],
  ['馬鈴薯', '洋芋'],
  ['地瓜', '番薯'],
  ['紅蘿蔔', '胡蘿蔔'],
  ['番茄', '蕃茄'],
  ['牛奶', '鮮奶', '鮮乳'],
  ['起司', '乳酪', '芝士'],
  ['蝦', '蝦子', '蝦仁', '鮮蝦'],
  ['蛤蜊', '蛤仔', '蛤'],
  ['花椰菜', '青花菜', '綠花椰', '白花椰'],
  ['高麗菜', '包心菜'],
  ['米', '白米', '白飯', '米飯', '飯'],
  ['五花肉', '五花', '豬五花', '三層肉'],
  ['梅花肉', '梅花', '豬梅花'],
  ['雞胸肉', '雞胸'],
  ['雞腿肉', '雞腿', '雞腿排'],
]
// 大類包含哪些：填「豬肉」就會找五花肉、絞肉…；填「五花肉」也能用在只寫「豬肉」的菜
const KINDS: Record<string, string[]> = {
  豬肉: ['五花肉', '梅花肉', '豬絞肉', '絞肉', '里肌肉', '里肌', '豬排', '排骨', '松阪豬', '松阪肉'],
  牛肉: ['牛腱', '牛小排', '牛排', '牛腩', '牛絞肉', '牛肋條', '骰子牛', '沙朗', '菲力'],
  雞肉: ['雞胸肉', '雞腿肉', '雞翅', '雞絞肉'],
  菇: ['香菇', '鴻喜菇', '杏鮑菇', '金針菇', '雪白菇', '蘑菇', '鮮菇', '菇類'],
}
// 看起來像，其實是不同東西
const NOT_SAME: [string, string][] = [
  ['奶油', '鮮奶油'],
  ['乳酪', '奶油乳酪'],
  ['起司', '奶油起司'],
  ['蘿蔔', '紅蘿蔔'],
  ['蘿蔔', '胡蘿蔔'],
]
const UNIT = '顆|盒|包|把|條|片|隻|根|支|瓶|罐|斤|塊|份|袋|個|瓣|公克|公斤|g|G|kg|ml'
const LEAD = new RegExp(`^(剩下的?|剩的|[0-9０-９./]+|[一二兩三四五六七八九十半]+)\\s*(${UNIT})(的)?`)
const TAIL = new RegExp(`\\s*([0-9０-９./]+|[一二兩三四五六七八九十半幾]+)\\s*(${UNIT})?$`)
const CUT = /(切片|切丁|切塊|片|絲|丁|塊|末|條|段|粒|泥)$/

function clean(s: string): string {
  return s
    .replace(/[（(].*?[）)]/g, '')
    .replace(/^剩下的?|^剩的/, '')
    .trim()
    .replace(LEAD, '')
    .replace(TAIL, '')
    .replace(/\s+/g, '')
    .toLowerCase()
}
/** 一個名稱的所有說法：原本的、去掉切法的（薑片→薑）、通用說法 */
function names(raw: string): Set<string> {
  const out = new Set<string>()
  for (const part of raw.split(/或|\/|／/)) {
    const c = clean(part)
    if (!c) continue
    out.add(c)
    const base = c.replace(CUT, '')
    if (base) out.add(base)
  }
  for (const g of SAME) if (g.some((x) => [...out].some((o) => ends(o, x)))) g.forEach((x) => out.add(x))
  return out
}
/** 中文食材的主角在最後面：「帶皮豬五花肉」是五花肉，「番茄醬」不是番茄。單一個字要完全一樣 */
function ends(long: string, short: string): boolean {
  if (long === short) return true
  if (short.length < 2 || !long.endsWith(short)) return false
  return !NOT_SAME.some(([s, l]) => s === short && long.endsWith(l))
}
const overlap = (a: Set<string>, b: Set<string>) => [...a].some((x) => [...b].some((y) => ends(x, y) || ends(y, x)))

const cache = new Map<string, Set<string>>()
const namesOf = (s: string) => {
  let v = cache.get(s)
  if (!v) cache.set(s, (v = names(s)))
  return v
}

/** 家裡的這樣食材，用得到這道菜的這個材料嗎？ */
export function pantryMatches(item: string, ingredient: string): boolean {
  const a = namesOf(item)
  const b = namesOf(ingredient)
  if (!a.size || !b.size) return false
  if (overlap(a, b)) return true
  return Object.entries(KINDS).some(([kind, subs]) => {
    // 豬肉的「絞肉、里肌」不能算到牛絞肉、雞里肌
    const inKind = (s: Set<string>) => [...s].some((n) => !(kind === '豬肉' && /^[牛雞羊]/.test(n)) && subs.some((x) => ends(n, x)))
    return (a.has(kind) && inKind(b)) || (b.has(kind) && inKind(a)) || (kind === '菇' && ((b.has('鮮菇') && inKind(a)) || (a.has('鮮菇') && inKind(b))))
  })
}

/** 搜尋食譜：菜名符合，或用得到這樣食材。回傳用到的食材；不符合回傳 null */
export function searchRecipe(q: string, title: string, ingredients: string[]): string[] | null {
  const k = q.trim()
  if (!k || title.includes(k)) return []
  const hit = ingredients.filter((n) => pantryMatches(k, n) || (n.includes(k) && !isStaple(n)))
  return hit.length ? [...new Set(hit)] : null
}

/** 還沒填食材的食譜，改看菜名（「鮭魚」→ 鮭魚炊飯） */
export function pantryInTitle(item: string, title: string): boolean {
  return [...namesOf(item)].some((n) => n.length >= 2 && title.includes(n))
}
