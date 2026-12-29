import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useHousehold } from '../../context/HouseholdContext'
import { supabase } from '../../lib/supabase'
import { useRealtime } from '../life/useLife'
import { MessagePop } from './MessagePop'

export interface Message {
  id: string
  author_id: string | null
  body: string
  created_at: string
  /** 對方看過的時間 */
  seen_at: string | null
}
const COLUMNS = 'id, author_id, body, created_at, seen_at'
const PAGE = 30
/** 短短一句，泡泡裡剛好看得完 */
export const MAX_CHARS = 20

interface MessagesApi {
  /** 舊的在前面 */
  items: Message[]
  /** null＝還在讀；false＝資料庫還沒執行 phase26 */
  ready: boolean | null
  /** 還有更早的沒讀進來 */
  more: boolean
  loadOlder: () => void
  me: string | undefined
  /** 另一半的名字；家裡只有自己時是 null */
  partner: string | null
  /** 對方寫的、還沒看過的有幾則 */
  unseen: number
  /** 有新留言或剛傳出去時加一，貓咪會開心跳一下 */
  pulse: number
  send: (body: string) => Promise<void>
  takeBack: (id: string) => Promise<void>
  markSeen: (ids: string[]) => void
  /** 泡泡正在畫面上的話，就不用另外跳出來 */
  setOnScreen: (on: boolean) => void
}
const Ctx = createContext<MessagesApi | null>(null)
export const useMessages = () => {
  const v = useContext(Ctx)
  if (!v) throw new Error('useMessages 要放在 MessagesProvider 裡面')
  return v
}

/** 貓咪幫兩個人傳話：對方說的一句話，出現在貓咪頭上的泡泡裡 */
export function MessagesProvider({ children, onOpen }: { children: ReactNode; onOpen: () => void }) {
  const { household, members, nameOf } = useHousehold()
  const { user } = useAuth()
  const hid = household?.id
  const me = user?.id
  const [items, setItems] = useState<Message[]>([])
  const [ready, setReady] = useState<boolean | null>(null)
  const [more, setMore] = useState(false)
  const [pulse, setPulse] = useState(0)
  const [pop, setPop] = useState<Message | null>(null)
  const want = useRef(PAGE)
  const newest = useRef<string | null>(null) // 對方最新一則的時間，拿來判斷有沒有新的
  const onScreen = useRef(false)

  const load = useCallback(async () => {
    if (!hid) return
    const { data, error } = await supabase.from('household_messages').select(COLUMNS).eq('household_id', hid).order('created_at', { ascending: false }).limit(want.current)
    if (error) {
      if (/does not exist|Could not find the table|schema cache/i.test(error.message)) setReady(false)
      return
    }
    const list = (data ?? []) as Message[]
    const first = newest.current === null
    const before = newest.current ?? ''
    const fresh = list.filter((m) => m.author_id !== me && !m.seen_at && m.created_at > before)
    newest.current = list.find((m) => m.author_id !== me)?.created_at ?? before
    if (fresh.length) {
      setPulse((n) => n + 1)
      if (!first && !onScreen.current && !document.hidden) setPop(fresh[0])
    }
    setMore(list.length === want.current)
    setItems(list.reverse())
    setReady(true)
  }, [hid, me])

  useEffect(() => {
    void load()
    // 從通知或別的 App 切回來時補讀
    const onVisible = () => document.visibilityState === 'visible' && void load()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [load])
  useRealtime('household_messages', ready ? hid : undefined, load)
  // 對方收回留言時也要跟著消失（刪除的通知不能用家庭來篩選，所以另外聽）
  useEffect(() => {
    if (!hid || !ready) return
    const ch = supabase
      .channel(`household_messages-del:${hid}:${Math.random().toString(36).slice(2, 8)}`)
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'household_messages' }, () => void load())
      .subscribe()
    return () => void supabase.removeChannel(ch)
  }, [hid, ready, load])

  const send = useCallback(
    async (body: string) => {
      const { error } = await supabase.from('household_messages').insert({ household_id: hid, body })
      if (error) throw error
      setPulse((n) => n + 1)
      await load()
    },
    [hid, load],
  )
  const takeBack = useCallback(
    async (id: string) => {
      const { error } = await supabase.from('household_messages').delete().eq('id', id)
      if (error) throw error
      await load()
    },
    [load],
  )
  const markSeen = useCallback(
    (ids: string[]) => {
      if (!ids.length) return
      const now = new Date().toISOString()
      setItems((list) => list.map((m) => (ids.includes(m.id) ? { ...m, seen_at: m.seen_at ?? now } : m)))
      void supabase.rpc('see_messages', { p_household: hid, p_ids: ids }).then(() => {})
    },
    [hid],
  )
  const loadOlder = useCallback(() => {
    want.current += PAGE
    void load()
  }, [load])
  const setOnScreen = useCallback((on: boolean) => void (onScreen.current = on), [])

  const other = members.find((m) => m.user_id !== me)
  const partner = other ? nameOf(other.user_id) || '另一半' : null
  const unseen = items.filter((m) => m.author_id !== me && !m.seen_at).length

  const api = useMemo<MessagesApi>(
    () => ({ items, ready, more, loadOlder, me, partner, unseen, pulse, send, takeBack, markSeen, setOnScreen }),
    [items, ready, more, loadOlder, me, partner, unseen, pulse, send, takeBack, markSeen, setOnScreen],
  )
  return (
    <Ctx.Provider value={api}>
      {children}
      {pop && <MessagePop key={pop.id} from={nameOf(pop.author_id)} body={pop.body} onDone={() => setPop(null)} onOpen={() => (setPop(null), onOpen())} />}
    </Ctx.Provider>
  )
}
