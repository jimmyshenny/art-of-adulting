// 生活模組：採買清單與筆記（對應 supabase/phase2b_life.sql）
import type { CustomCategory, Visibility } from './types'

export type ShopCategory = 'groceries' | 'household_supplies' | 'personal_care' | 'other' | CustomCategory
export const SHOP_CATEGORIES: { value: ShopCategory; label: string }[] = [
  { value: 'groceries', label: '食材' },
  { value: 'household_supplies', label: '家用品' },
  { value: 'personal_care', label: '個人用品' },
  { value: 'other', label: '其他' },
]

export interface ShoppingItem {
  id: string
  household_id: string
  owner_id: string
  name: string
  category: ShopCategory
  quantity: string | null
  notes: string | null
  is_bought: boolean
  bought_by: string | null
  bought_at: string | null
  created_at: string
}
export const SHOP_COLUMNS = 'id, household_id, owner_id, name, category, quantity, notes, is_bought, bought_by, bought_at, created_at'

export type NoteCategory = 'discussion' | 'plans' | 'together' | 'ideas' | 'decisions' | 'other' | CustomCategory
export const NOTE_CATEGORIES: { value: NoteCategory; label: string }[] = [
  { value: 'discussion', label: '討論紀錄' },
  { value: 'plans', label: '未來計畫' },
  { value: 'together', label: '想一起做的事' },
  { value: 'ideas', label: '生活靈感' },
  { value: 'decisions', label: '重要決定' },
  { value: 'other', label: '其他' },
]

export interface Note {
  id: string
  household_id: string
  owner_id: string
  visibility: Visibility
  title: string
  body: string
  category: NoteCategory
  pinned: boolean
  updated_by: string | null
  created_at: string
  updated_at: string
}
export const NOTE_COLUMNS = 'id, household_id, owner_id, visibility, title, body, category, pinned, updated_by, created_at, updated_at'

/** 「牛奶 x2」「蛋 2盒」→ 名稱與數量 */
export function splitQuantity(input: string): { name: string; quantity: string | null } {
  const s = input.trim()
  const m = s.match(/^(.*?)\s*(?:[x×*]\s*(\d+\S{0,4})|(\d+\s*\S{0,3}))$/i)
  if (m && m[1].trim()) return { name: m[1].trim(), quantity: (m[2] ?? m[3] ?? '').trim() || null }
  return { name: s, quantity: null }
}

/** 首頁快速新增 → 打開生活頁的指定功能 */
const INTENT_KEY = 'aoa.lifeIntent'
export type LifeIntent = 'grocery' | 'note'
export function setLifeIntent(i: LifeIntent) {
  try {
    sessionStorage.setItem(INTENT_KEY, i)
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent('aoa:intent', { detail: 'life' }))
}
export function takeLifeIntent(): LifeIntent | null {
  try {
    const v = sessionStorage.getItem(INTENT_KEY) as LifeIntent | null
    sessionStorage.removeItem(INTENT_KEY)
    return v
  } catch {
    return null
  }
}
