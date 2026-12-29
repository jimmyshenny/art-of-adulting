import { useEffect, useState, type SyntheticEvent } from 'react'
import { ArrowDown, ChevronDown, Lock, Plus, Trash2, Users, X } from 'lucide-react'
import { Button, ConfirmDialog, Field, Modal, Segmented, SelectField, TextArea, cx } from '../../components/ui'
import { useToast } from '../../components/Toast'
import { useAuth } from '../../context/AuthContext'
import { useHousehold } from '../../context/HouseholdContext'
import { toMessage } from '../../lib/errors'
import { todayISO, formatDateTime, formatShort } from '../../lib/dates'
import { optionsWith } from '../../lib/categories'
import { calc } from '../../lib/calc'
import { supabase } from '../../lib/supabase'
import { PAYMENT_METHODS, money, parseAmount, type Category, type Expense, type PaymentMethod } from '../../lib/finance'
import { MAX_TEMPLATES, accountsFor, defaultAccount, payOf, payerOf, rememberAccount, type Income, type IncomeCategory, type MoneyTemplate, type Transfer } from '../../lib/accounts'
import type { Visibility } from '../../lib/types'
import { clearEntryDraft, readEntryDraft, saveEntryDraft, type DraftPlace } from '../../lib/resume'
import type { ExpenseInput, FinanceApi } from './useFinance'
import { useMoney } from './useMoney'
import { AccountPicker } from './AccountPicker'
import { AmountField } from './AmountField'
import { DateChip } from './DateChip'
import { Keypad } from './Keypad'

export type EntryKind = 'expense' | 'income' | 'transfer'
export type Entry = { kind: 'expense'; row: Expense } | { kind: 'income'; row: Income } | { kind: 'transfer'; row: Transfer }
export interface EntryStart {
  kind?: EntryKind
  date?: string
  account?: string
  /** 轉帳：轉進哪個帳戶 */
  to?: string
  /** 接著記上次沒記完的 */
  resume?: boolean
}

/** 有沒有記到一半的（App 被手機關掉、重新打開時用） */
export const hasEntryDraft = (uid: string | undefined, where: DraftPlace) => !!readEntryDraft<Draft>(uid, where)

