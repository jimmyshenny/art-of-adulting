import { useEffect, useState, type FormEvent } from 'react'
import { Lock, Trash2, Users } from 'lucide-react'
import { Button, ConfirmDialog, Field, Modal, Segmented, SelectField, TextArea } from '../../components/ui'
import { useToast } from '../../components/Toast'
import { useAuth } from '../../context/AuthContext'
import { useHousehold } from '../../context/HouseholdContext'
import { toMessage } from '../../lib/errors'
import { addDaysISO, todayISO } from '../../lib/dates'
import { optionsWith } from '../../lib/categories'
import { CYCLES, money, parseAmount, type Category, type Cycle, type FixedExpense } from '../../lib/finance'
import type { Visibility } from '../../lib/types'
import { accountsFor, payerOf, type Account } from '../../lib/accounts'
import type { FixedInput } from './useFinance'
import { AccountPicker } from './AccountPicker'
import { ScheduleNote } from './ScheduleNote'

interface Draft {
  name: string
  amount: string
  category: Category
  cycle: Cycle
  next_due: string
  visibility: Visibility
  payer_id: string
  account: string
  auto_pay: boolean
  is_active: boolean
  notes: string
}

export function FixedExpenseForm({
  open,
  item,
  accounts,
  onClose,
  onCreate,
  onUpdate,
  onDelete,
}: {
  open: boolean
  item: FixedExpense | null
  /** 資產庫的帳戶；null＝還沒開通 */
  accounts: Account[] | null
  onClose: () => void
  onCreate: (input: FixedInput) => Promise<void>
  onUpdate: (id: string, patch: Partial<FixedInput>) => Promise<void>
  onDelete: (id: string) => Promise<void>
}) {
  const { user } = useAuth()
  const { members, nameOf } = useHousehold()
  const toast = useToast()
  const me = user?.id ?? ''

  const fresh = (): Draft => ({
    name: item?.name ?? '',
    amount: item ? String(item.amount) : '',
    category: item?.category ?? 'bills',
    cycle: item?.cycle ?? 'monthly',
    next_due: item?.next_due ?? addDaysISO(todayISO(), 7),
    visibility: item?.visibility ?? 'shared',
    payer_id: item ? (item.payer_id ?? '') : me,
    account: item?.account_id ?? '',
    auto_pay: item?.auto_pay ?? false,
    is_active: item?.is_active ?? true,
    notes: item?.notes ?? '',
  })
  const [d, setD] = useState<Draft>(fresh)
  /** 恢復刪掉的那幾次、取消結束日期 */
  const [later, setLater] = useState<{ skipped?: string[]; ends_before?: string | null }>({})
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [confirmDel, setConfirmDel] = useState(false)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    if (open) {
      setD(fresh())
      setErr(null)
      setLater({})
    }
  }, [open, item]) // eslint-disable-line react-hooks/exhaustive-deps

  const usable = accountsFor(accounts ?? [], d.visibility, d.account)
  const account = usable.find((a) => a.id === d.account)
  /** 另一半的個人帳戶：看不到名稱 */
  const foreign = !!d.account && !!accounts && !accounts.some((a) => a.id === d.account)
  const isOwner = !item || item.owner_id === me
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    const name = d.name.trim()
    if (!name || name.length > 60) return setErr('請輸入名稱（最多 60 個字）。')
    const amount = parseAmount(d.amount)
    if (amount === null) return setErr('請輸入正確的金額。')
    if (!d.next_due) return setErr('請選擇下次繳費日。')
    const input: FixedInput = {
      visibility: d.visibility,
      name,
      amount,
      category: d.category,
      cycle: d.cycle,
      next_due: d.next_due,
      payer_id: d.visibility === 'personal' ? (item ? item.owner_id : me) : account ? payerOf(account) : d.payer_id || null,
      ...(accounts ? { account_id: d.account || null } : {}),
      auto_pay: d.auto_pay,
      is_active: d.is_active,
      notes: d.notes.trim() || null,
    }
    setSaving(true)
    setErr(null)
    try {
      if (item) {
        const patch: Partial<FixedInput> = { ...input, ...later }
        if (!isOwner) delete patch.visibility
        // 已經結束的重新啟用：結束日期也要拿掉，不然馬上又停
        if (d.is_active && !item.is_active && item.ends_before) patch.ends_before = null
        if (later.ends_before === null && !item.is_active) patch.is_active = true
        await onUpdate(item.id, patch)
        toast('已儲存變更')
      } else {
        await onCreate(input)
        toast(`已新增固定支出「${name}」`)
      }
      onClose()
    } catch (e2) {
      setErr(toMessage(e2))
    } finally {
      setSaving(false)
    }
  }

  async function doDelete() {
    if (!item) return
    setDeleting(true)
    try {
      await onDelete(item.id)
      toast('已刪除')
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
        eyebrow={item ? 'Edit fixed expense' : 'New fixed expense'}
        title={item ? '編輯固定支出' : '新增固定支出'}
        footer={
          <div className="flex items-center justify-between gap-2">
            {item ? (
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
              <Button type="submit" form="fixed-form" loading={saving}>
                儲存
              </Button>
            </div>
          </div>
        }
      >
        <form id="fixed-form" onSubmit={submit} className="space-y-5" noValidate>
          <Field label="名稱" value={d.name} onChange={(e) => set('name', e.target.value)} maxLength={60} placeholder="例如：手機費、國民年金、房租" autoFocus={!item} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="每期金額（NT$）" inputMode="numeric" value={d.amount} onChange={(e) => set('amount', e.target.value.replace(/[^\d,]/g, ''))} placeholder="0" />
            <SelectField label="多久繳一次" value={d.cycle} onChange={(v) => set('cycle', v as Cycle)} options={CYCLES} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="下次繳費日" type="date" value={d.next_due} onChange={(e) => set('next_due', e.target.value)} />
            <SelectField label="類別" value={d.category} onChange={(v) => set('category', v as Category)} options={optionsWith('expense', d.category)} />
          </div>

          <div className="space-y-1.5">
            <p className="text-sm font-medium text-ink/80">誰看得到</p>
            <Segmented<Visibility>
              label="誰看得到"
              value={d.visibility}
              // 個人的不能用共同帳戶扣
              onChange={(v) => setD((x) => ({ ...x, visibility: v, account: accountsFor(accounts ?? [], v).some((a) => a.id === x.account) ? x.account : '' }))}
              disabled={!isOwner}
              options={[
                { value: 'shared', label: '共同', icon: <Users className="size-3.5" /> },
                { value: 'personal', label: '只有我', icon: <Lock className="size-3.5" /> },
              ]}
            />
            {!isOwner && <p className="text-xs text-ink/65">這筆由 {nameOf(item?.owner_id)} 建立，只有建立者可以切換。</p>}
          </div>

          {accounts && (accounts.length > 0 || foreign) && <AccountPicker label="從哪個帳戶扣" accounts={usable} value={d.account} onChange={(v) => set('account', v)} hidden={foreign ? '另一半的帳戶' : undefined} none="不指定" />}

          {d.visibility === 'shared' && !d.account && (
            <SelectField
              label="誰負責繳"
              value={d.payer_id}
              onChange={(v) => set('payer_id', v)}
              options={[...members.map((m) => ({ value: m.user_id, label: m.display_name })), { value: '', label: '共同帳戶／不指定' }]}
            />
          )}

          <label className="flex min-h-11 cursor-pointer items-start gap-3">
            <input type="checkbox" checked={d.auto_pay} onChange={(e) => set('auto_pay', e.target.checked)} className="mt-1 size-5 accent-olive" />
            <span>
              <span className="block text-[0.9375rem]">自動扣款</span>
              <span className="block text-xs text-ink/70">先用「預定」排在月曆上，過完那天會自動記成支出{d.account ? '、從帳戶扣掉' : ''}，不用自己按「已繳」。</span>
            </span>
          </label>

          {item && (
            <label className="flex min-h-11 cursor-pointer items-start gap-3">
              <input type="checkbox" checked={!d.is_active} onChange={(e) => set('is_active', !e.target.checked)} className="mt-1 size-5 accent-olive" />
              <span>
                <span className="block text-[0.9375rem]">暫停</span>
                <span className="block text-xs text-ink/70">暫時不需要繳（例如已解約），保留紀錄但不再提醒。</span>
              </span>
            </label>
          )}

          {item && <ScheduleNote item={{ ...item, ...later }} onChange={(x) => setLater((v) => ({ ...v, ...x }))} />}

          <TextArea label="備註" value={d.notes} onChange={(e) => set('notes', e.target.value)} maxLength={500} placeholder="選填，例如：中華電信 4G 方案" />

          {err && (
            <p className="rounded-lg bg-clay/5 px-3 py-2 text-sm text-clay" role="alert">
              {err}
            </p>
          )}
        </form>
      </Modal>
      <ConfirmDialog
        open={confirmDel}
        title="刪除這個固定支出？"
        message={`「${item?.name ?? ''}」${item ? `（${money(item.amount)}）` : ''}刪除後不會再提醒。已經記下的支出紀錄會保留。`}
        confirmLabel="刪除"
        danger
        loading={deleting}
        onConfirm={doDelete}
        onCancel={() => setConfirmDel(false)}
      />
    </>
  )
}
