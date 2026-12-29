// 台灣的當季蔬果：哪幾個月有、怎麼挑、怎麼放
// 月份來自農業部「各月份可供應之國產蔬菜、水果品項參考資料」（107/01/24 修訂）；
// 那份表沒有列的（草莓、酪梨、玉米…）標 extra，參考農業部其他教材和公開資料。
// 產季每年大致一樣，之後要改月份或挑選方法，改這個檔案就好。
import { pantryMatches } from './pantry'

export const SEASON_SOURCE = '農業部「各月份可供應之國產蔬菜、水果品項參考資料」'
export const SEASON_URL = 'https://4b1q.moa.gov.tw/upload/files/coa_4b1q_QA/8/各月份可供應之國產蔬菜、水果品項參考資料.pdf'

export interface Produce {
  name: string
  kind: 'fruit' | 'veg'
  /** 有國產的月份 */
  months: number[]
  /** 盛產、最好吃的月份（有資料才寫） */
  best?: number[]
  /** 怎麼挑 */
  pick?: string
  /** 怎麼放 */
  keep?: string
  /** 食譜或市場的其他叫法 */
  also?: string[]
  /** 一人一份大約多少（水果） */
  one?: string
  extra?: boolean
  /** 放得住，沒有新貨的月份也買得到冷藏的，照常買沒關係 */
  stored?: boolean
}

/** m(11, 3)＝11、12、1、2、3 月；可以接好幾段 */
const m = (...r: number[]) => {
  const out: number[] = []
  for (let i = 0; i < r.length; i += 2) for (let x = r[i]; ; x = (x % 12) + 1) {
    out.push(x)
    if (x === r[i + 1]) break
  }
  return out
}
const ALL = m(1, 12)
const LEAF = '葉子和菜梗挺直、摸起來水嫩，沒有枯黃'
const LEAF_KEEP = '用微濕的紙巾包好、裝袋冷藏，直立放，這幾天先吃完'
const fruit = (name: string, months: number[], o: Partial<Produce> = {}): Produce => ({ name, kind: 'fruit', months, ...o })
const veg = (name: string, months: number[], o: Partial<Produce> = {}): Produce => ({ name, kind: 'veg', months, ...o })

