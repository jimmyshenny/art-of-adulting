import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { notifyPet } from '../../lib/intent'
import { supabase } from '../../lib/supabase'
import { toMessage } from '../../lib/errors'
import { addDaysISO } from '../../lib/dates'
import { mealKey } from '../../lib/mealOut'
import { readPortions, type Portions } from '../../lib/portions'
import {
  MEAL_COLUMNS,
  RECIPE_COLUMNS,
  recipeCategories,
  type CookingLog,
  type Ingredient,
  type Meal,
  type MealPlanItem,
  type Rating,
  type Recipe,
  type Step,
} from '../../lib/cooking'

export type RecipeInput = Omit<Recipe, 'id' | 'household_id' | 'owner_id' | 'updated_by' | 'created_at' | 'updated_at'>

/** 食譜庫 + 評分 */
export function useRecipes(householdId: string | undefined) {
  const [recipes, setRecipes] = useState<Recipe[]>([])
  const [ratings, setRatings] = useState<Rating[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  /** phase13–16 跑過了沒（食譜有沒有「使用器具」「加選分類」「另外要等」「營養」欄位） */
  const [toolsReady, setToolsReady] = useState(true)
  const [multiCatReady, setMultiCatReady] = useState(true)
  const [waitReady, setWaitReady] = useState(true)
  const [groupsReady, setGroupsReady] = useState(true)
  const [styleReady, setStyleReady] = useState(true)
  const [pairReady, setPairReady] = useState(true)

  const load = useCallback(async () => {
    if (!householdId) return
    const query = (cols: string) => supabase.from('recipes').select(cols).eq('household_id', householdId).order('title')
    // 比較新的欄位：資料庫還沒有的話就拿掉再讀一次
    let newer = ['tools', 'extra_categories', 'wait_note', 'food_groups', 'cuisine', 'is_salty', 'pair_with']
    let rRes = await query([RECIPE_COLUMNS, ...newer].join(', '))
    while (rRes.error && newer.some((c) => rRes.error!.message.includes(c))) {
      const msg = rRes.error.message
      newer = newer.filter((c) => !msg.includes(c))
      rRes = await query([RECIPE_COLUMNS, ...newer].join(', '))
    }
    setToolsReady(newer.includes('tools'))
    setMultiCatReady(newer.includes('extra_categories'))
    setWaitReady(newer.includes('wait_note'))
    setGroupsReady(newer.includes('food_groups'))
    setStyleReady(newer.includes('cuisine') && newer.includes('is_salty'))
    setPairReady(newer.includes('pair_with'))
    if (rRes.error) {
      setError(toMessage(rRes.error))
      setLoading(false)
      return
    }
    const list = ((rRes.data ?? []) as unknown as Recipe[]).map((r) => {
      const [first, ...rest] = recipeCategories(r)
      return { ...r, tools: r.tools ?? [], wait_note: r.wait_note ?? null, food_groups: r.food_groups ?? null, cuisine: r.cuisine ?? null, is_salty: r.is_salty ?? null, pair_with: r.pair_with ?? null, category: first as Recipe['category'], extra_categories: rest }
    })
    const ids = list.map((r) => r.id)
    const raRes = ids.length
      ? await supabase.from('recipe_ratings').select('recipe_id, user_id, rating, comment, updated_at').in('recipe_id', ids)
      : { data: [], error: null }
    if (raRes.error) setError(toMessage(raRes.error))
    else {
      setError(null)
      setRecipes(list)
      setRatings((raRes.data ?? []) as Rating[])
    }
    setLoading(false)
  }, [householdId])

  useEffect(() => {
    void load()
  }, [load])

  const avgRating = useCallback(
    (id: string) => {
      const rs = ratings.filter((r) => r.recipe_id === id)
      return rs.length ? rs.reduce((t, r) => t + r.rating, 0) / rs.length : null
    },
    [ratings],
  )

  /** 新增或更新食譜（含食材與步驟）。回傳食譜 id */
  const save = useCallback(
    async (id: string | null, input: RecipeInput, ingredients: Ingredient[], steps: Step[], isOwner: boolean) => {
      let rid = id
      const patch: Partial<RecipeInput> = { ...input }
      if (!toolsReady) delete patch.tools
      if (!multiCatReady) delete patch.extra_categories
      if (!waitReady) delete patch.wait_note
      if (!groupsReady) delete patch.food_groups
      if (!styleReady) {
        delete patch.cuisine
        delete patch.is_salty
      }
      if (!pairReady) delete patch.pair_with
      if (rid) {
        if (!isOwner) delete patch.visibility
        const { error } = await supabase.from('recipes').update(patch).eq('id', rid)
        if (error) throw error
        const d1 = await supabase.from('recipe_ingredients').delete().eq('recipe_id', rid)
        if (d1.error) throw d1.error
        const d2 = await supabase.from('recipe_steps').delete().eq('recipe_id', rid)
        if (d2.error) throw d2.error
      } else {
        const { data, error } = await supabase.from('recipes').insert({ ...patch, household_id: householdId }).select('id').single()
        if (error) throw error
        rid = (data as { id: string }).id
      }
      if (ingredients.length) {
        const { error } = await supabase.from('recipe_ingredients').insert(
          ingredients.map((g, i) => ({ recipe_id: rid, position: i, name: g.name, quantity: g.quantity, unit: g.unit, note: g.note })),
        )
        if (error) throw error
      }
      if (steps.length) {
        const rows = steps.map((s, i) => ({ recipe_id: rid, position: i, body: s.body, minutes: s.minutes, heat: s.heat, tip: s.tip }))
        const { error } = await supabase.from('recipe_steps').insert(stepKindReady ? rows.map((r, i) => ({ ...r, kind: steps[i].kind ?? null })) : rows)
        if (error) throw error
      }
      await load()
      return rid!
    },
    [householdId, load, toolsReady, multiCatReady, waitReady, groupsReady, styleReady, pairReady],
  )

  const remove = useCallback(
    async (id: string) => {
      const { error } = await supabase.from('recipes').delete().eq('id', id)
      if (error) throw error
      await load()
    },
    [load],
  )

  const rate = useCallback(
    async (recipeId: string, userId: string, rating: number, comment: string | null) => {
      const exists = ratings.some((r) => r.recipe_id === recipeId && r.user_id === userId)
      const res = exists
        ? await supabase.from('recipe_ratings').update({ rating, comment, updated_at: new Date().toISOString() }).eq('recipe_id', recipeId).eq('user_id', userId)
        : await supabase.from('recipe_ratings').insert({ recipe_id: recipeId, rating, comment })
      if (res.error) throw res.error
      await load()
    },
    [ratings, load],
  )

  return { recipes, ratings, loading, error, toolsReady, multiCatReady, waitReady, groupsReady, styleReady, pairReady, reload: load, avgRating, save, remove, rate }
}

export type RecipesApi = ReturnType<typeof useRecipes>

/** 資料庫有沒有 recipe_steps.kind（phase21）；第一次打開食譜時就會知道 */
let stepKindReady = true
async function fetchSteps(id: string) {
  const query = (cols: string) => supabase.from('recipe_steps').select(cols).eq('recipe_id', id).order('position')
  const base = 'id, recipe_id, position, body, minutes, heat, tip'
  const res = await query(stepKindReady ? `${base}, kind` : base)
  if (!res.error || !res.error.message.includes('kind')) return res
  stepKindReady = false
  return query(base)
}

/** 讀取單一食譜的食材、步驟、料理紀錄 */
export async function fetchRecipeDetail(id: string) {
  const [i, s, l] = await Promise.all([
    supabase.from('recipe_ingredients').select('id, recipe_id, position, name, quantity, unit, note').eq('recipe_id', id).order('position'),
    fetchSteps(id),
    supabase.from('cooking_logs').select('id, recipe_id, user_id, cooked_on, adjust, created_at').eq('recipe_id', id).order('cooked_on', { ascending: false }).limit(20),
  ])
  const err = i.error ?? s.error ?? l.error
  if (err) throw err
  return {
    ingredients: ((i.data ?? []) as Ingredient[]).map((g) => ({ ...g, quantity: g.quantity === null ? null : Number(g.quantity) })),
    steps: (s.data ?? []) as unknown as Step[],
    stepKindReady,
    logs: (l.data ?? []) as CookingLog[],
  }
}

export async function fetchIngredientsFor(recipeIds: string[]): Promise<Ingredient[]> {
  // 分批讀，食譜很多時才不會超過一次能讀的筆數
  const batches = Array.from({ length: Math.ceil(recipeIds.length / 40) }, (_, i) => recipeIds.slice(i * 40, i * 40 + 40))
  const res = await Promise.all(
    batches.map((ids) =>
      supabase.from('recipe_ingredients').select('id, recipe_id, position, name, quantity, unit, note').in('recipe_id', ids).order('position'),
    ),
  )
  const failed = res.find((r) => r.error)
  if (failed?.error) throw failed.error
  return res.flatMap((r) => (r.data ?? []) as Ingredient[]).map((g) => ({ ...g, quantity: g.quantity === null ? null : Number(g.quantity) }))
}

export async function addCookingLog(recipeId: string, cookedOn: string, adjust: string | null) {
  const { error } = await supabase.from('cooking_logs').insert({ recipe_id: recipeId, cooked_on: cookedOn, adjust })
  if (error) throw error
  notifyPet()
}

/** 每道食譜的食材；食譜有改就重新讀 */
export function useIngredients(recipes: Recipe[], enabled: boolean): Map<string, Ingredient[]> {
  const [all, setAll] = useState<Map<string, Ingredient[]>>(new Map())
  const key = enabled ? recipes.map((r) => `${r.id}${r.updated_at}`).join() : ''
  useEffect(() => {
    if (!key) return
    let on = true
    fetchIngredientsFor(recipes.map((r) => r.id))
      .then((ings) => {
        if (!on) return
        const m = new Map<string, Ingredient[]>()
        for (const g of ings) m.set(g.recipe_id!, [...(m.get(g.recipe_id!) ?? []), g])
        setAll(m)
      })
      .catch(() => undefined) // 讀不到就只搜尋菜名、不算份量
    return () => {
      on = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return all
}
/** 只要名稱（搜尋用） */
export function useIngredientNames(recipes: Recipe[], enabled: boolean): Map<string, string[]> {
  const all = useIngredients(recipes, enabled)
  return useMemo(() => new Map([...all].map(([id, list]) => [id, list.map((g) => g.name)])), [all])
}

/** 從 start 開始 7 天的菜單 */
export function useMealPlan(householdId: string | undefined, start: string) {
  const [items, setItems] = useState<MealPlanItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  /** 可以填外食金額（資料庫有 custom_cost） */
  const [costReady, setCostReady] = useState(true)
  /** 可以自己調外食份量（資料庫有 custom_portions） */
  const [portionsReady, setPortionsReady] = useState(true)
  /** 以前調過的外食：名字 → 一人份幾份 */
  const [learned, setLearned] = useState<Map<string, Portions>>(new Map())
  const timer = useRef<number | undefined>(undefined)

  const load = useCallback(async () => {
    if (!householdId) return
    const query = (cols: string) =>
      supabase.from('meal_plan_items').select(cols).eq('household_id', householdId).gte('plan_date', start).lt('plan_date', addDaysISO(start, 7))
    // 比較新的欄位：資料庫還沒有的話就拿掉再讀一次
    let newer = ['custom_cost', 'custom_portions']
    let res = await query([MEAL_COLUMNS, ...newer].join(', '))
    while (res.error && newer.some((c) => res.error!.message.includes(c))) {
      const msg = res.error.message
      newer = newer.filter((c) => !msg.includes(c))
      res = await query([MEAL_COLUMNS, ...newer].join(', '))
    }
    setCostReady(newer.includes('custom_cost'))
    setPortionsReady(newer.includes('custom_portions'))
    if (newer.includes('custom_portions')) {
      const old = await supabase.from('meal_plan_items').select('custom_title, custom_portions').eq('household_id', householdId).not('custom_portions', 'is', null).order('created_at', { ascending: false }).limit(200)
      const map = new Map<string, Portions>()
      for (const x of (old.data ?? []) as { custom_title: string | null; custom_portions: unknown }[]) {
        const p = readPortions(x.custom_portions)
        const k = mealKey(x.custom_title ?? '')
        if (p && k && !map.has(k)) map.set(k, p)
      }
      setLearned(map)
    }
    const { data, error } = res
    if (error) setError(toMessage(error))
    else {
      setError(null)
      setItems(((data ?? []) as unknown as MealPlanItem[]).map((i) => ({ ...i, custom_cost: i.custom_cost ?? null, custom_portions: readPortions(i.custom_portions) })))
    }
    setLoading(false)
  }, [householdId, start])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!householdId) return
    const channel = supabase
      .channel(`meal_plan:${householdId}:${start}:${Math.random().toString(36).slice(2, 8)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'meal_plan_items', filter: `household_id=eq.${householdId}` }, () => {
        window.clearTimeout(timer.current)
        timer.current = window.setTimeout(() => void load(), 250)
      })
      .subscribe()
    return () => {
      window.clearTimeout(timer.current)
      void supabase.removeChannel(channel)
    }
  }, [householdId, start, load])

  const addMany = useCallback(
    async (rows: { plan_date: string; meal: Meal; recipe_id: string | null; custom_title: string | null; custom_cost?: number | null; custom_portions?: Portions | null; servings: number }[]) => {
      if (!rows.length) return
      const { error } = await supabase.from('meal_plan_items').insert(rows.map(({ custom_cost, custom_portions, ...r }) => ({ ...r, ...(custom_cost != null ? { custom_cost } : {}), ...(custom_portions ? { custom_portions } : {}), household_id: householdId })))
      if (error) throw error
      await load()
    },
    [householdId, load],
  )

  const remove = useCallback(
    async (id: string) => {
      const { error } = await supabase.from('meal_plan_items').delete().eq('id', id)
      if (error) throw error
      await load()
    },
    [load],
  )

  /** 改自己打字加的那餐：名稱、金額、份量 */
  const updateCustom = useCallback(
    async (id: string, patch: { custom_title: string; custom_cost?: number | null; custom_portions?: Portions | null }) => {
      const { error } = await supabase.from('meal_plan_items').update(patch).eq('id', id)
      if (error) throw error
      await load()
    },
    [load],
  )

  return { items, loading, error, costReady, portionsReady, learned, reload: load, addMany, updateCustom, remove }
}

export type MealPlanApi = ReturnType<typeof useMealPlan>
