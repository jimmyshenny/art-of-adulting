import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { toMessage } from '../../lib/errors'
import { DOC_BUCKET, DOC_MAX_BYTES, DOC_TYPES, POLICY_COLUMNS, type Policy, type PolicyDocument, type ReviewItem, type ReviewKind } from '../../lib/insurance'

export type PolicyInput = Omit<Policy, 'id' | 'household_id' | 'owner_id' | 'fixed_expense_id' | 'updated_by' | 'created_at' | 'updated_at'> & {
  policy_number?: string | null
}

export function usePolicies(householdId: string | undefined) {
  const [policies, setPolicies] = useState<Policy[]>([])
  const [linkedDue, setLinkedDue] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!householdId) return
    const { data, error } = await supabase.from('insurance_policies').select(POLICY_COLUMNS).eq('household_id', householdId).order('insurer')
    if (error) {
      setError(toMessage(error))
      setLoading(false)
      return
    }
    const list = (data ?? []) as Policy[]
    // 有連動固定支出的，下次繳費日以固定支出為準（按「已繳」後會往後推）
    const ids = list.map((p) => p.fixed_expense_id).filter((x): x is string => !!x)
    const due: Record<string, string> = {}
    if (ids.length) {
      const f = await supabase.from('fixed_expenses').select('id, next_due').in('id', ids)
      for (const r of (f.data ?? []) as { id: string; next_due: string }[]) due[r.id] = r.next_due
    }
    setPolicies(list)
    setLinkedDue(due)
    setError(null)
    setLoading(false)
  }, [householdId])

  useEffect(() => {
    void load()
  }, [load])

  const nextPayment = (p: Policy) => (p.fixed_expense_id && linkedDue[p.fixed_expense_id]) || p.next_payment

  /** 新增或更新保單；sync=true 時同步建立／更新固定支出 */
  const save = useCallback(
    async (existing: Policy | null, input: PolicyInput, sync: boolean, isOwner: boolean, me: string) => {
      const body: Record<string, unknown> = { ...input }
      if (existing && !isOwner) delete body.visibility
      let id = existing?.id ?? null
      if (existing) {
        const { error } = await supabase.from('insurance_policies').update(body).eq('id', existing.id)
        if (error) throw error
      } else {
        const { data, error } = await supabase.from('insurance_policies').insert({ ...body, household_id: householdId }).select('id').single()
        if (error) throw error
        id = (data as { id: string }).id
      }

      const canSync = sync && input.premium && input.cycle && input.next_payment
      const fixedFields = canSync
        ? {
            name: `保費：${input.insurer} ${input.name}`.slice(0, 60),
            amount: input.premium!,
            cycle: input.cycle!,
            next_due: input.next_payment!,
            category: 'insurance',
          }
        : null

      if (fixedFields && existing?.fixed_expense_id) {
        const { error } = await supabase.from('fixed_expenses').update(fixedFields).eq('id', existing.fixed_expense_id)
        if (error) throw error
      } else if (fixedFields) {
        const vis = existing && !isOwner ? existing.visibility : input.visibility
        const { data, error } = await supabase
          .from('fixed_expenses')
          .insert({ ...fixedFields, household_id: householdId, visibility: vis, payer_id: vis === 'personal' ? me : null, auto_pay: false, is_active: true })
          .select('id')
          .single()
        if (error) throw error
        const link = await supabase.from('insurance_policies').update({ fixed_expense_id: (data as { id: string }).id }).eq('id', id!)
        if (link.error) throw link.error
      } else if (!sync && existing?.fixed_expense_id) {
        const { error } = await supabase.from('insurance_policies').update({ fixed_expense_id: null }).eq('id', existing.id)
        if (error) throw error
      }
      await load()
    },
    [householdId, load],
  )

  const remove = useCallback(
    async (p: Policy) => {
      // 先刪 Storage 裡的檔案，再刪保單（資料表的文件紀錄會跟著刪除）
      const docs = await supabase.from('insurance_documents').select('file_path').eq('policy_id', p.id)
      const paths = ((docs.data ?? []) as { file_path: string }[]).map((d) => d.file_path)
      if (paths.length) await supabase.storage.from(DOC_BUCKET).remove(paths)
      const { error } = await supabase.from('insurance_policies').delete().eq('id', p.id)
      if (error) throw error
      await load()
    },
    [load],
  )

  return { policies, loading, error, reload: load, save, remove, nextPayment }
}

