import { useCallback, useEffect, useRef, useState } from 'react'
import { notifyPet } from '../../lib/intent'
import { supabase } from '../../lib/supabase'
import { toMessage } from '../../lib/errors'
import {
  ANNIVERSARY_COLUMNS,
  MAX_PHOTOS,
  MEMORY_COLUMNS,
  PHOTO_BUCKET,
  PHOTO_COLUMNS,
  compressPhoto,
  type Anniversary,
  type Memory,
  type MemoryPhoto,
} from '../../lib/memories'

export type AnniversaryInput = Pick<Anniversary, 'visibility' | 'title' | 'kind' | 'event_date' | 'yearly' | 'note' | 'remind'>
export type MemoryInput = Pick<Memory, 'visibility' | 'title' | 'body' | 'memory_date' | 'place'>

const SIGNED_SECONDS = 600

export function useMemories(householdId: string | undefined) {
  const [anniversaries, setAnniversaries] = useState<Anniversary[]>([])
  const [memories, setMemories] = useState<Memory[]>([])
  const [photos, setPhotos] = useState<MemoryPhoto[]>([])
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [missing, setMissing] = useState(false)
  const timer = useRef<number | undefined>(undefined)

  const load = useCallback(async () => {
    if (!householdId) return
    const [a, m] = await Promise.all([
      supabase.from('anniversaries').select(ANNIVERSARY_COLUMNS).eq('household_id', householdId).order('event_date'),
      supabase.from('memories').select(MEMORY_COLUMNS).eq('household_id', householdId).order('memory_date', { ascending: false }).limit(500),
    ])
    const err = a.error ?? m.error
    if (err) {
      // 還沒執行 phase7 SQL
      if (/does not exist|Could not find the table|schema cache/i.test(err.message)) setMissing(true)
      else setError(toMessage(err))
      setLoading(false)
      return
    }
    const mem = (m.data ?? []) as Memory[]
    setAnniversaries((a.data ?? []) as Anniversary[])
    setMemories(mem)
    if (mem.length) {
      const p = await supabase.from('memory_photos').select(PHOTO_COLUMNS).in('memory_id', mem.map((x) => x.id)).order('position').order('created_at')
      if (!p.error) setPhotos((p.data ?? []) as MemoryPhoto[])
    } else setPhotos([])
    setError(null)
    setLoading(false)
  }, [householdId])

  useEffect(() => {
    void load()
    if (!householdId) return
    const ch = supabase
      .channel(`memories-${householdId}:${Math.random().toString(36).slice(2, 8)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'anniversaries', filter: `household_id=eq.${householdId}` }, () => {
        window.clearTimeout(timer.current)
        timer.current = window.setTimeout(() => void load(), 400)
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'memories', filter: `household_id=eq.${householdId}` }, () => {
        window.clearTimeout(timer.current)
        timer.current = window.setTimeout(() => void load(), 400)
      })
      .subscribe()
    return () => {
      window.clearTimeout(timer.current)
      void supabase.removeChannel(ch)
    }
  }, [householdId, load])

  /** 照片簽名網址（10 分鐘有效；沒網路時看不到照片） */
  useEffect(() => {
    const need = photos.map((p) => p.file_path).filter((p) => !urls[p])
    if (!need.length) return
    let active = true
    void supabase.storage
      .from(PHOTO_BUCKET)
      .createSignedUrls(need, SIGNED_SECONDS)
      .then(({ data }) => {
        if (!active || !data) return
        setUrls((u) => {
          const next = { ...u }
          for (const d of data) if (d.path && d.signedUrl) next[d.path] = d.signedUrl
          return next
        })
      })
    return () => {
      active = false
    }
  }, [photos, urls])

  // 簽名網址過期前清掉，下次需要時重新產生
  useEffect(() => {
    const t = window.setInterval(() => setUrls({}), (SIGNED_SECONDS - 60) * 1000)
    return () => window.clearInterval(t)
  }, [])

  const saveAnniversary = async (input: AnniversaryInput, existing?: Anniversary) => {
    if (!householdId) return
    // 提醒沒有改就不送，資料庫還沒執行 phase27 也能照常存
    const { remind, ...rest } = input
    const patch = remind === (existing?.remind ?? true) ? rest : input
    const { error } = existing
      ? await supabase.from('anniversaries').update(patch).eq('id', existing.id)
      : await supabase.from('anniversaries').insert({ ...patch, household_id: householdId })
    if (error && /remind/.test(error.message)) throw new Error('還不能勾「不提醒」：要先到 Supabase 執行一次 phase27_remind.sql。')
    if (error) throw error
    await load()
  }

  const removeAnniversary = async (a: Anniversary) => {
    const { error } = await supabase.from('anniversaries').delete().eq('id', a.id)
    if (error) throw error
    await load()
  }

  const saveMemory = async (input: MemoryInput, existing?: Memory): Promise<string> => {
    if (!householdId) throw new Error('找不到家庭')
    if (existing) {
      const { error } = await supabase.from('memories').update(input).eq('id', existing.id)
      if (error) throw error
      await load()
      return existing.id
    }
    const { data, error } = await supabase.from('memories').insert({ ...input, household_id: householdId }).select('id').single()
    if (error) throw error
    notifyPet()
    await load()
    return (data as { id: string }).id
  }

  const removeMemory = async (m: Memory) => {
    const paths = photos.filter((p) => p.memory_id === m.id).map((p) => p.file_path)
    if (paths.length) await supabase.storage.from(PHOTO_BUCKET).remove(paths)
    const { error } = await supabase.from('memories').delete().eq('id', m.id)
    if (error) throw error
    await load()
  }

  /** 上傳照片：先壓縮，再放進私人 bucket，最後寫紀錄（失敗就把檔案刪掉） */
  const addPhotos = async (memoryId: string, files: File[], onProgress?: (done: number, total: number) => void) => {
    if (!householdId) return
    const existing = photos.filter((p) => p.memory_id === memoryId)
    const room = MAX_PHOTOS - existing.length
    if (room <= 0) throw new Error(`每則回憶最多 ${MAX_PHOTOS} 張照片。`)
    const list = files.slice(0, room)
    let pos = existing.reduce((m, p) => Math.max(m, p.position), -1) + 1
    let done = 0
    let firstError: unknown = null
    for (const f of list) {
      try {
        const { blob, width, height } = await compressPhoto(f)
        const path = `${householdId}/${memoryId}/${crypto.randomUUID()}.jpg`
        const up = await supabase.storage.from(PHOTO_BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false })
        if (up.error) throw up.error
        const { error } = await supabase
          .from('memory_photos')
          .insert({ memory_id: memoryId, file_path: path, mime_type: 'image/jpeg', size_bytes: blob.size, width, height, position: Math.min(pos++, 100) })
        if (error) {
          await supabase.storage.from(PHOTO_BUCKET).remove([path])
          throw error
        }
      } catch (e) {
        firstError ??= e
      }
      onProgress?.(++done, list.length)
    }
    await load()
    if (firstError) throw firstError
    if (files.length > list.length) throw new Error(`每則回憶最多 ${MAX_PHOTOS} 張，多的照片沒有上傳。`)
  }

  const removePhoto = async (p: MemoryPhoto) => {
    const s = await supabase.storage.from(PHOTO_BUCKET).remove([p.file_path])
    if (s.error) throw s.error
    const { error } = await supabase.from('memory_photos').delete().eq('id', p.id)
    if (error) throw error
    await load()
  }

  const photosOf = (memoryId: string) => photos.filter((p) => p.memory_id === memoryId)

  return {
    anniversaries,
    memories,
    photos,
    urls,
    loading,
    error,
    missing,
    reload: load,
    saveAnniversary,
    removeAnniversary,
    saveMemory,
    removeMemory,
    addPhotos,
    removePhoto,
    photosOf,
  }
}

export type MemoriesApi = ReturnType<typeof useMemories>
