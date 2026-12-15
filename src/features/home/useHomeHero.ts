// 首頁合照與經文（對應 supabase/phase11_home.sql）
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { compressPhoto } from '../../lib/memories'

export type PhotoFocus = 'top' | 'center' | 'bottom'
export type HeroLayout = 'split' | 'overlay'

export interface HomeHero {
  household_id: string
  photo: string | null
  photo_focus: PhotoFocus
  layout: HeroLayout
  verse_text: string
  verse_ref: string | null
}

export const DEFAULT_HERO = { photo: null, photo_focus: 'center' as PhotoFocus, layout: 'split' as HeroLayout, verse_text: '愛是永恆的', verse_ref: '林前13:8' }
const COLUMNS = 'household_id, photo, photo_focus, layout, verse_text, verse_ref'

export function useHomeHero(householdId: string | undefined) {
  const [hero, setHero] = useState<HomeHero | null>(null)
  const [missing, setMissing] = useState(false)
  const [loaded, setLoaded] = useState(false)

  const load = useCallback(async () => {
    if (!householdId) return
    const { data, error } = await supabase.from('household_home').select(COLUMNS).eq('household_id', householdId).maybeSingle()
    if (error) {
      if (/does not exist|Could not find the table|schema cache/i.test(error.message)) setMissing(true)
      setLoaded(true)
      return
    }
    setHero((data as HomeHero | null) ?? null)
    setLoaded(true)
  }, [householdId])

  useEffect(() => {
    void load()
    if (!householdId) return
    const ch = supabase
      .channel(`home-${householdId}:${Math.random().toString(36).slice(2, 8)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'household_home', filter: `household_id=eq.${householdId}` }, () => void load())
      .subscribe()
    const onSaved = () => void load()
    window.addEventListener('aoa:home-hero', onSaved)
    return () => {
      window.removeEventListener('aoa:home-hero', onSaved)
      void supabase.removeChannel(ch)
    }
  }, [householdId, load])

  /** 有就更新、沒有就新增（不用 upsert，避免欄位權限問題） */
  const save = async (patch: Partial<Omit<HomeHero, 'household_id'>>) => {
    if (!householdId) return
    const exists = await supabase.from('household_home').select('household_id').eq('household_id', householdId).maybeSingle()
    if (exists.error) throw exists.error
    const { error } = exists.data
      ? await supabase.from('household_home').update(patch).eq('household_id', householdId)
      : await supabase.from('household_home').insert({ household_id: householdId, ...DEFAULT_HERO, ...patch })
    if (error) throw error
    await load()
    window.dispatchEvent(new Event('aoa:home-hero'))
  }

  const value = { ...DEFAULT_HERO, ...(hero ?? {}) }
  return { hero: value, loaded, missing, save, reload: load }
}

/** 照片縮到長邊 1000px 的 JPEG，轉成文字存起來（也會去掉拍攝地點等資訊） */
export async function photoToDataUrl(file: File): Promise<string> {
  for (const [side, q] of [
    [1000, 0.8],
    [800, 0.72],
    [640, 0.65],
  ] as const) {
    const { blob } = await compressPhoto(file, side, q)
    const url = await new Promise<string>((resolve, reject) => {
      const r = new FileReader()
      r.onload = () => resolve(String(r.result))
      r.onerror = () => reject(new Error('照片讀取失敗'))
      r.readAsDataURL(blob)
    })
    if (url.length <= 440000) return url
  }
  throw new Error('照片太大了，請換一張試試。')
}
