import { useEffect, useState } from 'react'
import { Clock, CookingPot, Flame, Lightbulb, Pencil, Search, Star } from 'lucide-react'
import { Button, ErrorState, Field, LoadingBlock, Modal, cx } from '../../components/ui'
import { useToast } from '../../components/Toast'
import { useAuth } from '../../context/AuthContext'
import { useHousehold } from '../../context/HouseholdContext'
import { toMessage } from '../../lib/errors'
import { formatShort, todayISO } from '../../lib/dates'
import { money } from '../../lib/finance'
import { FOOD_GROUPS, recipeFoodGroups } from '../../lib/foodGroups'
import { cuisineLabel, cuisineOf, isSalty } from '../../lib/flavor'
import { DIFFICULTIES, HEATS, fmtMinutes, fmtQty, isSideDish, recipeCategories, recipeCategoryLabel, type CookingLog, type Ingredient, type Recipe, type Step } from '../../lib/cooking'
import { addCookingLog, fetchRecipeDetail, type RecipesApi } from './useCooking'

function Stars({ value, onChange, label }: { value: number; onChange?: (n: number) => void; label: string }) {
  return (
    <div className="flex" role={onChange ? 'radiogroup' : undefined} aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          disabled={!onChange}
          onClick={() => onChange?.(n)}
          className={cx('grid size-8 place-items-center', !onChange && 'cursor-default')}
          aria-label={`${n} 顆星`}
          role={onChange ? 'radio' : undefined}
          aria-checked={onChange ? value === n : undefined}
        >
          <Star className={cx('size-5', n <= value ? 'fill-olive text-olive' : 'text-ink/25')} />
        </button>
      ))}
    </div>
  )
}

