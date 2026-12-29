import { useMemo, useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, ExternalLink, ShoppingBasket } from 'lucide-react'
import { Badge, Button, Segmented, cx } from '../../components/ui'
import { useToast } from '../../components/Toast'
import { useHousehold } from '../../context/HouseholdContext'
import { toMessage } from '../../lib/errors'
import type { Recipe } from '../../lib/cooking'
import { PRODUCE, SEASON_SOURCE, SEASON_URL, backIn, inSeason, nextMonth, prevMonth, produceOf, seasonTag, yearRound, type Produce } from '../../lib/season'
import { useShopping } from '../life/useLife'

/** 當季蔬果：這個月買什麼、怎麼挑、什麼先不要買 */
export function SeasonTab({ month: now, recipes, names, onRecipes }: { month: number; recipes: Recipe[]; names: Map<string, string[]>; onRecipes: (q: string) => void }) {
  const { household } = useHousehold()
  const shop = useShopping(household?.id)
  const toast = useToast()
  const [kind, setKind] = useState<Produce['kind']>('fruit')
  const [month, setMonth] = useState(now)
  const [open, setOpen] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const all = PRODUCE.filter((p) => p.kind === kind)
  const ORDER = ['盛產', '剛上市', null, '快過季']
  const rank = (p: Produce) => ORDER.indexOf(seasonTag(p, month))
  const good = all.filter((p) => inSeason(p, month) && (!yearRound(p) || p.best?.includes(month))).sort((a, b) => rank(a) - rank(b))
  const always = all.filter((p) => yearRound(p) && !good.includes(p))
  const wait = all.filter((p) => !inSeason(p, month) && !p.stored).sort((a, b) => ((backIn(a, month) - month + 12) % 12 || 12) - ((backIn(b, month) - month + 12) % 12 || 12))
  const stored = all.filter((p) => !inSeason(p, month) && p.stored)

  // 每種蔬果，食譜庫有幾道用得到
  const uses = useMemo(() => {
    const count = new Map<string, number>()
    for (const r of recipes) new Set((names.get(r.id) ?? []).map((n) => produceOf(n)?.name).filter((n): n is string => !!n)).forEach((n) => count.set(n, (count.get(n) ?? 0) + 1))
    return count
  }, [recipes, names])
  const onList = (p: Produce) => shop.items.some((i) => !i.is_bought && produceOf(i.name)?.name === p.name)

  async function buy(p: Produce) {
    setBusy(true)
    try {
      await shop.addMany([{ name: p.name, quantity: null, category: 'groceries', notes: null }])
      toast(`${p.name}加到採買清單了`)
    } catch (e) {
      toast(toMessage(e), 'error')
    } finally {
      setBusy(false)
    }
  }

  const row = (p: Produce) => {
    const tag = seasonTag(p, month)
    const on = open === p.name
    return (
      <li key={p.name}>
        <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : p.name)} className="flex w-full items-center gap-3 py-3 text-left">
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 text-[0.9375rem] font-medium">
              {p.name}
              {tag && <Badge tone={tag === '快過季' ? 'warn' : 'shared'}>{tag}</Badge>}
            </span>
            {p.pick && <span className="mt-0.5 block text-sm leading-relaxed text-ink/75">{p.pick}</span>}
          </span>
          <ChevronDown className={cx('size-4 shrink-0 text-ink/45 transition-transform', on && 'rotate-180')} aria-hidden />
        </button>
        {on && (
          <div className="space-y-2.5 pb-4 text-sm text-ink/75">
            {p.also && <p>也叫{p.also.join('、')}</p>}
            {p.keep && <p>怎麼放：{p.keep}</p>}
            {p.one && <p>{p.name === '酪梨' ? p.one : `${p.one}大約是 1 份水果`}</p>}
            <p>{yearRound(p) ? '整年都有，這幾個月最多、最好吃' : `產季：${monthsText(p.months)}`}</p>
            <div className="flex flex-wrap gap-2 pt-0.5">
              <Button variant="secondary" className="min-h-10 px-4" onClick={() => void buy(p)} disabled={busy || onList(p)}>
                <ShoppingBasket className="size-4" /> {onList(p) ? '採買清單上有了' : '加到採買清單'}
              </Button>
              {(uses.get(p.name) ?? 0) > 0 && (
                <Button variant="ghost" className="min-h-10 px-4" onClick={() => onRecipes(p.name)}>
                  看 {uses.get(p.name)} 道食譜
                </Button>
              )}
            </div>
          </div>
        )}
      </li>
    )
  }

  return (
    <section aria-label="當季蔬果" className="space-y-7">
      <div className="flex items-center justify-between gap-3">
        <Segmented<Produce['kind']>
          label="水果或蔬菜"
          value={kind}
          onChange={(k) => (setKind(k), setOpen(null))}
          options={[
            { value: 'fruit', label: '水果' },
            { value: 'veg', label: '蔬菜' },
          ]}
        />
        <div className="flex items-center">
          <button type="button" onClick={() => setMonth(prevMonth)} className="grid size-10 place-items-center rounded-full hover:bg-ink/5" aria-label="上個月">
            <ChevronLeft className="size-5" />
          </button>
          <p className="w-14 text-center text-[0.9375rem] font-medium" aria-live="polite">
            {month} 月
          </p>
          <button type="button" onClick={() => setMonth(nextMonth)} className="grid size-10 place-items-center rounded-full hover:bg-ink/5" aria-label="下個月">
            <ChevronRight className="size-5" />
          </button>
        </div>
      </div>

      <div>
        <h2 className="text-[0.9375rem] font-medium">{month === now ? '現在買這些' : `${month} 月買這些`}</h2>
        <ul className="mt-1 divide-y divide-ink/10 border-y hairline">{good.map(row)}</ul>
      </div>

      {always.length > 0 && (
        <div>
          <h2 className="text-[0.9375rem] font-medium">整年都買得到</h2>
          <ul className="mt-1 divide-y divide-ink/10 border-y hairline">{always.map(row)}</ul>
        </div>
      )}

      {wait.length > 0 && (
        <div>
          <h2 className="text-[0.9375rem] font-medium">先不要買，再等等</h2>
          <p className="mb-2.5 mt-0.5 text-xs text-ink/65">不是產季，看到的多半比較貴，或是進口、冷藏的。</p>
          <ul className="flex flex-wrap gap-1.5">
            {wait.map((p) => (
              <li key={p.name} className="rounded-full border border-ink/12 bg-paper px-3 py-1.5 text-[0.8125rem] text-ink/75">
                {p.name} <span className="text-ink/55">{backIn(p, month)} 月</span>
              </li>
            ))}
          </ul>
          {stored.length > 0 && <p className="mt-2.5 text-xs text-ink/65">{stored.map((p) => p.name).join('、')}放得住，現在多半是冷藏的，照常買沒關係。</p>}
        </div>
      )}

      <p className="text-xs leading-relaxed text-ink/60">
        月份來自{SEASON_SOURCE}；草莓、酪梨、玉米等少數沒列在表上的，參考其他公開資料。實際會因為天氣和產地提早或延後。
        <a href={SEASON_URL} target="_blank" rel="noreferrer" className="ml-0.5 inline-flex items-center gap-0.5 text-olive underline underline-offset-2">
          官方資料 <ExternalLink className="size-3" />
        </a>
      </p>
    </section>
  )
}

/** [11,12,1,2,3] → 「11～3 月」；[1,2,4,5,6] → 「1～2 月、4～6 月」 */
function monthsText(ms: number[]): string {
  const has = new Set(ms)
  const starts = [...has].filter((x) => !has.has(prevMonth(x)))
  return starts
    .map((s) => {
      let e = s
      while (has.has(nextMonth(e)) && nextMonth(e) !== s) e = nextMonth(e)
      return s === e ? `${s} 月` : `${s}～${e} 月`
    })
    .join('、')
}
