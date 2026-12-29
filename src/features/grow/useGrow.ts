import { useCallback, useEffect, useRef, useState } from 'react'
import { notifyPet } from '../../lib/intent'
import { supabase } from '../../lib/supabase'
import { toMessage } from '../../lib/errors'
import {
  GRATITUDE_COLUMNS,
  NOTE_COLUMNS,
  PLAN_COLUMNS,
  QUALITY_COLUMNS,
  RESOURCE_COLUMNS,
  SUGGESTED_QUALITIES,
  type GratitudeEntry,
  type GratitudeKind,
  type GrowthPlan,
  type Progress,
  type Quality,
  type Resource,
  type ResourceKind,
  type StudyNote,
} from '../../lib/grow'
import type { Visibility } from '../../lib/types'

export type QualityInput = Pick<Quality, 'title' | 'en_title' | 'intro' | 'scriptures' | 'examples' | 'questions' | 'practice'>
export type ResourceInput = { quality_id: string | null; kind: ResourceKind; title: string; url: string | null; source: string | null; note: string | null }

export type PlanInput = Pick<GrowthPlan, 'visibility' | 'weaknesses' | 'quality_id' | 'quality_title' | 'goal'>

export function useGrow(householdId: string | undefined) {
  const [qualities, setQualities] = useState<Quality[]>([])
  const [resources, setResources] = useState<Resource[]>([])
  const [notes, setNotes] = useState<StudyNote[]>([])
  const [plans, setPlans] = useState<GrowthPlan[]>([])
  const [gratitude, setGratitude] = useState<GratitudeEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const load = useCallback(async () => {
    if (!householdId) return
    const [q, r, n, p, g] = await Promise.all([
      supabase.from('qualities').select(QUALITY_COLUMNS).eq('household_id', householdId).order('position').order('title'),
      supabase.from('study_resources').select(RESOURCE_COLUMNS).eq('household_id', householdId).order('created_at', { ascending: false }),
      supabase.from('study_notes').select(NOTE_COLUMNS).eq('household_id', householdId).order('created_at', { ascending: false }).limit(300),
      supabase.from('growth_plans').select(PLAN_COLUMNS).eq('household_id', householdId).order('month', { ascending: false }).limit(60),
      supabase
        .from('gratitude_entries')
        .select(GRATITUDE_COLUMNS)
        .eq('household_id', householdId)
        .order('entry_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(300),
    ])
    const err = q.error ?? r.error ?? n.error ?? p.error ?? g.error
    if (err) {
      setError(toMessage(err))
      setLoading(false)
      return
    }
    setQualities((q.data ?? []) as Quality[])
    setResources((r.data ?? []) as Resource[])
    setNotes((n.data ?? []) as StudyNote[])
    setPlans((p.data ?? []) as GrowthPlan[])
    setGratitude((g.data ?? []) as GratitudeEntry[])
    setError(null)
    setLoading(false)
  }, [householdId])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!householdId) return
    const refresh = () => {
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => void load(), 300)
    }
    const filter = `household_id=eq.${householdId}`
    const channel = supabase
      .channel(`grow:${householdId}:${Math.random().toString(36).slice(2, 8)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'study_notes', filter }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'growth_plans', filter }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gratitude_entries', filter }, refresh)
      .subscribe()
    return () => {
      window.clearTimeout(timer.current)
      void supabase.removeChannel(channel)
    }
  }, [householdId, load])

  const run = async (p: PromiseLike<{ error: unknown }>) => {
    const { error } = await p
    if (error) throw error
    await load()
  }

  return {
    qualities,
    resources,
    notes,
    plans,
    gratitude,
    loading,
    error,
    reload: load,
    seedQualities: () =>
      run(
        supabase.from('qualities').insert(
          SUGGESTED_QUALITIES.filter((s) => !qualities.some((q) => q.title === s.title)).map((s, i) => ({ ...s, household_id: householdId, position: i })),
        ),
      ),
    saveQuality: (id: string | null, input: QualityInput) =>
      run(id ? supabase.from('qualities').update(input).eq('id', id) : supabase.from('qualities').insert({ ...input, household_id: householdId, position: qualities.length })),
    removeQuality: (id: string) => run(supabase.from('qualities').delete().eq('id', id)),
    addResource: (input: ResourceInput) => run(supabase.from('study_resources').insert({ ...input, household_id: householdId })),
    removeResource: (id: string) => run(supabase.from('study_resources').delete().eq('id', id)),
    updateResource: (id: string, input: ResourceInput) => run(supabase.from('study_resources').update(input).eq('id', id)),
    updateNote: (id: string, body: string, visibility: Visibility) => run(supabase.from('study_notes').update({ body, visibility }).eq('id', id)),
    addNote: (qualityId: string | null, body: string, visibility: Visibility) =>
      run(supabase.from('study_notes').insert({ household_id: householdId, quality_id: qualityId, body, visibility })),
    removeNote: (id: string) => run(supabase.from('study_notes').delete().eq('id', id)),
    savePlan: (existing: GrowthPlan | undefined, month: string, input: PlanInput) =>
      run(
        existing
          ? supabase.from('growth_plans').update(input).eq('id', existing.id)
          : supabase.from('growth_plans').insert({ ...input, month, household_id: householdId }),
      ),
    reviewPlan: (id: string, progress: Progress, note: string | null) =>
      run(supabase.from('growth_plans').update({ review_progress: progress, review_note: note, reviewed_at: new Date().toISOString() }).eq('id', id)),
    removePlan: (id: string) => run(supabase.from('growth_plans').delete().eq('id', id)),
    addGratitude: (kind: GratitudeKind, body: string, entryDate: string, visibility: Visibility) =>
      run(supabase.from('gratitude_entries').insert({ household_id: householdId, kind, body, entry_date: entryDate, visibility })).then((x) => {
        notifyPet()
        return x
      }),
    removeGratitude: (id: string) => run(supabase.from('gratitude_entries').delete().eq('id', id)),
  }
}

export type GrowApi = ReturnType<typeof useGrow>
