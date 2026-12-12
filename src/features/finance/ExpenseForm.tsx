import { useEffect, useState, type FormEvent } from 'react'
import { ChevronDown, Lock, Trash2, Users } from 'lucide-react'
import { Button, ConfirmDialog, Field, Modal, Segmented, SelectField, TextArea, cx } from '../../components/ui'
import { useToast } from '../../components/Toast'
import { useAuth } from '../../context/AuthContext'
import { useHousehold } from '../../context/HouseholdContext'
import { toMessage } from '../../lib/errors'
import { todayISO, formatDateTime } from '../../lib/dates'
import { optionsWith } from '../../lib/categories'
import { PAYMENT_METHODS, money, parseAmount, type Category, type Expense, type PaymentMethod } from '../../lib/finance'
import type { Visibility } from '../../lib/types'
import type { ExpenseInput } from './useFinance'

interface Draft {
  amount: string
  category: Category
  description: string
  visibility: Visibility
  payer_id: string
  spent_on: string
  payment_method: PaymentMethod
  notes: string
}

export function ExpenseForm({
  open,
  expense,
  onClose,
  onCreate,
  onUpdate,
  onDelete,
}: {
  open: boolean
  expense: Expense | null
  onClose: () => void
  onCreate: (input: ExpenseInput) => Promise<void>
  onUpdate: (id: string, patch: Partial<ExpenseInput>) => Promise<void>
  onDelete: (id: string) => Promise<void>
}) {
  const { user } = useAuth()
  const { members, nameOf } = useHousehold()
  const toast = useToast()
  const me = user?.id ?? ''

  const fresh = (): Draft => ({
    amount: expense ? String(expense.amount) : '',
    category: expense?.category ?? 'food',
    description: expense?.description ?? '',
    visibility: expense?.visibility ?? 'shared',
    payer_id: expense?.payer_id ?? me,
    spent_on: expense?.spent_on ?? todayISO(),
    payment_method: expense?.payment_method ?? 'cash',
    notes: expense?.notes ?? '',
  })

  const [d, setD] = useState<Draft>(fresh)
  const [more, setMore] = useState(false)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [confirmDel, setConfirmDel] = useState(false)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    if (open) {
      setD(fresh())
      setErr(null)
      setMore(!!expense)
    }
  }, [open, expense]) // eslint-disable-line react-hooks/exhaustive-deps

  const isOwner = !expense || expense.owner_id === me
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    const amount = parseAmount(d.amount)
    if (amount === null) return setErr('請輸入正確的金額（1 到 10,000,000 元）。')
    if (d.description.length > 120) return setErr('說明最多 120 個字。')
    if (!d.spent_on) return setErr('請選擇日期。')
    const input: ExpenseInput = {
      visibility: d.visibility,
      amount,
      spent_on: d.spent_on,
      category: d.category,
      // 個人支出的付款人一定是自己
      payer_id: d.visibility === 'personal' ? (expense ? expense.owner_id : me) : d.payer_id || null,
      payment_method: d.payment_method,
      description: d.description.trim(),
      notes: d.notes.trim() || null,
    }
    setSaving(true)
    setErr(null)
    try {
      if (expense) {
        const patch: Partial<ExpenseInput> = { ...input }
        if (!isOwner) delete patch.visibility // 只有建立者可以切換
        await onUpdate(expense.id, patch)
        toast('已儲存變更')
      } else {
        await onCreate(input)
        toast(`已記下 ${money(amount)}`)
      }
      onClose()
    } catch (e2) {
      setErr(toMessage(e2))
    } finally {
      setSaving(false)
    }
  }

  async function doDelete() {
    if (!expense) return
    setDeleting(true)
    try {
      await onDelete(expense.id)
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
        eyebrow={expense ? 'Edit expense' : 'Add expense'}
        title={expense ? '編輯支出' : '記一筆支出'}
        footer={
          <div className="flex items-center justify-between gap-2">
            {expense ? (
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
              <Button type="submit" form="expense-form" loading={saving}>
                儲存
              </Button>
            </div>
          </div>
        }
      >
        <form id="expense-form" onSubmit={submit} className="space-y-5" noValidate>
          <div>
            <label htmlFor="amount" className="mb-1.5 block text-sm font-medium text-ink/80">
              金額
            </label>
            <div className="flex items-baseline gap-2 border-b-2 border-ink/20 pb-1 focus-within:border-olive">
              <span className="font-sans font-semibold tabular-nums text-xl text-ink/65">NT$</span>
              <input
                id="amount"
                inputMode="numeric"
                autoComplete="off"
                autoFocus={!expense}
                value={d.amount}
                onChange={(e) => set('amount', e.target.value.replace(/[^\d,]/g, ''))}
                placeholder="0"
                className="w-full bg-transparent font-sans font-semibold tabular-nums text-[2.5rem] leading-tight text-ink placeholder:text-ink/25 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <p className="mb-2 text-sm font-medium text-ink/80">類別</p>
            <div className="flex flex-wrap gap-1.5">
              {optionsWith('expense', d.category).map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => set('category', c.value as Category)}
                  aria-pressed={d.category === c.value}
                  className={cx(
                    'min-h-9 rounded-full border px-3 text-[0.8125rem] transition-colors',
                    d.category === c.value ? 'border-olive bg-olive text-cream' : 'border-ink/15 bg-paper text-ink/80 hover:border-olive/50',
                  )}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <Field label="說明" value={d.description} onChange={(e) => set('description', e.target.value)} maxLength={120} placeholder="例如：全聯買菜（選填）" />

          <div className="space-y-1.5">
            <p className="text-sm font-medium text-ink/80">誰看得到</p>
            <Segmented<Visibility>
              label="誰看得到"
              value={d.visibility}
              onChange={(v) => set('visibility', v)}
              disabled={!isOwner}
              options={[
                { value: 'shared', label: '共同', icon: <Users className="size-3.5" /> },
                { value: 'personal', label: '只有我', icon: <Lock className="size-3.5" /> },
              ]}
            />
            <p className="text-xs text-ink/65">
              {!isOwner
                ? `這筆由 ${nameOf(expense?.owner_id)} 記錄，只有記錄的人可以切換。`
                : d.visibility === 'shared'
                  ? '家庭共同支出，兩個人都看得到。'
                  : '個人支出，另一半看不到。'}
            </p>
          </div>

          <button type="button" onClick={() => setMore((v) => !v)} className="flex min-h-10 items-center gap-1 text-sm text-olive" aria-expanded={more}>
            <ChevronDown className={cx('size-4 transition-transform', more && 'rotate-180')} />
            日期、付款人、付款方式
          </button>

          {more && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <Field label="日期" type="date" value={d.spent_on} onChange={(e) => set('spent_on', e.target.value)} />
                <SelectField label="付款方式" value={d.payment_method} onChange={(v) => set('payment_method', v as PaymentMethod)} options={PAYMENT_METHODS} />
              </div>
              {d.visibility === 'shared' && (
                <SelectField
                  label="誰付的"
                  value={d.payer_id}
                  onChange={(v) => set('payer_id', v)}
                  options={[...members.map((m) => ({ value: m.user_id, label: m.display_name })), { value: '', label: '共同帳戶／不指定' }]}
                />
              )}
              <TextArea label="備註" value={d.notes} onChange={(e) => set('notes', e.target.value)} maxLength={500} placeholder="選填" />
            </div>
          )}

          {expense && (
            <p className="border-t hairline pt-3 text-xs leading-relaxed text-ink/65">
              {nameOf(expense.owner_id)} 記錄於 {formatDateTime(expense.created_at)}
              {expense.fixed_expense_id && '（由固定支出產生）'}
              {expense.updated_by && expense.updated_at !== expense.created_at && (
                <>
                  <br />
                  最近由 {nameOf(expense.updated_by)} 更新於 {formatDateTime(expense.updated_at)}
                </>
              )}
            </p>
          )}

          {err && (
            <p className="rounded-lg bg-clay/5 px-3 py-2 text-sm text-clay" role="alert">
              {err}
            </p>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmDel}
        title="刪除這筆支出？"
        message={
          <>
            {expense && `${money(expense.amount)}「${expense.description || '未填說明'}」`}刪除後無法復原。
            {expense?.visibility === 'shared' && ' 這是共同支出，另一半也會看不到。'}
          </>
        }
        confirmLabel="刪除"
        danger
        loading={deleting}
        onConfirm={doDelete}
        onCancel={() => setConfirmDel(false)}
      />
    </>
  )
}
