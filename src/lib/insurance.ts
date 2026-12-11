// 保險模組（對應 supabase/phase3b_insurance.sql）
import type { Visibility } from './types'
import type { Cycle } from './finance'

export type PolicyType = 'life' | 'medical' | 'accident' | 'critical' | 'disability' | 'other'
export const POLICY_TYPES: { value: PolicyType; label: string }[] = [
  { value: 'medical', label: '醫療險' },
  { value: 'accident', label: '意外險' },
  { value: 'life', label: '壽險' },
  { value: 'critical', label: '重大疾病／癌症險' },
  { value: 'disability', label: '失能險' },
  { value: 'other', label: '其他' },
]
export const policyTypeLabel = (t: string) => POLICY_TYPES.find((x) => x.value === t)?.label ?? '其他'

export interface Policy {
  id: string
  household_id: string
  owner_id: string
  visibility: Visibility
  insured_id: string | null
  insurer: string
  name: string
  policy_type: PolicyType
  policyholder: string | null
  coverage_amount: number | null
  premium: number | null
  cycle: Cycle | null
  next_payment: string | null
  start_date: string | null
  end_date: string | null
  coverage_summary: string | null
  notes: string | null
  agent_contact: string | null
  fixed_expense_id: string | null
  updated_by: string | null
  created_at: string
  updated_at: string
}
/** 列表不讀取保單號碼（敏感欄位），要看時才單獨讀取 */
export const POLICY_COLUMNS =
  'id, household_id, owner_id, visibility, insured_id, insurer, name, policy_type, policyholder, coverage_amount, premium, cycle, next_payment, start_date, end_date, coverage_summary, notes, agent_contact, fixed_expense_id, updated_by, created_at, updated_at'

export type ReviewKind = 'confirmed' | 'unconfirmed' | 'question' | 'missing_doc'
export const REVIEW_KINDS: { value: ReviewKind; label: string }[] = [
  { value: 'question', label: '要問業務員' },
  { value: 'unconfirmed', label: '尚未確認' },
  { value: 'missing_doc', label: '待補文件' },
  { value: 'confirmed', label: '已確認的保障' },
]
export interface ReviewItem {
  id: string
  policy_id: string
  kind: ReviewKind
  body: string
  is_resolved: boolean
  created_by: string
  created_at: string
}

export interface PolicyDocument {
  id: string
  policy_id: string
  file_path: string
  file_name: string
  mime_type: string
  size_bytes: number
  uploaded_by: string
  created_at: string
}

export const DOC_BUCKET = 'insurance-docs'
export const DOC_MAX_BYTES = 10 * 1024 * 1024
export const DOC_TYPES: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
}

/** 每年保費 */
export function yearlyPremium(p: Pick<Policy, 'premium' | 'cycle'>): number {
  if (!p.premium || !p.cycle) return 0
  const per: Record<Cycle, number> = { monthly: 12, bimonthly: 6, quarterly: 4, semiannual: 2, yearly: 1 }
  return p.premium * per[p.cycle]
}

export function fileSize(n: number): string {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

/** 遮住保單號碼，只留最後 4 碼 */
export function maskNumber(s: string): string {
  return s.length <= 4 ? s : `${'•'.repeat(Math.min(8, s.length - 4))}${s.slice(-4)}`
}
