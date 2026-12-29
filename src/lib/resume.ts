// 被 iPhone 關掉再打開時，盡量接回原本的樣子：
// 1. 家庭名稱和成員先用上次的，不用等網路才看得到畫面（背景再更新）
// 2. 30 分鐘內回到原本那一頁
// 3. 記一筆、留言打到一半的，再打開還在
// 都只存在這台裝置，登出就清掉。
import type { CategorySetting } from './categories'
import type { Household, Member, MemberRole, Profile } from './types'

const FRESH = 30 * 60 * 1000
const BOOT = 'aoa.resume.boot'
const VIEW = 'aoa.resume.view'
const DRAFT = 'aoa.resume.entry'
const NOTE = 'aoa.resume.note'

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}
function write(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v))
  } catch {
    /* 存不了就算了 */
  }
}
function drop(key: string) {
  try {
    localStorage.removeItem(key)
  } catch {
    /* ignore */
  }
}
const fresh = (x: { at: number } | null) => !!x && Date.now() - x.at < FRESH

export interface Boot {
  uid: string
  profile: Profile | null
  household: Household
  role: MemberRole
  members: Member[]
  /** 自訂分類，沒有的話名稱會先變成「其他」 */
  categories: CategorySetting[] | null
}
export const saveBoot = (b: Boot) => write(BOOT, b)
export function readBoot(uid: string | undefined): Boot | null {
  const b = read<Boot>(BOOT)
  return b && b.uid === uid && b.household?.id && Array.isArray(b.members) ? b : null
}
export const clearBoot = () => drop(BOOT)

export const saveView = (view: string) => write(VIEW, { view, at: Date.now() })
export function readLastView(): string | null {
  const v = read<{ view: string; at: number }>(VIEW)
  return fresh(v) ? v!.view : null
}

export type DraftPlace = 'home' | 'finances'
export const saveEntryDraft = (uid: string, where: DraftPlace, d: unknown) => write(DRAFT, { uid, where, d, at: Date.now() })
export function readEntryDraft<T>(uid: string | undefined, where: DraftPlace): T | null {
  const x = read<{ uid: string; where: DraftPlace; d: T; at: number }>(DRAFT)
  return fresh(x) && x!.uid === uid && x!.where === where ? x!.d : null
}
export const clearEntryDraft = () => drop(DRAFT)

/** 留言打到一半的字 */
export const saveNoteDraft = (uid: string, text: string) => (text ? write(NOTE, { uid, text, at: Date.now() }) : drop(NOTE))
export function readNoteDraft(uid: string | undefined): string {
  const x = read<{ uid: string; text: string; at: number }>(NOTE)
  return fresh(x) && x!.uid === uid ? x!.text : ''
}

export function clearResume() {
  drop(BOOT)
  drop(VIEW)
  drop(DRAFT)
  drop(NOTE)
}
