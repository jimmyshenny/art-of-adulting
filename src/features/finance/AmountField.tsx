import { cx } from '../../components/ui'
import { calc, cleanExpr, hasOp } from '../../lib/calc'

/** 金額：手機用下面的計算機鍵盤，電腦可以直接打字 */
export function AmountField({ id, label, value, onChange, active, onActive, autoFocus, small }: { id: string; label: string; value: string; onChange: (v: string) => void; active: boolean; onActive: () => void; autoFocus?: boolean; small?: boolean }) {
  const result = calc(value)
  return (
    <div className={small ? 'flex items-baseline gap-3' : undefined}>
      <label htmlFor={id} className={cx('text-sm font-medium text-ink/80', small ? 'shrink-0' : 'mb-1.5 block')}>
        {label}
      </label>
      <div className={cx('flex min-w-0 flex-1 items-baseline gap-2 border-b-2 pb-1', active ? 'border-olive' : 'border-ink/20 focus-within:border-olive')}>
        <span className={cx('font-sans font-semibold text-ink/65', small ? 'text-sm' : 'text-xl')}>NT$</span>
        <input
          id={id}
          data-pad
          inputMode="none"
          autoComplete="off"
          autoFocus={autoFocus}
          value={value}
          onFocus={onActive}
          onClick={onActive}
          onChange={(e) => onChange(cleanExpr(e.target.value))}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' && e.key !== '=') return
            if (e.key === '=' || hasOp(value)) {
              e.preventDefault()
              if (result && result > 0) onChange(String(result))
            }
          }}
          placeholder="0"
          className={cx('w-full min-w-0 bg-transparent font-sans font-semibold leading-tight tabular-nums text-ink placeholder:text-ink/25 focus:outline-none', small ? 'text-xl' : value.length > 9 ? 'text-2xl' : 'text-[2.5rem]')}
        />
        {hasOp(value) && result !== null && <span className="shrink-0 whitespace-nowrap font-sans text-lg font-semibold tabular-nums text-olive">= {result.toLocaleString('zh-TW')}</span>}
      </div>
    </div>
  )
}
