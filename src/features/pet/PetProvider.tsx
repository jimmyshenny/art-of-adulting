import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useHousehold } from '../../context/HouseholdContext'
import { supabase } from '../../lib/supabase'
import { useRealtime } from '../life/useLife'
import { KiwiRoom } from './KiwiRoom'
import { SnackPop } from './SnackPop'

export interface Pet {
  household_id: string
  name: string
  earned: number
  eaten: number
  last_earned_by: string | null
  last_fed_by: string | null
  last_fed_at: string | null
}
const COLUMNS = 'household_id, name, earned, eaten, last_earned_by, last_fed_by, last_fed_at'

/** Kiwi 在這支手機上出現的地方 */
export type PetShow = 'all' | 'home' | 'off'
export const PET_SHOW: { value: PetShow; label: string }[] = [
  { value: 'all', label: '每一頁' },
  { value: 'home', label: '只有首頁' },
  { value: 'off', label: '不顯示' },
]
const SHOW_KEY = 'aoa.pet.show'
const readShow = (): PetShow => {
  try {
    const v = localStorage.getItem(SHOW_KEY)
    return PET_SHOW.some((x) => x.value === v) ? (v as PetShow) : 'all'
  } catch {
    return 'all'
  }
}

interface PetApi {
  pet: Pet | null
  name: string
  snacks: number
  /** 圓潤程度 0～1，吃越多越圓 */
  fat: number
  /** 資料庫還沒有貓咪（phase19 還沒跑） */
  missing: boolean
  show: PetShow
  setShow: (s: PetShow) => void
  /** 家裡今天的事，讓 Kiwi 拿來聊天 */
  hints: string[]
  setHints: (h: string[]) => void
  openRoom: () => void
  roomOpen: boolean
  feed: () => Promise<boolean>
  rename: (name: string) => Promise<void>
}
const Ctx = createContext<PetApi | null>(null)
export const usePet = () => {
  const v = useContext(Ctx)
  if (!v) throw new Error('usePet 要放在 PetProvider 裡面')
  return v
}

export function PetProvider({ children }: { children: ReactNode }) {
  const { household } = useHousehold()
  const { user } = useAuth()
  const hid = household?.id
  const [pet, setPet] = useState<Pet | null>(null)
  const [missing, setMissing] = useState(false)
  const [show, setShowState] = useState(readShow)
  const [hints, setHints] = useState<string[]>([])
  const [roomOpen, setRoomOpen] = useState(false)
  const [pop, setPop] = useState<{ n: number; at: number } | null>(null)
  const known = useRef<number | null>(null)

  const take = useCallback(
    (p: Pet) => {
      // 自己剛做完一件事，跳出「獲得小魚餅乾」；對方做的就安靜地加上去
      const more = known.current === null ? 0 : p.earned - known.current
      known.current = p.earned
      if (more > 0 && p.last_earned_by === user?.id) setPop((x) => ({ n: (x && Date.now() - x.at < 2600 ? x.n : 0) + more, at: Date.now() }))
      setPet(p)
    },
    [user?.id],
  )
  const load = useCallback(async () => {
    if (!hid) return
    const { data, error } = await supabase.from('household_pet').select(COLUMNS).eq('household_id', hid).maybeSingle()
    if (error) return setMissing(/does not exist|Could not find the table|schema cache/i.test(error.message))
    setMissing(false)
    if (data) take(data as Pet)
  }, [hid, take])

  useEffect(() => {
    void load()
  }, [load])
  useRealtime('household_pet', missing ? undefined : hid, load)
  useEffect(() => {
    let t = 0
    const on = () => {
      window.clearTimeout(t)
      t = window.setTimeout(() => void load(), 150)
    }
    window.addEventListener('aoa:pet-check', on)
    return () => {
      window.clearTimeout(t)
      window.removeEventListener('aoa:pet-check', on)
    }
  }, [load])

  const feed = useCallback(async () => {
    const { data, error } = await supabase.rpc('feed_pet', { p_household: hid })
    if (error) throw error
    const row = (Array.isArray(data) ? data[0] : data) as Pet | undefined
    if (row) take(row)
    else void load() // 對方剛好先餵掉最後一個
    return !!row
  }, [hid, take, load])
  const rename = useCallback(
    async (name: string) => {
      const { error } = await supabase.from('household_pet').update({ name }).eq('household_id', hid)
      if (error) throw error
      setPet((p) => p && { ...p, name })
    },
    [hid],
  )
  const setShow = useCallback((s: PetShow) => {
    setShowState(s)
    try {
      localStorage.setItem(SHOW_KEY, s)
    } catch {
      /* ignore */
    }
  }, [])
  const openRoom = useCallback(() => setRoomOpen(true), [])
  const closeRoom = useCallback(() => setRoomOpen(false), [])

  const api = useMemo<PetApi>(
    () => ({
      pet,
      name: pet?.name ?? 'Kiwi',
      snacks: pet ? Math.max(0, pet.earned - pet.eaten) : 0,
      fat: Math.round((1 - Math.exp(-(pet?.eaten ?? 0) / 200)) * 100) / 100,
      missing,
      show,
      setShow,
      hints,
      setHints,
      openRoom,
      roomOpen,
      feed,
      rename,
    }),
    [pet, missing, show, setShow, hints, openRoom, roomOpen, feed, rename],
  )
  return (
    <Ctx.Provider value={api}>
      {children}
      {roomOpen && <KiwiRoom onClose={closeRoom} />}
      {pop && show !== 'off' && !roomOpen && <SnackPop key={pop.at} n={pop.n} onDone={() => setPop(null)} onOpen={() => (setPop(null), openRoom())} />}
    </Ctx.Provider>
  )
}
