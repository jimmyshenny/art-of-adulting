import { useEffect, useState } from 'react'

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']

const pad = (n: number) => String(n).padStart(2, '0')

/** 裝置當地日期 YYYY-MM-DD */
export function todayISO(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** 和 todayISO 一樣，但 App 一直開著、跨過午夜再打開時會自動更新 */
export function useToday(): string {
  const [t, setT] = useState(() => todayISO())
  useEffect(() => {
    const update = () => setT(todayISO())
    document.addEventListener('visibilitychange', update)
    window.addEventListener('focus', update)
    return () => {
      document.removeEventListener('visibilitychange', update)
      window.removeEventListener('focus', update)
    }
  }, [])
  return t
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDaysISO(iso: string, days: number): string {
  const d = parseISODate(iso)
  d.setDate(d.getDate() + days)
  return todayISO(d)
}

/** 12/11（五） */
export function formatShort(iso: string): string {
  const d = parseISODate(iso)
  return `${d.getMonth() + 1}/${d.getDate()}（${WEEKDAYS[d.getDay()]}）`
}

/** 2026/12/11（五） */
export function formatLong(d: Date = new Date()): string {
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}（${WEEKDAYS[d.getDay()]}）`
}

/** 12/11 18:30 */
export function formatDateTime(ts: string): string {
  const d = new Date(ts)
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function greeting(d: Date = new Date()): { zh: string; en: string } {
  const h = d.getHours()
  if (h >= 5 && h < 12) return { zh: '早安', en: 'Good morning' }
  if (h >= 12 && h < 18) return { zh: '午安', en: 'Good afternoon' }
  return { zh: '晚安', en: 'Good evening' }
}

/** 和今天差幾天（負數表示已過） */
export function daysFromToday(iso: string): number {
  const today = parseISODate(todayISO())
  return Math.round((parseISODate(iso).getTime() - today.getTime()) / 86400000)
}

export function relativeDue(iso: string): string {
  const n = daysFromToday(iso)
  if (n === 0) return '今天'
  if (n === 1) return '明天'
  if (n === -1) return '昨天'
  if (n < 0) return `逾期 ${-n} 天`
  if (n <= 14) return `${n} 天後`
  return formatShort(iso)
}
