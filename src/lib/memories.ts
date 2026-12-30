// 紀念日與回憶（對應 supabase/phase7_memories.sql）
import type { Visibility } from './types'
import { parseISODate, todayISO } from './dates'

export type AnniversaryKind = 'anniversary' | 'birthday' | 'other'
export const ANNIVERSARY_KINDS: { value: AnniversaryKind; label: string }[] = [
  { value: 'anniversary', label: '紀念日' },
  { value: 'birthday', label: '生日' },
  { value: 'other', label: '其他' },
]

export interface Anniversary {
  id: string
  household_id: string
  owner_id: string
  visibility: Visibility
  title: string
  kind: AnniversaryKind
  event_date: string
  yearly: boolean
  note: string | null
  /** 首頁要不要倒數（phase27 以後才有這一欄；沒有就當作要） */
  remind?: boolean
  created_at: string
}
// 用 * 是因為 remind 要執行過 phase27 才有，直接點名會整個讀不到
export const ANNIVERSARY_COLUMNS = '*'
/** 幾天前開始在首頁倒數 */
export const SOON_DAYS = 10

export interface Memory {
  id: string
  household_id: string
  owner_id: string
  visibility: Visibility
  title: string
  body: string | null
  memory_date: string
  place: string | null
  created_at: string
}
export const MEMORY_COLUMNS = 'id, household_id, owner_id, visibility, title, body, memory_date, place, created_at'

export interface MemoryPhoto {
  id: string
  memory_id: string
  file_path: string
  mime_type: string
  size_bytes: number
  width: number | null
  height: number | null
  position: number
  uploaded_by: string
  created_at: string
}
export const PHOTO_COLUMNS = 'id, memory_id, file_path, mime_type, size_bytes, width, height, position, uploaded_by, created_at'
export const PHOTO_BUCKET = 'memory-photos'
export const MAX_PHOTOS = 9

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** 某年的同一天（2/29 在平年用 2/28） */
function sameDayIn(year: number, month: number, day: number): Date {
  const last = new Date(year, month + 1, 0).getDate()
  return new Date(year, month, Math.min(day, last))
}

export interface Upcoming {
  date: string // 下一次的日期
  days: number // 還有幾天（0 = 今天）
  years: number | null // 第幾週年／幾歲（第一次或只有一次則為 null）
  past: boolean // 只有一次而且已經過了
}

export function nextOccurrence(a: Pick<Anniversary, 'event_date' | 'yearly'>, today = todayISO()): Upcoming {
  const t = parseISODate(today)
  const e = parseISODate(a.event_date)
  const diff = (d: Date) => Math.round((d.getTime() - t.getTime()) / 86400000)
  if (!a.yearly || e >= t) {
    const days = diff(e)
    return { date: a.event_date, days, years: null, past: days < 0 }
  }
  let next = sameDayIn(t.getFullYear(), e.getMonth(), e.getDate())
  if (next < t) next = sameDayIn(t.getFullYear() + 1, e.getMonth(), e.getDate())
  const years = next.getFullYear() - e.getFullYear()
  return { date: iso(next), days: diff(next), years: years > 0 ? years : null, past: false }
}

export function countdownText(u: Upcoming): string {
  if (u.days === 0) return '就是今天'
  if (u.days === 1) return '明天'
  if (u.past) return `${-u.days} 天前`
  return `還有 ${u.days} 天`
}

export function yearsText(kind: AnniversaryKind, years: number | null): string {
  if (!years) return ''
  return kind === 'birthday' ? `${years} 歲生日` : `${years} 週年`
}

/** 依下一次日期排序（已經過去的一次性紀念日放最後） */
export function sortUpcoming(list: Anniversary[], today = todayISO()) {
  return list
    .map((a) => ({ a, u: nextOccurrence(a, today) }))
    .sort((x, y) => (x.u.past === y.u.past ? (x.u.past ? y.u.days - x.u.days : x.u.days - y.u.days) : x.u.past ? 1 : -1))
}

/** 照片在手機上先縮小、轉成 JPEG（也會去掉 GPS 等拍攝資訊） */
export async function compressPhoto(file: File, maxSide = 1600, quality = 0.82): Promise<{ blob: Blob; width: number; height: number }> {
  if (!file.type.startsWith('image/')) throw new Error('只能上傳照片。')
  let bitmap: ImageBitmap | HTMLImageElement
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    const url = URL.createObjectURL(file)
    try {
      bitmap = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image()
        img.onload = () => resolve(img)
        img.onerror = () => reject(new Error('這張照片的格式讀不出來，請換一張試試。'))
        img.src = url
      })
    } finally {
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    }
  }
  const w0 = bitmap.width
  const h0 = bitmap.height
  const scale = Math.min(1, maxSide / Math.max(w0, h0))
  const width = Math.max(1, Math.round(w0 * scale))
  const height = Math.max(1, Math.round(h0 * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('這台裝置無法處理照片。')
  ctx.drawImage(bitmap, 0, 0, width, height)
  if ('close' in bitmap) bitmap.close()
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
  if (!blob) throw new Error('照片處理失敗，請再試一次。')
  if (blob.size > 5 * 1024 * 1024) throw new Error('照片太大了，請換一張試試。')
  return { blob, width, height }
}
