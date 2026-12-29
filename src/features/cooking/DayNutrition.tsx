import { useState } from 'react'
import { Check, ChevronRight, Plus } from 'lucide-react'
import { Modal, cx } from '../../components/ui'
import { useToast } from '../../components/Toast'
import { toMessage } from '../../lib/errors'
import { formatShort } from '../../lib/dates'
import { MEALS, isDrink, isSideDish, type Meal, type MealPlanItem, type Recipe } from '../../lib/cooking'
import { WATCH, customMeal, isExtraItem, shortOf, type DayCheck, type PortionsOf } from '../../lib/dayCheck'
import { styleMatch, type Cuisine } from '../../lib/flavor'
import type { NutritionTarget } from '../../lib/nutrition'
import { PORTIONS, dayNeed, fmtPortion, portionText, type Portion } from '../../lib/portions'
import { seasonFruits } from '../../lib/season'
import { spaced } from '../pet/lines'
import type { MealPlanApi } from './useCooking'

const mealLabel = (m: Meal) => MEALS.find((x) => x.value === m)?.label ?? ''
const info = (g: Portion) => PORTIONS.find((p) => p.value === g)!
const SHORT: Record<Portion, string> = { protein: '蛋白質', veg: '蔬菜', fruit: '水果', dairy: '乳品', starch: '飯' }

/** 每天菜單下面的四條小進度，點開看要加什麼 */
export function DayBars({ check, onOpen }: { check: DayCheck; onOpen: () => void }) {
  const short = WATCH.filter((g) => shortOf(check, g) > 0)
  const done = check.missing.length === 0 && check.unknown.length === 0
  return (
    <button type="button" onClick={onOpen} className="mt-1 block w-full rounded-lg bg-paper px-3 py-2.5 text-left" aria-label="看這天吃得夠不夠">
      <span className="grid grid-cols-4 gap-2.5">
        {WATCH.map((g) => {
          const pct = check.need[g] ? Math.min(100, (check.have[g] / check.need[g]) * 100) : 0
          const ok = !short.includes(g)
          return (
            <span key={g} className="block">
              <span className={cx('flex items-center gap-0.5 text-[0.6875rem]', ok ? 'text-olive' : 'text-ink/70')}>
                {SHORT[g]}
                {ok && <Check className="size-3" aria-label="夠了" />}
              </span>
              <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-ink/10">
                <span className={cx('block h-full rounded-full', ok ? 'bg-olive' : 'bg-sage/80')} style={{ width: `${Math.max(pct, pct > 0 ? 6 : 0)}%` }} />
              </span>
            </span>
          )
        })}
      </span>
      <span className="mt-2 flex items-center justify-between gap-2 text-xs">
        <span className={cx('min-w-0', done && short.length ? 'text-pretty font-medium text-ink/85' : 'text-ink/65')}>
          {short.length === 0
            ? '這天的份量夠了'
            : done
              ? `每人還少 ${short.map((g) => `${SHORT[g]} ${fmtPortion(shortOf(check, g), info(g).unit)}`).join('、')}`
              : `${check.missing.length ? `${check.missing.map(mealLabel).join('、')}還沒排` : `${check.unknown[0]}沒算進去`}，看還要吃什麼`}
        </span>
        <ChevronRight className="size-3.5 shrink-0 text-ink/45" aria-hidden />
      </span>
    </button>
  )
}

