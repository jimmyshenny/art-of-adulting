import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Clock, CookingPot, Plus, Search, ShoppingBasket, Sparkles, Star, X } from 'lucide-react'
import { Button, EmptyState, ErrorState, Field, LoadingBlock, Modal, Segmented, cx } from '../components/ui'
import { useToast } from '../components/Toast'
import { useHousehold } from '../context/HouseholdContext'
import { toMessage } from '../lib/errors'
import { addDaysISO, formatShort, todayISO } from '../lib/dates'
import { money } from '../lib/finance'
import {
  MEALS,
  RECIPE_CATEGORIES,
  costFor,
  isSideDish,
  fmtQty,
  mergeIngredients,
  planByBudget,
  fmtMinutes,
  recipeCategories,
  recipeCategoryLabel,
  weekDays,
  weekStart,
  type GroceryLine,
  type Ingredient,
  type Meal,
  type MealPlanItem,
  type PlanProposal,
  type Recipe,
} from '../lib/cooking'
import { FOOD_GROUPS, foodGroupsOf, recipeFoodGroups, type FoodGroup } from '../lib/foodGroups'
import { MAX_PANTRY, loadPantry, pantryInTitle, pantryMatches, parsePantry, savePantry } from '../lib/pantry'
import { fetchIngredientsFor, useMealPlan, useRecipes, type MealPlanApi, type RecipesApi } from '../features/cooking/useCooking'
import { RecipeForm } from '../features/cooking/RecipeForm'
import { RecipeDetail } from '../features/cooking/RecipeDetail'
import { NutritionTab } from '../features/cooking/NutritionTab'
import { useShopping } from '../features/life/useLife'

type Tab = 'plan' | 'recipes' | 'nutrition'
const mealLabel = (m: Meal) => MEALS.find((x) => x.value === m)?.label ?? ''

/* ---------------- 加一餐 ---------------- */

function SlotPicker({ date, recipes, plan, onClose }: { date: string | null; recipes: Recipe[]; plan: MealPlanApi; onClose: () => void }) {
  const toast = useToast()
  const [meal, setMeal] = useState<Meal>('dinner')
  const [q, setQ] = useState('')
  const [custom, setCustom] = useState('')
  const [servings, setServings] = useState('2')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (date) {
      setQ('')
      setCustom('')
    }
  }, [date])

  const list = recipes.filter((r) => r.visibility === 'shared' && (!q.trim() || r.title.includes(q.trim())))

  async function add(recipe_id: string | null, custom_title: string | null) {
    if (!date) return
    const sv = Math.min(50, Math.max(1, Number(servings) || 2))
    setBusy(true)
    try {
      await plan.addMany([{ plan_date: date, meal, recipe_id, custom_title, servings: sv }])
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
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜尋食譜" className="min-w-0 flex-1 bg-transparent py-2.5 focus:outline-none" aria-label="搜尋食譜" />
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
          <div className="flex-1">
            <Field label="或直接輸入（不在食譜庫裡的）" value={custom} onChange={(e) => setCustom(e.target.value)} maxLength={80} placeholder="例如：外食、回家吃" />
          </div>
          <Button disabled={!custom.trim()} loading={busy} onClick={() => void add(null, custom.trim())}>
            加入
          </Button>
        </div>
      </div>
    </Modal>
  )
}

/* ---------------- 依預算排菜單 ---------------- */

interface PlannedMeal {
  date: string
  meal: Meal
  dishes: PlanProposal[]
  groups: Set<FoodGroup>
}
interface PlanResult {
  proposals: PlanProposal[]
  byMeal: PlannedMeal[]
  total: number
  unfilledCount: number
  noSide: number
  /** 家裡的食材：有沒有排到、食譜庫裡哪些菜用得到 */
  home: { name: string; planned: boolean; canCook: string[] }[]
}