export function RecipeDetail({ recipe, api, onClose, onEdit }: { recipe: Recipe | null; api: RecipesApi; onClose: () => void; onEdit: (r: Recipe) => void }) {
  const { user } = useAuth()
  const { members, nameOf } = useHousehold()
  const toast = useToast()
  const [detail, setDetail] = useState<{ ingredients: Ingredient[]; steps: Step[]; logs: CookingLog[] } | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [checked, setChecked] = useState<Set<number>>(new Set())
  const [adjust, setAdjust] = useState('')
  const [logging, setLogging] = useState(false)
  const [comment, setComment] = useState('')

  const load = (id: string) => {
    setErr(null)
    fetchRecipeDetail(id)
      .then(setDetail)
      .catch((e) => setErr(toMessage(e)))
  }

  useEffect(() => {
    setDetail(null)
    setChecked(new Set())
    setAdjust('')
    if (recipe) {
      load(recipe.id)
      setComment(api.ratings.find((r) => r.recipe_id === recipe.id && r.user_id === user?.id)?.comment ?? '')
    }
  }, [recipe]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!recipe) return null
  const myRating = api.ratings.find((r) => r.recipe_id === recipe.id && r.user_id === user?.id)

  async function rate(n: number) {
    try {
      await api.rate(recipe!.id, user!.id, n, comment.trim() || null)
      toast('已評分')
    } catch (e) {
      toast(toMessage(e), 'error')
    }
  }

  async function logCooked() {
    setLogging(true)
    try {
      await addCookingLog(recipe!.id, todayISO(), adjust.trim().slice(0, 500) || null)
      setAdjust('')
      load(recipe!.id)
      toast('記下來了！')
    } catch (e) {
      toast(toMessage(e), 'error')
    } finally {
      setLogging(false)
    }
  }

  const groups = detail ? recipeFoodGroups(recipe, detail.ingredients.map((g) => g.name)) : null
  const groupText = groups ? FOOD_GROUPS.filter((g) => groups.has(g.value)).map((g) => g.label).join('、') : ''
  // 甜點和早餐不用配菜，不顯示風格
  const forMeal = recipeCategories(recipe).some((c) => c === 'dinner' || c === 'side' || c === 'soup')
  const cuisine = detail && forMeal ? cuisineOf(recipe, detail.ingredients.map((g) => g.name), isSideDish(recipe)) : null
  const styleText = cuisine ? [cuisine === 'any' ? '什麼風格都能搭' : cuisineLabel(cuisine), isSalty(recipe, detail!.ingredients) ? '偏鹹' : ''].filter(Boolean).join('・') : ''
  const minutes = (recipe.prep_minutes ?? 0) + (recipe.cook_minutes ?? 0)

  return (
    <Modal open={!!recipe} onClose={onClose} eyebrow={`${recipeCategoryLabel(recipe)} · ${DIFFICULTIES.find((d) => d.value === recipe.difficulty)?.label}`} title={recipe.title}>
      <div className="space-y-7">
        {recipe.tools.length > 0 && (
          <div className="mb-4 flex items-start gap-2">
            <CookingPot className="mt-1.5 size-4 shrink-0 text-ink/60" aria-hidden />
            <ul aria-label="使用器具" className="flex flex-wrap gap-1.5">
              {recipe.tools.map((t) => (
                <li key={t} className="rounded-full border border-ink/15 bg-paper px-2.5 py-1 text-[0.8125rem] text-ink/80">
                  {t}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink/75">
          <span>{recipe.servings} 人份</span>
          {minutes > 0 && (
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3.5" /> 約 {fmtMinutes(minutes)}
            </span>
          )}
          {recipe.est_cost != null && <span>約 {money(recipe.est_cost)}</span>}
          <button type="button" onClick={() => onEdit(recipe)} className="ml-auto inline-flex min-h-9 items-center gap-1 text-olive">
            <Pencil className="size-3.5" /> 編輯
          </button>
          {(minutes > 0 || recipe.wait_note) && (
            <p className="w-full text-[0.8125rem] leading-relaxed text-ink/65">
              {[
                recipe.prep_minutes ? `準備 ${fmtMinutes(recipe.prep_minutes)}` : '',
                recipe.cook_minutes ? `烹調 ${fmtMinutes(recipe.cook_minutes)}` : '',
                recipe.wait_note ? `另外要等：${recipe.wait_note}` : '',
              ]
                .filter(Boolean)
                .join('・')}
            </p>
          )}
          {groupText && <p className="w-full text-[0.8125rem] text-ink/65">吃得到：{groupText}</p>}
          {styleText && <p className="w-full text-[0.8125rem] text-ink/65">風格：{styleText}</p>}
        </div>

        {err ? (
          <ErrorState message={err} onRetry={() => load(recipe.id)} />
        ) : !detail ? (
          <LoadingBlock />
        ) : (
          <>
            <section>
              <p className="eyebrow mb-2">Ingredients · 食材</p>
              {detail.ingredients.length === 0 ? (
                <p className="text-sm text-ink/65">還沒有填食材。</p>
              ) : (
                <ul className="divide-y divide-ink/10 border-y hairline">
                  {detail.ingredients.map((g, i) => (
                    <li key={g.id ?? i}>
                      <label className="flex min-h-11 cursor-pointer items-center gap-3 py-2">
                        <input
                          type="checkbox"
                          className="size-5 accent-olive"
                          checked={checked.has(i)}
                          onChange={() => setChecked((s) => (s.has(i) ? new Set([...s].filter((x) => x !== i)) : new Set(s).add(i)))}
                        />
                        <span className="min-w-0 flex-1">
                          <span className={cx('block text-[1rem]', checked.has(i) && 'text-ink/55 line-through')}>{g.name}</span>
                          {g.note && <span className="mt-0.5 block text-sm text-ink/65">{g.note}</span>}
                        </span>
                        <span className="shrink-0 text-[0.9375rem] tabular-nums text-ink/80">{fmtQty(g.quantity, g.unit)}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <p className="eyebrow mb-2">Steps · 步驟</p>
              {detail.steps.length === 0 ? (
                <p className="text-sm text-ink/65">還沒有填步驟。</p>
              ) : (
                <ol className="space-y-5">
                  {detail.steps.map((s, i) => (
                    <li key={s.id ?? i} className="flex gap-3">
                      <span className="w-7 shrink-0 font-sans font-semibold tabular-nums text-2xl leading-none text-wood">{i + 1}</span>
                      <div className="min-w-0 flex-1">
                        <p className="whitespace-pre-line text-[1.0625rem] leading-relaxed">{s.body}</p>
                        {(s.heat || s.minutes != null) && (
                          <p className="mt-1.5 flex flex-wrap gap-3 text-sm text-ink/72">
                            {s.heat && (
                              <span className="inline-flex items-center gap-1">
                                <Flame className="size-3.5 text-clay" /> {HEATS.find((h) => h.value === s.heat)?.label}
                              </span>
                            )}
                            {s.minutes != null && (
                              <span className="inline-flex items-center gap-1">
                                <Clock className="size-3.5" /> {s.minutes} 分鐘
                              </span>
                            )}
                          </p>
                        )}
                        {s.tip && (
                          <p className="mt-1.5 flex gap-1.5 rounded-md bg-olive/8 px-2.5 py-1.5 text-sm text-ink/85">
                            <Lightbulb className="mt-0.5 size-3.5 shrink-0 text-olive" /> {s.tip}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            {recipe.tips && (
              <section>
                <p className="eyebrow mb-2">Tips · 容易失敗的地方</p>
                <p className="whitespace-pre-line text-[0.9375rem] leading-relaxed text-ink/80">{recipe.tips}</p>
              </section>
            )}
            {recipe.notes && <p className="whitespace-pre-line text-sm text-ink/72">{recipe.notes}</p>}
            {recipe.source_url ? (
              <a href={recipe.source_url} target="_blank" rel="noopener noreferrer" className="block truncate text-sm text-olive underline-offset-2 hover:underline">
                參考來源
              </a>
            ) : (
              <div className="text-sm">
                <a
                  href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`${recipe.title} 做法`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-ink/15 bg-paper px-4 text-olive"
                >
                  <Search className="size-4" aria-hidden /> 找做法影片
                </a>
                <p className="mt-1.5 text-xs text-ink/60">到 YouTube 搜尋。看到喜歡的，把網址貼到「編輯」的「參考來源網址」就會存起來。</p>
              </div>
            )}

            <section>
              <p className="eyebrow mb-2">Ratings · 評價</p>
              <ul className="space-y-2">
                {members.map((m) => {
                  const r = api.ratings.find((x) => x.recipe_id === recipe.id && x.user_id === m.user_id)
                  const mine = m.user_id === user?.id
                  return (
                    <li key={m.user_id} className="flex items-start gap-3">
                      <span className="w-16 shrink-0 pt-1.5 text-sm">{m.display_name}</span>
                      <div className="min-w-0 flex-1">
                        <Stars value={r?.rating ?? 0} onChange={mine ? (n) => void rate(n) : undefined} label={`${m.display_name} 的評分`} />
                        {!mine && r?.comment && <p className="mt-0.5 text-sm text-ink/75">{r.comment}</p>}
                        {!mine && !r && <p className="text-xs text-ink/55">還沒評分</p>}
                      </div>
                    </li>
                  )
                })}
              </ul>
              <div className="mt-2 flex gap-2">
                <input
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  maxLength={300}
                  placeholder="我的一句話評價（選填）"
                  className="min-w-0 flex-1 rounded-lg border border-ink/15 bg-paper px-3 py-2 focus:border-olive focus:outline-none"
                  aria-label="我的評價"
                />
                <Button variant="secondary" className="min-h-10 px-3" disabled={!myRating} onClick={() => myRating && void rate(myRating.rating)}>
                  儲存
                </Button>
              </div>
            </section>

            <section>
              <p className="eyebrow mb-2">Cooked · 料理紀錄</p>
              <Field label="今天做了這道菜？下次要調整什麼" value={adjust} onChange={(e) => setAdjust(e.target.value)} maxLength={500} placeholder="例如：鹽少放一點、番茄先炒軟（選填）" />
              <Button className="mt-2" onClick={() => void logCooked()} loading={logging}>
                今天做了
              </Button>
              {detail.logs.length > 0 && (
                <ul className="mt-4 space-y-2 text-sm">
                  {detail.logs.map((l) => (
                    <li key={l.id} className="border-l-2 border-wood/40 pl-3">
                      <span className="text-ink/70">
                        {formatShort(l.cooked_on)} · {nameOf(l.user_id)}
                      </span>
                      {l.adjust && <p className="text-ink/80">下次：{l.adjust}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </Modal>
  )
}
