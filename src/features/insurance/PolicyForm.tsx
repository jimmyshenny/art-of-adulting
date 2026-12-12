import { useEffect, useState, type FormEvent } from 'react'
import { Lock, Trash2, Users } from 'lucide-react'
import { Button, ConfirmDialog, Field, LoadingBlock, Modal, Segmented, SelectField, TextArea } from '../../components/ui'
import { useToast } from '../../components/Toast'
import { useAuth } from '../../context/AuthContext'
import { useHousehold } from '../../context/HouseholdContext'
import { toMessage } from '../../lib/errors'
import { CYCLES, type Cycle } from '../../lib/finance'
import { POLICY_TYPES, type Policy, type PolicyType } from '../../lib/insurance'
import type { Visibility } from '../../lib/types'
import { fetchPolicyNumber, type PoliciesApi } from './useInsurance'

interface Draft {
  insurer: string
  name: string
  policy_type: PolicyType
  insured_id: string
  visibility: Visibility
  policyholder: string
  policy_number: string
  coverage_amount: string
  premium: string
  cycle: Cycle | ''
  next_payment: string
  start_date: string
  end_date: string
  coverage_summary: string
  agent_contact: string
  notes: string
  sync: boolean
}

const digits = (s: string) => s.replace(/\D/g, '')

