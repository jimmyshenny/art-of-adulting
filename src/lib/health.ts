// 健康紀錄（對應 supabase/phase12_health.sql）
import type { Visibility } from './types'
import { parseISODate, todayISO } from './dates'

export interface HealthProfile {
  id: string
  household_id: string
  owner_id: string
  visibility: Visibility
  blood_type: string | null
  allergies: string | null
  conditions: string | null
  doctors: string | null
  emergency_contact: string | null
  notes: string | null
  updated_at: string
}
export const PROFILE_COLUMNS = 'id, household_id, owner_id, visibility, blood_type, allergies, conditions, doctors, emergency_contact, notes, updated_at'

export interface Medication {
  id: string
  household_id: string
  owner_id: string
  visibility: Visibility
  name: string
  dosage: string | null
  frequency: string | null
  start_date: string | null
  end_date: string | null
  notes: string | null
}
export const MED_COLUMNS = 'id, household_id, owner_id, visibility, name, dosage, frequency, start_date, end_date, notes'

export interface HealthVisit {
  id: string
  household_id: string
  owner_id: string
  visibility: Visibility
  visit_date: string
  clinic: string | null
  department: string | null
  reason: string
  doctor_notes: string | null
  prescription: string | null
  cost: number | null
  next_visit: string | null
  claimable: boolean
  /** 這筆是哪一項定期檢查的紀錄（phase12b） */
  checkup_id?: string | null
}
export const VISIT_COLUMNS = 'id, household_id, owner_id, visibility, visit_date, clinic, department, reason, doctor_notes, prescription, cost, next_visit, claimable'

export type CheckupKind = 'dental' | 'eye' | 'checkup' | 'vaccine' | 'other'
export const CHECKUP_KINDS: { value: CheckupKind; label: string; months: number | null; title: string }[] = [
  { value: 'dental', label: '牙齒', months: 6, title: '洗牙' },
  { value: 'eye', label: '眼睛', months: 12, title: '眼科檢查' },
  { value: 'checkup', label: '健檢', months: 12, title: '年度健康檢查' },
  { value: 'vaccine', label: '疫苗', months: 12, title: '流感疫苗' },
  { value: 'other', label: '其他', months: null, title: '' },
]

export interface HealthCheckup {
  id: string
  household_id: string
  owner_id: string
  visibility: Visibility
  kind: CheckupKind
  title: string
  last_date: string | null
  interval_months: number | null
  next_due: string | null
  notes: string | null
}
export const CHECKUP_COLUMNS = 'id, household_id, owner_id, visibility, kind, title, last_date, interval_months, next_due, notes'

export const BLOOD_TYPES = [
  { value: '', label: '未填' },
  { value: 'A', label: 'A 型' },
  { value: 'B', label: 'B 型' },
  { value: 'O', label: 'O 型' },
  { value: 'AB', label: 'AB 型' },
  { value: 'A-', label: 'A 型 Rh 陰性' },
  { value: 'B-', label: 'B 型 Rh 陰性' },
  { value: 'O-', label: 'O 型 Rh 陰性' },
  { value: 'AB-', label: 'AB 型 Rh 陰性' },
  { value: 'unknown', label: '不知道' },
]
export const bloodLabel = (v: string | null) => BLOOD_TYPES.find((b) => b.value === (v ?? ''))?.label ?? '未填'

/** 上次日期 + 間隔月數 → 下次日期 */
export function addMonthsISO(iso: string, months: number): string {
  const d = parseISODate(iso)
  const target = new Date(d.getFullYear(), d.getMonth() + months, 1)
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
  target.setDate(Math.min(d.getDate(), last))
  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(target.getDate()).padStart(2, '0')}`
}

export function daysUntil(iso: string, today = todayISO()): number {
  return Math.round((parseISODate(iso).getTime() - parseISODate(today).getTime()) / 86400000)
}

export function dueLabel(iso: string | null, today = todayISO()): { text: string; tone: 'late' | 'soon' | 'ok' | 'none' } {
  if (!iso) return { text: '沒有設定下次日期', tone: 'none' }
  const d = daysUntil(iso, today)
  if (d < 0) return { text: `已過 ${-d} 天`, tone: 'late' }
  if (d === 0) return { text: '就是今天', tone: 'soon' }
  if (d <= 30) return { text: `還有 ${d} 天`, tone: 'soon' }
  return { text: `還有 ${d} 天`, tone: 'ok' }
}

/** 用藥是否還在吃 */
export const isActiveMed = (m: Medication, today = todayISO()) => (!m.start_date || m.start_date <= today) && (!m.end_date || m.end_date >= today)
