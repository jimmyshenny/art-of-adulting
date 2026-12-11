import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { toMessage } from '../../lib/errors'
import {
  CHALLENGE_COLUMNS,
  NOTE_COLUMNS,
  QUALITY_COLUMNS,
  RECORD_COLUMNS,
  RESOURCE_COLUMNS,
  SUGGESTED_QUALITIES,
  type Challenge,
  type PracticeRecord,
  type Quality,
  type Resource,
  type ResourceKind,
  type StudyNote,
} from '../../lib/grow'
import type { Visibility } from '../../lib/types'

export type QualityInput = Pick<Quality, 'title' | 'en_title' | 'intro' | 'scriptures' | 'examples' | 'questions' | 'practice'>
export type ResourceInput = { quality_id: string | null; kind: ResourceKind; title: string; url: string | null; source: string | null; note: string | null }

export function useGrow(householdId: string | undefined, weekStart: string) {
  const [qualities, setQualities] = useState<Quality[]>([])
  const [resources, setResources] = useState<Resource[]>([])
  const [notes, setNotes] = useState<StudyNote[]>([])
  const [challenge, setChallenge] = useState<Challenge | null>(null)
  const [records, setRecords] = useState<PracticeRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const load = useCallback(async () => {
    if (!householdId) return
    const [q, r, n, c] = await Promise.all([
      supabase.from('qualities').select(QUALITY_COLUMNS).eq('household_id', householdId).order('position').order('title'),
      supabase.from('study_resources').select(RESOURCE_COLUMNS).eq('household_id', householdId).order('created_at', { ascending: false }),
      supabase.from('study_notes').select(NOTE_COLUMNS).eq('household_id', householdId).order('created_at', { ascending: false }).limit(300),
      supabase.from('practice_challenges').select(CHALLENGE_COLUMNS).eq('household_id', householdId).eq('week_start', weekStart).maybeSingle(),
    ])
    const err = q.error ?? r.error ?? n.error ?? c.error
    if (err) {
      setError(toMessage(err))
      setLoading(false)
      return
    }
    const ch = (c.data ?? null) as Challenge | null
    let recs: PracticeRecord[] = []
    if (ch) {
      const rr = await supabase.from('practice_records').select(RECORD_COLUMNS).eq('challenge_id', ch.id).order('record_date')
      if (rr.error) {
        setError(toMessage(rr.error))
        setLoading(false)
        return
      }
      recs = (rr.data ?? []) as PracticeRecord[]
    }
    setQualities((q.data ?? []) as Quality[])
    setResources((r.data ?? []) as Resource[])
    setNotes((n.data ?? []) as StudyNote[])
    setChallenge(ch)
    setRecords(recs)
    setError(null)
    setLoading(false)
  }, [householdId, weekStart])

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
      .channel(`grow:${householdId}:${weekStart}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'study_notes', filter }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'practice_records', filter }, refresh)
      .subscribe()
    return () => {
      window.clearTimeout(timer.current)
      void supabase.removeChannel(channel)
    }
  }, [householdId, weekStart, load])

  const run = async (p: PromiseLike<{ error: unknown }>) => {
    const { error } = await p
    if (error) throw error
    await load()
  }

  return {
    qualities,
    resources,
    notes,
    challenge,
    records,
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
    addNote: (qualityId: string | null, body: string, visibility: Visibility) =>
      run(supabase.from('study_notes').insert({ household_id: householdId, quality_id: qualityId, body, visibility })),
    removeNote: (id: string) => run(supabase.from('study_notes').delete().eq('id', id)),
    setChallenge: (quality: Quality | null, theme: string, prompts: string) =>
      run(
        challenge
          ? supabase.from('practice_challenges').update({ quality_id: quality?.id ?? null, theme, prompts }).eq('id', challenge.id)
          : supabase.from('practice_challenges').insert({ household_id: householdId, week_start: weekStart, quality_id: quality?.id ?? null, theme, prompts }),
      ),
    /** 記錄自己某一天的實踐（同一天只有一筆，已存在就更新） */
    saveRecord: (existing: PracticeRecord | undefined, date: string, practiced: boolean, reflection: string | null, visibility: Visibility) =>
      run(
        existing
          ? supabase.from('practice_records').update({ practiced, reflection, visibility }).eq('id', existing.id)
          : supabase.from('practice_records').insert({ challenge_id: challenge!.id, household_id: householdId, record_date: date, practiced, reflection, visibility }),
      ),
    removeRecord: (id: string) => run(supabase.from('practice_records').delete().eq('id', id)),
  }
}

export type GrowApi = ReturnType<typeof useGrow>
