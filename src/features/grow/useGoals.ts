import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { toMessage } from '../../lib/errors'
import { ENTRY_COLUMNS, GOAL_COLUMNS, STEP_COLUMNS, type Goal, type GoalEntry, type GoalStatus, type GoalStep } from '../../lib/goals'

export type GoalInput = Pick<Goal, 'visibility' | 'title' | 'why' | 'kind' | 'target_count' | 'unit' | 'target_amount' | 'habit_period' | 'habit_times' | 'due_date'>

export function useGoals(householdId: string | undefined) {
  const [goals, setGoals] = useState<Goal[]>([])
  const [entries, setEntries] = useState<GoalEntry[]>([])
  const [steps, setSteps] = useState<GoalStep[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [missing, setMissing] = useState(false)
  const timer = useRef<number | undefined>(undefined)

  const load = useCallback(async () => {
    if (!householdId) return
    const g = await supabase.from('goals').select(GOAL_COLUMNS).eq('household_id', householdId).order('created_at', { ascending: false })
    if (g.error) {
      if (/does not exist|Could not find the table|schema cache/i.test(g.error.message)) setMissing(true)
      else setError(toMessage(g.error))
      setLoading(false)
      return
    }
    const list = (g.data ?? []) as Goal[]
    const ids = list.map((x) => x.id)
    if (ids.length) {
      const [e, s] = await Promise.all([
        supabase.from('goal_entries').select(ENTRY_COLUMNS).in('goal_id', ids).order('entry_date', { ascending: false }).order('created_at', { ascending: false }),
        supabase.from('goal_steps').select(STEP_COLUMNS).in('goal_id', ids).order('position').order('title'),
      ])
      const err = e.error ?? s.error
      if (err) {
        setError(toMessage(err))
        setLoading(false)
        return
      }
      setEntries((e.data ?? []) as GoalEntry[])
      setSteps((s.data ?? []) as GoalStep[])
    } else {
      setEntries([])
      setSteps([])
    }
    setGoals(list)
    setError(null)
    setLoading(false)
  }, [householdId])

  useEffect(() => {
    void load()
    if (!householdId) return
    const later = () => {
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => void load(), 400)
    }
    const ch = supabase
      .channel(`goals-${householdId}:${Math.random().toString(36).slice(2, 8)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'goals', filter: `household_id=eq.${householdId}` }, later)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'goal_entries' }, later)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'goal_steps' }, later)
      .subscribe()
    return () => {
      window.clearTimeout(timer.current)
      void supabase.removeChannel(ch)
    }
  }, [householdId, load])

  const run = async (p: PromiseLike<{ error: unknown }>) => {
    const { error } = await p
    if (error) throw error
    await load()
  }

  return {
    goals,
    entries,
    steps,
    loading,
    error,
    missing,
    reload: load,
    entriesOf: (id: string) => entries.filter((e) => e.goal_id === id),
    stepsOf: (id: string) => steps.filter((s) => s.goal_id === id),
    saveGoal: async (input: GoalInput, existing?: Goal): Promise<string> => {
      if (!householdId) throw new Error('找不到家庭')
      if (existing) {
        // 種類建立後不能改
        const { kind: _kind, ...rest } = input
        void _kind
        await run(supabase.from('goals').update(rest).eq('id', existing.id))
        return existing.id
      }
      const { data, error } = await supabase.from('goals').insert({ ...input, household_id: householdId }).select('id').single()
      if (error) throw error
      await load()
      return (data as { id: string }).id
    },
    setStatus: (g: Goal, status: GoalStatus) => run(supabase.from('goals').update({ status }).eq('id', g.id)),
    removeGoal: (g: Goal) => run(supabase.from('goals').delete().eq('id', g.id)),
    addEntry: (goalId: string, e: { entry_date: string; amount?: number | null; count?: number; note?: string | null }) =>
      run(supabase.from('goal_entries').insert({ goal_id: goalId, entry_date: e.entry_date, amount: e.amount ?? null, count: e.count ?? 1, note: e.note ?? null })),
    removeEntry: (e: GoalEntry) => run(supabase.from('goal_entries').delete().eq('id', e.id)),
    addStep: (goalId: string, title: string) => {
      const pos = Math.min(1000, steps.filter((s) => s.goal_id === goalId).reduce((m, s) => Math.max(m, s.position), -10) + 10)
      return run(supabase.from('goal_steps').insert({ goal_id: goalId, title, position: pos }))
    },
    toggleStep: (s: GoalStep) => {
      setSteps((list) => list.map((x) => (x.id === s.id ? { ...x, is_done: !x.is_done } : x)))
      return run(supabase.from('goal_steps').update({ is_done: !s.is_done }).eq('id', s.id))
    },
    removeStep: (s: GoalStep) => run(supabase.from('goal_steps').delete().eq('id', s.id)),
  }
}

export type GoalsApi = ReturnType<typeof useGoals>
