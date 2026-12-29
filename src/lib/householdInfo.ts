// 家庭重要資訊：家電保固、常用聯絡人、重要日期（對應 supabase/phase17_household_info.sql）
import { daysFromToday } from './dates'

export type InfoKind = 'appliance' | 'contact' | 'date'
export interface HouseholdInfo {
  id: string
  household_id: string
  owner_id: string
  kind: InfoKind
  title: string
  model: string | null
  store: string | null
  phone: string | null
  start_date: string | null
  end_date: string | null
  notes: string | null
}
export type InfoInput = Pick<HouseholdInfo, 'kind' | 'title' | 'model' | 'store' | 'phone' | 'start_date' | 'end_date' | 'notes'>
export const INFO_COLUMNS = 'id, household_id, owner_id, kind, title, model, store, phone, start_date, end_date, notes'

export const INFO_KINDS: { value: InfoKind; en: string; label: string; empty: string; titlePlaceholder: string }[] = [
  { value: 'appliance', en: 'Appliances', label: '家電與保固', empty: '買了家電就記下來，壞掉時馬上知道還在不在保固內。', titlePlaceholder: '例如：客廳冷氣' },
  { value: 'contact', en: 'Contacts', label: '常用聯絡人', empty: '房東、水電師傅、管理室的電話，兩個人都找得到。', titlePlaceholder: '例如：房東、水電師傅' },
  { value: 'date', en: 'Dates', label: '重要日期', empty: '租約、護照、駕照的到期日，快到時首頁會提醒。', titlePlaceholder: '例如：租約到期' },
]

/** 「還有 45 天」「還有 1 年 2 個月」「已過期」 */
export function untilText(iso: string): { text: string; tone: 'late' | 'soon' | 'ok' } {
  const n = daysFromToday(iso)
  if (n < 0) return { text: '已過期', tone: 'late' }
  if (n === 0) return { text: '今天到期', tone: 'soon' }
  if (n <= 60) return { text: `還有 ${n} 天`, tone: 'soon' }
  const months = Math.floor(n / 30.44)
  const y = Math.floor(months / 12)
  const m = months % 12
  return { text: `還有 ${y ? `${y} 年` : ''}${y && m ? ' ' : ''}${m ? `${m} 個月` : ''}`, tone: 'ok' }
}

const SOON_DAYS = 30
/** 首頁要提醒的：30 天內到期；重要日期過期 14 天內也還會顯示 */
export const infoDueSoon = (i: HouseholdInfo) => {
  if (!i.end_date) return false
  const n = daysFromToday(i.end_date)
  return n <= SOON_DAYS && n >= (i.kind === 'date' ? -14 : 0)
}
