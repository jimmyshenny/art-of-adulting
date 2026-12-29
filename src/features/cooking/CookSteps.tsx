import { useRef, useState } from 'react'
import { Clock, Flame, Lightbulb, Scissors } from 'lucide-react'
import { cx } from '../../components/ui'
import { HEATS, fmtMinutes, isDrink, recipeCategories, type Ingredient, type Recipe, type Step } from '../../lib/cooking'
import { cookFlow, type PrepItem } from '../../lib/cookFlow'
import type { CutAhead } from '../../lib/cutAhead'

function StepBody({ s }: { s: Step }) {
  return (
    <>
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
    </>
  )
}

/** 備料清單：備好一樣勾一樣 */
function PrepList({ items, done, toggle, id }: { items: PrepItem[]; done: Set<string>; toggle: (k: string) => void; id: string }) {
  return (
    <ul className="divide-y divide-ink/10">
      {items.map((p, i) => {
        const key = `${id}-${i}`
        const on = done.has(key)
        return (
          <li key={key}>
            <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2.5">
              <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-olive" checked={on} onChange={() => toggle(key)} />
              <span className="min-w-0 flex-1">
                <span className={cx('block text-[1.0625rem] leading-relaxed', on && 'text-ink/55 line-through')}>{p.text}</span>
                {p.tip && !on && <span className="mt-0.5 block text-sm leading-relaxed text-ink/75">{p.tip}</span>}
              </span>
              {p.amount && <span className="shrink-0 pt-0.5 text-[0.9375rem] tabular-nums text-ink/80">{p.amount}</span>}
            </label>
          </li>
        )
      })}
    </ul>
  )
}

/** 切菜的時候，順便把後面幾餐一樣的食材也切好 */
function AheadNote({ ahead }: { ahead: CutAhead[] }) {
  if (!ahead.length) return null
  return (
    <div className="mb-3 mt-2 rounded-lg bg-cream/70 px-3.5 py-3 text-sm leading-relaxed">
      <p className="flex items-center gap-1.5 font-medium">
        <Scissors className="size-4 text-olive" aria-hidden /> 可以順便多切一點
      </p>
      <ul className="mt-1 space-y-1">
        {ahead.map((a) => (
          <li key={a.food}>
            {a.food}：
            {a.uses.map((u) => `${u.when}「${u.title}」${u.how ? ` ${u.how}` : ''}`).join('；')}
          </li>
        ))}
      </ul>
      <p className="mt-1.5 text-xs text-ink/70">切好裝盒冷藏{ahead.some((a) => a.raw) ? '。先切菜再切肉，生肉另外裝、放最下層' : '就好'}。</p>
    </div>
  )
}

export function CookSteps({ recipe, ingredients, steps, ahead = [] }: { recipe: Recipe; ingredients: Ingredient[]; steps: Step[]; ahead?: CutAhead[] }) {
  const [done, setDone] = useState<Set<string>>(new Set())
  const cookRef = useRef<HTMLElement>(null)
  const cats = recipeCategories(recipe)
  const flow = cookFlow(ingredients, steps, isDrink(recipe) || cats[0] === 'dessert')
  const toggle = (k: string) => setDone((s) => (s.has(k) ? new Set([...s].filter((x) => x !== k)) : new Set(s).add(k)))

  if (!steps.length) {
    return (
      <section>
        <p className="eyebrow mb-2">Steps · 步驟</p>
        <AheadNote ahead={ahead} />
        <p className="text-sm text-ink/65">還沒有填步驟。</p>
      </section>
    )
  }
  if (!flow.split) {
    return (
      <section>
        <p className="eyebrow mb-2">Steps · 步驟</p>
        <AheadNote ahead={ahead} />
        <ol className="space-y-5">
          {steps.map((s, i) => (
            <li key={s.id ?? i} className="flex gap-3">
              <span className="w-7 shrink-0 font-sans text-2xl font-semibold leading-none tabular-nums text-wood">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <StepBody s={s} />
              </div>
            </li>
          ))}
        </ol>
      </section>
    )
  }

  const ready = flow.prep.filter((_, i) => done.has(`p-${i}`)).length
  const all = ready === flow.prep.length
  return (
    <>
      <section aria-label="先備料" className="rounded-xl bg-linen/45 px-4 pb-2 pt-4">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-lg font-semibold">先備料</h3>
          <span className="text-sm tabular-nums text-ink/75" aria-live="polite">
            {ready > 0 ? `備好 ${ready}/${flow.prep.length}` : recipe.prep_minutes ? `約 ${fmtMinutes(recipe.prep_minutes)}` : `${flow.prep.length} 件`}
          </span>
        </div>
        <PrepList items={flow.prep} done={done} toggle={toggle} id="p" />
        <AheadNote ahead={ahead} />
        {all && (
          <button type="button" onClick={() => cookRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })} className="mb-2 mt-1 min-h-11 w-full rounded-full bg-olive px-4 font-medium text-cream">
            都備好了，開始煮
          </button>
        )}
      </section>

      <section ref={cookRef} aria-label="開始煮" className="scroll-mt-4">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h3 className="text-lg font-semibold">開始煮</h3>
          {!!recipe.cook_minutes && <span className="text-sm tabular-nums text-ink/75">約 {fmtMinutes(recipe.cook_minutes)}</span>}
        </div>
        <ol className="space-y-5">
          {flow.cook.map((c, i) => (
            <li key={c.step.id ?? i} className="flex gap-3">
              <span className="w-7 shrink-0 font-sans text-2xl font-semibold leading-none tabular-nums text-wood">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <StepBody s={c.step} />
                {c.meanwhile.length > 0 && (
                  <div className="mt-3 rounded-xl bg-linen/45 px-3.5 pb-1 pt-3">
                    <p className="text-[0.9375rem] font-semibold">這段時間再備這些</p>
                    <PrepList items={c.meanwhile} done={done} toggle={toggle} id={`m${i}`} />
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      </section>
    </>
  )
}
