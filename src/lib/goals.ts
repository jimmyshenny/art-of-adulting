// 共同目標（對應 supabase/phase8_goals.sql）
import type { Visibility } from './types'
import { addDaysISO, parseISODate, todayISO } from './dates'
import { money } from './finance'

export type GoalKind = 'count' | 'money' | 'habit' | 'steps'
export type GoalStatus = 'active' | 'done' | 'archived'
export type HabitPeriod = 'week' | 'month'

export const GOAL_KINDS: { value: GoalKind; label: string; hint: string }[] = [
  { value: 'count', label: '次數', hint: '例如：多 1 個聖經學生、今年在家辦 3 次交往' },
  { value: 'money', label: '存錢', hint: '例如：蜜月基金 10 萬' },
  { value: 'habit', label: '習慣', hint: '例如：每週一起散步 3 次' },
  { value: 'steps', label: '步驟', hint: '例如：婚禮前要完成的事' },
]

export interface Goal {
  id: string
  household_id: string
  owner_id: string
  visibility: Visibility
  title: string
  why: string | null
  kind: GoalKind
  target_count: number | null
  unit: string | null
  target_amount: number | null
  habit_period: HabitPeriod | null
  habit_times: number | null
  due_date: string | null
  status: GoalStatus
  done_at: string | null
  created_at: string
}
export const GOAL_COLUMNS =
  'id, household_id, owner_id, visibility, title, why, kind, target_count, unit, target_amount, habit_period, habit_times, due_date, status, done_at, created_at'

export interface GoalEntry {
  id: string
  goal_id: string
  created_by: string
  entry_date: string
  amount: number | null
  count: number
  note: string | null
  created_at: string
}
export const ENTRY_COLUMNS = 'id, goal_id, created_by, entry_date, amount, count, note, created_at'

export interface GoalStep {
  id: string
  goal_id: string
  title: string
  position: number
  is_done: boolean
  done_by: string | null
  done_at: string | null
}
export const STEP_COLUMNS = 'id, goal_id, title, position, is_done, done_by, done_at'

/** 這週一 */
export function weekStartISO(today = todayISO()) {
  const d = parseISODate(today)
  return addDaysISO(today, -((d.getDay() + 6) % 7))
}
export function periodStart(period: HabitPeriod, today = todayISO()) {
  return period === 'week' ? weekStartISO(today) : `${today.slice(0, 7)}-01`
}
function prevPeriodStart(period: HabitPeriod, start: string) {
  if (period === 'week') return addDaysISO(start, -7)
  const d = parseISODate(start)
  const p = new Date(d.getFullYear(), d.getMonth() - 1, 1)
  return `${p.getFullYear()}-${String(p.getMonth() + 1).padStart(2, '0')}-01`
}
function nextPeriodStart(period: HabitPeriod, start: string) {
  if (period === 'week') return addDaysISO(start, 7)
  const d = parseISODate(start)
  const p = new Date(d.getFullYear(), d.getMonth() + 1, 1)
  return `${p.getFullYear()}-${String(p.getMonth() + 1).padStart(2, '0')}-01`
}

export interface GoalProgress {
  value: number // 目前
  target: number // 目標
  ratio: number // 0~1
  reached: boolean
  label: string // 例如「2 / 3 次」
  sub: string // 補充說明
}

const countIn = (entries: GoalEntry[], from: string, to: string) =>
  entries.filter((e) => e.entry_date >= from && e.entry_date < to).reduce((n, e) => n + e.count, 0)

export function progressOf(g: Goal, entries: GoalEntry[], steps: GoalStep[], today = todayISO()): GoalProgress {
  const doneSteps = steps.filter((s) => s.is_done).length
  const stepText = steps.length ? `步驟 ${doneSteps}/${steps.length}` : ''
  const clamp = (v: number, t: number) => (t > 0 ? Math.max(0, Math.min(1, v / t)) : 0)

  if (g.kind === 'money') {
    const v = entries.reduce((n, e) => n + (e.amount ?? 0), 0)
    const t = g.target_amount ?? 0
    let sub = ''
    if (v < t && g.due_date && g.due_date > today) {
      const d0 = parseISODate(today)
      const d1 = parseISODate(g.due_date)
      const months = Math.max(1, (d1.getFullYear() - d0.getFullYear()) * 12 + d1.getMonth() - d0.getMonth())
      sub = `每月存 ${money(Math.ceil((t - v) / months))} 就來得及`
    } else if (v < t) sub = `還差 ${money(t - v)}`
    return { value: v, target: t, ratio: clamp(v, t), reached: v >= t, label: `${money(v)} / ${money(t)}`, sub: [sub, stepText].filter(Boolean).join(' · ') }
  }

  if (g.kind === 'count') {
    const v = entries.reduce((n, e) => n + e.count, 0)
    const t = g.target_count ?? 0
    const unit = g.unit || '次'
    return { value: v, target: t, ratio: clamp(v, t), reached: v >= t, label: `${v} / ${t} ${unit}`, sub: [v < t ? `還差 ${t - v} ${unit}` : '', stepText].filter(Boolean).join(' · ') }
  }

  if (g.kind === 'habit' && g.habit_period && g.habit_times) {
    const p = g.habit_period
    const start = periodStart(p, today)
    const v = countIn(entries, start, nextPeriodStart(p, start))
    // 連續達成：從上一期往回算（這期達成也算進去）
    let streak = v >= g.habit_times ? 1 : 0
    let s = prevPeriodStart(p, start)
    const created = g.created_at.slice(0, 10)
    for (let i = 0; i < 520 && nextPeriodStart(p, s) > created; i++) {
      if (countIn(entries, s, nextPeriodStart(p, s)) >= g.habit_times) streak++
      else break
      s = prevPeriodStart(p, s)
    }
    const per = p === 'week' ? '這週' : '這個月'
    const unitP = p === 'week' ? '週' : '個月'
    return {
      value: v,
      target: g.habit_times,
      ratio: clamp(v, g.habit_times),
      reached: v >= g.habit_times,
      label: `${per} ${v} / ${g.habit_times} 次`,
      sub: [streak > 1 ? `連續 ${streak} ${unitP}達成` : '', stepText].filter(Boolean).join(' · '),
    }
  }

  // 只有步驟
  return {
    value: doneSteps,
    target: steps.length,
    ratio: clamp(doneSteps, steps.length),
    reached: steps.length > 0 && doneSteps === steps.length,
    label: steps.length ? `${doneSteps} / ${steps.length} 步` : '還沒有步驟',
    sub: '',
  }
}

export function quickActionLabel(g: Goal): string {
  if (g.kind === 'money') return '存一筆'
  if (g.kind === 'habit') return '打卡'
  if (g.kind === 'count') return `+1 ${g.unit || '次'}`
  return '加步驟'
}

export function goalTarget(g: Goal): string {
  if (g.kind === 'money') return `目標 ${money(g.target_amount ?? 0)}`
  if (g.kind === 'count') return `目標 ${g.target_count} ${g.unit || '次'}`
  if (g.kind === 'habit') return `${g.habit_period === 'week' ? '每週' : '每月'} ${g.habit_times} 次`
  return '完成所有步驟'
}