export type PoliciesApi = ReturnType<typeof usePolicies>

export async function fetchPolicyNumber(id: string): Promise<string | null> {
  const { data, error } = await supabase.from('insurance_policies').select('policy_number').eq('id', id).single()
  if (error) throw error
  return (data as { policy_number: string | null }).policy_number
}

/* ---------------- 待確認事項 ---------------- */

export function useReview(policyId: string | null) {
  const [items, setItems] = useState<ReviewItem[]>([])
  const load = useCallback(async () => {
    if (!policyId) return
    const { data, error } = await supabase
      .from('insurance_review_items')
      .select('id, policy_id, kind, body, is_resolved, created_by, created_at')
      .eq('policy_id', policyId)
      .order('created_at')
    if (!error) setItems((data ?? []) as ReviewItem[])
  }, [policyId])
  useEffect(() => {
    setItems([])
    void load()
  }, [load])

  const add = async (kind: ReviewKind, body: string) => {
    const { error } = await supabase.from('insurance_review_items').insert({ policy_id: policyId, kind, body })
    if (error) throw error
    await load()
  }
  const toggle = async (i: ReviewItem) => {
    const { error } = await supabase.from('insurance_review_items').update({ is_resolved: !i.is_resolved }).eq('id', i.id)
    if (error) throw error
    await load()
  }
  const remove = async (id: string) => {
    const { error } = await supabase.from('insurance_review_items').delete().eq('id', id)
    if (error) throw error
    await load()
  }
  return { items, add, toggle, remove }
}

/* ---------------- 文件 ---------------- */

export function useDocuments(policy: Policy | null) {
  const [docs, setDocs] = useState<PolicyDocument[]>([])
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!policy) return
    const { data, error } = await supabase
      .from('insurance_documents')
      .select('id, policy_id, file_path, file_name, mime_type, size_bytes, uploaded_by, created_at')
      .eq('policy_id', policy.id)
      .order('created_at', { ascending: false })
    if (error) setError(toMessage(error))
    else {
      setError(null)
      setDocs((data ?? []) as PolicyDocument[])
    }
  }, [policy])

  useEffect(() => {
    setDocs([])
    void load()
  }, [load])

  const upload = async (file: File) => {
    if (!policy) return
    const ext = DOC_TYPES[file.type]
    if (!ext) throw new Error('只能上傳 PDF 或照片（JPG、PNG、HEIC）。')
    if (file.size > DOC_MAX_BYTES) throw new Error('檔案太大，單一檔案請在 10 MB 以內。')
    const path = `${policy.household_id}/${policy.id}/${crypto.randomUUID()}.${ext}`
    const up = await supabase.storage.from(DOC_BUCKET).upload(path, file, { contentType: file.type, upsert: false })
    if (up.error) throw up.error
    const { error } = await supabase
      .from('insurance_documents')
      .insert({ policy_id: policy.id, file_path: path, file_name: file.name.slice(0, 120) || `文件.${ext}`, mime_type: file.type, size_bytes: file.size })
    if (error) {
      await supabase.storage.from(DOC_BUCKET).remove([path]) // 紀錄沒寫成功，就把檔案也刪掉
      throw error
    }
    await load()
  }

  /** 產生 60 秒有效的簽名連結並開啟 */
  const open = async (doc: PolicyDocument) => {
    const win = window.open('', '_blank')
    const { data, error } = await supabase.storage.from(DOC_BUCKET).createSignedUrl(doc.file_path, 60)
    if (error || !data) {
      win?.close()
      throw error ?? new Error('無法開啟檔案')
    }
    if (win) win.location.href = data.signedUrl
    else window.location.href = data.signedUrl
  }

  const remove = async (doc: PolicyDocument) => {
    const s = await supabase.storage.from(DOC_BUCKET).remove([doc.file_path])
    if (s.error) throw s.error
    const { error } = await supabase.from('insurance_documents').delete().eq('id', doc.id)
    if (error) throw error
    await load()
  }

  return { docs, error, upload, open, remove }
}
