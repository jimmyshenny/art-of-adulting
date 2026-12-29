import { useEffect, useState, type FormEvent } from 'react'
import { ArrowDown, ChevronDown, Lock, Plus, Trash2, Users, X } from 'lucide-react'
import { Button, ConfirmDialog, Field, Modal, Segmented, SelectField, TextArea, cx } from '../../components/ui'
import { useToast } from '../../components/Toast'
import { useAuth } from '../../context/AuthContext'
import { useHousehold } from '../../context/HouseholdContext'
import { toMessage } from '../../lib/errors'
import { todayISO, formatDateTime } from '../../lib/dates'
import { optionsWith } from '../../lib/categories'
import { calc, cleanExpr, hasOp } from '../../lib/calc'
import { PAYMENT_METHODS, money, parseAmount, type Category, type Expense, type PaymentMethod } from '../../lib/finance'
import { MAX_TEMPLATES, accountsFor, defaultAccount, payOf, rememberAccount, type Income, type IncomeCategory, type MoneyTemplate, type Transfer } from '../../lib/accounts'
import type { Visibility } from '../../lib/types'
import type { ExpenseInput, FinanceApi } from './useFinance'
import { useMoney } from './useMoney'
import { AccountPicker } from './AccountPicker'
import { Keypad } from './Keypad'

export type EntryKind = 'expense' | 'income' | 'transfer'
export type Entry = { kind: 'expense'; row: Expense } | { kind: 'income'; row: Income } | { kind: 'transfer'; row: Transfer }
export interface EntryStart {
  kind?: EntryKind
  date?: string
  account?: string
  /** 轉帳：轉進哪個帳戶 */
  to?: string
}

interface Draft {
  kind: EntryKind
  amount: string
  category: Category
  income: IncomeCategory
  account: string
  to: string
  description: string
  visibility: Visibility
  payer_id: string
  date: string
  payment_method: PaymentMethod
  notes: string
}

const KIND_TEXT: Record<EntryKind, string> = { expense: '支出', income: '收入', transfer: '轉帳' }