export const PRODUCE: Produce[] = [
  /* ---- 水果 ---- */
  fruit('椪柑', m(10, 1), { one: '1 顆', pick: '拿起來有重量，皮有彈性、不縮水', also: ['橘子'] }),
  fruit('柳橙', m(10, 2), { best: m(11, 1), one: '1 顆', pick: '皮轉黃或橙黃，輕握有彈性，沒有皺縮', also: ['柳丁'] }),
  fruit('桶柑', m(1, 4), { best: m(1, 2), one: '1 顆', pick: '拿起來有重量，皮有彈性、不縮水' }),
  fruit('茂谷柑', m(1, 2), { extra: true, one: '1 顆', pick: '皮色橙黃鮮豔、拿起來重，果蒂細一點', also: ['茂谷'] }),
  fruit('草莓', m(12, 4), { extra: true, one: '中型 10 顆左右', pick: '整顆紅、蒂頭翠綠，盒底沒有壓傷出水', keep: '不要先洗，冷藏，兩三天內吃完' }),
  fruit('棗子', m(12, 2), { one: '2 顆', pick: '果形飽滿、表皮有光澤', also: ['蜜棗', '棗'] }),
  fruit('小番茄', m(11, 5), { extra: true, stored: true, best: m(12, 4), one: '23 顆左右（一碗）', pick: '外形飽滿、果皮光滑，顏色均勻，沒有裂開；算水果，大顆的牛番茄才算蔬菜', keep: '不要先洗，裝袋冷藏，要吃多少洗多少', also: ['聖女番茄', '聖女小番茄', '玉女番茄', '小果番茄'] }),
  fruit('蓮霧', m(12, 5), { one: '2 顆', pick: '拿起來有重量；冬天的顏色越深通常越甜' }),
  fruit('釋迦', m(11, 4, 7, 9), { one: '半顆', pick: '果實大，鱗片大而一致，鱗溝帶奶黃色，沒有裂開', keep: '還硬的先放室溫，變軟再冷藏' }),
  fruit('枇杷', m(3, 4), { extra: true, one: '5 顆左右', pick: '果粒大而完整，表皮的細毛和果粉還在' }),
  fruit('鳳梨', m(3, 9), { best: m(3, 6), one: '一小碗', pick: '果實結實、有重量，聞得到香味，沒有裂縫' }),
  fruit('李子', m(3, 7), { one: '4 顆左右', pick: '表面有果粉、摸起來有彈性' }),
  fruit('桃子', m(3, 8), { one: '1 顆', pick: '聞得到香味，沒有碰傷；很容易壓傷，要輕拿', also: ['水蜜桃'] }),
  fruit('西瓜', m(3, 11), { one: '一碗', pick: '拍起來聲音清脆響亮', keep: '切開要包好冷藏，盡快吃完' }),
  fruit('哈密瓜', m(1, 6, 8, 12), { one: '一碗', pick: '拿起來有重量，瓜臍那頭聞得到香味', also: ['洋香瓜', '甜瓜'] }),
  fruit('荔枝', m(6, 7), { one: '9 顆左右', pick: '外殼顏色暗紅、摸起來不刺，枝葉還新鮮' }),
  fruit('芒果', m(6, 8), { one: '愛文半顆多', pick: '表皮光滑、沒有黑點，摸起來結實有彈性', keep: '還沒熟的先放室溫，熟了再冷藏' }),
  fruit('龍眼', m(7, 8), { extra: true, one: '13 顆左右', pick: '外殼完整、沒有裂開，果粒飽滿' }),
  fruit('紅龍果', m(6, 11), { one: '小顆半顆', pick: '拿起來重、果皮鮮紅，鱗片還沒枯', also: ['火龍果'] }),
  fruit('百香果', m(7, 9), { extra: true, one: '2 顆', pick: '果粒豐圓飽滿、沒有皺縮' }),
  fruit('酪梨', m(7, 9), { extra: true, best: m(8, 9), one: '算油脂，不算水果', pick: '輕壓有一點彈性就是熟了', keep: '還硬的先放室溫，變軟再冷藏' }),
  fruit('文旦', m(8, 10), { one: '2～3 瓣', pick: '拿起來重、底部寬，皮細緻', also: ['柚子'], keep: '放室溫通風的地方，可以放一陣子' }),
  fruit('柿子', m(9, 12), { one: '大半顆', pick: '帶一點果粉、有重量、顏色透亮', also: ['甜柿'] }),
  fruit('葡萄柚', m(10, 11), { extra: true, one: '大半顆', pick: '表皮結實光滑、拿起來重' }),
  fruit('葡萄', m(4, 1), { one: '13 顆左右', pick: '果粒飽滿、有果粉，梗還是綠的' }),
  fruit('梨子', m(5, 1), { one: '大半顆', pick: '拿起來重、皮細緻，沒有碰傷', also: ['水梨'] }),
  fruit('木瓜', m(5, 12), { one: '1/3 顆', pick: '綠中帶黃、轉色的地方黃裡透紅，果皮光滑', keep: '還沒全黃先放室溫，熟了再冷藏' }),
  fruit('芭樂', ALL, { one: '半顆', pick: '皮淡綠色、表面有凹凸，拿起來沉', also: ['番石榴'] }),
  fruit('香蕉', ALL, { one: '大的半根', pick: '粗細一致、沒有撞傷', keep: '放室溫，不要冷藏；太熟的切片冷凍，拿來打奶昔' }),
  fruit('香瓜', ALL, { one: '大半顆', pick: '拿起來重，聞得到香味', also: ['美濃瓜'] }),
  fruit('楊桃', ALL, { extra: true, one: '大半顆', pick: '稜片肥厚、有重量，金黃有光澤' }),
  fruit('檸檬', ALL, { extra: true, pick: '皮細、拿起來重，汁比較多' }),

  /* ---- 蔬菜 ---- */
  veg('菠菜', m(11, 3), { pick: LEAF, keep: LEAF_KEEP }),
  veg('茼蒿', m(10, 3), { pick: LEAF, keep: LEAF_KEEP }),
  veg('美生菜', m(11, 3), { also: ['結球萵苣'], pick: '切口小而白、帶水分，葉片不要包太緊', keep: '用微濕的紙巾包好，裝袋冷藏' }),
  veg('芥菜', m(1, 2), { pick: LEAF, also: ['長年菜'] }),
  veg('大白菜', m(8, 4), { also: ['白菜', '結球白菜', '包心白菜'], pick: '外葉翠綠有光澤、拿起來重；切半的看切口有水分', keep: '用乾報紙包好冷藏，切開的包保鮮膜' }),
  veg('高麗菜', ALL, { best: m(12, 1), also: ['甘藍'], pick: '外表翠綠、底部白，拿起來較輕、葉片蓬鬆的比較脆', keep: '用乾報紙包好、裝袋冷藏，切開的包保鮮膜' }),
  veg('花椰菜', m(8, 4), { best: m(10, 4), also: ['白花椰菜', '白花椰'], pick: '花苞緊密、顏色白，沒有褐色斑點', keep: '冷藏兩天內煮；也可以切小朵燙過再冷凍' }),
  veg('青花菜', m(11, 4), { also: ['綠花椰菜', '綠花椰'], pick: '花苞緊密、顏色深綠，沒有變黃', keep: '冷藏兩天內煮；也可以切小朵燙過再冷凍' }),
  veg('白蘿蔔', m(8, 4), { also: ['蘿蔔'], pick: '表皮光滑、鬚根少，拿起來沉', keep: '先把葉子切掉，用報紙包好' }),
  veg('紅蘿蔔', m(12, 10), { stored: true, best: m(12, 4), also: ['胡蘿蔔'], pick: '橘色鮮豔、有光澤，頂端細一點通常比較甜', keep: '用乾報紙包好，放陰涼處或冷藏' }),
  veg('芹菜', m(10, 6), { pick: '菜梗挺直、清脆，葉子翠綠', keep: LEAF_KEEP }),
  veg('大頭菜', m(10, 2), { also: ['球莖甘藍'], pick: '拿起來重、表皮光滑，沒有裂開' }),
  veg('豌豆', m(9, 4), { also: ['甜豆', '荷蘭豆', '豌豆莢'], pick: '豆莢翠綠、有光澤，折得斷' }),
  veg('四季豆', m(12, 4), { also: ['敏豆', '菜豆'], pick: '豆莢翠綠、沒有斑點，折得斷' }),
  veg('大黃瓜', m(8, 4), { also: ['胡瓜'], pick: '瓜身硬挺、顏色均勻' }),
  veg('南瓜', m(10, 5), { pick: '拿起來沉、外皮有光澤，蒂頭完整', keep: '整顆放室溫；切開後去籽、包保鮮膜冷藏，一週內吃完' }),
  veg('洋蔥', m(1, 9), { stored: true, pick: '外皮乾燥有光澤，拿起來沉、頂端硬', keep: '放通風陰涼處，大約 1 個月' }),
  veg('馬鈴薯', m(1, 8), { stored: true, pick: '表面光滑、有重量；發芽或變綠的不要買，也不要吃', keep: '放陰涼通風處，不要曬到光' }),
  veg('芋頭', m(1, 2, 4, 6, 8, 12), { stored: true, pick: '拿起來比較輕、切口有粉質的通常比較鬆軟', keep: '放陰涼通風處' }),
  veg('牛蒡', m(3, 3), { pick: '粗細均勻、鬚根少，沒有裂痕' }),
  veg('桂竹筍', m(4, 5), { pick: '筍身硬、底部切口新鮮' }),
  veg('蘆筍', m(4, 6, 8, 8, 10, 11), { pick: '筍尖緊密、顏色鮮綠，莖沒有皺', keep: '用微濕的紙巾包好，直立冷藏' }),
  veg('莧菜', m(4, 10), { pick: LEAF, keep: LEAF_KEEP }),
  veg('地瓜葉', m(3, 11), { also: ['甘藷葉', '番薯葉', '葉用甘藷'], pick: LEAF, keep: LEAF_KEEP }),
  veg('苦瓜', m(3, 11), { pick: '果瘤大而飽滿、顏色亮，沒有變黃' }),
  veg('絲瓜', m(3, 11), { pick: '拿起來重、瓜身硬挺，表皮沒有皺' }),
  veg('茄子', m(3, 11), { pick: '皮色深、有光澤，蒂頭沒有枯', keep: '用紙包好、裝袋冷藏' }),
  veg('長豆', m(3, 10), { also: ['豇豆', '長豇豆'], pick: '豆莢翠綠、硬挺' }),
  veg('毛豆', m(2, 11), { best: m(2, 4, 9, 11), pick: '豆莢翠綠飽滿' }),
  veg('茭白筍', m(3, 11), { also: ['筊白筍'], pick: '筍身白、直挺，切面沒有黑點太多' }),
  veg('綠竹筍', m(5, 10), { pick: '筍身彎、筍尖還是黃的，沒有變綠出青', keep: '盡快煮熟再冷藏' }),
  veg('麻竹筍', m(6, 10), { pick: '筍尖沒有變綠，底部切口白嫩' }),
  veg('箭筍', m(5, 10), { also: ['箭竹筍'], pick: '顏色白嫩、摸起來脆' }),
  veg('蓮藕', m(6, 9), { pick: '拿起來沉、表面沒有傷，切口白而濕潤', keep: '用乾報紙包好，裝袋冷藏' }),
  veg('秋葵', m(3, 11), { extra: true, best: m(6, 8), pick: '5～10 公分的比較嫩，表面有細毛、顏色鮮綠', keep: '裝袋平放冷藏，4～5 天內吃完' }),
  veg('金針花', m(4, 6, 8, 10), { pick: '花苞還沒開、顏色鮮豔' }),
  veg('菱角', m(9, 11), { pick: '外殼硬、拿起來沉' }),
  veg('番茄', ALL, { also: ['牛番茄', '蕃茄'], pick: '蒂頭深綠挺直，表皮有光澤、有重量' }),
  veg('地瓜', ALL, { best: m(12, 3), also: ['甘藷', '番薯'], pick: '表面平滑、沒有發芽或黑點', keep: '放陰涼通風處，不用冷藏' }),
  veg('玉米', ALL, { extra: true, pick: '玉米鬚還有水分、玉米粒飽滿', keep: '甜味流失得快，盡快冷藏、早點煮' }),
  veg('瓠瓜', ALL, { also: ['扁蒲', '蒲瓜'], pick: '拿起來重，表面有細毛' }),
  veg('甜椒', ALL, { also: ['彩椒', '青椒'], pick: '表皮有光澤、硬挺，蒂頭翠綠' }),
  veg('青江菜', ALL, { also: ['青江白菜'], pick: LEAF, keep: LEAF_KEEP }),
  veg('空心菜', ALL, { also: ['蕹菜'], pick: LEAF, keep: LEAF_KEEP }),
  veg('小白菜', ALL, { pick: LEAF, keep: LEAF_KEEP }),
  veg('油菜', ALL, { pick: LEAF, keep: LEAF_KEEP }),
  veg('A菜', ALL, { also: ['萵苣', '葉萵苣', '大陸妹'], pick: LEAF, keep: LEAF_KEEP }),
  veg('芥藍', ALL, { pick: LEAF, keep: LEAF_KEEP }),
  veg('龍鬚菜', ALL, { pick: LEAF, keep: LEAF_KEEP }),
  veg('過貓', ALL, { also: ['過溝菜蕨'], pick: '前端捲曲、菜梗脆嫩' }),
  veg('山蘇', ALL, { pick: '前端捲曲、顏色鮮綠' }),
  veg('韭菜', ALL, { pick: LEAF, keep: LEAF_KEEP }),
  veg('香菇', ALL, { also: ['新鮮香菇', '鮮香菇'], pick: '菇傘厚、邊緣內捲，摸起來乾爽' }),
  veg('金針菇', ALL, { pick: '顏色白、沒有出水' }),
  veg('杏鮑菇', ALL, { pick: '菇身硬挺、顏色白' }),
]

