// Grow Together（對應 supabase/phase4_grow.sql）
import type { Visibility } from './types'

export interface Quality {
  id: string
  household_id: string
  owner_id: string
  title: string
  en_title: string | null
  intro: string | null
  scriptures: string | null
  examples: string | null
  questions: string | null
  practice: string | null
  position: number
}
export const QUALITY_COLUMNS = 'id, household_id, owner_id, title, en_title, intro, scriptures, examples, questions, practice, position'

export type ResourceKind = 'article' | 'video' | 'scripture' | 'note' | 'other'
export const RESOURCE_KINDS: { value: ResourceKind; label: string }[] = [
  { value: 'article', label: '文章' },
  { value: 'video', label: '影片' },
  { value: 'scripture', label: '經文' },
  { value: 'note', label: '自己的筆記' },
  { value: 'other', label: '其他' },
]
export interface Resource {
  id: string
  household_id: string
  owner_id: string
  quality_id: string | null
  kind: ResourceKind
  title: string
  url: string | null
  source: string | null
  note: string | null
  created_at: string
}
export const RESOURCE_COLUMNS = 'id, household_id, owner_id, quality_id, kind, title, url, source, note, created_at'

export interface StudyNote {
  id: string
  household_id: string
  owner_id: string
  visibility: Visibility
  quality_id: string | null
  body: string
  created_at: string
  updated_at: string
}
export const NOTE_COLUMNS = 'id, household_id, owner_id, visibility, quality_id, body, created_at, updated_at'

export interface Challenge {
  id: string
  household_id: string
  owner_id: string
  quality_id: string | null
  week_start: string
  theme: string
  prompts: string
}
export const CHALLENGE_COLUMNS = 'id, household_id, owner_id, quality_id, week_start, theme, prompts'

export interface PracticeRecord {
  id: string
  challenge_id: string
  household_id: string
  owner_id: string
  visibility: Visibility
  record_date: string
  practiced: boolean
  reflection: string | null
  updated_at: string
}
export const RECORD_COLUMNS = 'id, challenge_id, household_id, owner_id, visibility, record_date, practiced, reflection, updated_at'

export const lines = (s: string | null | undefined) => (s ?? '').split('\n').map((x) => x.trim()).filter(Boolean)

/**
 * 建議的特質：只放名稱、經文出處（章節）與簡單的實踐提醒，
 * 不複製經文或出版物內容；內容請自己研讀後補上。
 */
export const SUGGESTED_QUALITIES: Pick<Quality, 'title' | 'en_title' | 'scriptures' | 'practice'>[] = [
  { title: '愛心', en_title: 'Love', scriptures: '哥林多前書 13:4-8\n約翰一書 4:8', practice: '今天有沒有用對方喜歡的方式表達關心？\n有沒有在小事上先想到對方？' },
  {
    title: '耐心',
    en_title: 'Patience',
    scriptures: '加拉太書 5:22\n以弗所書 4:2\n傳道書 7:8',
    practice: '今天是否耐心聆聽對方？\n發生意見不同時，是否先理解再回應？\n是否有留意對方的感受？',
  },
  { title: '仁慈', en_title: 'Kindness', scriptures: '以弗所書 4:32\n歌羅西書 3:12', practice: '今天有沒有用溫和的語氣說話？\n有沒有主動幫對方做一件小事？' },
  { title: '謙卑', en_title: 'Humility', scriptures: '腓立比書 2:3\n彼得前書 5:5', practice: '今天有沒有願意先承認自己的不足？\n有沒有真心聽取對方的建議？' },
  { title: '寬恕', en_title: 'Forgiveness', scriptures: '歌羅西書 3:13\n馬太福音 18:21, 22', practice: '有沒有讓小摩擦在今天就過去？\n有沒有避免翻舊帳？' },
  { title: '自制', en_title: 'Self-control', scriptures: '加拉太書 5:22, 23\n箴言 16:32', practice: '生氣的時候有沒有先停一下再說話？\n有沒有控制住不必要的花費或習慣？' },
  { title: '慷慨', en_title: 'Generosity', scriptures: '使徒行傳 20:35\n哥林多後書 9:7', practice: '今天有沒有樂意付出時間或心力？\n有沒有大方地肯定對方？' },
  { title: '同理心', en_title: 'Empathy', scriptures: '彼得前書 3:8\n羅馬書 12:15', practice: '有沒有試著從對方的角度想？\n有沒有先問「你還好嗎」？' },
  { title: '感恩', en_title: 'Gratitude', scriptures: '歌羅西書 3:15\n帖撒羅尼迦前書 5:18', practice: '今天有沒有具體謝謝對方一件事？\n睡前想想今天值得感謝的三件事。' },
  { title: '忠貞', en_title: 'Faithfulness', scriptures: '加拉太書 5:22\n希伯來書 13:4\n傳道書 4:12', practice: '有沒有說到做到？\n有沒有在別人面前維護對方？' },
]

/* ---------------- 每月成長計畫 ---------------- */

export type Progress = 'better' | 'some' | 'still'
export const PROGRESS: { value: Progress; label: string; en: string }[] = [
  { value: 'better', label: '有進步', en: 'Grew' },
  { value: 'some', label: '有一點點', en: 'A little' },
  { value: 'still', label: '還在努力', en: 'Still growing' },
]

export interface GrowthPlan {
  id: string
  household_id: string
  owner_id: string
  visibility: Visibility
  month: string
  weaknesses: string | null
  quality_id: string | null
  quality_title: string
  goal: string | null
  review_progress: Progress | null
  review_note: string | null
  reviewed_at: string | null
  updated_at: string
}
export const PLAN_COLUMNS =
  'id, household_id, owner_id, visibility, month, weaknesses, quality_id, quality_title, goal, review_progress, review_note, reviewed_at, updated_at'

/** 'YYYY-MM-01' */
export function monthStart(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
}
export function prevMonthStart(m: string): string {
  const [y, mo] = m.split('-').map(Number)
  const d = new Date(y, mo - 2, 1)
  return monthStart(d)
}
export function monthName(m: string): string {
  const [y, mo] = m.split('-').map(Number)
  return `${y} 年 ${mo} 月`
}

/* ---------------- 感謝紀錄 ---------------- */

export type GratitudeKind = 'jehovah' | 'partner'
export interface GratitudeEntry {
  id: string
  household_id: string
  owner_id: string
  visibility: Visibility
  kind: GratitudeKind
  body: string
  entry_date: string
  created_at: string
}
export const GRATITUDE_COLUMNS = 'id, household_id, owner_id, visibility, kind, body, entry_date, created_at'
