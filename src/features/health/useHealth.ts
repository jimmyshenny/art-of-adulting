import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { toMessage } from '../../lib/errors'
import {
  CHECKUP_COLUMNS,
  MED_COLUMNS,
  PROFILE_COLUMNS,
  VISIT_COLUMNS,
  type HealthCheckup,
  type HealthProfile,
  type HealthVisit,
  type Medication,
} from '../../lib/health'

type Table = 'health_profiles' | 'medications' | 'health_visits' | 'health_checkups'
type Row = Record<string, unknown>

export function useHealth(householdId: string | undefined) {
  const [profiles, setProfiles] = useState<HealthProfile[]>([])
  const [meds, setMeds] = useState<Medication[]>([])
  const [visits, setVisits] = useState<HealthVisit[]>([])
  const [checkups, setCheckups] = useState<HealthCheckup[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [missing, setMissing] = useState(false)
  const timer = useRef<number | undefined>(undefined)

  const load = useCallback(async () => {
    if (!householdId) return
    const [p, m, v, c] = await Promise.all([
      supabase.from('health_profiles').select(PROFILE_COLUMNS).eq('household_id', householdId),
      supabase.from('medications').select(MED_COLUMNS).eq('household_id', householdId).order('start_date', { ascending: false, nullsFirst: true }),
      supabase.from('health_visits').select(VISIT_COLUMNS).eq('household_id', householdId).order('visit_date', { ascending: false }).limit(300),
      supabase.from('health_checkups').select(CHECKUP_COLUMNS).eq('household_id', householdId).order('next_due', { ascending: true, nullsFirst: false }),
    ])
    const err = p.error ?? m.error ?? v.error ?? c.error
    if (err) {
      if (/does not exist|Could not find the table|schema cache/i.test(err.message)) setMissing(true)
      else setError(toMessage(err))
      setLoading(false)
      return
    }
    setProfiles((p.data ?? []) as HealthProfile[])
    setMeds((m.data ?? []) as Medication[])
    setVisits((v.data ?? []) as HealthVisit[])
    setCheckups((c.data ?? []) as HealthCheckup[])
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
    let ch = supabase.channel(`health-${householdId}:${Math.random().toString(36).slice(2, 8)}`)
    for (const t of ['health_profiles', 'medications', 'health_visits', 'health_checkups'])
      ch = ch.on('postgres_changes', { event: '*', schema: 'public', table: t, filter: `household_id=eq.${householdId}` }, later)
    ch.subscribe()
    return () => {
      window.clearTimeout(timer.current)
      void supabase.removeChannel(ch)
    }
  }, [householdId, load])

  /** 新增或更新一筆（id 有值就更新） */
  const save = async (table: Table, input: Row, id?: string) => {
    if (!householdId) return
    const { error } = id ? await supabase.from(table).update(input).eq('id', id) : await supabase.from(table).insert({ ...input, household_id: householdId })
    if (error) throw error
    await load()
  }
  const remove = async (table: Table, id: string) => {
    const { error } = await supabase.from(table).delete().eq('id', id)
    if (error) throw error
    await load()
  }

  return { profiles, meds, visits, checkups, loading, error, missing, reload: load, save, remove }
}

export type HealthApi = ReturnType<typeof useHealth>