interface Draft {
  kind: EntryKind
  amount: string
  /** 轉帳手續費 */
  fee: string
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
export function EntryForm({ open, entry, start, fin, where, onClose: close }: { where: DraftPlace; open: boolean; entry: Entry | null; start?: EntryStart; fin: Pick<FinanceApi, 'addExpense' | 'updateExpense' | 'removeExpense' | 'removeFixed'>; onClose: () => void }) {
  const { user } = useAuth()
  const { household, members, nameOf } = useHousehold()
  const toast = useToast()
  const api = useMoney(open ? household?.id : undefined, null)
  const me = user?.id ?? ''

  const onClose = () => {
    clearEntryDraft()
    close()
  }

  const fresh = (): Draft => {
    const kept = !entry && start?.resume ? readEntryDraft<Draft>(me, where) : null
    if (kept) return kept
    const base: Draft = {
      kind: entry?.kind ?? start?.kind ?? 'expense',
      amount: entry ? String(entry.row.amount) : '',
      fee: '',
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
  /** 計算機鍵盤現在在填哪一格；null＝收起來 */
  const [pad, setPad] = useState<'amount' | 'fee' | null>('amount')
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
    setPicked(!!entry || !!start?.account || !!start?.resume)
    setPad(entry ? null : 'amount')
    setMore(!!entry)
    setErr(null)
    setManaging(false)
    setNaming(null)
  }, [open, entry]) // eslint-disable-line react-hooks/exhaustive-deps

  // 編輯轉帳：讀出原本的手續費（另外存成一筆支出）
  const transferId = open && entry?.kind === 'transfer' ? entry.row.id : null
  useEffect(() => {
    if (!transferId) return
    let on = true
    void supabase
      .from('expenses')
      .select('amount')
      .eq('transfer_id', transferId)
      .then(({ data }) => {
        const fee = ((data ?? []) as { amount: number }[]).reduce((t, x) => t + x.amount, 0)
        if (on && fee) setD((x) => ({ ...x, fee: String(fee) }))
      })
    return () => {
      on = false
    }
  }, [transferId])

  /** 「調整餘額」的紀錄：只能改金額、日期、說明 */
  const adjust = entry?.kind === 'transfer' && entry.row.kind === 'adjust'
  // 記到一半：先存在這台手機，被關掉再打開還在
  useEffect(() => {
    if (!open || entry || !me) return
    if (d.amount || d.description || d.notes) saveEntryDraft(me, where, d)
    else clearEntryDraft()
  }, [open, entry, me, where, d])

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

  async function submit(e: SyntheticEvent, again = false) {
    e.preventDefault()
    const amount = result === null ? null : parseAmount(String(result))
    if (amount === null) {
      setPad('amount')
      return setErr('請輸入正確的金額（1 到 10,000,000 元）。')
    }
    if (!d.date) return setErr('請選擇日期。')
    const description = d.description.trim()
    const fee = d.kind === 'transfer' && d.fee ? calc(d.fee) : 0
    if (fee === null || fee < 0 || fee > 100000) return setErr('手續費請填 0 到 100,000 元。')
    if (d.kind === 'transfer' && !adjust && (!d.account || !d.to)) return setErr('請選擇從哪個帳戶轉到哪個帳戶。')
    if (d.kind === 'transfer' && !adjust && d.account === d.to) return setErr('轉出和轉入要是不同的帳戶。')
    const acct = api.ready ? { account_id: d.account || null } : {}
    let done = `已記下 ${money(amount)}`
    if (!entry && account && d.kind !== 'transfer' && d.date > todayISO()) done += `，${formatShort(d.date)}才會算進「${account.name}」`
    else if (!entry && account && d.kind !== 'transfer') done += `，${account.name}${account.kind === 'card' ? `未繳 ${money(amount - account.balance)}` : `剩 ${money(account.balance + (d.kind === 'income' ? amount : -amount))}`}`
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
          payer_id: d.visibility === 'personal' ? (expense ? expense.owner_id : me) : account ? payerOf(account) : d.payer_id || null,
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
        if (adjust) await api.updateAdjust(entry.row.id, { amount, moved_on: d.date, description: description.slice(0, 60) })
        else await api.saveTransfer(entry?.row.id ?? null, { from: d.account, to: d.to, amount, fee, date: d.date, description: description.slice(0, 60) })
        if (fee) done += `，手續費 ${money(fee)}`
      }
      if (!entry && picked && d.kind !== 'transfer') rememberAccount(d.kind, d.visibility, d.account)
      toast(entry ? '已儲存變更' : done)
      if (!again) return onClose()
      // 接著記下一筆：日期、帳戶、類別都留著
      setPicked(true)
      setD((x) => ({ ...x, amount: '', fee: '', description: '', notes: '' }))
      setPad('amount')
    } catch (e2) {
      setErr(toMessage(e2))
    } finally {
      setSaving(false)
    }
  }

  /** 由固定收支產生的：刪除時可以選之後的也不要 */
  const fixedId = entry?.kind === 'expense' ? entry.row.fixed_expense_id : entry?.kind === 'income' ? entry.row.fixed_income_id : null

  async function doDelete(after = false) {
    if (!entry) return
    setDeleting(true)
    try {
      if (entry.kind === 'expense') await fin.removeExpense(entry.row.id)
      else if (entry.kind === 'income') await api.removeIncome(entry.row.id)
      else await api.removeTransfer(entry.row.id)
      if (after && fixedId) await (entry.kind === 'expense' ? fin.removeFixed(fixedId) : api.removeFixedIncome(fixedId))
      toast(after ? '這筆和之後的都刪了' : '已刪除')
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
        title={adjust ? '編輯餘額調整' : entry ? `編輯${KIND_TEXT[entry.kind]}` : '記一筆'}
        footer={
          <>
            {err && (
              <p className="mb-2 rounded-lg bg-clay/8 px-3 py-2 text-sm text-clay" role="alert">
                {err}
              </p>
            )}
            {pad && <Keypad value={d[pad]} onChange={(v) => set(pad, v)} onHide={() => setPad(null)} />}
            {entry ? (
              <div className="flex items-center justify-between gap-2">
                <Button variant="ghost" className="px-3 text-clay hover:bg-clay/10" onClick={() => setConfirmDel(true)}>
                  <Trash2 className="size-4" /> 刪除
                </Button>
                <div className="flex gap-2">
                  <Button variant="secondary" onClick={onClose} disabled={saving}>
                    取消
                  </Button>
                  <Button type="submit" form="entry-form" loading={saving}>
                    儲存
                  </Button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Button variant="secondary" disabled={saving} onClick={(e) => void submit(e, true)}>
                  儲存並再記一筆
                </Button>
                <Button type="submit" form="entry-form" loading={saving}>
                  儲存
                </Button>
              </div>
            )}
          </>
        }
      >
        <form
          id="entry-form"
          onSubmit={(e) => void submit(e)}
          className="space-y-5"
          noValidate
          // 要打字的欄位：收起數字鍵盤，讓位給手機鍵盤
          onFocusCapture={(e) => (e.target as HTMLElement).matches('input:not([data-pad]):not([type=checkbox]):not([type=date]), textarea, select') && setPad(null)}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
          {!entry && api.ready ? (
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
          ) : (
            <span className="text-sm text-ink/70">日期</span>
          )}
            <DateChip value={d.date} onChange={(v) => set('date', v)} />
          </div>

          <AmountField id="amount" label="金額" value={d.amount} onChange={(v) => set('amount', v)} active={pad === 'amount'} onActive={() => setPad('amount')} autoFocus={!entry} />
          {d.kind === 'transfer' && !adjust && <AmountField id="fee" label="手續費" small value={d.fee} onChange={(v) => set('fee', v)} active={pad === 'fee'} onActive={() => setPad('fee')} />}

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

          {adjust ? null : d.kind === 'transfer' ? (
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
              <p className="text-xs text-ink/65">提款、繳卡費、把錢存進共同帳戶都用這個，不會算成支出或收入。有手續費的話，會從轉出的帳戶扣，記成一筆支出。</p>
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
                    : `個人${KIND_TEXT[d.kind]}，另一半看不到${mine.some((a) => a.visibility === 'shared') ? '，所以只能用「只有我」的帳戶' : ''}。`}
              </p>
            </div>
          )}

          {d.kind !== 'transfer' && (
            <button type="button" onClick={() => setMore((v) => !v)} className="flex min-h-10 items-center gap-1 text-sm text-olive" aria-expanded={more}>
              <ChevronDown className={cx('size-4 transition-transform', more && 'rotate-180')} />
              {d.kind === 'expense' && !d.account ? '付款人、付款方式、備註' : '備註'}
            </button>
          )}

          {more && d.kind !== 'transfer' && (
            <div className="space-y-4">
              {d.kind === 'expense' && !d.account && <SelectField label="付款方式" value={d.payment_method} onChange={(v) => set('payment_method', v as PaymentMethod)} options={PAYMENT_METHODS} />}
              {d.kind === 'expense' && !d.account && d.visibility === 'shared' && (
                <SelectField
                  label="誰付的"
                  value={d.payer_id}
                  onChange={(v) => set('payer_id', v)}
                  options={[...members.map((m) => ({ value: m.user_id, label: m.display_name })), { value: '', label: api.ready ? '不指定' : '共同帳戶／不指定' }]}
                />
              )}
              <TextArea label="備註" value={d.notes} onChange={(e) => set('notes', e.target.value)} maxLength={500} placeholder="選填" />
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
            {(entry?.kind === 'transfer' || d.account) && ` 帳戶餘額會跟著改回來${entry?.kind === 'transfer' && d.fee ? '，手續費也會一起刪掉' : ''}。`}
            {entry && entry.kind !== 'transfer' && entry.row.visibility === 'shared' && ` 這是共同${KIND_TEXT[entry.kind]}，另一半也會看不到。`}
            {fixedId && (
              <button type="button" disabled={deleting} onClick={() => void doDelete(true)} className="mt-4 block w-full rounded-xl border border-clay/35 px-4 py-3 text-left hover:bg-clay/5 disabled:opacity-60">
                <span className="block font-medium text-clay">這筆和之後的都刪</span>
                <span className="mt-0.5 block text-xs text-ink/70">「固定收支」裡的這一項也會移除，其他已經記下的會保留。</span>
              </button>
            )}
          </>
        }
        confirmLabel={fixedId ? '只刪這筆' : '刪除'}
        danger
        loading={deleting}
        onConfirm={() => void doDelete()}
        onCancel={() => setConfirmDel(false)}
      />
    </>
  )
}