export function PolicyForm({ open, policy, api, onClose }: { open: boolean; policy: Policy | null; api: PoliciesApi; onClose: () => void }) {
  const { user } = useAuth()
  const { members, nameOf } = useHousehold()
  const toast = useToast()
  const me = user?.id ?? ''
  const fresh = (): Draft => ({
    insurer: policy?.insurer ?? '',
    name: policy?.name ?? '',
    policy_type: policy?.policy_type ?? 'medical',
    insured_id: policy ? (policy.insured_id ?? '') : me,
    visibility: policy?.visibility ?? 'personal',
    policyholder: policy?.policyholder ?? '',
    policy_number: '',
    coverage_amount: policy?.coverage_amount != null ? String(policy.coverage_amount) : '',
    premium: policy?.premium != null ? String(policy.premium) : '',
    cycle: policy?.cycle ?? 'yearly',
    next_payment: policy?.next_payment ?? '',
    start_date: policy?.start_date ?? '',
    end_date: policy?.end_date ?? '',
    coverage_summary: policy?.coverage_summary ?? '',
    agent_contact: policy?.agent_contact ?? '',
    notes: policy?.notes ?? '',
    sync: policy ? !!policy.fixed_expense_id : true,
  })
  const [d, setD] = useState<Draft>(fresh)
  const [numLoaded, setNumLoaded] = useState(true)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [confirmDel, setConfirmDel] = useState(false)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    if (!open) return
    setD(fresh())
    setErr(null)
    if (policy) {
      setNumLoaded(false)
      fetchPolicyNumber(policy.id)
        .then((n) => setD((x) => ({ ...x, policy_number: n ?? '' })))
        .catch((e) => setErr(toMessage(e)))
        .finally(() => setNumLoaded(true))
    }
  }, [open, policy]) // eslint-disable-line react-hooks/exhaustive-deps

  const isOwner = !policy || policy.owner_id === me
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!d.insurer.trim() || !d.name.trim()) return setErr('請填寫保險公司和保單名稱。')
    if (d.end_date && d.start_date && d.end_date < d.start_date) return setErr('到期日不能早於生效日。')
    if (d.sync && d.premium && (!d.cycle || !d.next_payment)) return setErr('要同步到固定支出，請填「繳費週期」和「下次繳費日」。')
    const num = (s: string) => (s ? Number(s) : null)
    setSaving(true)
    setErr(null)
    try {
      await api.save(
        policy,
        {
          insurer: d.insurer.trim().slice(0, 60),
          name: d.name.trim().slice(0, 80),
          policy_type: d.policy_type,
          insured_id: d.insured_id || null,
          visibility: d.visibility,
          policyholder: d.policyholder.trim().slice(0, 40) || null,
          policy_number: d.policy_number.trim().slice(0, 60) || null,
          coverage_amount: num(d.coverage_amount),
          premium: num(d.premium),
          cycle: d.cycle || null,
          next_payment: d.next_payment || null,
          start_date: d.start_date || null,
          end_date: d.end_date || null,
          coverage_summary: d.coverage_summary.trim() || null,
          agent_contact: d.agent_contact.trim().slice(0, 120) || null,
          notes: d.notes.trim() || null,
        },
        d.sync,
        isOwner,
        me,
      )
      toast(policy ? '保單已更新' : '保單已新增')
      onClose()
    } catch (e2) {
      setErr(toMessage(e2))
    } finally {
      setSaving(false)
    }
  }

  async function doDelete() {
    if (!policy) return
    setDeleting(true)
    try {
      await api.remove(policy)
      toast('已刪除保單')
      setConfirmDel(false)
      onClose()
    } catch (e2) {
      toast(toMessage(e2), 'error')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <Modal
        open={open && !confirmDel}
        onClose={onClose}
        eyebrow={policy ? 'Edit policy' : 'New policy'}
        title={policy ? '編輯保單' : '新增保單'}
        footer={
          <div className="flex items-center justify-between gap-2">
            {policy ? (
              <Button variant="ghost" className="px-3 text-clay hover:bg-clay/10" onClick={() => setConfirmDel(true)}>
                <Trash2 className="size-4" /> 刪除
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button variant="secondary" onClick={onClose} disabled={saving}>
                取消
              </Button>
              <Button type="submit" form="policy-form" loading={saving} disabled={!numLoaded}>
                儲存
              </Button>
            </div>
          </div>
        }
      >
        {!numLoaded ? (
          <LoadingBlock />
        ) : (
          <form id="policy-form" onSubmit={submit} className="space-y-5" noValidate>
            <div className="grid grid-cols-2 gap-3">
              <Field label="保險公司" value={d.insurer} onChange={(e) => set('insurer', e.target.value)} maxLength={60} autoFocus={!policy} />
              <SelectField label="類型" value={d.policy_type} onChange={(v) => set('policy_type', v as PolicyType)} options={POLICY_TYPES} />
            </div>
            <Field label="保單名稱" value={d.name} onChange={(e) => set('name', e.target.value)} maxLength={80} placeholder="例如：實支實付醫療險" />
            <div className="grid grid-cols-2 gap-3">
              <SelectField
                label="被保險人"
                value={d.insured_id}
                onChange={(v) => set('insured_id', v)}
                options={[...members.map((m) => ({ value: m.user_id, label: m.display_name })), { value: '', label: '全家／家庭' }]}
              />
              <Field label="要保人" value={d.policyholder} onChange={(e) => set('policyholder', e.target.value)} maxLength={40} placeholder="選填" />
            </div>
            <Field
              label="保單號碼"
              value={d.policy_number}
              onChange={(e) => set('policy_number', e.target.value)}
              maxLength={60}
              autoComplete="off"
              placeholder="選填"
              hint="平常會遮起來，只在保單詳細頁按「顯示」才看得到。"
            />

            <div className="grid grid-cols-2 gap-3">
              <Field label="保費（NT$）" inputMode="numeric" value={d.premium} onChange={(e) => set('premium', digits(e.target.value))} />
              <SelectField label="繳費週期" value={d.cycle} onChange={(v) => set('cycle', v as Cycle | '')} options={[{ value: '', label: '未設定' }, ...CYCLES]} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="下次繳費日" type="date" value={d.next_payment} onChange={(e) => set('next_payment', e.target.value)} />
              <Field label="保額（NT$）" inputMode="numeric" value={d.coverage_amount} onChange={(e) => set('coverage_amount', digits(e.target.value))} placeholder="選填" />
            </div>
            <label className="flex min-h-11 cursor-pointer items-start gap-3">
              <input type="checkbox" checked={d.sync} onChange={(e) => set('sync', e.target.checked)} className="mt-1 size-5 accent-olive" />
              <span>
                <span className="block text-[0.9375rem]">同步到財務的固定支出</span>
                <span className="block text-xs text-ink/70">繳費日前在首頁提醒，按「已繳」會自動記帳並推到下一期。</span>
              </span>
            </label>

            <div className="grid grid-cols-2 gap-3">
              <Field label="生效日" type="date" value={d.start_date} onChange={(e) => set('start_date', e.target.value)} />
              <Field label="到期日" type="date" value={d.end_date} onChange={(e) => set('end_date', e.target.value)} />
            </div>
            <TextArea label="保障摘要" value={d.coverage_summary} onChange={(e) => set('coverage_summary', e.target.value)} maxLength={2000} placeholder="照保單上寫的整理，例如：住院日額 2,000、手術 …" />
            <Field label="業務員聯絡方式" value={d.agent_contact} onChange={(e) => set('agent_contact', e.target.value)} maxLength={120} placeholder="選填" />
            <TextArea label="備註" value={d.notes} onChange={(e) => set('notes', e.target.value)} maxLength={2000} placeholder="選填" />

            <div className="space-y-1.5">
              <p className="text-sm font-medium text-ink/80">誰看得到</p>
              <Segmented<Visibility>
                label="誰看得到"
                value={d.visibility}
                onChange={(v) => set('visibility', v)}
                disabled={!isOwner}
                options={[
                  { value: 'personal', label: '只有我', icon: <Lock className="size-3.5" /> },
                  { value: 'shared', label: '共同', icon: <Users className="size-3.5" /> },
                ]}
              />
              <p className="text-xs text-ink/65">
                {!isOwner ? `由 ${nameOf(policy?.owner_id)} 建立，只有建立者可以切換。` : '設成「共同」，另一半也能看到這份保單和上傳的文件。'}
              </p>
            </div>

            {err && (
              <p className="rounded-lg bg-clay/5 px-3 py-2 text-sm text-clay" role="alert">
                {err}
              </p>
            )}
          </form>
        )}
      </Modal>
      <ConfirmDialog
        open={confirmDel}
        title="刪除這份保單？"
        message={`「${policy?.insurer ?? ''} ${policy?.name ?? ''}」和上傳的文件、待確認事項都會一起刪除，無法復原。連動的固定支出會保留，需要的話請到財務頁刪除。`}
        confirmLabel="刪除"
        danger
        loading={deleting}
        onConfirm={doDelete}
        onCancel={() => setConfirmDel(false)}
      />
    </>
  )
}
