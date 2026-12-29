import { useEffect, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { PORTIONS, fmtPortion, noPortions, portionText, type Portion, type Portions } from '../../lib/portions'
import { mealKey, mealOutPortions } from '../../lib/mealOut'

/** 認不出來的外食，先放一般一餐的量讓人調 */
const USUAL: Portions = { ...noPortions(), protein: 3, veg: 1, starch: 1.5 }
const half = (p: Portions): Portions => {
  const out = noPortions()
  for (const { value } of PORTIONS) out[value] = Math.round(p[value] * 2) / 2
  return out
}

/** 外食一人份大約幾份：自動估、可以自己調；調過的同名外食下次會直接用 */
export function MealPortions({ title, value, learned, canEdit, onChange }: { title: string; value: Portions | null; learned: Map<string, Portions>; canEdit: boolean; onChange: (p: Portions | null) => void }) {
  const [open, setOpen] = useState(false)
  const name = title.trim()
  useEffect(() => {
    if (!name) setOpen(false)
  }, [name])
  if (!name) return null

  const auto = mealOutPortions(name)
  const mine = value ?? learned.get(mealKey(name)) ?? null
  const shown = mine ?? auto?.total ?? null
  const step = (g: Portion, d: number) => {
    const base = half(shown ?? USUAL)
    onChange({ ...base, [g]: Math.min(20, Math.max(0, base[g] + d)) })
  }

  return (
    <div className="rounded-lg bg-linen/30 px-3.5 py-2.5 text-sm" aria-live="polite">
      <div className="flex items-center gap-3">
        <p className="min-w-0 flex-1 leading-relaxed">
          {shown ? (
            <>
              <span className="text-ink/70">{mine ? '一人份（自己調的）：' : '一人份大約：'}</span>
              {portionText(shown, 1) || '幾乎不算份量'}
            </>
          ) : (
            <span className="text-ink/75">看不出份量。寫清楚一點（例如：雞腿便當、水餃 10 顆）就能估{canEdit ? '，或自己填。' : '。'}</span>
          )}
        </p>
        {canEdit && (
          <button
            type="button"
            onClick={() => {
              if (!open && !shown) onChange(USUAL)
              setOpen(!open)
            }}
            className="min-h-10 shrink-0 px-1 text-olive"
            aria-expanded={open}
          >
            {open ? '收起' : shown ? '調整' : '自己填'}
          </button>
        )}
      </div>
      {!mine && !!auto?.missed.length && <p className="text-xs text-ink/65">「{auto.missed.join('、')}」看不出來，沒有算進去。</p>}
      {open && canEdit && (
        <ul className="mt-1 divide-y divide-ink/10 border-t border-ink/10">
          {PORTIONS.map((p) => {
            const n = half(shown ?? USUAL)[p.value]
            return (
              <li key={p.value} className="flex items-center gap-2 py-1.5">
                <span className="flex-1">{p.label}</span>
                <button type="button" onClick={() => step(p.value, -0.5)} disabled={n <= 0} className="grid size-10 place-items-center rounded-full border border-ink/15 bg-paper disabled:opacity-40" aria-label={`${p.label}少半${p.unit}`}>
                  <Minus className="size-4" />
                </button>
                <span className="w-16 text-center tabular-nums">{n ? fmtPortion(n, p.unit) : '0'}</span>
                <button type="button" onClick={() => step(p.value, 0.5)} className="grid size-10 place-items-center rounded-full border border-ink/15 bg-paper" aria-label={`${p.label}多半${p.unit}`}>
                  <Plus className="size-4" />
                </button>
              </li>
            )
          })}
          <li className="flex flex-wrap items-center justify-between gap-x-3 pt-2 text-xs text-ink/65">
            <span>存起來之後，下次打一樣的名字會直接用。</span>
            {mine && auto && (
              <button type="button" onClick={() => onChange(half(auto.total))} className="min-h-9 text-olive">
                改回自動估的
              </button>
            )}
          </li>
        </ul>
      )}
    </div>
  )
}