/** 記一筆：支出、收入、轉帳共用。選了帳戶，餘額會自動加減 */
export function EntryForm({ open, entry, start, fin, onClose }: { open: boolean; entry: Entry | null; start?: EntryStart; fin: Pick<FinanceApi, 'addExpense' | 'updateExpense' | 'removeExpense'>; onClose: () => void }) {
  const { user } = useAuth()
  const { household, members, nameOf } = useHousehold()
  const toast = useToast()
  const api = useMoney(open ? household?.id : undefined, null)
  const me = user?.id ?? ''

  const fresh = (): Draft => {
    const base: Draft = {
      kind: entry?.kind ?? start?.kind ?? 'expense',
      amount: entry ? String(entry.row.amount) : '',
      category: 'food',
      income: 'salary',
      account: start?.account ?? '',
      to: start?.to ?? '',
      description: entry?.row.description ?? '',
      visibility: 'shared',
      payer_id: me,
      date: start?.date ?? todayISO(),
      payment_method: 'cash',
      notes: '',
    }
    if (entry?.kind === 'expense') {
      const e = entry.row
      return { ...base, category: e.category, account: e.account_id ?? '', visibility: e.visibility, payer_id: e.payer_id ?? '', date: e.spent_on, payment_method: e.payment_method, notes: e.notes ?? '' }
    }
    if (entry?.kind === 'income') {
      const i = entry.row
      return { ...base, income: i.category, account: i.account_id ?? '', visibility: i.visibility, date: i.received_on, notes: i.notes ?? '' }
    }
    if (entry?.kind === 'transfer') {
      const t = entry.row
      return { ...base, account: t.from_account ?? '', to: t.to_account ?? '', date: t.moved_on }
    }
    return base
  }

  const [d, setD] = useState<Draft>(fresh)
  /** 帳戶自己選過了沒；沒有就自動帶入上次用的 */
  const [picked, setPicked] = useState(false)
  const [pad, setPad] = useState(true)
  const [more, setMore] = useState(false)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [confirmDel, setConfirmDel] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [managing, setManaging] = useState(false)
  const [naming, setNaming] = useState<{ name: string; withAmount: boolean } | null>(null)

  useEffect(() => {
    if (!open) return
    setD(fresh())
    setPicked(!!entry || !!start?.account)
    setPad(!entry)
    setMore(!!entry)
    setErr(null)
    setManaging(false)
    setNaming(null)
  }, [open, entry]) // eslint-disable-line react-hooks/exhaustive-deps

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }))
  const isOwner = !entry || entry.row.owner_id === me
  const mine = api.accounts
  const usable = accountsFor(mine, d.visibility, d.account)
  // 還沒自己選帳戶：帶入上次用的（共同的帳先用共同帳戶）
  useEffect(() => {
    if (!open || picked || !api.ready || d.kind === 'transfer') return
    setD((x) => ({ ...x, account: defaultAccount(mine, x.kind, x.visibility) }))
  }, [open, picked, api.ready, mine, d.kind, d.visibility])

  const account = api.accountOf(d.account || null)
  /** 選到的帳戶看不到＝另一半的個人帳戶 */
  const foreign = !!d.account && api.ready === true && !account
  const expense = entry?.kind === 'expense' ? entry.row : null
  const result = calc(d.amount)
  const templates = api.templates.filter((t) => t.kind === d.kind)

  function setVisibility(v: Visibility) {
    const keep = accountsFor(mine, v).some((a) => a.id === d.account)
    setD((x) => ({ ...x, visibility: v, account: keep || !x.account ? x.account : defaultAccount(mine, x.kind, v) }))
  }

  function applyTemplate(t: MoneyTemplate) {
    const ok = !!t.account_id && accountsFor(mine, t.visibility).some((a) => a.id === t.account_id)
    setPicked(true)
    setD((x) => ({
      ...x,
      amount: t.amount ? String(t.amount) : x.amount,
      ...(t.kind === 'expense' ? { category: t.category as Category } : { income: t.category as IncomeCategory }),
      visibility: t.visibility,
      account: ok ? t.account_id! : defaultAccount(mine, t.kind, t.visibility),
      description: t.name,
    }))
  }

  async function saveTemplate() {
    if (!naming || d.kind === 'transfer') return
    const name = naming.name.trim()
    if (!name) return setErr('請幫這個範本取個名字。')
    if (templates.length >= MAX_TEMPLATES && !templates.some((t) => t.name === name)) return setErr(`常用範本最多 ${MAX_TEMPLATES} 個，先刪掉不用的。`)
    try {
      const amount = naming.withAmount && result && result > 0 ? result : null
      await api.saveTemplate({ kind: d.kind, name, amount, visibility: d.visibility, category: d.kind === 'expense' ? d.category : d.income, account_id: account ? account.id : null })
      setNaming(null)
      setErr(null)
      toast(`「${name}」存成常用了`)
    } catch (e) {
      setErr(toMessage(e))
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const amount = result === null ? null : parseAmount(String(result))
    if (amount === null) {
      setPad(true)
      return setErr('請輸入正確的金額（1 到 10,000,000 元）。')
    }
    if (!d.date) return setErr('請選擇日期。')
    const description = d.description.trim()
    if (d.kind === 'transfer' && (!d.account || !d.to)) return setErr('請選擇從哪個帳戶轉到哪個帳戶。')
    if (d.kind === 'transfer' && d.account === d.to) return setErr('轉出和轉入要是不同的帳戶。')
    const acct = api.ready ? { account_id: d.account || null } : {}
    let done = `已記下 ${money(amount)}`
    if (!entry && account && d.kind !== 'transfer') done += `，${account.name}${account.kind === 'card' ? `未繳 ${money(amount - account.balance)}` : `剩 ${money(account.balance + (d.kind === 'income' ? amount : -amount))}`}`
    setSaving(true)
    setErr(null)
    try {
      if (d.kind === 'expense') {
        const input: ExpenseInput = {
          visibility: d.visibility,
          amount,
          spent_on: d.date,
          category: d.category,
          // 個人支出的付款人一定是自己；共同帳戶付的不算在誰頭上；用自己的帳戶付就是自己付
          payer_id: d.visibility === 'personal' ? (expense ? expense.owner_id : me) : account ? (account.visibility === 'shared' ? null : account.owner_id) : d.payer_id || null,
          payment_method: account ? payOf(account.kind) : d.payment_method,
          description,
          notes: d.notes.trim() || null,
          ...acct,
        }
        if (expense) {
          const patch: Partial<ExpenseInput> = { ...input }
          if (!isOwner) delete patch.visibility // 只有建立者可以切換
          await fin.updateExpense(expense.id, patch)
        } else await fin.addExpense(input)
      } else if (d.kind === 'income') {
        const input = { visibility: d.visibility, amount, received_on: d.date, category: d.income, description, notes: d.notes.trim() || null, account_id: d.account || null }
        if (entry) await api.updateIncome(entry.row.id, isOwner ? input : { ...input, visibility: entry.kind === 'income' ? entry.row.visibility : input.visibility })
        else await api.addIncome(input)
      } else {
        const input = { from_account: d.account, to_account: d.to, amount, moved_on: d.date, description: description.slice(0, 60) }
        if (entry) await api.updateTransfer(entry.row.id, input)
        else await api.addTransfer(input)
      }
      if (!entry && picked && d.kind !== 'transfer') rememberAccount(d.kind, d.visibility, d.account)
      toast(entry ? '已儲存變更' : done)
      onClose()
    } catch (e2) {
      setErr(toMessage(e2))
    } finally {
      setSaving(false)
    }
  }

  async function doDelete() {
    if (!entry) return
    setDeleting(true)
    try {
      if (entry.kind === 'expense') await fin.removeExpense(entry.row.id)
      else if (entry.kind === 'income') await api.removeIncome(entry.row.id)
      else await api.removeTransfer(entry.row.id)
      toast('已刪除')
      setConfirmDel(false)
      onClose()
    } catch (e2) {
      toast(toMessage(e2), 'error')
    } finally {
      setDeleting(false)
    }
  }

  const active = mine.filter((a) => !a.is_archived)
  const target = api.accountOf(d.to || null)
  const chipCls = (on: boolean) => cx('min-h-9 rounded-full border px-3 text-[0.8125rem] transition-colors', on ? 'border-olive bg-olive text-cream' : 'border-ink/15 bg-paper text-ink/80')

  return (
    <>
      <Modal
        open={open && !confirmDel}
        onClose={onClose}
        eyebrow={entry ? 'Edit' : 'New entry'}
        title={entry ? `編輯${KIND_TEXT[entry.kind]}` : '記一筆'}
        footer={
          <>
            {err && (
              <p className="mb-2 rounded-lg bg-clay/8 px-3 py-2 text-sm text-clay" role="alert">
                {err}
              </p>
            )}
            {pad && <Keypad value={d.amount} onChange={(v) => set('amount', v)} onHide={() => setPad(false)} />}
            <div className="flex items-center justify-between gap-2">
              {entry ? (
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
                <Button type="submit" form="entry-form" loading={saving}>
                  儲存
                </Button>
              </div>
            </div>
          </>
        }
      >
        <form
          id="entry-form"
          onSubmit={submit}
          className="space-y-5"
          noValidate
          // 要打字的欄位：收起數字鍵盤，讓位給手機鍵盤
          onFocusCapture={(e) => (e.target as HTMLElement).matches('input:not(#amount):not([type=checkbox]), textarea, select') && setPad(false)}
        >
          {!entry && api.ready && (
            <Segmented<EntryKind>
              label="要記什麼"
              value={d.kind}
              onChange={(k) => {
                setPicked(false)
                setNaming(null)
                setManaging(false)
                setD((x) => ({ ...x, kind: k, account: '' }))
              }}
              options={[
                { value: 'expense', label: '支出' },
                { value: 'income', label: '收入' },
                { value: 'transfer', label: '轉帳' },
              ]}
            />
          )}

          <div>
            <label htmlFor="amount" className="mb-1.5 block text-sm font-medium text-ink/80">
              金額
            </label>
            <div className={cx('flex items-baseline gap-2 border-b-2 pb-1', pad ? 'border-olive' : 'border-ink/20 focus-within:border-olive')}>
              <span className="font-sans text-xl font-semibold text-ink/65">NT$</span>
              <input
                id="amount"
                // 用下面的計算機鍵盤，不跳出手機鍵盤；電腦可以直接打字
                inputMode="none"
                autoComplete="off"
                autoFocus={!entry}
                value={d.amount}
                onFocus={() => setPad(true)}
                onClick={() => setPad(true)}
                onChange={(e) => set('amount', cleanExpr(e.target.value))}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' && e.key !== '=') return
                  if (e.key === '=' || hasOp(d.amount)) {
                    e.preventDefault()
                    if (result && result > 0) set('amount', String(result))
                  }
                }}
                placeholder="0"
                className={cx('w-full min-w-0 bg-transparent font-sans font-semibold leading-tight tabular-nums text-ink placeholder:text-ink/25 focus:outline-none', d.amount.length > 9 ? 'text-2xl' : 'text-[2.5rem]')}
              />
              {hasOp(d.amount) && result !== null && <span className="shrink-0 whitespace-nowrap font-sans text-lg font-semibold tabular-nums text-olive">= {result.toLocaleString('zh-TW')}</span>}
            </div>
          </div>

          {/* 常用範本 */}
          {!entry && api.ready && d.kind !== 'transfer' && (
            <div>
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="常用範本">
                {templates.map((t) => (
                  <button key={t.id} type="button" onClick={() => (managing ? void api.removeTemplate(t.id).catch((e) => setErr(toMessage(e))) : applyTemplate(t))} aria-label={managing ? `刪除範本「${t.name}」` : `套用「${t.name}」`} className={cx('inline-flex min-h-9 items-center gap-1 rounded-full border border-dashed px-3 text-[0.8125rem]', managing ? 'border-clay/50 text-clay' : 'border-olive/50 bg-olive/8 text-olive')}>
                    {t.name}
                    {t.amount && !managing && <span className="tabular-nums opacity-75">{t.amount.toLocaleString('zh-TW')}</span>}
                    {managing && <X className="size-3.5" aria-hidden />}
                  </button>
                ))}
                {!managing && !naming && (
                  <button type="button" onClick={() => setNaming({ name: d.description.trim().slice(0, 20), withAmount: true })} className="inline-flex min-h-9 items-center gap-1 px-1.5 text-[0.8125rem] text-olive">
                    <Plus className="size-3.5" aria-hidden /> 存成常用
                  </button>
                )}
                {templates.length > 0 && !naming && (
                  <button type="button" onClick={() => setManaging((v) => !v)} className="min-h-9 px-1.5 text-[0.8125rem] text-ink/60">
                    {managing ? '好了' : '刪除'}
                  </button>
                )}
              </div>
              {naming && (
                <div className="mt-2 rounded-xl border border-ink/10 bg-cream p-3">
                  <p className="mb-2 text-xs text-ink/70">把現在選的類別、帳戶存起來，下次點一下就填好。</p>
                  <div className="flex gap-2">
                    <input
                      value={naming.name}
                      maxLength={20}
                      onChange={(e) => setNaming({ ...naming, name: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
                        e.preventDefault()
                        void saveTemplate()
                      }}
                      placeholder="名稱，例如 早餐、加油"
                      aria-label="範本名稱"
                      className="min-w-0 flex-1 rounded-lg border border-ink/15 bg-paper px-3 py-2 focus:border-olive focus:outline-none"
                    />
                    <Button className="min-h-10 px-4" onClick={() => void saveTemplate()}>
                      存
                    </Button>
                  </div>
                  <div className="mt-1 flex items-center justify-between">
                    <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
                      <input type="checkbox" className="size-4 accent-olive" checked={naming.withAmount} onChange={(e) => setNaming({ ...naming, withAmount: e.target.checked })} />
                      金額也存（每次都一樣才勾）
                    </label>
                    <button type="button" onClick={() => setNaming(null)} className="min-h-10 px-2 text-sm text-ink/60">
                      不用了
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {d.kind === 'transfer' ? (
            <>
              {active.length < 2 && <p className="rounded-lg bg-cream px-3 py-2 text-sm text-ink/75">要有兩個帳戶才能轉帳，先到「資產庫」新增。</p>}
              <AccountPicker label="從哪裡轉出" accounts={active.filter((a) => a.id !== d.to)} value={d.account} onChange={(v) => set('account', v)} hidden={foreign ? '另一半的帳戶' : undefined} />
              <ArrowDown className="mx-auto size-5 text-ink/45" aria-hidden />
              <AccountPicker label="轉到哪裡" accounts={active.filter((a) => a.id !== d.account)} value={d.to} onChange={(v) => set('to', v)} hidden={d.to && api.ready && !target ? '另一半的帳戶' : undefined} />
              {target?.kind === 'card' && target.balance < 0 && (
                <button type="button" onClick={() => setD((x) => ({ ...x, amount: String(-target.balance), description: x.description || '繳卡費' }))} className="inline-flex min-h-10 items-center rounded-full border border-olive/40 px-3.5 text-sm text-olive">
                  全部繳清 {money(-target.balance)}
                </button>
              )}
              <p className="text-xs text-ink/65">提款、繳卡費、把錢存進共同帳戶都用這個，不會算成支出或收入。</p>
            </>
          ) : (
            <>
              {api.ready &&
                (mine.length > 0 || foreign ? (
                  <AccountPicker
                    label={d.kind === 'expense' ? '用哪個帳戶付' : '存到哪個帳戶'}
                    accounts={usable}
                    value={d.account}
                    onChange={(v) => {
                      setPicked(true)
                      set('account', v)
                    }}
                    hidden={foreign ? (expense?.payer_id ? `${nameOf(expense.payer_id)}的帳戶` : '另一半的帳戶') : undefined}
                    none="不指定"
                  />
                ) : (
                  <p className="rounded-lg bg-cream px-3 py-2 text-xs text-ink/70">到「財務 → 資產庫」加入帳戶，記帳時選一下，餘額就會自動{d.kind === 'expense' ? '扣掉' : '加上去'}。</p>
                ))}

              <div>
                <p className="mb-2 text-sm font-medium text-ink/80">類別</p>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="類別">
                  {d.kind === 'expense'
                    ? optionsWith('expense', d.category).map((c) => (
                        <button key={c.value} type="button" onClick={() => set('category', c.value as Category)} aria-pressed={d.category === c.value} className={chipCls(d.category === c.value)}>
                          {c.label}
                        </button>
                      ))
                    : optionsWith('income', d.income).map((c) => (
                        <button key={c.value} type="button" onClick={() => set('income', c.value as IncomeCategory)} aria-pressed={d.income === c.value} className={chipCls(d.income === c.value)}>
                          {c.label}
                        </button>
                      ))}
                </div>
              </div>
            </>
          )}

          <Field label="說明" value={d.description} onChange={(e) => set('description', e.target.value)} maxLength={d.kind === 'transfer' ? 60 : 120} placeholder={d.kind === 'expense' ? '例如：全聯買菜（選填）' : d.kind === 'income' ? '例如：12 月薪水（選填）' : '例如：提款、繳卡費（選填）'} />

          {d.kind !== 'transfer' && (
            <div className="space-y-1.5">
              <p className="text-sm font-medium text-ink/80">誰看得到</p>
              <Segmented<Visibility>
                label="誰看得到"
                value={d.visibility}
                onChange={setVisibility}
                disabled={!isOwner}
                options={[
                  { value: 'shared', label: '共同', icon: <Users className="size-3.5" /> },
                  { value: 'personal', label: '只有我', icon: <Lock className="size-3.5" /> },
                ]}
              />
              <p className="text-xs text-ink/65">
                {!isOwner
                  ? `這筆由 ${nameOf(entry?.row.owner_id)} 記錄，只有記錄的人可以切換。`
                  : d.visibility === 'shared'
                    ? `家庭共同${KIND_TEXT[d.kind]}，兩個人都看得到。`
                    : `個人${KIND_TEXT[d.kind]}，另一半看不到${mine.some((a) => a.visibility === 'shared') ? '，所以不能用共同帳戶' : ''}。`}
              </p>
            </div>
          )}

          <button type="button" onClick={() => setMore((v) => !v)} className="flex min-h-10 items-center gap-1 text-sm text-olive" aria-expanded={more}>
            <ChevronDown className={cx('size-4 transition-transform', more && 'rotate-180')} />
            {d.kind === 'expense' && !d.account ? '日期、付款人、付款方式' : d.kind === 'transfer' ? '日期' : '日期、備註'}
            {!more && d.date !== todayISO() && <span className="text-ink/60">（{d.date.replace(/-/g, '/')}）</span>}
          </button>

          {more && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <Field label="日期" type="date" value={d.date} onChange={(e) => set('date', e.target.value)} />
                {d.kind === 'expense' && !d.account && <SelectField label="付款方式" value={d.payment_method} onChange={(v) => set('payment_method', v as PaymentMethod)} options={PAYMENT_METHODS} />}
              </div>
              {d.kind === 'expense' && !d.account && d.visibility === 'shared' && (
                <SelectField
                  label="誰付的"
                  value={d.payer_id}
                  onChange={(v) => set('payer_id', v)}
                  options={[...members.map((m) => ({ value: m.user_id, label: m.display_name })), { value: '', label: api.ready ? '不指定' : '共同帳戶／不指定' }]}
                />
              )}
              {d.kind !== 'transfer' && <TextArea label="備註" value={d.notes} onChange={(e) => set('notes', e.target.value)} maxLength={500} placeholder="選填" />}
            </div>
          )}

          {entry && (
            <p className="border-t hairline pt-3 text-xs leading-relaxed text-ink/65">
              {nameOf(entry.row.owner_id)} 記錄於 {formatDateTime(entry.row.created_at)}
              {expense?.fixed_expense_id && '（由固定支出產生）'}
              {expense?.updated_by && expense.updated_at !== expense.created_at && (
                <>
                  <br />
                  最近由 {nameOf(expense.updated_by)} 更新於 {formatDateTime(expense.updated_at)}
                </>
              )}
            </p>
          )}

        </form>
      </Modal>

      <ConfirmDialog
        open={confirmDel}
        title={`刪除這筆${entry ? KIND_TEXT[entry.kind] : ''}？`}
        message={
          <>
            {entry && `${money(entry.row.amount)}「${entry.row.description || '未填說明'}」`}刪除後無法復原。
            {(entry?.kind === 'transfer' || d.account) && ' 帳戶餘額會跟著改回來。'}
            {entry && entry.kind !== 'transfer' && entry.row.visibility === 'shared' && ` 這是共同${KIND_TEXT[entry.kind]}，另一半也會看不到。`}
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
