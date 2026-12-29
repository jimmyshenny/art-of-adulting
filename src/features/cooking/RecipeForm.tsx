import { useEffect, useState, type FormEvent } from 'react'
import { ArrowDown, ArrowUp, Lock, Plus, Trash2, Users, X } from 'lucide-react'
import { Button, ConfirmDialog, Field, LoadingBlock, Modal, Segmented, SelectField, TextArea, cx } from '../../components/ui'
import { useToast } from '../../components/Toast'
import { useAuth } from '../../context/AuthContext'
import { useHousehold } from '../../context/HouseholdContext'
import { toMessage } from '../../lib/errors'
import { allItems } from '../../lib/categories'
import { COMMON_TOOLS, DIFFICULTIES, HEATS, MAX_RECIPE_CATEGORIES, MAX_TOOLS, recipeCategories, type Difficulty, type Heat, type Recipe, type RecipeCategory } from '../../lib/cooking'
import { FOOD_GROUPS, recipeFoodGroups, type FoodGroup } from '../../lib/foodGroups'
import { portionText, recipePortions } from '../../lib/portions'
import { stepKinds, type StepKind } from '../../lib/cookFlow'
import { CUISINES, cuisineOf, isSalty, type Cuisine } from '../../lib/flavor'
import { PAIR_OPTIONS, pairOf, type Pair } from '../../lib/pairing'
import type { Visibility } from '../../lib/types'
import { fetchRecipeDetail, type RecipesApi } from './useCooking'

interface IngRow {
  name: string
  quantity: string
  unit: string
  note: string
}
interface StepRow {
  body: string
  heat: Heat | ''
  minutes: string
  tip: string
  kind: StepKind | ''
}
const emptyIng = (): IngRow => ({ name: '', quantity: '', unit: '', note: '' })
const emptyStep = (): StepRow => ({ body: '', heat: '', minutes: '', tip: '', kind: '' })

const num = (s: string, max: number): number | null => {
  if (!s.trim()) return null
  const n = Number(s)
  return Number.isFinite(n) && n >= 0 && n <= max ? n : NaN
}

const small = 'w-full rounded-md border border-ink/15 bg-paper px-2.5 py-2 placeholder:text-ink/45 focus:border-olive focus:outline-none'

function move<T>(list: T[], i: number, d: -1 | 1): T[] {
  const j = i + d
  if (j < 0 || j >= list.length) return list
  const next = [...list]
  ;[next[i], next[j]] = [next[j], next[i]]
  return next
}