/** 這一餐有沒有蛋白質、蔬菜、澱粉；沒有澱粉就提醒煮飯 */
function MealBalance({ groups }: { groups: Set<FoodGroup> }) {
  return (
    <p className="flex flex-wrap gap-x-2.5 text-xs">
      {FOOD_GROUPS.map(({ value, label }) =>
        groups.has(value) ? (
          <span key={value} className="inline-flex items-center gap-0.5 text-ink/60">
            <Check className="size-3" /> {label}
          </span>
        ) : value === 'starch' ? (
          <span key={value} className="text-ink/60">＋配飯</span>
        ) : (
          <span key={value} className="font-medium text-clay">少{label}</span>
        ),
      )}
    </p>
  )
}

function BudgetPlanner({ open, start, recipesApi, plan, onClose }: { open: boolean; start: string; recipesApi: RecipesApi; plan: MealPlanApi; onClose: () => void }) {
  const toast = useToast()
  const [budget, setBudget] = useState(() => {
    try {
      return localStorage.getItem('aoa.weekBudget') ?? '3000'
    } catch {
      return '3000'
    }
  })
  const [meals, setMeals] = useState<Meal[]>(['dinner'])
  const [servings, setServings] = useState('2')
  const [result, setResult] = useState<PlanResult | null>(null)
  const [saving, setSaving] = useState(false)
  const [withSides, setWithSides] = useState(true)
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

  async function generate() {
    const b = Number(budget)
    if (!Number.isFinite(b) || b <= 0) return toast('請輸入預算金額。', 'error')
    try {
      localStorage.setItem('aoa.weekBudget', String(b))
    } catch {
      /* ignore */
    }
    const days = weekDays(start).filter((d) => d >= today)
    const slots = days.flatMap((d) => meals.filter((m) => !plan.items.some((i) => i.plan_date === d && i.meal === m)).map((m) => ({ date: d, meal: m })))
    // 已經排好的花費先扣掉
    const spent = plan.items.reduce((t, i) => {
      const r = recipesApi.recipes.find((x) => x.id === i.recipe_id)
      return t + (r ? costFor(r, i.servings) : 0)
    }, 0)
    const sv = Math.min(50, Math.max(1, Number(servings) || 2))

    // 打了字還沒按「加入」，也一起算
    const home = newItem.trim() ? addItems() : pantry
    const shared = recipesApi.recipes.filter((r) => r.visibility === 'shared')
    const usedBy = new Map<string, string[]>()
    const groups = new Map<string, Set<FoodGroup>>()
    setWorking(true)
    try {
      const ings = (ingredients.current ??= await fetchIngredientsFor(shared.map((r) => r.id)))
      for (const r of shared) {
        const mine = ings.filter((g) => g.recipe_id === r.id).map((g) => g.name)
        const uses = home.filter((x) => (mine.length ? mine.some((g) => pantryMatches(x, g)) : pantryInTitle(x, r.title)))
        if (uses.length) usedBy.set(r.id, uses)
        groups.set(r.id, recipeFoodGroups(r, mine))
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
      { pantry: { items: home, usedBy }, withSides, groupsOf },
    )
    const covered = new Set([
      ...res.proposals.flatMap((p) => p.uses),
      ...plan.items.filter((i) => i.recipe_id && i.plan_date >= today).flatMap((i) => usedBy.get(i.recipe_id!) ?? []),
    ])
    // 同一餐的菜放一起，看蛋白質、蔬菜、澱粉有沒有都吃到
    const byMeal: PlannedMeal[] = []
    for (const p of res.proposals) {
      const last = byMeal[byMeal.length - 1]
      if (last && last.date === p.date && last.meal === p.meal) last.dishes.push(p)
      else byMeal.push({ date: p.date, meal: p.meal, dishes: [p], groups: new Set() })
    }
    for (const m of byMeal) m.dishes.forEach((p) => groupsOf(p.recipe.id).forEach((g) => m.groups.add(g)))
    setResult({
      proposals: res.proposals,
      byMeal,
      total: res.total + spent,
      unfilledCount: res.unfilled.length,
      noSide: res.noSide,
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
      toast(`已排好 ${result.proposals.filter((p) => !p.side).length} 餐`)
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
            <div className="grid grid-cols-2 gap-3">
              <Field label="這週的食物預算（NT$）" inputMode="numeric" value={budget} onChange={(e) => setBudget(e.target.value.replace(/\D/g, ''))} hint="每月 13,000 約等於每週 3,000" />
              <Field label="每餐幾人份" inputMode="numeric" value={servings} onChange={(e) => setServings(e.target.value.replace(/\D/g, ''))} />
            </div>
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
                  <span className="text-sm">午餐、晚餐一道正餐＋一道配菜</span>
                </label>
              )}
              <p className="mt-2 text-xs text-ink/65">
                只會填今天之後還空著的餐；已經排好的不會動。配菜會從「配菜」和「湯品」挑。評分高的菜優先，同一道一週最多兩次、不會連續兩天。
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
                這週合計約 <span className="font-sans font-semibold tabular-nums text-xl">{money(result.total)}</span> / {money(Number(budget))}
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
                      {m.dishes.map((p) => (
                        <div key={p.recipe.id} className="flex items-start gap-3">
                          <span className="min-w-0 flex-1">
                            {p.recipe.title}
                            {p.uses.length > 0 && <span className="ml-1.5 text-xs text-olive">用到 {p.uses.join('、')}</span>}
                          </span>
                          <span className="tabular-nums text-ink/72">{money(p.cost)}</span>
                        </div>
                      ))}
                      {m.meal !== 'breakfast' && <MealBalance groups={m.groups} />}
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
            {result.home.length > 0 && (
              <div className="mt-4 rounded-lg bg-cream px-3.5 py-3 text-sm">
                <p className="font-medium">
                  家裡的食材，這週用得到 {result.home.filter((h) => h.planned).length} / {result.home.length} 樣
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

function GroceryBuilder({ open, recipes, plan, onClose }: { open: boolean; recipes: Recipe[]; plan: MealPlanApi; onClose: () => void }) {
  const { household } = useHousehold()
  const shop = useShopping(open ? household?.id : undefined)
  const toast = useToast()
  const [lines, setLines] = useState<GroceryLine[] | null>(null)
  const [pick, setPick] = useState<Set<string>>(new Set())
  const [err, setErr] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const fromDate = todayISO()
  const items = plan.items.filter((i) => i.recipe_id && i.plan_date >= fromDate)

  useEffect(() => {
    if (!open) return
    setLines(null)
    setErr(null)
    const ids = [...new Set(items.map((i) => i.recipe_id!))]
    fetchIngredientsFor(ids)
      .then((ings) => {
        const parts = items.map((i) => {
          const r = recipes.find((x) => x.id === i.recipe_id)
          return { recipeTitle: r?.title ?? '', scale: r ? i.servings / r.servings : 1, ingredients: ings.filter((g) => g.recipe_id === i.recipe_id) }
        })
        setLines(mergeIngredients(parts))
      })
      .catch((e) => setErr(toMessage(e)))
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  // 排菜單時填過「家裡有的食材」：先不勾
  const pantry = useMemo(() => (open ? loadPantry() : []), [open])
  const atHome = (name: string) => pantry.some((x) => pantryMatches(x, name))
  // 清單上已經有、還沒買的，預設不勾
  const onList = useMemo(() => new Set(shop.items.filter((i) => !i.is_bought).map((i) => i.name.trim().toLowerCase())), [shop.items])
  useEffect(() => {
    if (lines) setPick(new Set(lines.filter((l) => !onList.has(l.name.toLowerCase()) && !pantry.some((x) => pantryMatches(x, l.name))).map((l) => l.key)))
  }, [lines, onList, pantry])

  async function add() {
    if (!lines) return
    const rows = lines
      .filter((l) => pick.has(l.key))
      .map((l) => ({ name: l.name.slice(0, 80), quantity: fmtQty(l.quantity, l.unit).slice(0, 20) || null, category: 'groceries' as const, notes: `菜單：${l.from.join('、')}`.slice(0, 200) }))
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
          <span className="text-sm text-ink/70">已選 {pick.size} 項</span>
          <Button onClick={() => void add()} loading={saving} disabled={!lines || pick.size === 0}>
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
        <p className="text-sm text-ink/70">今天之後的菜單裡沒有填食材的食譜。可以先排菜，或到食譜裡補上食材。</p>
      ) : (
        <>
          <p className="mb-3 text-xs text-ink/65">依今天之後的菜單和份量合併，同樣的食材已經加總。{lines.some((l) => atHome(l.name)) ? '標「家裡有」的先不勾，不夠的話再勾起來。' : '家裡已經有的，取消勾選就好。'}</p>
          <ul className="divide-y divide-ink/10 border-y hairline">
            {lines.map((l) => (
              <li key={l.key}>
                <label className="flex min-h-12 cursor-pointer items-center gap-3 py-2">
                  <input
                    type="checkbox"
                    className="size-5 accent-olive"
                    checked={pick.has(l.key)}
                    onChange={() => setPick((s) => (s.has(l.key) ? new Set([...s].filter((x) => x !== l.key)) : new Set(s).add(l.key)))}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[0.9375rem]">
                      {l.name}
                      {onList.has(l.name.toLowerCase()) ? (
                        <span className="ml-1.5 text-xs text-olive">（清單上已經有）</span>
                      ) : (
                        atHome(l.name) && <span className="ml-1.5 text-xs text-olive">（家裡有）</span>
                      )}
                    </span>
                    <span className="block truncate text-xs text-ink/60">{l.from.join('、')}</span>
                  </span>
                  <span className="shrink-0 text-sm tabular-nums text-ink/80">{fmtQty(l.quantity, l.unit)}</span>
                </label>
              </li>
            ))}
          </ul>
        </>
      )}
    </Modal>
  )
}

/* ---------------- 本週菜單 ---------------- */

function WeekPlan({ recipesApi }: { recipesApi: RecipesApi }) {
  const { household } = useHousehold()
  const toast = useToast()
  const [start, setStart] = useState(() => weekStart())
  const plan = useMealPlan(household?.id, start)
  const [slotDate, setSlotDate] = useState<string | null>(null)
  const [budgetOpen, setBudgetOpen] = useState(false)
  const [groceryOpen, setGroceryOpen] = useState(false)
  const [viewing, setViewing] = useState<Recipe | null>(null)
  const [editing, setEditing] = useState<Recipe | null>(null)
  const today = todayISO()

  const recipeOf = (id: string | null) => recipesApi.recipes.find((r) => r.id === id)
  const weekCost = plan.items.reduce((t, i) => {
    const r = recipeOf(i.recipe_id)
    return t + (r ? costFor(r, i.servings) : 0)
  }, 0)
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
          <button type="button" onClick={() => setStart((s) => addDaysISO(s, -7))} className="grid size-10 place-items-center rounded-full hover:bg-ink/5" aria-label="上一週">
            <ChevronLeft className="size-5" />
          </button>
          <p className="text-center text-[0.9375rem] font-medium">
            {formatShort(start).split('（')[0]} – {formatShort(addDaysISO(start, 6)).split('（')[0]}
          </p>
          <button type="button" onClick={() => setStart((s) => addDaysISO(s, 7))} className="grid size-10 place-items-center rounded-full hover:bg-ink/5" aria-label="下一週">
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
        <Button variant="secondary" onClick={() => setGroceryOpen(true)} disabled={!plan.items.some((i) => i.recipe_id)}>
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
            const isSide = (id: string | null) => {
              const r = recipeOf(id)
              return Number(!!r && isSideDish(r))
            }
            const dayItems = plan.items.filter((i) => i.plan_date === d).sort((a, b) => order[a.meal] - order[b.meal] || isSide(a.recipe_id) - isSide(b.recipe_id))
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
                    const sameMeal = n > 0 && dayItems[n - 1].meal === i.meal
                    const lastOfMeal = dayItems[n + 1]?.meal !== i.meal
                    const less = lastOfMeal && i.meal !== 'breakfast' && d >= today && planIngs.length ? lacking(dayItems.filter((x) => x.meal === i.meal)) : []
                    return (
                      <div key={i.id}>
                        <div className="flex items-center gap-2">
                          <span className="w-9 shrink-0 text-xs text-ink/65">{sameMeal ? <span className="sr-only">{mealLabel(i.meal)}</span> : mealLabel(i.meal)}</span>
                          <button type="button" disabled={!r} onClick={() => r && setViewing(r)} className="min-w-0 flex-1 truncate text-left text-[0.9375rem] disabled:cursor-default">
                            {r ? r.title : i.custom_title}
                            {i.servings !== 2 && <span className="ml-1 text-xs text-ink/60">{i.servings} 人份</span>}
                          </button>
                          {r?.est_cost != null && <span className="text-xs tabular-nums text-ink/60">{money(costFor(r, i.servings))}</span>}
                          <button
                            type="button"
                            onClick={() => void plan.remove(i.id).catch((e) => toast(toMessage(e), 'error'))}
                            className="grid size-8 shrink-0 place-items-center rounded-full text-ink/50 hover:text-clay"
                            aria-label="從菜單移除"
                          >
                            <X className="size-4" />
                          </button>
                        </div>
                        {less.length > 0 && <p className="pl-11 text-xs text-clay">這餐少了{less.join('、')}</p>}
                      </div>
                    )
                  })}
                  <button type="button" onClick={() => setSlotDate(d)} className="inline-flex min-h-8 items-center gap-1 text-sm text-olive/80 hover:text-olive">
                    <Plus className="size-3.5" /> {dayItems.length ? '再加一道' : '加一餐'}
                  </button>
                </div>
              </li>
            )
          })}
        </ol>
      )}

      <SlotPicker date={slotDate} recipes={recipesApi.recipes} plan={plan} onClose={() => setSlotDate(null)} />
      <BudgetPlanner open={budgetOpen} start={start} recipesApi={recipesApi} plan={plan} onClose={() => setBudgetOpen(false)} />
      <GroceryBuilder open={groceryOpen} recipes={recipesApi.recipes} plan={plan} onClose={() => setGroceryOpen(false)} />
      <RecipeDetail
        recipe={viewing}
        api={recipesApi}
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

