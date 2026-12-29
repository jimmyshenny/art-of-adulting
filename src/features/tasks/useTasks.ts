import { useCallback, useEffect, useRef, useState } from 'react'
import { notifyPet } from '../../lib/intent'
import { supabase } from '../../lib/supabase'
import { toMessage } from '../../lib/errors'
import { TASK_COLUMNS, type Task, type TaskInsert, type TaskUpdate } from '../../lib/types'

const HISTORY_LIMIT = 30

/**
 * 讀取這個家的任務。RLS 會自動過濾：
 * 自己的個人任務 + 所有共同任務；看不到另一半的個人任務。
 */
export function useTasks(householdId: string | undefined) {
  const [open, setOpen] = useState<Task[]>([])
  const [done, setDone] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const load = useCallback(async () => {
    if (!householdId) return
    const [openRes, doneRes] = await Promise.all([
      supabase
        .from('household_tasks')
        .select(TASK_COLUMNS)
        .eq('household_id', householdId)
        .eq('is_done', false)
        .order('due_date', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: false }),
      supabase
        .from('household_tasks')
        .select(TASK_COLUMNS)
        .eq('household_id', householdId)
        .eq('is_done', true)
        .order('completed_at', { ascending: false })
        .limit(HISTORY_LIMIT),
    ])
    if (openRes.error || doneRes.error) {
      setError(toMessage(openRes.error ?? doneRes.error))
    } else {
      setError(null)
      setOpen((openRes.data ?? []) as Task[])
      setDone((doneRes.data ?? []) as Task[])
    }
    setLoading(false)
  }, [householdId])

  useEffect(() => {
    setLoading(true)
    void load()
  }, [load])

  // 即時同步：另一半新增／勾選共同任務時自動更新（Realtime 仍受 RLS 保護）
  useEffect(() => {
    if (!householdId) return
    const channel = supabase
      .channel(`household_tasks:${householdId}:${Math.random().toString(36).slice(2, 8)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'household_tasks', filter: `household_id=eq.${householdId}` },
        () => {
          window.clearTimeout(timer.current)
          timer.current = window.setTimeout(() => void load(), 250)
        },
      )
      .subscribe()
    return () => {
      window.clearTimeout(timer.current)
      void supabase.removeChannel(channel)
    }
  }, [householdId, load])

  const create = useCallback(
    async (input: TaskInsert) => {
      const { error } = await supabase.from('household_tasks').insert(input)
      if (error) throw error
      await load()
    },
    [load],
  )

  const update = useCallback(
    async (id: string, patch: TaskUpdate) => {
      const { error } = await supabase.from('household_tasks').update(patch).eq('id', id)
      if (error) throw error
      await load()
    },
    [load],
  )

  const toggleDone = useCallback(
    async (task: Task) => {
      // 先更新畫面，失敗再還原
      const next = !task.is_done
      setOpen((l) => (next ? l.filter((t) => t.id !== task.id) : l))
      try {
        const { error } = await supabase.from('household_tasks').update({ is_done: next }).eq('id', task.id)
        if (error) throw error
        if (next) notifyPet()
      } finally {
        await load()
      }
    },
    [load],
  )

  const remove = useCallback(
    async (id: string) => {
      const { error } = await supabase.from('household_tasks').delete().eq('id', id)
      if (error) throw error
      await load()
    },
    [load],
  )

  return { open, done, loading, error, reload: load, create, update, toggleDone, remove }
}

export type TasksApi = ReturnType<typeof useTasks>
