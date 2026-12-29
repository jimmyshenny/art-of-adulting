import { useEffect, useState, type FormEvent } from 'react'
import { Lock, Trash2, Users } from 'lucide-react'
import { Button, ConfirmDialog, Field, Modal, Segmented, SelectField, TextArea } from '../../components/ui'
import { useToast } from '../../components/Toast'
import { useAuth } from '../../context/AuthContext'
import { useHousehold } from '../../context/HouseholdContext'
import { toMessage } from '../../lib/errors'
import { addDaysISO, todayISO } from '../../lib/dates'
import { optionsWith } from '../../lib/categories'
import { CYCLES, money, parseAmount, type Cycle } from '../../lib/finance'
import { accountsFor, defaultAccount, type FixedIncome, type IncomeCategory } from '../../lib/accounts'
import type { Visibility } from '../../lib/types'
import { AccountPicker } from './AccountPicker'
import { ScheduleNote } from './ScheduleNote'
import type { FixedIncomeInput, MoneyApi } from './useMoney'

type Draft = Omit<FixedIncomeInput, 'amount' | 'account_id' | 'notes'> & { amount: string; account: string; notes: string }

/** 固定收入：薪水這種每個月固定進來的 */
export function FixedIncomeForm({ open, item, api, onClose }: { open: boolean; item: FixedIncome | null; api: MoneyApi; onClose: () => void }) {
  const { user } = useAuth()
  const { nameOf } = useHousehold()
  const toast = useToast()
  const fresh = (): Draft => ({
    name: item?.name ?? '',
    amount: item ? String(item.amount) : '',
    category: item?.category ?? 'salary',
    cycle: item?.cycle ?? 'monthly',
    next_due: item?.next_due ?? addDaysISO(todayISO(), 7),
    visibility: item?.visibility ?? 'shared',
    account: item ? (item.account_id ?? '') : defaultAccount(api.accounts, 'income', 'shared'),
    auto_add: item?.auto_add ?? true,
    is_active: item?.is_active ?? true,
    notes: item?.notes ?? '',
  })
  const [d, setD] = useState<Draft>(fresh)
  /** 恢復刪掉的那幾次、取消結束日期 */
  const [later, setLater] = useState<{ skipped?: string[]; ends_before?: string | null }>({})
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [confirmDel, setConfirmDel] = useState(false)
  useEffect(() => {
    if (!open) return
    setD(fresh())
    setErr(null)
    setLater({})
  }, [open, item]) // eslint-disable-line react-hooks/exhaustive-deps

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }))
  const isOwner = !item || item.owner_id === user?.id
  const foreign = !!d.account && !api.accounts.some((a) => a.id === d.account)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const name = d.name.trim()
    if (!name) return setErr('請輸入名稱。')
    const amount = parseAmount(d.amount)
    if (amount === null) return setErr('請輸入正確的金額。')
    if (!d.next_due) return setErr('請選擇下次入帳日。')
    const { account, amount: _a, notes, ...rest } = d
    const input: FixedIncomeInput = { ...rest, name, amount, account_id: account || null, notes: notes.trim() || null }
    setSaving(true)
    setErr(null)
    try {
      if (item) {
        const patch: Partial<FixedIncomeInput> = { ...input, ...later }
        if (!isOwner) delete patch.visibility
        // 已經結束的重新啟用：結束日期也要拿掉，不然馬上又停
        if (d.is_active && !item.is_active && item.ends_before) patch.ends_before = null
        if (later.ends_before === null && !item.is_active) patch.is_active = true
        await api.updateFixedIncome(item.id, patch)
        toast('已儲存變更')
      } else {
        await api.addFixedIncome(input)
        toast(`已新增固定收入「${name}」`)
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
    setSaving(true)
    try {
      await api.removeFixedIncome(item.id)
      toast('已刪除')
      setConfirmDel(false)
      onClose()
    } catch (e) {
      toast(toMessage(e), 'error')
    } finally {
      setSaving(false)
    }
  }

  const check = (label: string, note: string, checked: boolean, onChange: (v: boolean) => void) => (
    <label className="flex min-h-11 cursor-pointer items-start gap-3">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 size-5 accent-olive" />
      <span>
        <span className="block text-[0.9375rem]">{label}</span>
        <span className="block text-xs text-ink/70">{note}</span>
      </span>
    </label>
  )

  return (
    <>
      <Modal
        open={open && !confirmDel}
        onClose={onClose}
        eyebrow={item ? 'Edit fixed income' : 'New fixed income'}
        title={item ? '編輯固定收入' : '新增固定收入'}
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
              <Button type="submit" form="fixed-income-form" loading={saving}>
                儲存
              </Button>
            </div>
          </div>
        }
      >
        <form id="fixed-income-form" onSubmit={submit} className="space-y-5" noValidate>
          <Field label="名稱" value={d.name} onChange={(e) => set('name', e.target.value)} maxLength={60} placeholder="例如：薪水、家教費" autoFocus={!item} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="每次金額（NT$）" inputMode="numeric" value={d.amount} onChange={(e) => set('amount', e.target.value.replace(/[^\d,]/g, ''))} placeholder="0" />
            <SelectField label="多久一次" value={d.cycle} onChange={(v) => set('cycle', v as Cycle)} options={CYCLES} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="下次入帳日" type="date" value={d.next_due} onChange={(e) => set('next_due', e.target.value)} />
            <SelectField label="類別" value={d.category} onChange={(v) => set('category', v as IncomeCategory)} options={optionsWith('income', d.category)} />
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-ink/80">誰看得到</p>
            <Segmented<Visibility>
              label="誰看得到"
              value={d.visibility}
              // 個人的不能存進共同帳戶
              onChange={(v) => setD((x) => ({ ...x, visibility: v, account: accountsFor(api.accounts, v).some((a) => a.id === x.account) ? x.account : defaultAccount(api.accounts, 'income', v) }))}
              disabled={!isOwner}
              options={[
                { value: 'shared', label: '共同', icon: <Users className="size-3.5" /> },
                { value: 'personal', label: '只有我', icon: <Lock className="size-3.5" /> },
              ]}
            />
            <p className="text-xs text-ink/65">{!isOwner ? `這筆由 ${nameOf(item?.owner_id)} 建立，只有建立者可以切換。` : d.visibility === 'shared' ? '兩個人都看得到金額。' : '另一半看不到這筆收入。'}</p>
          </div>
          {(api.accounts.length > 0 || foreign) && <AccountPicker label="存到哪個帳戶" accounts={accountsFor(api.accounts, d.visibility, d.account)} value={d.account} onChange={(v) => set('account', v)} hidden={foreign ? '另一半的帳戶' : undefined} none="不指定" />}
          {check('自動記帳', `先用「預定」排在月曆上，過完那天會自動記成收入${d.account ? '、加進帳戶' : ''}。金額每次不一樣的，可以不勾，自己按「收到了」。`, d.auto_add, (v) => set('auto_add', v))}
          {item && check('暫停', '暫時沒有這筆收入，保留設定但不再記。', !d.is_active, (v) => set('is_active', !v))}
          {item && <ScheduleNote item={{ ...item, ...later }} onChange={(x) => setLater((v) => ({ ...v, ...x }))} />}

          <TextArea label="備註" value={d.notes} onChange={(e) => set('notes', e.target.value)} maxLength={500} placeholder="選填" />
          {err && (
            <p className="rounded-lg bg-clay/5 px-3 py-2 text-sm text-clay" role="alert">
              {err}
            </p>
          )}
        </form>
      </Modal>
      <ConfirmDialog open={confirmDel} title="刪除這個固定收入？" message={`「${item?.name ?? ''}」${item ? `（${money(item.amount)}）` : ''}刪除後不會再自動記。已經記下的收入會保留。`} confirmLabel="刪除" danger loading={saving} onConfirm={doDelete} onCancel={() => setConfirmDel(false)} />
    </>
  )
}