function RecipeLibrary({ api }: { api: RecipesApi }) {
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<string>('all')
  const [viewing, setViewing] = useState<Recipe | null>(null)
  const [editing, setEditing] = useState<Recipe | null>(null)
  const [creating, setCreating] = useState(false)

  const list = api.recipes.filter((r) => (cat === 'all' || recipeCategories(r).includes(cat)) && (!q.trim() || r.title.includes(q.trim())))

  return (
    <section aria-label="食譜庫">
      <div className="mb-3 flex items-center gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-ink/15 bg-paper px-3 focus-within:border-olive">
          <Search className="size-4 text-ink/55" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜尋食譜" className="min-w-0 flex-1 bg-transparent py-2.5 focus:outline-none" aria-label="搜尋食譜" />
        </div>
        <Button className="min-h-11 shrink-0 px-4" onClick={() => setCreating(true)}>
          <Plus className="size-4" /> 新增
        </Button>
      </div>
      <div className="-mx-5 mb-4 flex gap-1.5 overflow-x-auto px-5 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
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
          {list.map((r) => {
            const avg = api.avgRating(r.id)
            const mins = (r.prep_minutes ?? 0) + (r.cook_minutes ?? 0)
            return (
              <li key={r.id}>
                <button type="button" onClick={() => setViewing(r)} className="block h-full w-full rounded-xl border border-ink/10 bg-paper p-4 text-left hover:border-olive/40">
                  <p className="text-xs text-ink/65">{recipeCategoryLabel(r)}</p>
                  <p className="mt-0.5 text-[1.0625rem] font-medium">{r.title}</p>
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
                    {r.est_cost != null && <span>{money(r.est_cost)} / {r.servings} 人份</span>}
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
  return (
    <div>
      <h1 className="sr-only">料理</h1>
      <div className="mb-6">
        <Segmented<Tab>
          label="料理"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'plan', label: '本週菜單' },
            { value: 'recipes', label: `食譜庫${recipesApi.recipes.length ? `（${recipesApi.recipes.length}）` : ''}` },
            { value: 'nutrition', label: '營養標準' },
          ]}
        />
      </div>
      <div hidden={tab !== 'plan'}>
        <WeekPlan recipesApi={recipesApi} />
      </div>
      <div hidden={tab !== 'recipes'}>
        <RecipeLibrary api={recipesApi} />
      </div>
      {tab === 'nutrition' && <NutritionTab />}
    </div>
  )
}
