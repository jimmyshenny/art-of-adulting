import { cx } from '../../components/ui'
import { parseISODate, todayISO } from '../../lib/dates'
import { shortMoney } from '../../lib/accounts'

export interface DayTotal {
  out: number
  in: number
}

/** 月曆：每天花多少、收入多少，點日期看那天的明細 */
export function MoneyCalendar({ month, totals, selected, onSelect }: { month: string; totals: Map<string, DayTotal>; selected: string; onSelect: (d: string) => void }) {
  const [y, m] = month.split('-').map(Number)
  const days = new Date(y, m, 0).getDate()
  const lead = parseISODate(`${month}-01`).getDay()
  const today = todayISO()
  return (
    <div>
      <div className="grid grid-cols-7 pb-1 text-center text-xs text-ink/60" aria-hidden>
        {[...'日一二三四五六'].map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-1 border-y hairline py-1.5" role="group" aria-label="收支月曆">
        {Array.from({ length: lead }, (_, i) => (
          <span key={`x${i}`} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const d = `${month}-${String(i + 1).padStart(2, '0')}`
          const t = totals.get(d)
          const on = d === selected
          return (
            <button
              key={d}
              type="button"
              onClick={() => onSelect(d)}
              aria-pressed={on}
              aria-label={`${m} 月 ${i + 1} 日${t?.out ? `，支出 ${t.out} 元` : ''}${t?.in ? `，收入 ${t.in} 元` : ''}${!t ? '，沒有紀錄' : ''}`}
              className={cx('flex min-h-14 min-w-0 flex-col items-center rounded-lg pt-1 leading-none transition-colors', on ? 'bg-olive text-cream' : 'hover:bg-ink/5')}
            >
              <span className={cx('grid size-6 place-items-center rounded-full text-[0.8125rem] tabular-nums', d === today && !on && 'bg-olive/15 font-semibold text-olive', d > today && !on && 'text-ink/50')}>{i + 1}</span>
              {!!t?.out && <span className={cx('mt-0.5 text-[0.625rem] tabular-nums tracking-tight', on ? 'text-cream' : 'text-ink/80')}>{shortMoney(t.out)}</span>}
              {!!t?.in && <span className={cx('mt-0.5 text-[0.625rem] font-medium tabular-nums tracking-tight', on ? 'text-cream' : 'text-sage-dark')}>+{shortMoney(t.in)}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
