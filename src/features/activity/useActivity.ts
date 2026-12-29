import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { View } from '../../components/Layout'
import { categoryLabel } from '../../lib/finance'

export interface Activity {
  id: string
  household_id: string
  actor_id: string | null
  entity: string
  action: 'insert' | 'update' | 'delete' | 'complete' | 'reopen' | 'bought' | 'share' | 'unshare'
  row_id: string | null
  title: string | null
  detail: string | null
  created_at: string
}

const COLUMNS = 'id, household_id, actor_id, entity, action, row_id, title, detail, created_at'
const seenKey = (uid: string) => `aoa.activity.seen.${uid}`

export function readSeen(uid: string): string {
  try {
    return localStorage.getItem(seenKey(uid)) ?? ''
  } catch {
    return ''
  }
}

/** 對方對共同資料的新增、修改、刪除（只抓別人做的） */
export function useActivity(householdId: string | undefined, myId: string | undefined) {
  const [items, setItems] = useState<Activity[]>([])
  const [missing, setMissing] = useState(false)
  const [seen, setSeen] = useState(() => (myId ? readSeen(myId) : ''))
  const timer = useRef<number | undefined>(undefined)

  const load = useCallback(async () => {
    if (!householdId || !myId) return
    const { data, error } = await supabase
      .from('activity_log')
      .select(COLUMNS)
      .eq('household_id', householdId)
      // 對方做的，加上系統公告（沒有作者）
      .or(`actor_id.is.null,actor_id.neq.${myId}`)
      .order('created_at', { ascending: false })
      .limit(60)
    if (error) {
      if (/does not exist|Could not find the table|schema cache/i.test(error.message)) setMissing(true)
      return
    }
    setItems((data ?? []) as Activity[])
  }, [householdId, myId])

  useEffect(() => {
    void load()
    if (!householdId) return
    const ch = supabase
      .channel(`activity-${householdId}:${Math.random().toString(36).slice(2, 8)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'activity_log', filter: `household_id=eq.${householdId}` }, () => {
        window.clearTimeout(timer.current)
        timer.current = window.setTimeout(() => void load(), 500)
      })
      .subscribe()
    const onVisible = () => document.visibilityState === 'visible' && void load()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearTimeout(timer.current)
      document.removeEventListener('visibilitychange', onVisible)
      void supabase.removeChannel(ch)
    }
  }, [householdId, load])

  const unread = items.filter((a) => a.created_at > seen).length

  const markSeen = () => {
    if (!myId || !items.length) return
    const latest = items[0].created_at
    try {
      localStorage.setItem(seenKey(myId), latest)
    } catch {
      /* ignore */
    }
    setSeen(latest)
  }

  return { items, unread, seen, missing, markSeen, reload: load }
}

/* ---------------- 文字與跳轉 ---------------- */

const ENTITY: Record<string, { label: string; view: View; lifeTab?: string; growTab?: string }> = {
  task: { label: '待辦', view: 'life', lifeTab: 'tasks' },
  shopping: { label: '採買', view: 'life', lifeTab: 'shopping' },
  note: { label: '筆記', view: 'life', lifeTab: 'notes' },
  expense: { label: '支出', view: 'finances' },
  income: { label: '收入', view: 'finances' },
  fixed_income: { label: '固定收入', view: 'finances' },
  account: { label: '帳戶', view: 'finances' },
  fixed: { label: '固定支出', view: 'finances' },
  budget: { label: '預算', view: 'finances' },
  recipe: { label: '食譜', view: 'cooking' },
  meal: { label: '菜單', view: 'cooking' },
  policy: { label: '保單', view: 'insurance' },
  anniversary: { label: '紀念日', view: 'grow', growTab: 'memories' },
  memory: { label: '回憶', view: 'grow', growTab: 'memories' },
  photo: { label: '照片', view: 'grow', growTab: 'memories' },
  goal: { label: '目標', view: 'grow', growTab: 'goals' },
  goal_entry: { label: '目標紀錄', view: 'grow', growTab: 'goals' },
  goal_step: { label: '步驟', view: 'grow', growTab: 'goals' },
  gratitude: { label: '感謝', view: 'grow', growTab: 'thanks' },
  plan: { label: '成長計畫', view: 'grow', growTab: 'month' },
  category: { label: '分類', view: 'settings' },
  notice: { label: '公告', view: 'settings' },
  home: { label: '首頁照片與經文', view: 'home' },
  health: { label: '健康紀錄', view: 'insurance' },
}

export const activityTarget = (a: Activity) => ENTITY[a.entity] ?? { label: '資料', view: 'home' as View }

const q = (t: string | null) => (t ? `「${t}」` : '')

/** 例如：新增了待辦「倒垃圾」 */
export function describe(a: Activity): { text: string; sub: string } {
  const e = activityTarget(a)
  const title = a.entity === 'expense' && a.title && /^[a-z_]+$/.test(a.title) ? categoryLabel(a.title) : a.entity === 'budget' ? (a.title === 'total' ? '每月總預算' : categoryLabel(a.title)) : a.title
  const sub = a.entity === 'meal' && a.detail ? a.detail.replace(/-/g, '/') : a.entity === 'gratitude' ? '' : (a.detail ?? '')

  switch (a.entity) {
    case 'health':
      return { text: a.action === 'delete' ? '刪除了一筆健康紀錄' : '更新了健康紀錄', sub: '' }
    case 'home':
      return { text: '更新了首頁的照片或經文', sub: '' }
    case 'notice':
      return { text: a.title ?? '', sub: a.detail ?? '' }
    case 'goal_entry':
      return { text: `${a.detail?.startsWith('NT$') ? `存了 ${a.detail} 到` : '記錄了一次'}目標${q(title)}`, sub: '' }
    case 'photo':
      return { text: a.action === 'delete' ? `刪除了回憶${q(title)}的一張照片` : `在回憶${q(title)}加了照片`, sub: '' }
    case 'gratitude':
      return { text: a.action === 'insert' ? `寫了一則${a.detail === 'jehovah' ? '感謝耶和華' : '感謝'}` : a.action === 'delete' ? '刪除了一則感謝' : '修改了一則感謝', sub: '' }
  }

  const verb: Record<Activity['action'], string> = {
    insert: '新增了',
    update: '修改了',
    delete: '刪除了',
    complete: '完成了',
    reopen: a.entity === 'shopping' ? '把這項改回還沒買：' : '取消完成',
    bought: '買好了',
    share: '分享了',
    unshare: '把這項改成只有自己看得到：',
  }
  const label = a.action === 'bought' || a.action === 'complete' || a.action === 'reopen' ? '' : e.label
  return { text: `${verb[a.action]}${label}${q(title)}`, sub }
}

export function timeAgo(iso: string, now = Date.now()): string {
  const diff = Math.max(0, now - new Date(iso).getTime()) / 1000
  if (diff < 60) return '剛剛'
  if (diff < 3600) return `${Math.floor(diff / 60)} 分鐘前`
  if (diff < 86400) return `${Math.floor(diff / 3600)} 小時前`
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)} 天前`
  const d = new Date(iso)
  return `${d.getMonth() + 1}/${d.getDate()}`
}
