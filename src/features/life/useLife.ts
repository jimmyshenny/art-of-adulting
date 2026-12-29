import { useCallback, useEffect, useRef, useState } from 'react'
import { notifyPet } from '../../lib/intent'
import { supabase } from '../../lib/supabase'
import { toMessage } from '../../lib/errors'
import { NOTE_COLUMNS, SHOP_COLUMNS, type Note, type NoteCategory, type ShopCategory, type ShoppingItem } from '../../lib/life'
import type { Visibility } from '../../lib/types'

/** 即時同步的通用小工具 */
export function useRealtime(table: string, householdId: string | undefined, onChange: () => void) {
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (!householdId) return
    const channel = supabase
      .channel(`${table}:${householdId}:${Math.random().toString(36).slice(2, 8)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table, filter: `household_id=eq.${householdId}` }, () => {
        window.clearTimeout(timer.current)
        timer.current = window.setTimeout(onChange, 250)
      })
      .subscribe()
    return () => {
      window.clearTimeout(timer.current)
      void supabase.removeChannel(channel)
    }
  }, [table, householdId, onChange])
}

export function useShopping(householdId: string | undefined) {
  const [items, setItems] = useState<ShoppingItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!householdId) return
    const { data, error } = await supabase
      .from('shopping_items')
      .select(SHOP_COLUMNS)
      .eq('household_id', householdId)
      .order('is_bought', { ascending: true })
      .order('created_at', { ascending: false })
      .limit(300)
    if (error) setError(toMessage(error))
    else {
      setError(null)
      setItems((data ?? []) as ShoppingItem[])
    }
    setLoading(false)
  }, [householdId])

  useEffect(() => {
    void load()
  }, [load])
  useRealtime('shopping_items', householdId, load)

  const add = useCallback(
    async (name: string, quantity: string | null, category: ShopCategory) => {
      const { error } = await supabase.from('shopping_items').insert({ household_id: householdId, name, quantity, category })
      if (error) throw error
      await load()
    },
    [householdId, load],
  )

  const addMany = useCallback(
    async (rows: { name: string; quantity: string | null; category: ShopCategory; notes: string | null }[]) => {
      if (!rows.length) return
      const { error } = await supabase.from('shopping_items').insert(rows.map((r) => ({ ...r, household_id: householdId })))
      if (error) throw error
      await load()
    },
    [householdId, load],
  )

  const toggle = useCallback(
    async (item: ShoppingItem) => {
      const bought = !item.is_bought
      setItems((l) => l.map((x) => (x.id === item.id ? { ...x, is_bought: bought } : x)))
      const { error } = await supabase.from('shopping_items').update({ is_bought: bought }).eq('id', item.id)
      if (!error && bought) notifyPet()
      await load()
      if (error) throw error
    },
    [load],
  )

  const update = useCallback(
    async (id: string, patch: Partial<Pick<ShoppingItem, 'name' | 'quantity' | 'category' | 'notes'>>) => {
      const { error } = await supabase.from('shopping_items').update(patch).eq('id', id)
      if (error) throw error
      await load()
    },
    [load],
  )

  const remove = useCallback(
    async (id: string) => {
      const { error } = await supabase.from('shopping_items').delete().eq('id', id)
      if (error) throw error
      await load()
    },
    [load],
  )

  const clearBought = useCallback(async () => {
    const { error } = await supabase.from('shopping_items').delete().eq('household_id', householdId).eq('is_bought', true)
    if (error) throw error
    await load()
  }, [householdId, load])

  return { items, loading, error, reload: load, add, addMany, toggle, update, remove, clearBought }
}

export interface NoteInput {
  visibility: Visibility
  title: string
  body: string
  category: NoteCategory
  pinned: boolean
}

export function useNotes(householdId: string | undefined) {
  const [notes, setNotes] = useState<Note[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!householdId) return
    const { data, error } = await supabase
      .from('household_notes')
      .select(NOTE_COLUMNS)
      .eq('household_id', householdId)
      .order('pinned', { ascending: false })
      .order('updated_at', { ascending: false })
      .limit(200)
    if (error) setError(toMessage(error))
    else {
      setError(null)
      setNotes((data ?? []) as Note[])
    }
    setLoading(false)
  }, [householdId])

  useEffect(() => {
    void load()
  }, [load])
  useRealtime('household_notes', householdId, load)

  const create = useCallback(
    async (input: NoteInput) => {
      const { error } = await supabase.from('household_notes').insert({ ...input, household_id: householdId })
      if (error) throw error
      await load()
    },
    [householdId, load],
  )
  const update = useCallback(
    async (id: string, patch: Partial<NoteInput>) => {
      const { error } = await supabase.from('household_notes').update(patch).eq('id', id)
      if (error) throw error
      await load()
    },
    [load],
  )
  const remove = useCallback(
    async (id: string) => {
      const { error } = await supabase.from('household_notes').delete().eq('id', id)
      if (error) throw error
      await load()
    },
    [load],
  )

  return { notes, loading, error, reload: load, create, update, remove }
}
