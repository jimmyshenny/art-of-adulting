import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Clock, CookingPot, Plus, Scissors, Search, ShoppingBasket, Sparkles, Star, X, Wallet } from 'lucide-react'
import { Button, EmptyState, ErrorState, Field, LoadingBlock, Modal, Segmented, cx } from '../components/ui'
import { useToast } from '../components/Toast'
import { useHousehold } from '../context/HouseholdContext'
import { toMessage } from '../lib/errors'
import { addDaysISO, formatShort, todayISO, useToday } from '../lib/dates'
import { GROCERY_GROUPS, buildGroceries, customGrocery, groceryName, mainFoods, type GroceryLine } from '../lib/grocery'
import { money } from '../lib/finance'
import {
  MEALS,
  RECIPE_CATEGORIES,
  isDrink,
  keepDays,
  isSideDish,
  isSoup,
  isStaple,
  isPlainRice,
  isAgain,
  cookScale,
  mealItemCost,
  needsAhead,
  totalMinutes,
  planByBudget,
  fmtMinutes,
  recipeCategories,
  recipeCategoryLabel,
  weekDays,
  type Ingredient,
  type Meal,
  type MealPlanItem,
  type PlanProposal,
  type Recipe,
} from '../lib/cooking'
import { FOOD_GROUPS, foodGroupsOf, recipeFoodGroups, type FoodGroup } from '../lib/foodGroups'
import { cuisineOf, isSalty, type Cuisine } from '../lib/flavor'
import { checkDay, dishOrder, isExtraItem } from '../lib/dayCheck'
import { recipePortions } from '../lib/portions'
import { inSeason, produceOf, recipeSeason, seasonFruits, seasonTag } from '../lib/season'
import { MAX_PANTRY, loadPantry, pantryInTitle, pantryMatches, parsePantry, savePantry, searchRecipe } from '../lib/pantry'
import { fetchIngredientsFor, useIngredientNames, useIngredients, useMealPlan, useRecipes, type MealPlanApi, type RecipesApi } from '../features/cooking/useCooking'
import { RecipeForm } from '../features/cooking/RecipeForm'
import { RecipeDetail } from '../features/cooking/RecipeDetail'
import { NutritionTab, useTargets } from '../features/cooking/NutritionTab'
import { SeasonTab } from '../features/cooking/SeasonTab'
import { MealPortions } from '../features/cooking/MealPortions'
import { mealKey } from '../lib/mealOut'
import { cutAhead, cutText, type CutAhead } from '../lib/cutAhead'
import { PAIR_TEXT, hasStaple, pairOf, type Pair } from '../lib/pairing'
import { useHit } from '../lib/hit'
import type { Portions } from '../lib/portions'
import { DayBars, DayNutritionSheet } from '../features/cooking/DayNutrition'
import { useShopping } from '../features/life/useLife'

type Tab = 'plan' | 'recipes' | 'season' | 'nutrition'
const mealLabel = (m: Meal) => MEALS.find((x) => x.value === m)?.label ?? ''

/** 金額欄位：空白＝沒填 */
const parseCost = (s: string) => (s.trim() === '' ? null : Math.min(100000, Number(s) || 0))

/* ---------------- 改外食那一餐 ---------------- */

