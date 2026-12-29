import { ChevronDown, Delete } from 'lucide-react'
import { cx } from '../../components/ui'
import { pressKey, type CalcKey } from '../../lib/calc'

const ROWS: (CalcKey | 'hide')[][] = [
  ['7', '8', '9', '÷', 'back'],
  ['4', '5', '6', '×', 'clear'],
  ['1', '2', '3', '−', '='],
  ['0', '00', '.', '+', 'hide'],
]
const NAMES: Partial<Record<CalcKey | 'hide', string>> = { '÷': '除', '×': '乘', '−': '減', '+': '加', '=': '等於', back: '刪一個字', clear: '清除', hide: '收起鍵盤' }

/** 記帳的數字鍵盤：可以直接加減乘除 */
export function Keypad({ value, onChange, onHide }: { value: string; onChange: (v: string) => void; onHide: () => void }) {
  return (
    <div className="grid touch-manipulation select-none grid-cols-5 gap-1.5 pb-3" role="group" aria-label="計算機鍵盤">
      {ROWS.flat().map((k) => (
        <button
          key={k}
          type="button"
          aria-label={NAMES[k] ?? k}
          // 不要搶走金額的游標
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => (k === 'hide' ? onHide() : onChange(pressKey(value, k)))}
          className={cx(
            'grid h-11 place-items-center rounded-lg text-lg font-medium tabular-nums transition-colors active:bg-olive/25',
            /^[\d.]+$/.test(k) ? 'bg-cream text-ink' : k === '=' ? 'bg-olive/85 text-cream' : 'bg-ink/7 text-olive',
          )}
        >
          {k === 'back' ? <Delete className="size-5" aria-hidden /> : k === 'hide' ? <ChevronDown className="size-5" aria-hidden /> : k === 'clear' ? 'C' : k}
        </button>
      ))}
    </div>
  )
}