export const nextMonth = (x: number) => (x % 12) + 1
export const prevMonth = (x: number) => (x === 1 ? 12 : x - 1)
export const yearRound = (p: Produce) => p.months.length === 12
export const inSeason = (p: Produce, month: number) => p.months.includes(month)

export type SeasonTag = '盛產' | '剛上市' | '快過季'
export function seasonTag(p: Produce, month: number): SeasonTag | null {
  if (!inSeason(p, month) || (yearRound(p) && !p.best)) return null
  if (p.best?.includes(month)) return '盛產'
  if (yearRound(p)) return null
  if (!inSeason(p, nextMonth(month))) return '快過季'
  if (!inSeason(p, prevMonth(month))) return '剛上市'
  return null
}
/** 現在沒有，下一次是幾月 */
export function backIn(p: Produce, month: number): number {
  let x = month
  for (let i = 0; i < 12; i++) {
    x = nextMonth(x)
    if (inSeason(p, x)) return x
  }
  return month
}

/** 食材名稱對到哪一種蔬果：青花菜＝綠花椰菜；番茄醬、玉米筍這種不算 */
const cache = new Map<string, Produce | null>()
export function produceOf(ingredient: string): Produce | null {
  const key = ingredient.replace(/[（(].*?[）)]/g, '').trim()
  if (cache.has(key)) return cache.get(key)!
  const exact = PRODUCE.find((p) => p.name === key || p.also?.includes(key))
  const hit = exact ?? (/乾|粉|醬|罐|冷凍|粒|鮮菇|花椰/.test(key) ? null : (PRODUCE.find((p) => [p.name, ...(p.also ?? [])].some((n) => n.length >= 2 && key.endsWith(n) && pantryMatches(n, key))) ?? null))
  cache.set(key, hit)
  return hit
}
/** 一道菜的主要蔬果現在當不當季：有不是產季的＝-1；有剛好這幾個月才有的＝1；其他＝0 */
export function recipeSeason(ingredients: string[], month: number): -1 | 0 | 1 {
  const list = ingredients.map(produceOf).filter((p): p is Produce => !!p)
  if (list.some((p) => !inSeason(p, month) && !p.stored)) return -1
  return list.some((p) => !yearRound(p) || p.best?.includes(month)) ? 1 : 0
}
export const seasonFruits = (month: number) =>
  PRODUCE.filter((p) => p.kind === 'fruit' && inSeason(p, month) && p.name !== '酪梨' && p.name !== '檸檬').sort((a, b) => Number(yearRound(a)) - Number(yearRound(b)) || Number(!!b.best?.includes(month)) - Number(!!a.best?.includes(month)))
