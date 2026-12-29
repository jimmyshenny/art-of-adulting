import { CalendarDays } from 'lucide-react'
import { formatShort, todayISO } from '../../lib/dates'

/** 點一下選日期的小按鈕 */
export function DateChip({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="relative inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border border-ink/15 bg-cream px-3 text-sm focus-within:border-olive">
      <CalendarDays className="size-4 text-olive" aria-hidden />
      {value ? (value === todayISO() ? '今天' : formatShort(value)) : '選日期'}
      <input
        type="date"
        aria-label="日期"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onClick={(e) => {
          try {
            e.currentTarget.showPicker()
          } catch {
            /* 舊瀏覽器點了就會自己跳出來 */
          }
        }}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </label>
  )
}