function CustomMealForm({ item, plan, onClose }: { item: MealPlanItem | null; plan: MealPlanApi; onClose: () => void }) {
  const toast = useToast()
  const [title, setTitle] = useState('')
  const [cost, setCost] = useState('')
  const [portions, setPortions] = useState<Portions | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!item) return
    setPortions(item.custom_portions)
    setTitle(item.custom_title ?? '')
    setCost(item.custom_cost?.toString() ?? '')
  }, [item])

  async function save() {
    if (!item || !title.trim()) return
    setBusy(true)
    try {
      await plan.updateCustom(item.id, { custom_title: title.trim(), ...(plan.costReady ? { custom_cost: parseCost(cost) } : {}), ...(plan.portionsReady ? { custom_portions: portions ?? plan.learned.get(mealKey(title)) ?? null } : {}) })
      toast('已更新')
      onClose()
    } catch (e) {
      toast(toMessage(e), 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open={!!item}
      onClose={onClose}
      eyebrow="Edit meal"
      title={item ? `${formatShort(item.plan_date)} ${mealLabel(item.meal)}` : ''}
      footer={
        <div className="flex justify-end">
          <Button onClick={() => void save()} loading={busy} disabled={!title.trim()}>
            儲存
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field
          label="吃什麼"
          value={title}
          onChange={(e) => {
            // 換成別的東西，就不用原本調的份量
            if (mealKey(e.target.value) !== mealKey(title)) setPortions(null)
            setTitle(e.target.value)
          }}
          maxLength={80}
        />
        <MealPortions title={title} value={portions} learned={plan.learned} canEdit={plan.portionsReady} onChange={setPortions} />
        {plan.costReady && <Field label="整餐金額（NT$，選填）" inputMode="numeric" value={cost} onChange={(e) => setCost(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="例如：500" hint="依預算排菜單時會先扣掉。" />}
      </div>
    </Modal>
  )
}

/* ---------------- 加一餐 ---------------- */

type PickKind = 'dinner' | 'side' | 'soup' | 'breakfast' | 'meal_prep'
const PICK_KINDS: { value: PickKind; label: string }[] = [
  { value: 'dinner', label: '正餐' },
  { value: 'side', label: '配菜' },
  { value: 'soup', label: '湯品' },
  { value: 'breakfast', label: '早餐' },
  { value: 'meal_prep', label: '備餐' },
]

function SlotPicker({ date, recipes, plan, onClose }: { date: string | null; recipes: Recipe[]; plan: MealPlanApi; onClose: () => void }) {
  const toast = useToast()
  const [meal, setMeal] = useState<Meal>('dinner')
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<PickKind | null>(null)
  const [custom, setCustom] = useState('')
  const [portions, setPortions] = useState<Portions | null>(null)
  const [cost, setCost] = useState('')
  const [servings, setServings] = useState('2')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (date) {
      setQ('')
      setKind(null)
      setCustom('')
      setPortions(null)
      setCost('')
    }
  }, [date])

  const names = useIngredientNames(recipes, !!date)
  const list = recipes.filter((r) => r.visibility === 'shared' && (!kind || recipeCategories(r).includes(kind)) && searchRecipe(q, r.title, names.get(r.id) ?? []) !== null)

  async function add(recipe_id: string | null, custom_title: string | null) {
    if (!date) return
    const sv = Math.min(50, Math.max(1, Number(servings) || 2))
    setBusy(true)
    try {
      await plan.addMany([{ plan_date: date, meal, recipe_id, custom_title, custom_cost: recipe_id ? null : parseCost(cost), custom_portions: custom_title && plan.portionsReady ? (portions ?? plan.learned.get(mealKey(custom_title)) ?? null) : null, servings: sv }])
      toast('已排進菜單')
      onClose()
    } catch (e) {
      toast(toMessage(e), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={!!date} onClose={onClose} eyebrow="Add a meal" title={date ? `${formatShort(date)} 吃什麼` : ''}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          <Segmented<Meal> label="哪一餐" value={meal} onChange={setMeal} options={MEALS} />
          <label className="flex items-center gap-2 text-sm text-ink/80">
            <input
              value={servings}
              onChange={(e) => setServings(e.target.value.replace(/\D/g, ''))}
              inputMode="numeric"
              className="w-12 rounded-md border border-ink/15 bg-paper px-2 py-1.5 text-center focus:border-olive focus:outline-none"
              aria-label="幾人份"
            />
            人份
          </label>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-ink/15 bg-paper px-3 focus-within:border-olive">
          <Search className="size-4 text-ink/55" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜尋菜名或食材" className="min-w-0 flex-1 bg-transparent py-2.5 focus:outline-none" aria-label="搜尋食譜" />
        </div>
        <div className="-mt-2 flex flex-wrap gap-2" role="group" aria-label="只看哪一種">
          {PICK_KINDS.map((k) => (
            <button
              key={k.value}
              type="button"
              aria-pressed={kind === k.value}
              onClick={() => setKind(kind === k.value ? null : k.value)}
              className={cx('min-h-9 rounded-full border px-3.5 text-sm', kind === k.value ? 'border-transparent bg-olive text-cream' : 'border-ink/15 bg-paper text-ink/80')}
            >
              {k.label}
            </button>
          ))}
        </div>
        <ul className="max-h-64 divide-y divide-ink/10 overflow-y-auto border-y hairline">
          {list.length === 0 ? (
            <li className="py-4 text-sm text-ink/65">{recipes.length === 0 ? '食譜庫還是空的，可以先在下面直接輸入。' : '找不到符合的食譜。'}</li>
          ) : (
            list.map((r) => (
              <li key={r.id}>
                <button type="button" disabled={busy} onClick={() => void add(r.id, null)} className="flex w-full items-center gap-3 py-3 text-left hover:bg-ink/3">
                  <span className="flex-1">{r.title}</span>
                  <span className="text-xs text-ink/65">{recipeCategoryLabel(r)}</span>
                  {r.est_cost != null && <span className="text-xs tabular-nums text-ink/65">{money(r.est_cost)}</span>}
                </button>
              </li>
            ))
          )}
        </ul>
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <Field
              label="或直接輸入"
              value={custom}
              onChange={(e) => {
                if (mealKey(e.target.value) !== mealKey(custom)) setPortions(null)
                setCustom(e.target.value)
              }}
              maxLength={80}
              placeholder="例如：雞腿便當"
            />
          </div>
          {plan.costReady && (
            <div className="w-28 shrink-0">
              <Field label="整餐金額" inputMode="numeric" value={cost} onChange={(e) => setCost(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="選填" />
            </div>
          )}
          <Button className="shrink-0" disabled={!custom.trim()} loading={busy} onClick={() => void add(null, custom.trim())}>
            加入
          </Button>
        </div>
        <MealPortions title={custom} value={portions} learned={plan.learned} canEdit={plan.portionsReady} onChange={setPortions} />
      </div>
    </Modal>
  )
}

/* ---------------- 依預算排菜單 ---------------- */

interface PlannedMeal {
  date: string
  meal: Meal
  dishes: PlanProposal[]
  /** 早就排好的正餐，這次只補配菜 */
  had?: string
  groups: Set<FoodGroup>
  /** 偏鹹的有幾道 */
  salty: number
  pair: Pair | null
}
interface PlanResult {
  proposals: PlanProposal[]
  byMeal: PlannedMeal[]
  total: number
  unfilledCount: number
  noSide: number
  /** 用在兩道以上的主要食材 */
  reused: string[]
  /** 家裡的食材：有沒有排到、食譜庫裡哪些菜用得到 */
  home: { name: string; planned: boolean; canCook: string[] }[]
}

/** 這一餐有沒有蛋白質、蔬菜、澱粉；沒有澱粉就提醒煮飯 */
function MealBalance({ groups, salty, pair }: { groups: Set<FoodGroup>; salty: number; pair: Pair | null }) {
  return (
    <p className="flex flex-wrap gap-x-2.5 text-xs">
      {FOOD_GROUPS.map(({ value, label }) =>
        groups.has(value) ? (
          <span key={value} className="inline-flex items-center gap-0.5 text-ink/60">
            <Check className="size-3" /> {label}
          </span>
        ) : value === 'starch' ? (
          <span key={value} className="text-ink/60">＋{PAIR_TEXT[pair ?? 'rice']}</span>
        ) : (
          <span key={value} className="font-medium text-clay">少{label}</span>
        ),
      )}
      {salty > 1 && <span className="font-medium text-clay">兩道都偏鹹</span>}
    </p>
  )
}

type Span = '3' | '5' | '7'

function BudgetPlanner({ open, start, recipesApi, plan, onClose }: { open: boolean; start: string; recipesApi: RecipesApi; plan: MealPlanApi; onClose: () => void }) {
  const toast = useToast()
  const [budget, setBudget] = useState(() => {
    try {
      return localStorage.getItem('aoa.weekBudget') ?? '3000'
    } catch {
      return '3000'
    }
  })
  // 要排幾天；預算跟著天數換算，用 7 天的金額當基準才不會越換越不準
  const [span, setSpan] = useState<Span>('7')
  const weekBudget = useRef(Number(budget) || 3000)
  function changeBudget(v: string) {
    setBudget(v)
    weekBudget.current = (Number(v) * 7) / Number(span)
    setResult(null)
  }
  function changeSpan(v: Span) {
    setSpan(v)
    setBudget(String(Math.round((weekBudget.current * Number(v)) / 7 / 50) * 50))
    setResult(null)
  }
  const [meals, setMeals] = useState<Meal[]>(['dinner'])
  const [servings, setServings] = useState('2')
  const [result, setResult] = useState<PlanResult | null>(null)
  const [saving, setSaving] = useState(false)
  const [withSides, setWithSides] = useState(true)
  const [quickWeekdays, setQuickWeekdays] = useState(true)
  const [withDrink, setWithDrink] = useState(true)
  const [fillSides, setFillSides] = useState(true)
  const [batch, setBatch] = useState(true)
  const [staples, setStaples] = useState(true)
  const [pantry, setPantry] = useState<string[]>([])
  const [newItem, setNewItem] = useState('')
  const [working, setWorking] = useState(false)
  const ingredients = useRef<Ingredient[] | null>(null)
  const resultRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    setResult(null)
    setNewItem('')
    setPantry(loadPantry())
    ingredients.current = null
  }, [open])

  function changePantry(next: string[]) {
    const list = [...new Set(next)].slice(0, MAX_PANTRY)
    setPantry(list)
    savePantry(list)
    setResult(null)
    return list
  }
  function addItems() {
    const list = changePantry([...pantry, ...parsePantry(newItem)])
    setNewItem('')
    return list
  }

  const priced = recipesApi.recipes.filter((r) => r.visibility === 'shared' && (r.est_cost ?? 0) > 0)
  const unpriced = recipesApi.recipes.filter((r) => r.visibility === 'shared' && !r.est_cost).length
  const today = todayISO()

  // 這幾天已經排好的：花多少、幾餐、哪些沒有金額
  const range = weekDays(start).slice(0, Number(span))
  const inRange = plan.items.filter((i) => range.includes(i.plan_date))
  const costOf = (i: MealPlanItem) => mealItemCost(i, recipesApi.recipes.find((r) => r.id === i.recipe_id))
  const spent = inRange.reduce((t, i) => t + (costOf(i) ?? 0), 0)
  const plannedMeals = new Set(inRange.map((i) => `${i.plan_date}-${i.meal}`)).size
  const noPrice = [...new Set(inRange.filter((i) => costOf(i) === null).map((i) => recipesApi.recipes.find((r) => r.id === i.recipe_id)?.title ?? i.custom_title ?? ''))].filter(Boolean)
  const left = (Number(budget) || 0) - spent
  // 已經排好正餐、但還沒有配菜的：只有正餐，或正餐配湯
  const needSide = range
    .filter((d) => d >= today)
    .flatMap((d) =>
      meals
        .filter((m) => m !== 'breakfast')
        .flatMap((m) => {
          const had = inRange.filter((i) => i.plan_date === d && i.meal === m).map((i) => ({ i, r: recipesApi.recipes.find((r) => r.id === i.recipe_id) }))
          const dishes = had.filter(({ i, r }) => !isExtraItem(i, r))
          const mains = dishes.filter(({ r }) => r && !isSideDish(r))
          return mains.length === 1 && dishes.every(({ r }) => r && (!isSideDish(r) || isSoup(r) || isStaple(r) || isPlainRice(r))) ? [{ date: d, meal: m, recipe: mains[0].r! }] : []
        }),
    )

  async function generate() {
    const b = Number(budget)
    if (!Number.isFinite(b) || b <= 0) return toast('請輸入預算金額。', 'error')
    try {
      localStorage.setItem('aoa.weekBudget', String(Math.round(weekBudget.current)))
    } catch {
      /* ignore */
    }
    if (left <= 0) return toast('已經排好的就用完預算了，可以把預算調高。', 'error')
    const days = range.filter((d) => d >= today)
    const slots = days.flatMap((d) => meals.filter((m) => !plan.items.some((i) => i.plan_date === d && i.meal === m && !isExtraItem(i, recipesApi.recipes.find((r) => r.id === i.recipe_id)))).map((m) => ({ date: d, meal: m })))
    const sv = Math.min(50, Math.max(1, Number(servings) || 2))

    // 打了字還沒按「加入」，也一起算
    const home = newItem.trim() ? addItems() : pantry
    const shared = recipesApi.recipes.filter((r) => r.visibility === 'shared')
    const usedBy = new Map<string, string[]>()
    const groups = new Map<string, Set<FoodGroup>>()
    const foods = new Map<string, string[]>()
    const flavors = new Map<string, { cuisine: Cuisine; salty: boolean }>()
    const seasons = new Map<string, -1 | 0 | 1>()
    const month = Number(start.slice(5, 7))
    let ings: Ingredient[] = []
    setWorking(true)
    try {
      ings = ingredients.current ??= await fetchIngredientsFor(shared.map((r) => r.id))
      for (const r of shared) {
        const full = ings.filter((g) => g.recipe_id === r.id)
        const mine = full.map((g) => g.name)
        const uses = home.filter((x) => (mine.length ? mine.some((g) => pantryMatches(x, g)) : pantryInTitle(x, r.title)))
        if (uses.length) usedBy.set(r.id, uses)
        groups.set(r.id, recipeFoodGroups(r, mine))
        foods.set(r.id, mainFoods(mine))
        flavors.set(r.id, { cuisine: cuisineOf(r, mine, isSideDish(r)), salty: isSalty(r, full) })
        seasons.set(r.id, recipeSeason(mine, month))
      }
    } catch (e) {
      toast(toMessage(e), 'error')
      return
    } finally {
      setWorking(false)
    }
    const groupsOf = (id: string) => groups.get(id) ?? new Set<FoodGroup>()

    const res = planByBudget(
      recipesApi.recipes,
      recipesApi.avgRating,
      slots,
      b - spent,
      sv,
      plan.items.map((i) => ({ date: i.plan_date, recipe_id: i.recipe_id })),
      { pantry: { items: home, usedBy }, withSides, groupsOf, foodsOf: (id) => foods.get(id) ?? [], flavorOf: (id) => flavors.get(id) ?? { cuisine: 'any', salty: false }, seasonOf: (id) => seasons.get(id) ?? 0, withDrink, quickWeekdays, needSide: withSides && fillSides ? needSide : [], batch, staples: withSides && staples },
    )
    const covered = new Set([
      ...res.proposals.flatMap((p) => p.uses),
      ...plan.items.filter((i) => i.recipe_id && i.plan_date >= today).flatMap((i) => usedBy.get(i.recipe_id!) ?? []),
    ])
    // 同樣的食材用在兩道以上不同的菜
    const dishes = [...new Set([...inRange.filter((i) => i.recipe_id && i.plan_date >= today).map((i) => i.recipe_id!), ...res.proposals.map((p) => p.recipe.id)])]
    const seen = new Map<string, number>()
    dishes.forEach((id) => foods.get(id)?.forEach((x) => seen.set(x, (seen.get(x) ?? 0) + 1)))
    const reused = [...seen].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).map(([x]) => x)
    // 同一餐的菜放一起，看蛋白質、蔬菜、澱粉有沒有都吃到
    const byMeal: PlannedMeal[] = []
    for (const p of res.proposals) {
      const last = byMeal[byMeal.length - 1]
      if (last && last.date === p.date && last.meal === p.meal) last.dishes.push(p)
      else {
        const had = needSide.find((n) => n.date === p.date && n.meal === p.meal)?.recipe
        byMeal.push({ date: p.date, meal: p.meal, dishes: [p], had: had?.title, groups: new Set(had ? groupsOf(had.id) : []), salty: had && flavors.get(had.id)?.salty ? 1 : 0, pair: had ? pairOf(had, ings.filter((g) => g.recipe_id === had.id)) : null })
      }
    }
    for (const m of byMeal) {
      m.dishes.forEach((p) => groupsOf(p.recipe.id).forEach((g) => m.groups.add(g)))
      m.pair ??= m.dishes.map((p) => pairOf(p.recipe, ings.filter((g) => g.recipe_id === p.recipe.id))).find((x) => x) ?? null
      m.salty += m.dishes.filter((p) => flavors.get(p.recipe.id)?.salty).length
    }
    setResult({
      proposals: res.proposals,
      byMeal,
      total: res.total + spent,
      unfilledCount: res.unfilled.length,
      noSide: res.noSide,
      reused,
      home: home.map((name) => ({
        name,
        planned: covered.has(name),
        canCook: shared.filter((r) => usedBy.get(r.id)?.includes(name)).map((r) => r.title),
      })),
    })
    window.setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
  }

  async function confirm() {
    if (!result) return
    setSaving(true)
    try {
      const sv = Math.min(50, Math.max(1, Number(servings) || 2))
      await plan.addMany(result.proposals.map((p) => ({ plan_date: p.date, meal: p.meal, recipe_id: p.recipe.id, custom_title: null, servings: sv })))
      const filled = result.byMeal.filter((m) => m.had).length
      const fresh = result.byMeal.length - filled
      toast([fresh ? `已排好 ${fresh} 餐` : '', filled ? `補了 ${filled} 道配菜` : ''].filter(Boolean).join('，'))
      onClose()
    } catch (e) {
      toast(toMessage(e), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow="Plan by budget"
      title="依預算排菜單"
      footer={
        result ? (
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => void generate()} loading={working}>
              換一組
            </Button>
            <Button onClick={() => void confirm()} loading={saving} disabled={result.proposals.length === 0}>
              排進菜單
            </Button>
          </div>
        ) : (
          <div className="flex justify-end">
            <Button onClick={() => void generate()} loading={working} disabled={priced.length === 0}>
              <Sparkles className="size-4" /> 幫我排
            </Button>
          </div>
        )
      }
    >
      <div className="space-y-5">
        {priced.length === 0 ? (
          <p className="rounded-lg bg-clay/5 px-3 py-2.5 text-sm text-clay">
            要先有填「大約花費」的共同食譜，才能依預算排。可以到「食譜庫」新增食譜並填上花費。
          </p>
        ) : (
          <>
            <div>
              <p className="mb-2 text-sm font-medium text-ink/80">排幾天</p>
              <Segmented<Span>
                label="排幾天"
                value={span}
                onChange={changeSpan}
                options={[
                  { value: '3', label: '3 天' },
                  { value: '5', label: '5 天' },
                  { value: '7', label: '7 天' },
                ]}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label={`這 ${span} 天的食物預算`} inputMode="numeric" value={budget} onChange={(e) => changeBudget(e.target.value.replace(/\D/g, ''))} hint="每月 13,000 約等於每週 3,000" />
              <Field label="每餐幾人份" inputMode="numeric" value={servings} onChange={(e) => setServings(e.target.value.replace(/\D/g, ''))} />
            </div>
            {plannedMeals > 0 && (
              <div className="rounded-lg bg-cream px-3.5 py-3 text-sm" role="status">
                <p>
                  已排好 {plannedMeals} 餐，約 <span className="font-medium tabular-nums">{money(spent)}</span>
                  {Number(budget) > 0 && (
                    <>
                      ，{left > 0 ? '還剩 ' : '超過預算 '}
                      <span className={cx('font-semibold tabular-nums', left > 0 ? 'text-olive' : 'text-clay')}>{money(Math.abs(left))}</span>
                      {left > 0 && ' 可以排'}
                    </>
                  )}
                </p>
                {noPrice.length > 0 && (
                  <p className="mt-1 text-xs text-ink/65">
                    {noPrice.slice(0, 3).join('、')}
                    {noPrice.length > 3 ? `等 ${noPrice.length} 道` : ''}沒填金額，沒有算進去。
                  </p>
                )}
              </div>
            )}
            <div>
              <p className="mb-1.5 text-sm font-medium text-ink/80">家裡有的食材（選填，想先用掉的）</p>
              <div className="flex gap-2">
                <input
                  className="w-full min-w-0 rounded-lg border border-ink/15 bg-paper px-3.5 py-2.5 text-ink placeholder:text-ink/50 focus:border-olive focus:outline-none focus:ring-2 focus:ring-olive/15"
                  value={newItem}
                  onChange={(e) => setNewItem(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
                    e.preventDefault()
                    addItems()
                  }}
                  placeholder="例如：高麗菜、雞蛋、豬肉"
                  aria-label="家裡有的食材"
                />
                <Button variant="secondary" className="shrink-0 px-4" onClick={addItems} disabled={!newItem.trim()}>
                  加入
                </Button>
              </div>
              {pantry.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="已加入的食材">
                  {pantry.map((x) => (
                    <li key={x} className="flex min-h-9 items-center rounded-full bg-olive/10 pl-3.5 text-sm">
                      {x}
                      <button type="button" onClick={() => changePantry(pantry.filter((y) => y !== x))} className="grid size-9 place-items-center rounded-full text-ink/55 hover:text-clay" aria-label={`移除 ${x}`}>
                        <X className="size-3.5" />
                      </button>
                    </li>
                  ))}
                  <li>
                    <button type="button" onClick={() => changePantry([])} className="min-h-9 px-2 text-sm text-ink/60 underline underline-offset-4 hover:text-clay">
                      清空
                    </button>
                  </li>
                </ul>
              )}
              <p className="mt-1.5 text-xs text-ink/65">用得到這些食材的菜會優先排，而且排在前面幾天。一次可以打很多樣，用頓號分開。</p>
            </div>
            <div>
              <p className="mb-2 text-sm font-medium text-ink/80">要排哪幾餐</p>
              <div className="flex gap-2">
                {MEALS.map((m) => (
                  <label key={m.value} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-ink/15 bg-paper px-3.5">
                    <input
                      type="checkbox"
                      className="size-4 accent-olive"
                      checked={meals.includes(m.value)}
                      onChange={(e) => setMeals((l) => (e.target.checked ? [...l, m.value] : l.filter((x) => x !== m.value)))}
                    />
                    <span className="text-sm">{m.label}</span>
                  </label>
                ))}
              </div>
              {meals.some((m) => m !== 'breakfast') && (
                <label className="mt-3 flex min-h-10 cursor-pointer items-center gap-2">
                  <input type="checkbox" className="size-4 accent-olive" checked={withSides} onChange={(e) => setWithSides(e.target.checked)} />
                  <span className="text-sm">午餐、晚餐一道正餐＋一道配菜（青菜為主）</span>
                </label>
              )}
              {withSides && needSide.length > 0 && (
                <label className="flex min-h-10 cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    className="size-4 accent-olive"
                    checked={fillSides}
                    onChange={(e) => {
                      setFillSides(e.target.checked)
                      setResult(null)
                    }}
                  />
                  <span className="text-sm">已排好但沒有配菜的 {needSide.length} 餐，也補一道</span>
                </label>
              )}
              {meals.some((m) => m !== 'breakfast') && priced.some((r) => recipeCategories(r).includes('meal_prep') && recipeCategories(r).includes('dinner')) && (
                <label className="flex min-h-10 cursor-pointer items-center gap-2">
                  <input type="checkbox" className="size-4 accent-olive" checked={batch} onChange={(e) => (setBatch(e.target.checked), setResult(null))} />
                  <span className="text-sm">有備餐的菜，煮一次吃 2～3 餐</span>
                </label>
              )}
              {withSides && meals.some((m) => m !== 'breakfast') && priced.some(isStaple) && (
                <label className="flex min-h-10 cursor-pointer items-center gap-2">
                  <input type="checkbox" className="size-4 accent-olive" checked={staples} onChange={(e) => (setStaples(e.target.checked), setResult(null))} />
                  <span className="text-sm">預算有剩，再配一點冰箱常備涼菜</span>
                </label>
              )}
              {meals.includes('breakfast') && priced.some(isDrink) && (
                <label className="flex min-h-10 cursor-pointer items-center gap-2">
                  <input type="checkbox" className="size-4 accent-olive" checked={withDrink} onChange={(e) => setWithDrink(e.target.checked)} />
                  <span className="text-sm">早餐配一杯水果牛奶（補水果和乳品）</span>
                </label>
              )}
              <label className="flex min-h-10 cursor-pointer items-center gap-2">
                <input type="checkbox" className="size-4 accent-olive" checked={quickWeekdays} onChange={(e) => setQuickWeekdays(e.target.checked)} />
                <span className="text-sm">平日先排 1 小時內做得完的菜</span>
              </label>
              <p className="mt-2 text-xs text-ink/65">
                只會填這 {span} 天還空著的餐；已經排好的不會動。想外食或休息的那餐，先用「加一餐」寫上外食和金額，就會跳過並先扣掉。當季的蔬果會優先。配菜以青菜為主，挑風格一樣、不會兩道都偏鹹的；同一道配菜可以重複，正餐最多兩次。湯不會自動排，想喝再用「再加一道」自己加。備餐的菜會在冷藏可以放的天數內吃完。
              </p>
            </div>
            {unpriced > 0 && <p className="text-xs text-ink/60">有 {unpriced} 道食譜還沒填花費，這次不會被排進來。</p>}
          </>
        )}

        {result && (
          <div ref={resultRef} className="scroll-mt-4">
            <div className="mb-2 flex items-baseline justify-between border-b hairline pb-2">
              <p className="text-sm font-medium">建議菜單</p>
              <p className="text-sm tabular-nums">
                {span} 天合計約 <span className="font-sans font-semibold tabular-nums text-xl">{money(result.total)}</span> / {money(Number(budget))}
              </p>
            </div>
            {result.proposals.length === 0 ? (
              <p className="py-3 text-sm text-ink/70">預算內排不出來，或沒有空著的餐。可以提高預算，或新增便宜一點的食譜。</p>
            ) : (
              <ul className="divide-y divide-ink/10">
                {result.byMeal.map((m) => (
                  <li key={`${m.date}-${m.meal}`} className="flex gap-3 py-2.5 text-sm">
                    <span className="w-24 shrink-0 whitespace-nowrap text-ink/70">
                      {formatShort(m.date)}
                      <span className="block text-xs">{mealLabel(m.meal)}</span>
                    </span>
                    <div className="min-w-0 flex-1 space-y-1">
                      {m.had && <p className="text-ink/60">{m.had}（已排好）</p>}
                      {m.dishes.map((p) => (
                        <div key={p.recipe.id} className="flex items-start gap-3">
                          <span className="min-w-0 flex-1">
                            {p.recipe.title}
                            {totalMinutes(p.recipe) > 0 && !p.again && <span className="ml-1.5 text-xs text-ink/55">{fmtMinutes(totalMinutes(p.recipe))}</span>}
                            {p.uses.length > 0 && <span className="ml-1.5 text-xs text-olive">用到 {p.uses.join('、')}</span>}
                            {p.again ? <span className="block text-xs text-olive">{p.little ? '冰箱有，拿一點就好' : '前面煮好的，加熱就好'}</span> : p.little && <span className="block text-xs text-ink/65">做一次，冷藏可以放 {keepDays(p.recipe) ?? 3} 天</span>}
                            {needsAhead(p.recipe) && !p.again && <span className="block text-xs text-ink/65">要提早準備：{p.recipe.wait_note}</span>}
                          </span>
                          <span className="tabular-nums text-ink/72">{money(p.cost)}</span>
                        </div>
                      ))}
                      {m.meal !== 'breakfast' && <MealBalance groups={m.groups} salty={m.salty} pair={m.pair} />}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {result.unfilledCount > 0 && result.proposals.length > 0 && <p className="mt-2 text-xs text-ink/65">有 {result.unfilledCount} 餐在預算內排不進去，先留空。</p>}
            {result.byMeal.some((m) => m.meal !== 'breakfast' && !m.groups.has('veg')) && (
              <p className="mt-2 text-xs text-ink/65">標「少蔬菜」的那幾餐，可以多燙一盤青菜。食譜庫裡的青菜越多，會越好排。</p>
            )}
            {result.byMeal.length > 0 && <p className="mt-2 text-xs text-ink/60">是看有沒有吃到，不是算份量。判斷錯的話，到「編輯食譜」的「這道菜有」改。</p>}
            {result.noSide > 0 && <p className="mt-2 text-xs text-ink/65">有 {result.noSide} 餐沒排到配菜，可能是預算不夠，或配菜的食譜不夠多。</p>}
            {result.reused.length > 0 && (
              <p className="mt-2 text-xs text-ink/65">
                <span className="text-olive">{result.reused.slice(0, 6).join('、')}</span> 會用在不同的菜，一次買起來就好。
              </p>
            )}
            {result.home.length > 0 && (
              <div className="mt-4 rounded-lg bg-cream px-3.5 py-3 text-sm">
                <p className="font-medium">
                  家裡的食材，菜單用得到 {result.home.filter((h) => h.planned).length} / {result.home.length} 樣
                </p>
                {result.home.some((h) => h.planned) && (
                  <p className="mt-1.5 flex gap-1.5 text-olive">
                    <Check className="mt-0.5 size-4 shrink-0" />
                    <span>{result.home.filter((h) => h.planned).map((h) => h.name).join('、')}</span>
                  </p>
                )}
                {result.home
                  .filter((h) => !h.planned)
                  .map((h) => (
                    <p key={h.name} className="mt-1.5 text-ink/72">
                      <span className="text-ink">{h.name}</span>：
                      {h.canCook.length ? `這次沒排到，可以做 ${h.canCook.slice(0, 3).join('、')}${h.canCook.length > 3 ? '…' : ''}` : '食譜庫裡還沒有用得到的菜'}
                    </p>
                  ))}
                {result.proposals.some((p) => p.uses.length > 0) && <p className="mt-2 text-xs text-ink/60">花費是照整道菜算的，沒有扣掉家裡已經有的食材，實際會再少一點。</p>}
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}

/* ---------------- 整理購買清單 ---------------- */

/** 購買清單上標「當季」；不是產季的提醒可能比較貴 */
function SeasonNote({ name, month }: { name: string; month: number }) {
  const p = produceOf(name)
  if (!p) return null
  if (!inSeason(p, month)) return p.stored ? null : <span className="ml-1.5 text-xs text-clay">不是產季，可能比較貴</span>
  const tag = seasonTag(p, month) ?? (p.months.length < 12 ? '當季' : null)
  return tag ? <span className="ml-1.5 text-xs text-olive">{tag}</span> : null
}

function GroceryBuilder({ open, recipes, plan, onClose }: { open: boolean; recipes: Recipe[]; plan: MealPlanApi; onClose: () => void }) {
  const { household } = useHousehold()
  const shop = useShopping(open ? household?.id : undefined)
  const toast = useToast()
  const [lines, setLines] = useState<GroceryLine[] | null>(null)
  const [pick, setPick] = useState<Set<string>>(new Set())
  /** 菜單以外，順便買的當季水果 */
  const [fruitPick, setFruitPick] = useState<string[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const fromDate = todayISO()
  const items = plan.items.filter((i) => i.recipe_id && i.plan_date >= fromDate)
  // 自己加的水煮蛋、椪柑、鮮奶也要買；外食不用
  const extras = plan.items.filter((i) => !i.recipe_id && i.plan_date >= fromDate && isExtraItem(i, undefined) && !/拿鐵|奶茶|歐蕾/.test(i.custom_title ?? ''))
  const month = Number(fromDate.slice(5, 7))

  useEffect(() => {
    if (!open) return
    setLines(null)
    setErr(null)
    setFruitPick([])
    const ids = [...new Set(items.map((i) => i.recipe_id!))]
    fetchIngredientsFor(ids)
      .then((ings) => {
        // 吃前幾天做好的不用再買；要做的那次就買整鍋的量
        const parts = items.flatMap((i) => {
          const r = recipes.find((x) => x.id === i.recipe_id)
          if (r && isAgain(i, r, plan.items)) return []
          return [{ recipeTitle: r?.title ?? '', scale: r ? cookScale(i, r, plan.items) : 1, ingredients: ings.filter((g) => g.recipe_id === i.recipe_id) }]
        })
        setLines(buildGroceries([...parts, ...extras.map((i) => ({ recipeTitle: i.custom_title!, scale: 1, ingredients: customGrocery(i.custom_title!, i.servings) }))]))
      })
      .catch((e) => setErr(toMessage(e)))
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  // 排菜單時填過「家裡有的食材」：先不勾
  const pantry = useMemo(() => (open ? loadPantry() : []), [open])
  const atHome = (name: string) => pantry.some((x) => pantryMatches(x, name))
  // 清單上已經有、還沒買的，預設不勾
  const onList = useMemo(() => new Set(shop.items.filter((i) => !i.is_bought).map((i) => groceryName(i.name))), [shop.items])
  useEffect(() => {
    if (lines) setPick(new Set(lines.filter((l) => l.group !== 'staple' && !onList.has(l.name) && !pantry.some((x) => pantryMatches(x, l.name))).map((l) => l.key)))
  }, [lines, onList, pantry])

  const foods = (lines ?? []).filter((l) => l.group !== 'staple')
  const staples = (lines ?? []).filter((l) => l.group === 'staple')
  // 菜單和採買清單上還沒有的當季水果
  const has = new Set([...(lines ?? []).map((l) => produceOf(l.name)?.name), ...shop.items.filter((i) => !i.is_bought).map((i) => produceOf(i.name)?.name)])
  const moreFruits = seasonFruits(month)
    .map((p) => p.name)
    .filter((n) => !has.has(n))
    .slice(0, 8)
  const toggle = (key: string) => setPick((s) => (s.has(key) ? new Set([...s].filter((x) => x !== key)) : new Set(s).add(key)))

  async function add() {
    if (!lines) return
    const rows = [
      ...lines
        .filter((l) => pick.has(l.key))
        .map((l) => ({ name: l.name.slice(0, 80), quantity: l.group === 'staple' || l.amount === '適量' ? null : l.amount.slice(0, 20), notes: `菜單：${l.from.join('、')}`.slice(0, 200) })),
      ...fruitPick.map((name) => ({ name, quantity: null, notes: null })),
    ].map((r) => ({ ...r, category: 'groceries' as const }))
    setSaving(true)
    try {
      await shop.addMany(rows)
      toast(`已加入 ${rows.length} 項到採買清單`)
      onClose()
    } catch (e) {
      toast(toMessage(e), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow="Grocery list"
      title="從菜單整理購買清單"
      footer={
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm text-ink/70">已選 {pick.size + fruitPick.length} 項</span>
          <Button onClick={() => void add()} loading={saving} disabled={!lines || pick.size + fruitPick.length === 0}>
            <ShoppingBasket className="size-4" /> 加入採買清單
          </Button>
        </div>
      }
    >
      {err ? (
        <ErrorState message={err} />
      ) : !lines ? (
        <LoadingBlock />
      ) : lines.length === 0 ? (
        <p className="text-sm text-ink/70">這幾天的菜單裡沒有填食材的食譜。可以先排菜，或到食譜裡補上食材。</p>
      ) : (
        <>
          <p className="mb-4 text-xs text-ink/65">
            同樣的食材已經合在一起。{foods.some((l) => atHome(l.name)) ? '標「家裡有」的先不勾，不夠的話再勾起來。' : '家裡已經有的，取消勾選就好。'}
          </p>
          <div className="space-y-5">
            {GROCERY_GROUPS.map((g) => {
              const list = foods.filter((l) => l.group === g.value)
              if (!list.length) return null
              return (
                <section key={g.value}>
                  <p className="mb-1 text-sm font-medium text-ink/80">{g.label}</p>
                  <ul className="divide-y divide-ink/10 border-y hairline">
                    {list.map((l) => (
                      <li key={l.key}>
                        <label className="flex min-h-12 cursor-pointer items-center gap-3 py-2">
                          <input type="checkbox" className="size-5 accent-olive" checked={pick.has(l.key)} onChange={() => toggle(l.key)} />
                          <span className="min-w-0 flex-1">
                            <span className="block text-[0.9375rem]">
                              {l.name}
                              <SeasonNote name={l.name} month={month} />
                              {onList.has(l.name) ? (
                                <span className="ml-1.5 text-xs text-olive">（清單上已經有）</span>
                              ) : (
                                atHome(l.name) && <span className="ml-1.5 text-xs text-olive">（家裡有）</span>
                              )}
                            </span>
                            <span className="block truncate text-xs text-ink/60">{l.from.join('、')}</span>
                          </span>
                          <span className="shrink-0 text-sm tabular-nums text-ink/80">{l.amount}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </section>
              )
            })}
            {moreFruits.length > 0 && (
              <section>
                <p className="mb-1 text-sm font-medium text-ink/80">順便買點當季水果</p>
                <p className="mb-2.5 text-xs text-ink/65">沒排進菜單的水果，可以當點心吃。</p>
                <div className="flex flex-wrap gap-1.5">
                  {moreFruits.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setFruitPick((l) => (l.includes(name) ? l.filter((x) => x !== name) : [...l, name]))}
                      aria-pressed={fruitPick.includes(name)}
                      className={cx('min-h-9 rounded-full border px-3 text-[0.8125rem]', fruitPick.includes(name) ? 'border-olive bg-olive text-cream' : 'border-ink/15 bg-paper text-ink/75')}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              </section>
            )}
            {staples.length > 0 && (
              <section>
                <p className="mb-1 text-sm font-medium text-ink/80">調味料、粉類和米</p>
                <p className="mb-2.5 text-xs text-ink/65">這些家裡通常有，先不加。看一下，缺的再點起來。</p>
                <div className="flex flex-wrap gap-1.5">
                  {staples.map((l) => (
                    <button
                      key={l.key}
                      type="button"
                      onClick={() => toggle(l.key)}
                      aria-pressed={pick.has(l.key)}
                      className={cx('min-h-9 rounded-full border px-3 text-[0.8125rem]', pick.has(l.key) ? 'border-olive bg-olive text-cream' : 'border-ink/15 bg-paper text-ink/75')}
                    >
                      {l.name}
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
        </>
      )}
    </Modal>
  )
}

/* ---------------- 本週菜單 ---------------- */

function WeekPlan({ recipesApi }: { recipesApi: RecipesApi }) {
  const { household } = useHousehold()
  const toast = useToast()
  // 從今天起的 7 天；0＝這 7 天，1＝再後面 7 天
  const today = useToday()
  const [page, setPage] = useState(0)
  const start = addDaysISO(today, page * 7)
  const plan = useMealPlan(household?.id, start)
  const [slotDate, setSlotDate] = useState<string | null>(null)
  const [budgetOpen, setBudgetOpen] = useState(false)
  const [groceryOpen, setGroceryOpen] = useState(false)
  const [viewing, setViewing] = useState<Recipe | null>(null)
  const [editing, setEditing] = useState<Recipe | null>(null)
  const [customItem, setCustomItem] = useState<MealPlanItem | null>(null)
  /** 從菜單的哪一餐點進食譜的 */
  const [viewItem, setViewItem] = useState<MealPlanItem | null>(null)

  const recipeOf = (id: string | null) => recipesApi.recipes.find((r) => r.id === id)
  const weekCost = plan.items.reduce((t, i) => t + (mealItemCost(i, recipeOf(i.recipe_id)) ?? 0), 0)
  const order: Record<Meal, number> = { breakfast: 0, lunch: 1, dinner: 2 }

  // 看每一餐有沒有蛋白質和蔬菜
  const [planIngs, setPlanIngs] = useState<Ingredient[]>([])
  const planIds = [...new Set(plan.items.map((i) => i.recipe_id).filter((x): x is string => !!x))].sort().join(',')
  useEffect(() => {
    if (!planIds) return
    let on = true
    fetchIngredientsFor(planIds.split(','))
      .then((x) => on && setPlanIngs(x))
      .catch(() => undefined) // 只是提醒，讀不到就不顯示
    return () => {
      on = false
    }
  }, [planIds])
  // 每天吃得夠不夠：要兩個人（或至少一個人）設好營養標準才看
  const { members, nameOf } = useHousehold()
  const targetsApi = useTargets(household?.id)
  const people = Math.max(1, members.length)
  const allIngs = useIngredients(recipesApi.recipes, true)
  const portionsOf = useCallback(
    (id: string) => {
      const r = recipesApi.recipes.find((x) => x.id === id)
      const ings = allIngs.get(id)
      return r && ings?.length ? recipePortions(r, ings) : null
    },
    [recipesApi.recipes, allIngs],
  )
  const showDay = targetsApi.rows.length > 0 && allIngs.size > 0
  const checkOf = (d: string) => checkDay(plan.items.filter((i) => i.plan_date === d), recipeOf, portionsOf, targetsApi.rows, people, plan.learned)
  const [dayOpen, setDayOpen] = useState<string | null>(null)
  const flavorOf = (id: string) => {
    const r = recipeOf(id)
    const ings = allIngs.get(id) ?? []
    return r ? { cuisine: cuisineOf(r, ings.map((g) => g.name), isSideDish(r)), salty: isSalty(r, ings) } : { cuisine: 'any' as Cuisine, salty: false }
  }

  /** 這一餐配飯還是配麵：有一道本身就是飯、麵，就不用配 */
  const pairFor = (mates: MealPlanItem[]): Pair | null => {
    if (!allIngs.size || mates.some((i) => !i.recipe_id && !isExtraItem(i, undefined))) return null
    const all = mates.flatMap((i) => {
      const r = recipeOf(i.recipe_id)
      return r ? [{ r, ings: allIngs.get(r.id) ?? [] }] : []
    })
    if (all.some(({ r, ings }) => hasStaple(r, ings))) return null
    return all.map(({ r, ings }) => pairOf(r, ings)).find((x) => x) ?? null
  }
  const ingsOf = (id: string) => allIngs.get(id) ?? []
  const cutsFor = (mates: MealPlanItem[]) => {
    const seen = new Map<string, CutAhead>()
    for (const c of mates.flatMap((i) => cutAhead(i, plan.items, recipeOf, ingsOf))) if (!seen.has(c.food)) seen.set(c.food, c)
    return [...seen.values()]
  }
  /** 這一餐偏鹹的菜超過一道 */
  const tooSalty = (items: MealPlanItem[]) =>
    items.filter((i) => {
      const r = recipeOf(i.recipe_id)
      return r && isSalty(r, planIngs.filter((g) => g.recipe_id === r.id))
    }).length > 1
  /** 少了哪些；有看不出內容的（例如外食）就不判斷 */
  const lacking = (items: MealPlanItem[]): string[] => {
    const each = items.map((i) => {
      const r = recipeOf(i.recipe_id)
      return r ? recipeFoodGroups(r, planIngs.filter((g) => g.recipe_id === r.id).map((g) => g.name)) : foodGroupsOf([i.custom_title ?? ''])
    })
    if (each.some((g) => g.size === 0)) return []
    return FOOD_GROUPS.filter(({ value }) => value !== 'starch' && !each.some((g) => g.has(value))).map((g) => g.label)
  }

  return (
    <section aria-label="本週菜單">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => setPage((p) => p - 1)} className="grid size-10 place-items-center rounded-full hover:bg-ink/5" aria-label="前 7 天">
            <ChevronLeft className="size-5" />
          </button>
          <p className="text-center text-[0.9375rem] font-medium">
            {formatShort(start).split('（')[0]} – {formatShort(addDaysISO(start, 6)).split('（')[0]}
          </p>
          <button type="button" onClick={() => setPage((p) => p + 1)} className="grid size-10 place-items-center rounded-full hover:bg-ink/5" aria-label="後 7 天">
            <ChevronRight className="size-5" />
          </button>
        </div>
        <p className="text-sm text-ink/72">
          約 <span className="font-sans font-semibold tabular-nums text-lg text-ink">{money(weekCost)}</span>
        </p>
      </div>
      <div className="mb-5 grid grid-cols-2 gap-2">
        <Button variant="secondary" data-tour="meal-plan" onClick={() => setBudgetOpen(true)}>
          <Sparkles className="size-4" /> 依預算排菜單
        </Button>
        <Button variant="secondary" onClick={() => setGroceryOpen(true)} disabled={!plan.items.some((i) => i.recipe_id || isExtraItem(i, undefined))}>
          <ShoppingBasket className="size-4" /> 整理購買清單
        </Button>
      </div>

      {plan.loading ? (
        <LoadingBlock />
      ) : plan.error ? (
        <ErrorState message={plan.error} onRetry={() => void plan.reload()} />
      ) : (
        <ol className="border-t hairline">
          {weekDays(start).map((d) => {
            const dayItems = plan.items.filter((i) => i.plan_date === d).sort((a, b) => order[a.meal] - order[b.meal] || dishOrder(a, recipeOf(a.recipe_id)) - dishOrder(b, recipeOf(b.recipe_id)))
            const isToday = d === today
            return (
              <li key={d} className={cx('flex gap-3 border-b hairline py-3', d < today && 'opacity-55')}>
                <div className="w-14 shrink-0 pt-0.5">
                  <p className={cx('font-sans font-semibold tabular-nums text-xl leading-none', isToday && 'text-olive')}>{formatShort(d).split('（')[0]}</p>
                  <p className={cx('mt-1 text-xs', isToday ? 'font-medium text-olive' : 'text-ink/60')}>{isToday ? '今天' : `週${formatShort(d).slice(-2, -1)}`}</p>
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  {dayItems.map((i, n) => {
                    const r = recipeOf(i.recipe_id)
                    const cost = mealItemCost(i, r)
                    const sameMeal = n > 0 && dayItems[n - 1].meal === i.meal
                    const lastOfMeal = dayItems[n + 1]?.meal !== i.meal
                    const check = lastOfMeal && i.meal !== 'breakfast' && d >= today && planIngs.length > 0 ? dayItems.filter((x) => x.meal === i.meal) : []
                    // 下面有整天的份量，就不用每餐再講一次
                    const less = check.length && !showDay ? lacking(check) : []
                    // 這一餐適合配飯還是麵（已經有飯、麵就不用）；切菜時順便切後面要用的
                    const mates = dayItems.filter((x) => x.meal === i.meal)
                    const pair = lastOfMeal && i.meal !== 'breakfast' ? pairFor(mates) : null
                    const cuts = lastOfMeal && d >= today ? cutsFor(mates) : []
                    const remind = [less.length ? `這餐少了${less.join('、')}` : '', tooSalty(check) ? '有兩道都偏鹹，可以換一道清淡的' : ''].filter(Boolean).join('；')
                    return (
                      <div key={i.id}>
                        <div className="flex items-center gap-2">
                          <span className="w-9 shrink-0 text-xs text-ink/65">{sameMeal ? <span className="sr-only">{mealLabel(i.meal)}</span> : mealLabel(i.meal)}</span>
                          <button type="button" onClick={() => (r ? (setViewing(r), setViewItem(i)) : setCustomItem(i))} className="min-w-0 flex-1 truncate text-left text-[0.9375rem]" aria-label={r ? undefined : `編輯「${i.custom_title}」`}>
                            {r ? r.title : i.custom_title}
                            {i.servings !== 2 && <span className="ml-1 text-xs text-ink/60">{i.servings} 人份</span>}
                          </button>
                          {cost !== null && <span className="text-xs tabular-nums text-ink/60">{money(cost)}</span>}
                          <button
                            type="button"
                            onClick={() => void plan.remove(i.id).catch((e) => toast(toMessage(e), 'error'))}
                            className="grid size-8 shrink-0 place-items-center rounded-full text-ink/50 hover:text-clay"
                            aria-label="從菜單移除"
                          >
                            <X className="size-4" />
                          </button>
                        </div>
                        {r && needsAhead(r) && d >= today && !isAgain(i, r, plan.items) && <p className="pl-11 text-xs text-ink/65">要提早準備：{r.wait_note}</p>}
                        {isAgain(i, r, plan.items) && <p className="pl-11 text-xs text-olive">{r && isStaple(r) ? '冰箱有，拿一點就好' : '前面煮好的，加熱就好'}</p>}
                        {remind && <p className="pl-11 text-xs text-clay">{remind}</p>}
                        {pair && <p className="pl-11 pt-0.5 text-xs text-ink/65">{PAIR_TEXT[pair]}</p>}
                        {cuts.length > 0 && (
                          <p className="flex gap-1.5 pl-11 pt-0.5 text-xs leading-relaxed text-olive">
                            <Scissors className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                            <span className="text-pretty">可以順便切：{cutText(cuts)}</span>
                          </p>
                        )}
                      </div>
                    )
                  })}
                  <button type="button" onClick={() => setSlotDate(d)} className="inline-flex min-h-8 items-center gap-1 text-sm text-olive/80 hover:text-olive">
                    <Plus className="size-3.5" /> {dayItems.length ? '再加一道' : '加一餐'}
                  </button>
                  {showDay && dayItems.length > 0 && d >= today && <DayBars check={checkOf(d)} onOpen={() => setDayOpen(d)} />}
                </div>
              </li>
            )
          })}
        </ol>
      )}

      {dayOpen && (
        <DayNutritionSheet
          date={dayOpen}
          items={plan.items.filter((i) => i.plan_date === dayOpen)}
          check={checkOf(dayOpen)}
          targets={targetsApi.rows}
          nameOf={nameOf}
          recipes={recipesApi.recipes}
          portionsOf={portionsOf}
          flavorOf={flavorOf}
          seasonOf={(id) => recipeSeason((allIngs.get(id) ?? []).map((g) => g.name), Number(dayOpen.slice(5, 7)))}
          plan={plan}
          onClose={() => setDayOpen(null)}
        />
      )}
      <CustomMealForm item={customItem} plan={plan} onClose={() => setCustomItem(null)} />
      <SlotPicker date={slotDate} recipes={recipesApi.recipes} plan={plan} onClose={() => setSlotDate(null)} />
      <BudgetPlanner open={budgetOpen} start={start} recipesApi={recipesApi} plan={plan} onClose={() => setBudgetOpen(false)} />
      <GroceryBuilder open={groceryOpen} recipes={recipesApi.recipes} plan={plan} onClose={() => setGroceryOpen(false)} />
      <RecipeDetail
        recipe={viewing}
        api={recipesApi}
        ahead={viewItem && viewing && viewItem.recipe_id === viewing.id ? cutAhead(viewItem, plan.items, recipeOf, ingsOf) : []}
        onClose={() => setViewing(null)}
        onEdit={(r) => {
          setViewing(null)
          setEditing(r)
        }}
      />
      <RecipeForm open={!!editing} recipe={editing} api={recipesApi} onClose={() => setEditing(null)} />
    </section>
  )
}

/* ---------------- 食譜庫 ---------------- */

const CHEAP = 60

function RecipeLibrary({ api, jump }: { api: RecipesApi; jump: { q: string; open?: string } | null }) {
  const [q, setQ] = useState('')
  // 從「當季蔬果」點「看食譜」過來
  useEffect(() => {
    if (!jump) return
    setQ(jump.q)
    setCat('all')
    setMaxMin(null)
    setCheap(false)
    if (jump.open) setOpening(jump.open)
  }, [jump])
  // 從搜尋點過來：食譜讀好就打開那一道
  const [opening, setOpening] = useState<string | null>(null)
  const [cat, setCat] = useState<string>('all')
  const [viewing, setViewing] = useState<Recipe | null>(null)
  const [editing, setEditing] = useState<Recipe | null>(null)
  const [creating, setCreating] = useState(false)
  useEffect(() => {
    const r = opening && api.recipes.find((x) => x.id === opening)
    if (!r) return
    setViewing(r)
    setOpening(null)
  }, [opening, api.recipes])

  const [maxMin, setMaxMin] = useState<number | null>(null)
  /** 只看一人 60 元內的，便宜的排前面 */
  const [cheap, setCheap] = useState(false)
  const each = (r: Recipe) => (r.est_cost ?? 0) / Math.max(1, r.servings)
  const names = useIngredientNames(api.recipes, true)
  const list = api.recipes
    .filter((r) => (cat === 'all' || recipeCategories(r).includes(cat)) && (!maxMin || (totalMinutes(r) > 0 && totalMinutes(r) <= maxMin)) && (!cheap || (each(r) > 0 && each(r) <= CHEAP)))
    .map((r) => ({ r, via: searchRecipe(q, r.title, names.get(r.id) ?? []) }))
    .filter((x) => x.via !== null)
    .sort((a, b) => (cheap ? each(a.r) - each(b.r) : 0))

  return (
    <section aria-label="食譜庫">
      <div className="mb-3 flex items-center gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-ink/15 bg-paper px-3 focus-within:border-olive">
          <Search className="size-4 text-ink/55" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜尋菜名或食材" className="min-w-0 flex-1 bg-transparent py-2.5 focus:outline-none" aria-label="搜尋食譜" />
          {q && (
            <button type="button" onClick={() => setQ('')} className="-mr-2 grid size-9 shrink-0 place-items-center text-ink/55" aria-label="清除搜尋">
              <X className="size-4" />
            </button>
          )}
        </div>
        <Button className="min-h-11 shrink-0 px-4" onClick={() => setCreating(true)}>
          <Plus className="size-4" /> 新增
        </Button>
      </div>
      <div className="-mx-5 mb-2 flex gap-1.5 overflow-x-auto px-5 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {[{ value: 'all', label: '全部' }, ...RECIPE_CATEGORIES].map((c) => (
          <button
            key={c.value}
            type="button"
            onClick={() => setCat(c.value)}
            aria-pressed={cat === c.value}
            className={cx('min-h-9 shrink-0 rounded-full border px-3 text-[0.8125rem]', cat === c.value ? 'border-olive bg-olive text-cream' : 'border-ink/15 bg-paper text-ink/75')}
          >
            {c.label}
          </button>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-1.5">
        {[
          { value: 30, label: '30 分鐘內' },
          { value: 60, label: '1 小時內' },
        ].map((t) => (
          <button
            key={t.value}
            type="button"
            onClick={() => setMaxMin((v) => (v === t.value ? null : t.value))}
            aria-pressed={maxMin === t.value}
            className={cx('inline-flex min-h-9 items-center gap-1 rounded-full border px-3 text-[0.8125rem]', maxMin === t.value ? 'border-olive bg-olive text-cream' : 'border-ink/15 bg-paper text-ink/75')}
          >
            <Clock className="size-3.5" aria-hidden /> {t.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setCheap((v) => !v)}
          aria-pressed={cheap}
          className={cx('inline-flex min-h-9 items-center gap-1 rounded-full border px-3 text-[0.8125rem]', cheap ? 'border-olive bg-olive text-cream' : 'border-ink/15 bg-paper text-ink/75')}
        >
          <Wallet className="size-3.5" aria-hidden /> 一人 {CHEAP} 元內
        </button>
        {(q.trim() || cat !== 'all' || maxMin || cheap) && <span className="ml-auto text-xs text-ink/60">{list.length} 道</span>}
      </div>

      {api.loading ? (
        <LoadingBlock />
      ) : api.error ? (
        <ErrorState message={api.error} onRetry={() => void api.reload()} />
      ) : list.length === 0 ? (
        <EmptyState
          title={api.recipes.length === 0 ? '我們的第一道家常菜' : '找不到符合的食譜'}
          en={api.recipes.length === 0 ? 'Your first family recipe starts here.' : undefined}
          action={
            api.recipes.length === 0 ? (
              <Button onClick={() => setCreating(true)}>
                <Plus className="size-4" /> 新增食譜
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {list.map(({ r, via }) => {
            const avg = api.avgRating(r.id)
            const mins = totalMinutes(r)
            return (
              <li key={r.id}>
                <button type="button" onClick={() => setViewing(r)} className="block h-full w-full rounded-xl border border-ink/10 bg-paper p-4 text-left hover:border-olive/40">
                  <p className="text-xs text-ink/65">{recipeCategoryLabel(r)}</p>
                  <p className="mt-0.5 text-[1.0625rem] font-medium">{r.title}</p>
                  {via && via.length > 0 && <p className="mt-0.5 text-[0.8125rem] text-olive">用到 {via.join('、')}</p>}
                  {r.tools.length > 0 && (
                    <p className="mt-1 flex gap-1 text-[0.8125rem] text-ink/75">
                      <CookingPot className="mt-0.5 size-3.5 shrink-0" aria-label="使用器具" />
                      <span>{r.tools.join('、')}</span>
                    </p>
                  )}
                  <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink/70">
                    {avg !== null && (
                      <span className="inline-flex items-center gap-0.5">
                        <Star className="size-3.5 fill-olive text-olive" /> {avg.toFixed(1)}
                      </span>
                    )}
                    {(mins > 0 || r.wait_note) && (
                      <span className="inline-flex items-center gap-0.5">
                        <Clock className="size-3.5" /> {[mins > 0 ? fmtMinutes(mins) : '', r.wait_note ?? ''].filter(Boolean).join('＋')}
                      </span>
                    )}
                    {r.est_cost != null && <span>{cheap ? `一人約 ${money(Math.round(each(r)))}` : `${money(r.est_cost)} / ${r.servings} 人份`}</span>}
                    {keepDays(r) && <span>冷藏放 {keepDays(r)} 天</span>}
                    {r.visibility === 'personal' && <span>只有我</span>}
                  </p>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      <RecipeDetail
        recipe={viewing}
        api={api}
        mark={q}
        onClose={() => setViewing(null)}
        onEdit={(r) => {
          setViewing(null)
          setEditing(r)
        }}
      />
      <RecipeForm
        open={creating || !!editing}
        recipe={editing}
        api={api}
        onClose={() => {
          setCreating(false)
          setEditing(null)
        }}
      />
    </section>
  )
}

export function CookingPage() {
  const { household } = useHousehold()
  const recipesApi = useRecipes(household?.id)
  const [tab, setTab] = useState<Tab>('plan')
  const [jump, setJump] = useState<{ q: string; open?: string } | null>(null)
  useHit('recipes', (h) => {
    setTab('recipes')
    setJump({ q: h.q, open: h.id })
  })
  useHit('recipe_search', (h) => {
    setTab('recipes')
    setJump({ q: h.q })
    window.scrollTo({ top: 0 })
  })
  const names = useIngredientNames(recipesApi.recipes, tab === 'season')
  const today = useToday()
  return (
    <div>
      <h1 className="sr-only">料理</h1>
      <div className="-mx-5 mb-6 overflow-x-auto px-5 sm:mx-0 sm:px-0">
        <Segmented<Tab>
          label="料理"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'plan', label: '本週菜單' },
            { value: 'recipes', label: `食譜庫${recipesApi.recipes.length ? `（${recipesApi.recipes.length}）` : ''}` },
            { value: 'season', label: '當季蔬果' },
            { value: 'nutrition', label: '營養標準' },
          ]}
        />
      </div>
      <div hidden={tab !== 'plan'}>
        <WeekPlan recipesApi={recipesApi} />
      </div>
      <div hidden={tab !== 'recipes'}>
        <RecipeLibrary api={recipesApi} jump={jump} />
      </div>
      {tab === 'season' && (
        <SeasonTab
          month={Number(today.slice(5, 7))}
          recipes={recipesApi.recipes}
          names={names}
          onRecipes={(q) => {
            setJump({ q })
            setTab('recipes')
            window.scrollTo({ top: 0 })
          }}
        />
      )}
      {tab === 'nutrition' && <NutritionTab />}
    </div>
  )
}
