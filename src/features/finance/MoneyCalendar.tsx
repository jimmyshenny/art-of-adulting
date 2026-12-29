import { cx } from '../../components/ui'
import { addDaysISO, parseISODate, todayISO } from '../../lib/dates'
import { shortMoney } from '../../lib/accounts'

export interface DayTotal {
  out: number
  in: number
  /** 裡面有多少是「預定」的固定收支 */
  planOut?: number
  planIn?: number
}

/** 月曆：一天一格，收入綠色、支出紅色；點日期看那天的明細。星期一開始，週末用不同底色 */
export function MoneyCalendar({ month, totals, selected, onSelect }: { month: string; totals: Map<string, DayTotal>; selected: string; onSelect: (d: string) => void }) {
  const [y, m] = month.split('-').map(Number)
  const first = `${month}-01`
  const days = new Date(y, m, 0).getDate()
  const lead = (parseISODate(first).getDay() + 6) % 7
  const cells = Array.from({ length: Math.ceil((lead + days) / 7) * 7 }, (_, i) => addDaysISO(first, i - lead))
  const today = todayISO()
  return (
    <div>
      <div className="grid grid-cols-7 gap-1 pb-1.5 text-center text-xs" aria-hidden>
        {[...'一二三四五六日'].map((w) => (
          <span key={w} className={w === '日' ? 'text-clay' : w === '六' ? 'text-olive' : 'text-ink/65'}>
            {w}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1" role="group" aria-label="收支月曆">
        {cells.map((d, i) => {
          const n = Number(d.slice(8))
          // 前後月的日期只當參考
          if (!d.startsWith(month))
            return (
              <span key={d} className="px-1.5 pt-1.5 text-xs tabular-nums text-ink/35" aria-hidden>
                {n === 1 ? `${Number(d.slice(5, 7))}/1` : n}
              </span>
            )
          const t = totals.get(d)
          const on = d === selected
          const sat = i % 7 === 5
          const sun = i % 7 === 6
          return (
            <button
              key={d}
              type="button"
              onClick={() => onSelect(d)}
              aria-pressed={on}
              aria-label={`${m} 月 ${n} 日${t?.out ? `，支出 ${t.out} 元` : ''}${t?.in ? `，收入 ${t.in} 元` : ''}${t?.planIn || t?.planOut ? '，含預定的固定收支' : ''}${!t ? '，沒有紀錄' : ''}`}
              className={cx(
                'flex min-h-[3.75rem] min-w-0 flex-col rounded-lg p-1 leading-none transition-colors',
                sun ? 'bg-clay/8' : sat ? 'bg-olive/9' : 'bg-paper',
                on && 'bg-olive/18 ring-2 ring-inset ring-olive',
              )}
            >
              <span className={cx('grid h-5 min-w-5 place-items-center self-start rounded-full px-0.5 text-xs tabular-nums', d === today ? 'bg-olive font-semibold text-cream' : sun ? 'text-clay' : sat ? 'text-olive' : 'text-ink')}>{n}</span>
              <span className="mt-auto flex flex-col items-end gap-0.5 self-stretch text-[min(0.6875rem,2.9vw)] font-medium tabular-nums tracking-tight">
                {!!t?.in && <span className={cx('text-leaf', t.planIn === t.in && 'opacity-55')}>{shortMoney(t.in)}</span>}
                {!!t?.out && <span className={cx('text-clay', t.planOut === t.out && 'opacity-55')}>{shortMoney(t.out)}</span>}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