export function DayNutritionSheet({
  date,
  items,
  check,
  targets,
  nameOf,
  recipes,
  portionsOf,
  flavorOf,
  seasonOf,
  plan,
  onClose,
}: {
  date: string
  items: MealPlanItem[]
  check: DayCheck
  targets: NutritionTarget[]
  nameOf: (userId: string) => string
  recipes: Recipe[]
  portionsOf: PortionsOf
  flavorOf: (id: string) => { cuisine: Cuisine; salty: boolean }
  seasonOf: (id: string) => -1 | 0 | 1
  plan: MealPlanApi
  onClose: () => void
}) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const month = Number(date.slice(5, 7))
  const used = new Set(items.map((i) => i.recipe_id))
  const each = (r: Recipe, g: Portion) => (portionsOf(r.id)?.total[g] ?? 0) / r.servings

  /** 配菜加到哪一餐：排好的午餐、晚餐裡，這一類最少的那餐 */
  function mealFor(g: Portion): Meal {
    const open = (['dinner', 'lunch'] as Meal[]).filter((m) => !check.missing.includes(m))
    if (!open.length) return 'dinner'
    const has = (m: Meal) => items.filter((i) => i.meal === m).reduce((t, i) => t + (i.recipe_id ? (portionsOf(i.recipe_id)?.total[g] ?? 0) : 0), 0)
    return open.sort((a, b) => has(a) - has(b))[0]
  }
  /** 食譜庫裡補得到這一類的菜：搭這餐的風格、不要又是鹹的、當季優先 */
  function dishes(g: Portion): { r: Recipe; meal: Meal; n: number }[] {
    const drink = g === 'fruit' || g === 'dairy'
    const meal: Meal = drink ? 'breakfast' : mealFor(g)
    const mains = items.filter((i) => i.meal === meal && i.recipe_id).map((i) => flavorOf(i.recipe_id!))
    return recipes
      .filter((r) => r.visibility === 'shared' && !used.has(r.id) && (drink ? isDrink(r) : isSideDish(r) && !isDrink(r)) && each(r, g) >= (g === 'dairy' ? 0.5 : 0.9) && !(drink && seasonOf(r.id) < 0))
      .map((r) => {
        const f = flavorOf(r.id)
        const fit = mains.reduce((t, x) => t + styleMatch(x.cuisine, f.cuisine) - (x.salty && f.salty ? 8 : 0), 0)
        return { r, meal, n: each(r, g), score: fit + seasonOf(r.id) * 2 + Math.min(2, each(r, g)) * 0.5 }
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
  }

  async function add(meal: Meal, recipe: Recipe | null, custom: string | null) {
    setBusy(true)
    try {
      await plan.addMany([{ plan_date: date, meal, recipe_id: recipe?.id ?? null, custom_title: custom, servings: check.people }])
      toast(`${mealLabel(meal)}加了${recipe?.title ?? custom}`)
    } catch (e) {
      toast(toMessage(e), 'error')
    } finally {
      setBusy(false)
    }
  }
  const chip = (key: string, label: string, note: string, onClick: () => void) => (
    <button key={key} type="button" disabled={busy} onClick={onClick} className="flex min-h-10 items-center gap-1.5 rounded-full border border-ink/15 bg-cream px-3.5 text-left text-sm disabled:opacity-60">
      <Plus className="size-3.5 shrink-0 text-olive" aria-hidden />
      <span>
        {label}
        <span className="ml-1 text-xs text-ink/60">{note}</span>
      </span>
    </button>
  )

  /** 外食這種一整餐的，列出來是怎麼算的 */
  const outs = items.flatMap((i) => {
    const m = !i.recipe_id && !isExtraItem(i, undefined) ? customMeal(i, plan.learned) : null
    return m ? [{ i, m }] : []
  })
  const short = WATCH.filter((g) => shortOf(check, g) > 0)
  const fruits = seasonFruits(month).slice(0, 4)
  const rice = targets.map((t) => spaced(`${nameOf(t.user_id)}約 ${fmtPortion(dayNeed(t).starch / 3, '碗')}`))

  return (
    <Modal open onClose={onClose} eyebrow="Enough for the day" title={`${formatShort(date)} 吃得夠嗎`}>
      <div className="space-y-6">
        <div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b hairline text-xs text-ink/65">
                <th className="py-2 text-left font-normal">菜單裡有／一天要吃</th>
                {targets.map((t) => (
                  <th key={t.user_id} className="w-24 max-w-24 truncate py-2 pl-2 text-right font-normal">
                    {nameOf(t.user_id)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/10">
              {[...WATCH, 'starch' as const].map((g) => {
                const p = info(g)
                const ok = g !== 'starch' && !short.includes(g)
                return (
                  <tr key={g}>
                    <th scope="row" className="py-2.5 text-left font-normal">
                      {p.label}
                      {ok && <Check className="ml-1 inline size-3.5 text-olive" aria-label="夠了" />}
                    </th>
                    {targets.map((t) => {
                      const need = dayNeed(t)[g]
                      // 一起吃的菜，照兩個人各自的標準分
                      const have = check.need[g] ? (check.have[g] * need) / check.need[g] : 0
                      return (
                        <td key={t.user_id} className="whitespace-nowrap py-2.5 pl-2 text-right tabular-nums">
                          <span className={cx('font-medium', ok ? 'text-olive' : 'text-ink')}>{Math.round(have * 2) / 2}</span>
                          <span className="text-ink/60">
                            {' '}
                            / {need} {p.unit}
                          </span>
                        </td>
                      )
                    })}
                  </tr>
                )
              })}
            </tbody>
          </table>
          {(check.missing.length > 0 || check.unknown.length > 0) && (
            <p className="mt-2 text-xs leading-relaxed text-ink/65">
              {check.missing.length > 0 && `${check.missing.map(mealLabel).join('、')}還沒排，差的可以在那幾餐補回來。`}
              {check.unknown.length > 0 && `「${check.unknown.join('、')}」看不出份量，沒有算進去${plan.portionsReady ? '；點菜單上的名字可以自己填' : ''}。`}
            </p>
          )}
          {outs.length > 0 && (
            <ul className="mt-2 space-y-1 text-xs leading-relaxed text-ink/65">
              {outs.map(({ i, m }) => (
                <li key={i.id}>
                  「{i.custom_title}」一人份{m.mine ? '' : '大約'}：{portionText(m.total, 1) || '幾乎不算份量'}
                </li>
              ))}
              {plan.portionsReady && outs.some((o) => !o.m.mine) && <li>外食是照一般店家的量估的，點菜單上的名字可以調整。</li>}
            </ul>
          )}
        </div>

        {short.length === 0 ? (
          <p className="rounded-lg bg-cream px-4 py-3 text-sm">這天的份量夠了，不用再加。{check.noRice.length > 0 && '記得配飯就好。'}</p>
        ) : (
          <div className="space-y-5">
            {short.map((g) => {
              const list = dishes(g)
              const p = info(g)
              return (
                <section key={g} aria-label={`補${SHORT[g]}`}>
                  <p className="mb-2 text-sm">
                    <span className="font-medium">{SHORT[g]}</span>每人還少 {fmtPortion(shortOf(check, g), p.unit)}，可以加：
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {list.map((x) => chip(x.r.id, x.r.title, `${mealLabel(x.meal)}・每人約 ${fmtPortion(x.n, p.unit)}`, () => void add(x.meal, x.r, null)))}
                    {g === 'protein' && ['水煮蛋', '無糖豆漿'].map((x) => chip(x, x, '早餐・1 份', () => void add('breakfast', null, x)))}
                    {g === 'veg' && list.length < 3 && chip('燙青菜', '燙青菜', `${mealLabel(mealFor('veg'))}・每人約 1 份半`, () => void add(mealFor('veg'), null, '燙青菜'))}
                    {g === 'fruit' && fruits.map((f) => chip(f.name, f.name, `當季・${f.one ?? ''}＝1 份`, () => void add('dinner', null, f.name)))}
                    {g === 'dairy' && chip('鮮奶', '鮮奶', '早餐・1 杯 240ml', () => void add('breakfast', null, '鮮奶'))}
                  </div>
                  {g === 'fruit' && <p className="mt-1.5 text-xs text-ink/60">1 份不多：半根大香蕉，或 1 顆拳頭大的橘子、蘋果。不用一餐吃完，飯後或下午當點心都可以。</p>}
                </section>
              )
            })}
          </div>
        )}

        <div className="space-y-1.5 border-t hairline pt-4 text-xs leading-relaxed text-ink/60">
          {check.noRice.length > 0 && (
            <p>
              {check.noRice.map(mealLabel).join('、')}的菜沒有飯或麵，記得配飯：{rice.join('、')}。
            </p>
          )}
          <p>
            份量是從食譜的食材估的，抓個大概就好。{check.guessed && '有些食材沒寫份量，先用常見的量算；在「編輯食譜」補上數量會更準。'}
            標準在「營養標準」裡，兩個人都可以改。
          </p>
        </div>
      </div>
    </Modal>
  )
}