export function RecipeForm({ open, recipe, api, onClose, onSaved }: { open: boolean; recipe: Recipe | null; api: RecipesApi; onClose: () => void; onSaved?: (id: string) => void }) {
  const { user } = useAuth()
  const { nameOf } = useHousehold()
  const toast = useToast()
  const [title, setTitle] = useState('')
  const [cats, setCats] = useState<string[]>(['dinner'])
  const [difficulty, setDifficulty] = useState<Difficulty>('medium')
  const [servings, setServings] = useState('2')
  const [prep, setPrep] = useState('')
  const [cook, setCook] = useState('')
  const [wait, setWait] = useState('')
  const [cost, setCost] = useState('')
  const [visibility, setVisibility] = useState<Visibility>('shared')
  const [ings, setIngs] = useState<IngRow[]>([emptyIng()])
  const [steps, setSteps] = useState<StepRow[]>([emptyStep()])
  const [kindReady, setKindReady] = useState(true)
  const [tips, setTips] = useState('')
  const [notes, setNotes] = useState('')
  const [url, setUrl] = useState('')
  const [tools, setTools] = useState<string[]>([])
  const [newTool, setNewTool] = useState('')
  /** null＝從食材自動判斷 */
  const [groups, setGroups] = useState<FoodGroup[] | null>(null)
  const [cuisine, setCuisine] = useState<Cuisine | null>(null)
  const [salty, setSalty] = useState<boolean | null>(null)
  /** 配飯還是配麵；null＝自動判斷 */
  const [pair, setPair] = useState<Pair | 'none' | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [confirmDel, setConfirmDel] = useState(false)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    if (!open) return
    setErr(null)
    setTitle(recipe?.title ?? '')
    setCats(recipe ? recipeCategories(recipe) : ['dinner'])
    setDifficulty(recipe?.difficulty ?? 'medium')
    setServings(String(recipe?.servings ?? 2))
    setPrep(recipe?.prep_minutes != null ? String(recipe.prep_minutes) : '')
    setCook(recipe?.cook_minutes != null ? String(recipe.cook_minutes) : '')
    setWait(recipe?.wait_note ?? '')
    setCost(recipe?.est_cost != null ? String(recipe.est_cost) : '')
    setVisibility(recipe?.visibility ?? 'shared')
    setTips(recipe?.tips ?? '')
    setNotes(recipe?.notes ?? '')
    setUrl(recipe?.source_url ?? '')
    setTools(recipe?.tools ?? [])
    setGroups(recipe?.food_groups ?? null)
    setCuisine(recipe?.cuisine ?? null)
    setSalty(recipe?.is_salty ?? null)
    setPair(recipe?.pair_with ?? null)
    setNewTool('')
    setIngs([emptyIng()])
    setSteps([emptyStep()])
    if (recipe) {
      setLoadingDetail(true)
      fetchRecipeDetail(recipe.id)
        .then((d) => {
          setIngs(d.ingredients.length ? d.ingredients.map((g) => ({ name: g.name, quantity: g.quantity != null ? String(g.quantity) : '', unit: g.unit ?? '', note: g.note ?? '' })) : [emptyIng()])
          setSteps(d.steps.length ? d.steps.map((s) => ({ body: s.body, heat: s.heat ?? '', minutes: s.minutes != null ? String(s.minutes) : '', tip: s.tip ?? '', kind: s.kind ?? '' })) : [emptyStep()])
          setKindReady(d.stepKindReady)
        })
        .catch((e) => setErr(toMessage(e)))
        .finally(() => setLoadingDetail(false))
    }
  }, [open, recipe])

  // 分類選項：沒隱藏的，加上這道菜正在用的
  const catOptions = allItems('recipe').filter((c) => !c.hidden || cats.includes(c.value))
  const toggleCat = (c: string) => {
    if (!api.multiCatReady) return setCats([c]) // 還沒跑 phase14：維持單選
    if (cats.includes(c)) return cats.length === 1 ? toast('至少要選一個分類', 'error') : setCats(cats.filter((x) => x !== c))
    if (cats.length >= MAX_RECIPE_CATEGORIES) return toast(`最多選 ${MAX_RECIPE_CATEGORIES} 個分類`, 'error')
    setCats([...cats, c])
  }

  const toggleTool = (t: string) => {
    if (tools.includes(t)) return setTools(tools.filter((x) => x !== t))
    if (tools.length >= MAX_TOOLS) return toast(`最多選 ${MAX_TOOLS} 種器具`, 'error')
    setTools([...tools, t])
  }
  const addTool = () => {
    const t = newTool.trim().slice(0, 15)
    if (!t) return
    if (!tools.includes(t)) toggleTool(t)
    setNewTool('')
  }

  const shownGroups = recipeFoodGroups({ title, food_groups: groups }, ings.map((g) => g.name))
  const toggleGroup = (g: FoodGroup) => setGroups(FOOD_GROUPS.map((x) => x.value).filter((x) => (x === g ? !shownGroups.has(x) : shownGroups.has(x))))

  const like = { title, servings: Number(servings) || 2, cuisine, is_salty: salty }
  const sideOnly = !cats.includes('dinner') && (cats.includes('side') || cats.includes('soup'))
  const shownCuisine = cuisineOf(like, ings.map((g) => g.name), sideOnly)
  const shownSalty = isSalty(like, ings.map((g) => ({ name: g.name, quantity: g.quantity.trim() ? Number(g.quantity) || null : null, unit: g.unit })))

  // 早餐、配菜、湯、甜點不用配飯
  const needPair = pair !== null || cats.some((c) => !['breakfast', 'side', 'soup', 'dessert'].includes(c))
  const shownPair =
    pair ??
    pairOf(
      { ...like, category: cats[0], extra_categories: cats.slice(1), tips, notes, pair_with: null } as Recipe,
      ings.filter((g) => g.name.trim()).map((g) => ({ name: g.name, quantity: g.quantity.trim() ? Number(g.quantity) || null : null, unit: g.unit })),
    ) ??
    'none'

  // 份量：填食材的時候馬上算給你看
  const estimate = recipePortions(like, ings.filter((g) => g.name.trim()).map((g) => ({ name: g.name, quantity: g.quantity.trim() && !Number.isNaN(Number(g.quantity)) ? Number(g.quantity) : null, unit: g.unit })))
  const perPerson = portionText(estimate.total, like.servings)

  const kinds = stepKinds(steps.map((s) => ({ body: s.body, heat: s.heat || null, kind: s.kind || null })))

  const isOwner = !recipe || recipe.owner_id === user?.id

  async function submit(e: FormEvent) {
    e.preventDefault()
    const t = title.trim()
    if (!t || t.length > 80) return setErr('請輸入料理名稱（最多 80 個字）。')
    const sv = num(servings, 50)
    const pm = num(prep, 1440)
    const cm = num(cook, 1440)
    const ec = num(cost, 100000)
    if (!sv || Number.isNaN(sv) || sv < 1) return setErr('份量請填 1–50 人份。')
    if ([pm, cm, ec].some((x) => Number.isNaN(x))) return setErr('時間或花費的數字不正確。')
    if (url && !/^https?:\/\//i.test(url.trim())) return setErr('來源網址要以 http:// 或 https:// 開頭。')

    const ingredients = ings
      .filter((g) => g.name.trim())
      .map((g, i) => ({ position: i, name: g.name.trim().slice(0, 60), quantity: g.quantity.trim() ? Number(g.quantity) : null, unit: g.unit.trim().slice(0, 10) || null, note: g.note.trim().slice(0, 60) || null }))
    if (ingredients.some((g) => g.quantity !== null && (!Number.isFinite(g.quantity) || g.quantity <= 0))) return setErr('食材的數量要是大於 0 的數字（例如 2 或 0.5）。')
    const stepList = steps
      .filter((s) => s.body.trim())
      .map((s, i) => ({ position: i, body: s.body.trim().slice(0, 600), heat: (s.heat || null) as Heat | null, minutes: s.minutes.trim() ? Math.round(Number(s.minutes)) : null, tip: s.tip.trim().slice(0, 200) || null, kind: s.kind || null }))
    if (stepList.some((s) => s.minutes !== null && (!Number.isFinite(s.minutes) || s.minutes < 0))) return setErr('步驟的時間要是數字（分鐘）。')

    const orderedCats = [...cats].sort((a, b) => catOptions.findIndex((c) => c.value === a) - catOptions.findIndex((c) => c.value === b))
    // 打了字但忘記按「加入」的器具也一起存
    const typed = newTool.trim().slice(0, 15)
    const toolList = typed && !tools.includes(typed) && tools.length < MAX_TOOLS ? [...tools, typed] : tools

    setSaving(true)
    setErr(null)
    try {
      const id = await api.save(
        recipe?.id ?? null,
        {
          visibility,
          title: t,
          category: orderedCats[0] as RecipeCategory,
          extra_categories: orderedCats.slice(1),
          difficulty,
          servings: sv,
          prep_minutes: pm,
          cook_minutes: cm,
          wait_note: wait.trim() || null,
          est_cost: ec,
          tips: tips.trim() || null,
          notes: notes.trim() || null,
          source_url: url.trim() || null,
          tools: toolList,
          food_groups: groups,
          cuisine,
          is_salty: salty,
          pair_with: pair,
        },
        ingredients,
        stepList,
        isOwner,
      )
      toast(recipe ? '食譜已更新' : '新食譜加好了')
      onSaved?.(id)
      onClose()
    } catch (e2) {
      setErr(toMessage(e2)) // 保留輸入內容
    } finally {
      setSaving(false)
    }
  }

  async function doDelete() {
    if (!recipe) return
    setDeleting(true)
    try {
      await api.remove(recipe.id)
      toast('已刪除食譜')
      setConfirmDel(false)
      onClose()
    } catch (e2) {
      toast(toMessage(e2), 'error')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <Modal
        open={open && !confirmDel}
        onClose={onClose}
        eyebrow={recipe ? 'Edit recipe' : 'New recipe'}
        title={recipe ? '編輯食譜' : '新增食譜'}
        footer={
          <div className="flex items-center justify-between gap-2">
            {recipe ? (
              <Button variant="ghost" className="px-3 text-clay hover:bg-clay/10" onClick={() => setConfirmDel(true)}>
                <Trash2 className="size-4" /> 刪除
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button variant="secondary" onClick={onClose} disabled={saving}>
                取消
              </Button>
              <Button type="submit" form="recipe-form" loading={saving} disabled={loadingDetail}>
                儲存
              </Button>
            </div>
          </div>
        }
      >
        {loadingDetail ? (
          <LoadingBlock />
        ) : (
          <form id="recipe-form" onSubmit={submit} className="space-y-6" noValidate>
            <Field label="料理名稱" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} autoFocus={!recipe} placeholder="例如：番茄炒蛋" />
            <div>
              <p className="mb-2 text-sm font-medium text-ink/80">分類{api.multiCatReady && <span className="ml-1.5 text-xs font-normal text-ink/60">可以選多個</span>}</p>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="分類">
                {catOptions.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => toggleCat(c.value)}
                    aria-pressed={cats.includes(c.value)}
                    className={cx('min-h-9 rounded-full border px-3 text-[0.8125rem]', cats.includes(c.value) ? 'border-olive bg-olive text-cream' : 'border-ink/15 bg-paper text-ink/75')}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              {cats.includes('meal_prep') && <p className="mt-1.5 text-xs text-ink/65">「備餐」是可以一次多煮、冰起來分幾天吃的菜。</p>}
            </div>
            {needPair && (
              <div>
                <p className="mb-2 text-sm font-medium text-ink/80">配飯還是配麵</p>
                {api.pairReady ? (
                  <>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="配飯還是配麵">
                      {PAIR_OPTIONS.map(({ value, label }) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => setPair(value)}
                          aria-pressed={shownPair === value}
                          className={cx('min-h-9 rounded-full border px-3 text-[0.8125rem]', shownPair === value ? 'border-olive bg-olive text-cream' : 'border-ink/15 bg-paper text-ink/75')}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <p className="mt-1.5 text-xs text-ink/65">
                      {pair ? (
                        <>
                          這是自己選的。
                          <button type="button" onClick={() => setPair(null)} className="text-olive underline underline-offset-2">
                            改回自動判斷
                          </button>
                        </>
                      ) : (
                        '會自動判斷，不對的話點一下就能改。菜單上會照這個寫。'
                      )}
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-ink/65">要先把新版的 recipes.sql 貼到 Supabase 執行一次，這裡才能選。</p>
                )}
              </div>
            )}
            {api.toolsReady && (
              <div>
                <p className="mb-2 text-sm font-medium text-ink/80">使用器具</p>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="使用器具">
                  {[...COMMON_TOOLS, ...tools.filter((t) => !COMMON_TOOLS.includes(t))].map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => toggleTool(t)}
                      aria-pressed={tools.includes(t)}
                      className={cx('min-h-9 rounded-full border px-3 text-[0.8125rem]', tools.includes(t) ? 'border-olive bg-olive text-cream' : 'border-ink/15 bg-paper text-ink/75')}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                <div className="mt-2 flex gap-2">
                  <input
                    className={small}
                    value={newTool}
                    onChange={(e) => setNewTool(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
                      e.preventDefault()
                      addTool()
                    }}
                    placeholder="其他器具，例如 鑄鐵鍋"
                    maxLength={15}
                    aria-label="其他器具"
                  />
                  <Button variant="secondary" className="shrink-0 px-4" onClick={addTool} disabled={!newTool.trim()}>
                    加入
                  </Button>
                </div>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <SelectField label="難度" value={difficulty} onChange={(v) => setDifficulty(v as Difficulty)} options={DIFFICULTIES} />
              <Field label="份量（人）" inputMode="numeric" value={servings} onChange={(e) => setServings(e.target.value.replace(/\D/g, ''))} />
              <Field label="準備（分）" inputMode="numeric" value={prep} onChange={(e) => setPrep(e.target.value.replace(/\D/g, ''))} />
              <Field label="烹調（分）" inputMode="numeric" value={cook} onChange={(e) => setCook(e.target.value.replace(/\D/g, ''))} />
            </div>
            {api.waitReady && <Field label="另外要等（選填）" value={wait} onChange={(e) => setWait(e.target.value)} maxLength={30} placeholder="例如：醃 3 小時、冰一晚" hint="醃、冷藏、放涼這種不用顧的時間，不會加進上面的分鐘數。" />}
            <Field
              label="大約花費（NT$，這個份量）"
              inputMode="numeric"
              value={cost}
              onChange={(e) => setCost(e.target.value.replace(/\D/g, ''))}
              hint="用來「依預算排菜單」。不確定可以先估，之後照實際花費修改。"
            />

            {/* 食材 */}
            <div>
              <p className="mb-2 text-sm font-medium text-ink/80">食材</p>
              <div className="space-y-2">
                {ings.map((g, i) => (
                  <div key={i} className="grid grid-cols-[minmax(0,1fr)_4rem_3.5rem_auto] items-center gap-1.5">
                    <input className={small} value={g.name} onChange={(e) => setIngs((l) => l.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder="食材" maxLength={60} aria-label={`第 ${i + 1} 項食材名稱`} />
                    <input className={small} value={g.quantity} inputMode="decimal" onChange={(e) => setIngs((l) => l.map((x, j) => (j === i ? { ...x, quantity: e.target.value.replace(/[^\d.]/g, '') } : x)))} placeholder="數量" aria-label="數量" />
                    <input className={small} value={g.unit} onChange={(e) => setIngs((l) => l.map((x, j) => (j === i ? { ...x, unit: e.target.value } : x)))} placeholder="單位" maxLength={10} aria-label="單位" />
                    <button type="button" onClick={() => setIngs((l) => (l.length > 1 ? l.filter((_, j) => j !== i) : [emptyIng()]))} className="grid size-9 place-items-center rounded-full text-ink/55 hover:text-clay" aria-label="刪除這項食材">
                      <X className="size-4" />
                    </button>
                    <input
                      className="col-span-3 mb-1.5 h-9 w-full border-b border-ink/10 bg-transparent px-2.5 text-base text-ink/80 placeholder:text-sm placeholder:text-ink/45 focus:border-olive focus:outline-none"
                      value={g.note}
                      onChange={(e) => setIngs((l) => l.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)))}
                      placeholder="備註（選填，例如 切一口大小）"
                      maxLength={60}
                      aria-label={`第 ${i + 1} 項食材備註`}
                    />
                  </div>
                ))}
              </div>
              <Button variant="ghost" className="mt-2 min-h-9 px-3" onClick={() => setIngs((l) => [...l, emptyIng()])}>
                <Plus className="size-4" /> 加一項食材
              </Button>
              <p className="text-xs text-ink/60">數量和單位分開填（例如 2／顆、300／g），整理購買清單時才能自動加總。</p>
              {perPerson && (
                <p className="mt-2 rounded-lg bg-cream px-3 py-2 text-xs leading-relaxed text-ink/75">
                  自動估算，一人份大約：<span className="font-medium text-ink">{perPerson}</span>
                  {estimate.unsure.length > 0 && <span className="block text-ink/60">{[...new Set(estimate.unsure)].slice(0, 4).join('、')}沒寫數量，先用常見的量算，補上會更準。</span>}
                </p>
              )}
            </div>

            {/* 營養 */}
            {api.groupsReady && (
              <div>
                <p className="mb-2 text-sm font-medium text-ink/80">這道菜有</p>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="這道菜有">
                  {FOOD_GROUPS.map(({ value, label }) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => toggleGroup(value)}
                      aria-pressed={shownGroups.has(value)}
                      className={cx('min-h-9 rounded-full border px-3.5 text-[0.8125rem]', shownGroups.has(value) ? 'border-olive bg-olive text-cream' : 'border-ink/15 bg-paper text-ink/75')}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-xs text-ink/65">
                  {groups ? (
                    <>
                      這是自己選的。
                      <button type="button" onClick={() => setGroups(null)} className="text-olive underline underline-offset-2">
                        改回自動判斷
                      </button>
                    </>
                  ) : (
                    '會從食材自動判斷，不對的話點一下就能改。排菜單時會用來看每餐有沒有吃到。'
                  )}
                </p>
              </div>
            )}

            {/* 風格和鹹淡：排菜單時搭配菜用 */}
            {api.styleReady && (
              <div>
                <p className="mb-2 text-sm font-medium text-ink/80">風格和口味</p>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="料理風格">
                  {CUISINES.map(({ value, label }) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setCuisine(value)}
                      aria-pressed={shownCuisine === value}
                      className={cx('min-h-9 rounded-full border px-3.5 text-[0.8125rem]', shownCuisine === value ? 'border-olive bg-olive text-cream' : 'border-ink/15 bg-paper text-ink/75')}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <label className="mt-1.5 flex min-h-10 w-fit cursor-pointer items-center gap-2">
                  <input type="checkbox" className="size-4 accent-olive" checked={shownSalty} onChange={(e) => setSalty(e.target.checked)} />
                  <span className="text-sm">偏鹹（醬油、滷、醬燒）</span>
                </label>
                <p className="text-xs text-ink/65">
                  {cuisine !== null || salty !== null ? (
                    <>
                      這是自己選的。
                      <button type="button" onClick={() => (setCuisine(null), setSalty(null))} className="text-olive underline underline-offset-2">
                        改回自動判斷
                      </button>
                    </>
                  ) : (
                    '會自動判斷，不對的話點一下就能改。排菜單時，配菜會挑風格一樣的，而且一餐只排一道偏鹹的。'
                  )}
                </p>
              </div>
            )}

            {/* 步驟 */}
            <div>
              <p className="mb-2 text-sm font-medium text-ink/80">步驟</p>
              <ol className="space-y-3">
                {steps.map((s, i) => (
                  <li key={i} className="rounded-lg border border-ink/10 bg-paper/60 p-2.5">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="font-sans font-semibold tabular-nums text-lg text-wood">{i + 1}</span>
                      <div className="flex">
                        <button type="button" onClick={() => setSteps((l) => move(l, i, -1))} className="grid size-8 place-items-center text-ink/55 hover:text-ink" aria-label="上移">
                          <ArrowUp className="size-4" />
                        </button>
                        <button type="button" onClick={() => setSteps((l) => move(l, i, 1))} className="grid size-8 place-items-center text-ink/55 hover:text-ink" aria-label="下移">
                          <ArrowDown className="size-4" />
                        </button>
                        <button type="button" onClick={() => setSteps((l) => (l.length > 1 ? l.filter((_, j) => j !== i) : [emptyStep()]))} className="grid size-8 place-items-center text-ink/55 hover:text-clay" aria-label="刪除這個步驟">
                          <X className="size-4" />
                        </button>
                      </div>
                    </div>
                    <textarea className={`${small} min-h-16`} value={s.body} maxLength={600} onChange={(e) => setSteps((l) => l.map((x, j) => (j === i ? { ...x, body: e.target.value } : x)))} placeholder="這一步要做什麼" aria-label={`第 ${i + 1} 步`} />
                    {kindReady && s.body.trim() && (
                      <div className="mt-1.5 flex items-center gap-1.5" role="radiogroup" aria-label={`第 ${i + 1} 步是備料還是開始煮`}>
                        {(['prep', 'cook'] as const).map((k) => (
                          <button
                            key={k}
                            type="button"
                            role="radio"
                            aria-checked={kinds[i] === k}
                            onClick={() => setSteps((l) => l.map((x, j) => (j === i ? { ...x, kind: k } : x)))}
                            className={cx('min-h-9 rounded-full border px-3.5 text-sm', kinds[i] === k ? (k === 'prep' ? 'border-transparent bg-linen/60 font-medium text-ink' : 'border-transparent bg-olive font-medium text-cream') : 'border-ink/15 text-ink/70')}
                          >
                            {k === 'prep' ? '備料' : '開始煮'}
                          </button>
                        ))}
                        {!s.kind && <span className="text-xs text-ink/60">自動判斷，不對就點一下</span>}
                      </div>
                    )}
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                      <select className={small} value={s.heat} onChange={(e) => setSteps((l) => l.map((x, j) => (j === i ? { ...x, heat: e.target.value as Heat | '' } : x)))} aria-label="火候">
                        <option value="">火候（選填）</option>
                        {HEATS.map((h) => (
                          <option key={h.value} value={h.value}>
                            {h.label}
                          </option>
                        ))}
                      </select>
                      <input className={small} value={s.minutes} inputMode="numeric" onChange={(e) => setSteps((l) => l.map((x, j) => (j === i ? { ...x, minutes: e.target.value.replace(/\D/g, '') } : x)))} placeholder="幾分鐘（選填）" aria-label="時間" />
                    </div>
                    <input className={`${small} mt-1.5`} value={s.tip} maxLength={200} onChange={(e) => setSteps((l) => l.map((x, j) => (j === i ? { ...x, tip: e.target.value } : x)))} placeholder="小提醒，例如：蛋不要炒太老（選填）" aria-label="小提醒" />
                  </li>
                ))}
              </ol>
              <Button variant="ghost" className="mt-2 min-h-9 px-3" onClick={() => setSteps((l) => [...l, emptyStep()])}>
                <Plus className="size-4" /> 加一個步驟
              </Button>
            </div>

            <TextArea label="容易失敗的地方／料理技巧" value={tips} onChange={(e) => setTips(e.target.value)} maxLength={2000} placeholder="選填" />
            <TextArea label="備註" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} placeholder="選填" />
            <Field label="參考來源網址" value={url} onChange={(e) => setUrl(e.target.value)} maxLength={500} placeholder="https://（選填）" inputMode="url" />

            <div className="space-y-1.5">
              <p className="text-sm font-medium text-ink/80">誰看得到</p>
              <Segmented<Visibility>
                label="誰看得到"
                value={visibility}
                onChange={setVisibility}
                disabled={!isOwner}
                options={[
                  { value: 'shared', label: '共同', icon: <Users className="size-3.5" /> },
                  { value: 'personal', label: '只有我', icon: <Lock className="size-3.5" /> },
                ]}
              />
              <p className="text-xs text-ink/65">
                {!isOwner ? `由 ${nameOf(recipe?.owner_id)} 建立，只有建立者可以切換。` : '只有共同食譜可以排進每週菜單。'}
              </p>
            </div>

            {err && (
              <p className="rounded-lg bg-clay/5 px-3 py-2 text-sm text-clay" role="alert">
                {err}
              </p>
            )}
          </form>
        )}
      </Modal>
      <ConfirmDialog
        open={confirmDel}
        title="刪除這道食譜？"
        message={`「${recipe?.title ?? ''}」的食材、步驟、評分和料理紀錄都會一起刪除，排在菜單上的也會變成空白。`}
        confirmLabel="刪除"
        danger
        loading={deleting}
        onConfirm={doDelete}
        onCancel={() => setConfirmDel(false)}
      />
    </>
  )
}
