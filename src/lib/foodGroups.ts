// 從食材名稱看一餐有沒有蛋白質、澱粉、蔬菜（分類照國健署「我的餐盤」：豆魚蛋肉、全穀雜糧、蔬菜）
// 只看「有沒有」，不算克數
export type FoodGroup = 'protein' | 'starch' | 'veg'
export const FOOD_GROUPS: { value: FoodGroup; label: string }[] = [
  { value: 'protein', label: '蛋白質' },
  { value: 'veg', label: '蔬菜' },
  { value: 'starch', label: '澱粉' },
]

// 名字裡有肉、蛋、菜，但其實是調味料、粉類或點心
const NOT_FOOD =
  /高湯|湯塊|雞粉|雞精|雞油|牛油|豬油|魚露|魚粉|柴魚|蠔油|蝦油|蝦醬|蝦皮|番茄醬|辣椒醬|沙茶|肉桂|肉豆蔻|牛奶|牛蒡茶|米酒|米醋|米糠|菜籽油|玉米粉|玉米油|地瓜粉|馬鈴薯粉|麵包粉|麵粉|酥粉|太白粉|蛋糕|蛋捲|奶油|胡椒|花椒|油蔥|菜脯|榨菜/
const PROTEIN =
  /肉|豬|牛(?!番茄|蒡)|雞(?!蛋豆腐)|鴨|鵝|羊|排骨|培根|火腿|香腸|魚|鮭|鯖|鱈|鯛|鮪|蝦|蟹|蛤|牡蠣|蚵|花枝|透抽|小卷|章魚|干貝|海鮮|蛋|豆腐|豆干|豆乾|豆皮|豆包|百頁|毛豆|黃豆|黑豆|豆漿/
const STARCH = /飯|粥|蛋餅|餅皮|^米$|白米|糙米|糯米|紫米|五穀|麵|米粉|冬粉|河粉|粄條|烏龍|義大利麵|吐司|饅頭|年糕|水餃|馬鈴薯|洋芋|地瓜(?!葉)|番薯(?!葉)|芋頭|南瓜|山藥|蓮藕|玉米(?!筍)|燕麥/
// 洋蔥、蔥薑蒜通常只是提味，不算有吃到蔬菜；小番茄算水果
const VEG =
  /菜|水蓮|蘿蔔(?!糕)|菇|木耳|櫛瓜|黃瓜|絲瓜|苦瓜|冬瓜|瓠瓜|茄子|(?<!小|聖女)番茄|蕃茄|甜椒|青椒|彩椒|秋葵|筍|四季豆|豆芽|豌豆|甜豆|荷蘭豆|海帶|地瓜葉|番薯葉|生菜|沙拉|牛蒡/

export function foodGroupsOf(names: string[]): Set<FoodGroup> {
  const out = new Set<FoodGroup>()
  for (const raw of names) {
    const n = raw.trim()
    if (!n || NOT_FOOD.test(n)) continue
    if (PROTEIN.test(n)) out.add('protein')
    if (STARCH.test(n)) out.add('starch')
    if (VEG.test(n)) out.add('veg')
  }
  return out
}

/** 每道食譜有哪幾類：自己改過就用改的；沒改過就看食材和菜名（食材還沒填的也看得出來） */
export function recipeFoodGroups(recipe: { title: string; food_groups?: FoodGroup[] | null }, ingredients: string[]): Set<FoodGroup> {
  return recipe.food_groups ? new Set(recipe.food_groups) : foodGroupsOf([recipe.title, ...ingredients])
}
