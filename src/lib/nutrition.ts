// 每個人一天的營養標準（健康成人的一般建議）
// 資料來源：衛生福利部國民健康署「每日飲食指南手冊」、「國人膳食營養素參考攝取量」第八版。
// 官方公布新版時，改這個檔案上半部的數字就好；在那之前，兩個人也可以在 App 裡直接改自己的熱量和蛋白質。
export const NUTRITION_SOURCE = '國民健康署「每日飲食指南手冊」、「國人膳食營養素參考攝取量」第八版'
export const NUTRITION_URL = 'https://www.hpa.gov.tw/Pages/Detail.aspx?nodeid=4248&pid=12285'

export type Sex = 'female' | 'male'
export type AgeGroup = '19-30' | '31-50' | '51-70' | '71+'
export type Activity = 'low' | 'light' | 'moderate' | 'high'

export const SEXES: { value: Sex; label: string }[] = [
  { value: 'female', label: '女' },
  { value: 'male', label: '男' },
]
export const AGE_GROUPS: { value: AgeGroup; label: string }[] = [
  { value: '19-30', label: '19～30 歲' },
  { value: '31-50', label: '31～50 歲' },
  { value: '51-70', label: '51～70 歲' },
  { value: '71+', label: '71 歲以上' },
]
export const ACTIVITIES: { value: Activity; label: string; hint: string }[] = [
  { value: 'low', label: '低', hint: '大部分時間坐著，一天大約散步 1 小時。' },
  { value: 'light', label: '稍低', hint: '大多坐著工作，加上通勤、做家事，一天大約走路 2 小時。' },
  { value: 'moderate', label: '適度', hint: '和「稍低」差不多，每天再多 1 小時快走、騎腳踏車這類活動。' },
  { value: 'high', label: '高', hint: '每天大約 1 小時激烈運動，或工作需要搬重物。' },
]

// 熱量（大卡）：低、稍低、適度、高。71 歲以上官方沒有列「高」，沿用「適度」
const KCAL: Record<Sex, Record<AgeGroup, [number, number, number, number]>> = {
  male: { '19-30': [1850, 2150, 2400, 2700], '31-50': [1800, 2100, 2400, 2650], '51-70': [1700, 1950, 2250, 2500], '71+': [1650, 1900, 2150, 2150] },
  female: { '19-30': [1500, 1700, 1950, 2150], '31-50': [1450, 1650, 1900, 2100], '51-70': [1400, 1600, 1800, 2000], '71+': [1300, 1500, 1700, 1700] },
}
// 蛋白質（公克）：大約每公斤體重 1.1 公克
const PROTEIN: Record<Sex, number> = { male: 70, female: 60 }

// 六大類食物一天的份量，依熱量分級
const LEVELS = [1200, 1500, 1800, 2000, 2200, 2500, 2700]
export const FOOD_PORTIONS: { name: string; unit: string; one: string; amount: number[] }[] = [
  { name: '飯、麵、地瓜', unit: '碗', one: '一般家裡的飯碗，三分之一以上換成糙米、地瓜這類更好', amount: [1.5, 2.5, 3, 3, 3.5, 4, 4] },
  { name: '豆、魚、蛋、肉', unit: '份', one: '1 份大約是 1 顆蛋，或 30 克雞胸肉（生的）', amount: [3, 4, 5, 6, 6, 7, 8] },
  { name: '蔬菜', unit: '份', one: '1 份大約是煮熟的大半碗', amount: [3, 3, 3, 4, 4, 5, 5] },
  { name: '水果', unit: '份', one: '1 份大約是 1 個拳頭大', amount: [2, 2, 2, 3, 3.5, 4, 4] },
  { name: '乳品', unit: '杯', one: '1 杯是 240ml 的鮮奶', amount: [1.5, 1.5, 1.5, 1.5, 1.5, 1.5, 2] },
  { name: '油', unit: '茶匙', one: '1 茶匙大約 5 克，包含炒菜的油', amount: [3, 3, 4, 5, 5, 6, 7] },
  { name: '堅果', unit: '份', one: '大約 1 湯匙', amount: [1, 1, 1, 1, 1, 1, 1] },
]

export interface NutritionTarget {
  household_id: string
  user_id: string
  sex: Sex
  age_group: AgeGroup
  activity: Activity
  kcal: number | null
  protein_g: number | null
}
export const KCAL_RANGE = [1200, 5000] as const
export const PROTEIN_RANGE = [30, 300] as const

export function officialTarget(t: { sex: Sex; age_group: AgeGroup; activity: Activity }) {
  return { kcal: KCAL[t.sex][t.age_group][ACTIVITIES.findIndex((a) => a.value === t.activity)], protein: PROTEIN[t.sex] }
}
/** 實際要用的數字：有自己改過就用自己的 */
export function targetOf(t: NutritionTarget) {
  const o = officialTarget(t)
  const kcal = t.kcal ?? o.kcal
  const near = (n: number) => Math.round(n / 5) * 5
  return {
    kcal,
    protein: t.protein_g ?? o.protein,
    // 醣類佔熱量 50～60%（1 克 4 大卡）、脂肪 20～30%（1 克 9 大卡）
    carbs: [near((kcal * 0.5) / 4), near((kcal * 0.6) / 4)] as const,
    fat: [near((kcal * 0.2) / 9), near((kcal * 0.3) / 9)] as const,
    // 份量表用最接近的那一級；剛好在中間就用多的那級
    level: LEVELS.reduce((best, l, i) => (Math.abs(l - kcal) <= Math.abs(LEVELS[best] - kcal) ? i : best), 0),
  }
}
