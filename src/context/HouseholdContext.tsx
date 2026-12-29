import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import { toMessage } from '../lib/errors'
import type { Household, Member, MemberRole, Profile } from '../lib/types'
import { clearBoot, readBoot, saveBoot } from '../lib/resume'
import { useAuth } from './AuthContext'
import { applyCategorySettings, CATEGORY_COLUMNS, type CategorySetting } from '../lib/categories'

type Status = 'loading' | 'none' | 'ready' | 'error'

interface HouseholdState {
  status: Status
  error: string | null
  profile: Profile | null
  household: Household | null
  role: MemberRole | null
  members: Member[]
  reload: () => Promise<void>
  /** 分類設定改變時 +1，讓畫面重新整理 */
  categoryVersion: number
  reloadCategories: () => Promise<void>
  /** 依 user id 顯示名稱 */
  nameOf: (userId: string | null | undefined) => string
}

/** 內容沒變就沿用原本的物件，畫面不用重畫 */
const keep = <T,>(old: T | null, next: T): T => (old && JSON.stringify(old) === JSON.stringify(next) ? old : next)

const HouseholdCtx = createContext<HouseholdState | null>(null)

export function HouseholdProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const uid = user?.id
  // 上次的家庭資料先拿來用，畫面馬上出現，再到背景更新
  const [boot] = useState(() => {
    const b = readBoot(uid)
    if (b?.categories) applyCategorySettings(b.categories)
    return b
  })
  const [status, setStatus] = useState<Status>(boot ? 'ready' : 'loading')
  const [error, setError] = useState<string | null>(null)
  const [profile, setProfile] = useState<Profile | null>(boot?.profile ?? null)
  const [household, setHousehold] = useState<Household | null>(boot?.household ?? null)
  const [role, setRole] = useState<MemberRole | null>(boot?.role ?? null)
  const [members, setMembers] = useState<Member[]>(boot?.members ?? [])
  const [categoryVersion, setCategoryVersion] = useState(0)

  const loadCategories = useCallback(async (hid: string) => {
    const { data, error } = await supabase.from('category_settings').select(CATEGORY_COLUMNS).eq('household_id', hid)
    if (error) return null // 還沒執行 phase6 SQL → 用內建分類
    const rows = (data ?? []) as CategorySetting[]
    applyCategorySettings(rows)
    setCategoryVersion((v) => v + 1)
    return rows
  }, [])

  const load = useCallback(async (background = false) => {
    if (!uid) return
    if (!background) setError(null)
    try {
      const [profRes, memRes] = await Promise.all([
        supabase.from('profiles').select('id, display_name, avatar_url').eq('id', uid).maybeSingle(),
        supabase.from('household_members').select('household_id, role').eq('user_id', uid).maybeSingle(),
      ])
      if (profRes.error) throw profRes.error
      if (memRes.error) throw memRes.error
      setProfile(profRes.data as Profile | null)

      if (!memRes.data) {
        setHousehold(null)
        setRole(null)
        setMembers([])
        clearBoot()
        setStatus('none')
        return
      }

      const hid = memRes.data.household_id as string
      const [hhRes, msRes] = await Promise.all([
        supabase.from('households').select('id, name, created_by, created_at').eq('id', hid).single(),
        supabase.from('household_members').select('user_id, role, joined_at').eq('household_id', hid),
      ])
      if (hhRes.error) throw hhRes.error
      if (msRes.error) throw msRes.error

      const rows = (msRes.data ?? []) as { user_id: string; role: MemberRole; joined_at: string }[]
      const ids = rows.map((r) => r.user_id)
      const profsRes = await supabase.from('profiles').select('id, display_name, avatar_url').in('id', ids)
      if (profsRes.error) throw profsRes.error
      const byId = new Map(((profsRes.data ?? []) as Profile[]).map((p) => [p.id, p]))
      const categories = await loadCategories(hid)

      const people: Member[] = rows
        .map((r) => ({
          ...r,
          display_name: byId.get(r.user_id)?.display_name || '成員',
          avatar_url: byId.get(r.user_id)?.avatar_url ?? null,
        }))
        .sort((a, b) => a.joined_at.localeCompare(b.joined_at))
      setHousehold((h) => keep(h, hhRes.data as Household))
      setRole(memRes.data.role as MemberRole)
      setMembers((m) => keep(m, people))
      saveBoot({ uid, profile: profRes.data as Profile | null, household: hhRes.data as Household, role: memRes.data.role as MemberRole, members: people, categories })
      setStatus('ready')
    } catch (e) {
      // 背景重新整理失敗（例如離線）就保留目前畫面，不要整個變成錯誤頁
      if (background) return
      const offline = !navigator.onLine || /Failed to fetch|NetworkError|Load failed|network/i.test(String((e as Error)?.message ?? e))
      setError(offline ? '目前沒有網路，這台手機也還沒存過資料。請連上網路打開一次 App，之後就能離線看了。' : toMessage(e))
      setStatus('error')
    }
  }, [uid, loadCategories])

  // 換人登入時整個元件會重建（App.tsx 的 key），所以這裡只要讀一次
  useEffect(() => {
    void load(!!boot)
  }, [load, boot])

  // 回到 App 時重新整理成員（例如另一半剛加入）
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load(true)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [load])

  const nameOf = useCallback(
    (id: string | null | undefined) => {
      if (!id) return ''
      const m = members.find((x) => x.user_id === id)
      if (m) return m.display_name
      if (id === profile?.id) return profile.display_name || '我'
      return '前成員'
    },
    [members, profile],
  )

  return (
    <HouseholdCtx.Provider value={{ status, error, profile, household, role, members, reload: () => load(), categoryVersion, reloadCategories: async () => { if (household) await loadCategories(household.id) }, nameOf }}>
      {children}
    </HouseholdCtx.Provider>
  )
}

export function useHousehold(): HouseholdState {
  const ctx = useContext(HouseholdCtx)
  if (!ctx) throw new Error('useHousehold must be used inside HouseholdProvider')
  return ctx
}
