import type { View } from '../components/Layout'
import { useHit } from '../lib/hit'
import { totalsOf, type FixedIncome } from '../lib/accounts'
import { endPatch, lastDate, plansIn, skipPatch, type Plan } from '../lib/schedule'
import { useGoals } from '../features/grow/useGoals'
import { ProgressBar } from '../features/grow/GoalsTab'
import { progressOf } from '../lib/goals'
import { onIntent, setTabIntent, takeTabIntent } from '../lib/intent'
import { allItems } from '../lib/categories'
import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, Lock, Plus, Repeat, SlidersHorizontal, Users } from 'lucide-react'
import { Badge, Button, EmptyState, ErrorState, LoadingBlock, Segmented, SectionHeader, cx } from '../components/ui'
import { AssetsTab } from '../features/finance/AssetsTab'
import { EntryForm, hasEntryDraft, type Entry, type EntryStart } from '../features/finance/EntryForm'
import { EntryRow, byNewest, entryDate } from '../features/finance/EntryRow'
import { MoneyCalendar, type DayTotal } from '../features/finance/MoneyCalendar'
import { PlanRow } from '../features/finance/PlanRow'
import { PlanSheet } from '../features/finance/PlanSheet'
import { useMoney } from '../features/finance/useMoney'
import { useToast } from '../components/Toast'
import { useAuth } from '../context/AuthContext'
import { useHousehold } from '../context/HouseholdContext'
import { toMessage } from '../lib/errors'
import { formatShort, relativeDue, todayISO, daysFromToday } from '../lib/dates'
import {
  cycleLabel,
  money,
  monthLabel,
  monthlyAverage,
  shiftMonth,
  thisMonth,
  type Expense,
  type FixedExpense,
} from '../lib/finance'
import { BudgetForm } from '../features/finance/BudgetForm'
import { FixedExpenseForm } from '../features/finance/FixedExpenseForm'
import { FixedIncomeForm } from '../features/finance/FixedIncomeForm'
import { useFinance } from '../features/finance/useFinance'

type Filter = 'all' | 'shared' | 'personal'
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'shared', label: '共同' },
  { value: 'personal', label: '我的' },
]
type Tab = 'entries' | 'assets' | 'fixed'
const TABS: { value: Tab; label: string }[] = [
  { value: 'entries', label: '收支' },
  { value: 'assets', label: '資產庫' },
  { value: 'fixed', label: '固定收支' },
]
const TAB_VALUES = TABS.map((t) => t.value)
type Look = 'summary' | 'calendar' | 'list'
const LOOK_KEY = 'aoa.moneyLook'
const readLook = (): Look => {
  try {
    const v = localStorage.getItem(LOOK_KEY)
    return v === 'list' || v === 'summary' ? v : 'calendar'
  } catch {
    return 'calendar'
  }
}
/** 清單一開始先顯示幾筆 */
const FIRST = 30

function Bar({ value, max, over }: { value: number; max: number; over?: boolean }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink/10">
      <div className={cx('h-full rounded-full', over ? 'bg-clay' : 'bg-olive')} style={{ width: `${pct}%` }} />
    </div>
  )
}

export function FinancePage({ onNavigate }: { onNavigate?: (v: View) => void }) {
  const { user } = useAuth()
  const { household, nameOf } = useHousehold()
  const toast = useToast()
  const [month, setMonth] = useState(thisMonth)
  const api = useFinance(household?.id, month)
  const goalsApi = useGoals(household?.id)
  const savings = goalsApi.goals
    .filter((g) => g.kind === 'money' && g.status === 'active')
    .map((g) => ({ g, p: progressOf(g, goalsApi.entriesOf(g.id), goalsApi.stepsOf(g.id)) }))
  const me = user?.id

  const wallet = useMoney(household?.id, month)
  const [tab, setTab] = useState<Tab>(() => takeTabIntent<Tab>('finances', TAB_VALUES) ?? 'entries')
  useEffect(
    () =>
      onIntent('finances', () => {
        const t = takeTabIntent<Tab | 'summary'>('finances', [...TAB_VALUES, 'summary'])
        if (t) setTab(t === 'summary' ? 'entries' : t)
        if (t === 'summary') setLookState('summary')
      }),
    [],
  )
  const [look, setLookState] = useState<Look>(readLook)
  const setLook = (v: Look) => {
    setLookState(v)
    try {
      localStorage.setItem(LOOK_KEY, v)
    } catch {
      /* ignore */
    }
  }
  const [day, setDay] = useState(todayISO)
  const [showAll, setShowAll] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')
  // 換月份：選那個月的今天，或有紀錄的最後一天
  const goMonth = (n: number) => {
    const next = shiftMonth(month, n)
    setMonth(next)
    setDay(next === thisMonth() ? todayISO() : '')
    setShowAll(false)
  }
  // 搜尋到的收支：換到那個月、那一天
  const reveal = (h: { date?: string }) => {
    setTab('entries')
    setFilter('all')
    setShowAll(true)
    setLookState((v) => (v === 'summary' ? 'calendar' : v))
    if (h.date) {
      setMonth(h.date.slice(0, 7))
      setDay(h.date)
    }
  }
  useHit('expenses', reveal)
  useHit('incomes', reveal)
  useHit('fixed_expenses', () => setTab('fixed'))
  useHit('fixed_incomes', () => setTab('fixed'))
  useHit('accounts', () => setTab('assets'))

  const [adding, setAdding] = useState<EntryStart | null>(() => (hasEntryDraft(user?.id, 'finances') ? { resume: true } : null))
  const [editing, setEditing] = useState<Entry | null>(null)
  const [fixedOpen, setFixedOpen] = useState(false)
  const [editingFixed, setEditingFixed] = useState<FixedExpense | null>(null)
  const [incomeOpen, setIncomeOpen] = useState(false)
  const [editingIncome, setEditingIncome] = useState<FixedIncome | null>(null)
  const [planOpen, setPlanOpen] = useState<Plan | null>(null)
  const [budgetOpen, setBudgetOpen] = useState(false)
  const [paying, setPaying] = useState<string | null>(null)

  const s = useMemo(() => {
    const shared = api.expenses.filter((e) => e.visibility === 'shared')
    const mine = api.expenses.filter((e) => e.visibility === 'personal')
    const sum = (l: Expense[]) => l.reduce((t, e) => t + e.amount, 0)
    const byCat = new Map<string, number>()
    for (const e of shared) byCat.set(e.category, (byCat.get(e.category) ?? 0) + e.amount)
    return { total: sum(api.expenses), shared: sum(shared), mine: sum(mine), byCat }
  }, [api.expenses])

  const sharedBudget = api.budgets.find((b) => b.visibility === 'shared' && b.category === null)
  const myBudget = api.budgets.find((b) => b.visibility === 'personal' && b.category === null && b.owner_id === me)
  const catBudget = (c: string) => api.budgets.find((b) => b.visibility === 'shared' && b.category === c)

  const catRows = allItems('expense')
    .map((c) => ({ value: c.value, label: c.label, spent: s.byCat.get(c.value) ?? 0, budget: catBudget(c.value)?.amount }))
    .filter((r) => r.spent > 0 || r.budget)
    .sort((a, b) => b.spent - a.spent)

  const activeFixed = api.fixed.filter((f) => f.is_active)
  const pausedFixed = api.fixed.filter((f) => !f.is_active)
  const steady = wallet.fixedIncomes.filter((f) => f.is_active)
  const steadyOff = wallet.fixedIncomes.filter((f) => !f.is_active)
  const steadyMonthly = steady.reduce((t, f) => t + monthlyAverage(f.amount, f.cycle), 0)
  const fixedMonthly = activeFixed.reduce((t, f) => t + monthlyAverage(f.amount, f.cycle), 0)

  const income = wallet.incomes.reduce((t, i) => t + i.amount, 0)
  // 還沒記帳的固定收支：先排在月曆上，算進收入、支出、總計；餘額等真的記帳才變
  const allPlans = useMemo(() => plansIn(month, api.fixed, wallet.fixedIncomes), [month, api.fixed, wallet.fixedIncomes])
  const planSum = (k: Plan['kind']) => allPlans.filter((p) => p.kind === k).reduce((t, p) => t + p.row.amount, 0)
  const planIn = planSum('income')
  const planOut = planSum('expense')
  const plans = useMemo(() => allPlans.filter((p) => filter === 'all' || p.row.visibility === filter), [allPlans, filter])

  // 支出、收入、轉帳放在一起；轉帳只在「全部」看得到
  const list = useMemo(() => {
    const keep = (v: string) => filter === 'all' || v === filter
    return [
      ...api.expenses.filter((e) => keep(e.visibility)).map((row): Entry => ({ kind: 'expense', row })),
      ...wallet.incomes.filter((i) => keep(i.visibility)).map((row): Entry => ({ kind: 'income', row })),
      ...(filter === 'all' ? wallet.transfers.map((row): Entry => ({ kind: 'transfer', row })) : []),
    ].sort(byNewest)
  }, [api.expenses, wallet.incomes, wallet.transfers, filter])
  const totals = useMemo(() => {
    const m = new Map<string, DayTotal>()
    for (const e of list) {
      if (e.kind === 'transfer') continue
      const t = m.get(entryDate(e)) ?? { out: 0, in: 0 }
      if (e.kind === 'income') t.in += e.row.amount
      else t.out += e.row.amount
      m.set(entryDate(e), t)
    }
    for (const p of plans) {
      const t = m.get(p.date) ?? { out: 0, in: 0 }
      if (p.kind === 'income') {
        t.in += p.row.amount
        t.planIn = (t.planIn ?? 0) + p.row.amount
      } else {
        t.out += p.row.amount
        t.planOut = (t.planOut ?? 0) + p.row.amount
      }
      m.set(p.date, t)
    }
    return m
  }, [list, plans])
  const shownDay = day.startsWith(month) ? day : (list.length ? entryDate(list[0]) : (plans[0]?.date ?? `${month}-01`))
  const groups = useMemo(() => {
    const m = new Map<string, Entry[]>()
    for (const e of showAll ? list : list.slice(0, FIRST)) m.set(entryDate(e), [...(m.get(entryDate(e)) ?? []), e])
    for (const p of plans) if (!m.has(p.date)) m.set(p.date, [])
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]))
  }, [list, plans, showAll])
  const dayText = (d: string) => {
    const t = totals.get(d)
    return [t?.out ? `支出 ${money(t.out)}` : '', t?.in ? `收入 ${money(t.in)}` : ''].filter(Boolean).join(' · ')
  }
  const rows = (items: Entry[]) => items.map((e) => <EntryRow key={`${e.kind}${e.row.id}`} entry={e} accountOf={wallet.accountOf} nameOf={nameOf} onOpen={() => setEditing(e)} />)

  const planRows = (d: string) =>
    plans
      .filter((p) => p.date === d)
      .map((p) => <PlanRow key={`${p.row.id}${p.date}`} plan={p} accountOf={wallet.accountOf} busy={paying === p.row.id} onOpen={() => setPlanOpen(p)} onDone={() => void (p.kind === 'expense' ? pay(p.row) : receive(p.row))} />)

  const delta = api.prevTotal > 0 ? Math.round(((s.total - api.prevTotal) / api.prevTotal) * 100) : null
  const isCurrent = month === thisMonth()

  async function pay(f: FixedExpense) {
    setPaying(f.id)
    try {
      await api.payFixed(f.id, todayISO(), f.amount)
      toast(`「${f.name}」已繳，記下 ${money(f.amount)}`)
    } catch (e) {
      toast(toMessage(e), 'error')
    } finally {
      setPaying(null)
    }
  }

  async function receive(f: FixedIncome) {
    setPaying(f.id)
    try {
      await wallet.receive(f.id)
      toast(`「${f.name}」收到了，記下 ${money(f.amount)}`)
    } catch (e) {
      toast(toMessage(e), 'error')
    } finally {
      setPaying(null)
    }
  }

  /** 預定的固定收支：只刪這次，或這次和之後都刪 */
  async function dropPlan(p: Plan, after: boolean) {
    const patch = after ? endPatch(p.row, p.date) : skipPatch(p.row, p.date)
    try {
      if (p.kind === 'expense') await (patch ? api.updateFixed(p.row.id, patch) : api.removeFixed(p.row.id))
      else await (patch ? wallet.updateFixedIncome(p.row.id, patch) : wallet.removeFixedIncome(p.row.id))
      toast(after ? `「${p.row.name}」${formatShort(p.date)}和之後的都刪了` : `「${p.row.name}」${formatShort(p.date)}這次刪掉了`)
      setPlanOpen(null)
    } catch (e) {
      toast(toMessage(e), 'error')
    }
  }

  if (api.loading) return <LoadingBlock />
  if (api.error) return <ErrorState message={api.error} onRetry={() => void api.reload()} />

  // 餘額：資產庫裡「計入餘額」的帳戶加起來
  const hasWallet = wallet.accounts.length > 0
  const balance = totalsOf(wallet.accounts, true).net
  const addStart: EntryStart = look === 'calendar' ? { date: shownDay } : {}
  const figure = (label: string, n: number, color: string, link = false) => {
    const text = `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString('zh-TW')}`
    return (
      <span className="block min-w-0 px-1 text-center">
        <span className="flex items-center justify-center gap-0.5 text-xs text-ink/65">
          {label}
          {link && <ChevronRight className="size-3" aria-hidden />}
        </span>
        <span className={cx('mt-1 block font-sans font-semibold tabular-nums tracking-tight', 'leading-6', text.length > 9 ? 'text-[min(0.8125rem,3.2vw)]' : text.length > 7 ? 'text-[min(0.9375rem,3.8vw)]' : 'text-[min(1.0625rem,4.3vw)]', color)}>{text}</span>
      </span>
    )
  }

  return (
    <div className="space-y-5">
      <h1 className="sr-only">家庭財務</h1>
      <Segmented<Tab> label="財務" value={tab} onChange={setTab} options={TABS} />

      {tab === 'entries' && (
        <div className="space-y-5">
          <section aria-label="本月總覽">
            <div className="flex items-center justify-between gap-2">
              <button type="button" onClick={() => goMonth(-1)} className="-ml-2 grid size-10 place-items-center rounded-full hover:bg-ink/5" aria-label="上個月">
                <ChevronLeft className="size-5" />
              </button>
              <p className="text-[1.0625rem] font-medium">{monthLabel(month)}</p>
              <button type="button" onClick={() => goMonth(1)} className="-mr-2 grid size-10 place-items-center rounded-full hover:bg-ink/5" aria-label="下個月">
                <ChevronRight className="size-5" />
              </button>
            </div>
            <div className={cx('mt-2 grid items-start', wallet.ready === false ? 'grid-cols-1' : hasWallet ? 'grid-cols-4' : 'grid-cols-3')}>
              {/* 資料庫還沒更新：先只看支出 */}
              {wallet.ready !== false && figure('收入', income + planIn, 'text-leaf')}
              {figure('支出', s.total + planOut, 'text-clay')}
              {wallet.ready !== false && figure('總計', income + planIn - s.total - planOut, '')}
              {hasWallet && (
                <button type="button" onClick={() => setTab('assets')} className="min-w-0 border-l hairline" aria-label={`餘額 ${money(balance)}，看資產庫`}>
                  {figure('餘額', balance, balance < 0 ? 'text-clay' : '', true)}
                </button>
              )}
            </div>
            {allPlans.length > 0 && (
              <p className="mt-2 text-center text-xs text-ink/65">
                含預定的固定{[planIn ? `收入 ${money(planIn)}` : '', planOut ? `支出 ${money(planOut)}` : ''].filter(Boolean).join('、')}，還沒算進餘額
              </p>
            )}
          </section>

          <div className="flex items-center gap-3">
            <div className="flex-1 [&>div]:flex [&_button]:flex-1 [&_button]:justify-center lg:flex-none lg:[&_button]:px-6">
              <Segmented<Look>
                label="怎麼看"
                value={look}
                onChange={setLook}
                options={[
                  { value: 'summary', label: '摘要' },
                  { value: 'calendar', label: '月曆' },
                  { value: 'list', label: '每日' },
                ]}
              />
            </div>
            {look !== 'summary' && (
              <label className="relative inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full border border-ink/15 bg-paper pl-3.5 pr-2.5 text-[0.8125rem] focus-within:border-olive">
                {FILTERS.find((f) => f.value === filter)?.label}
                <ChevronDown className="size-3.5 text-ink/60" aria-hidden />
                <select value={filter} onChange={(e) => setFilter(e.target.value as Filter)} aria-label="看誰的收支" className="absolute inset-0 h-full w-full cursor-pointer opacity-0">
                  {FILTERS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="hidden lg:ml-auto lg:block">
              <Button className="min-h-10 px-4" data-tour="add-expense" onClick={() => setAdding(addStart)}>
                <Plus className="size-4" /> 記一筆
              </Button>
            </div>
          </div>

          {look === 'summary' ? (
            <div className="space-y-10">
        <div className="border-y hairline py-5">
          <p className="eyebrow">Spent this month</p>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-3">
            <p className="font-sans font-semibold tabular-nums text-[2.75rem] leading-none">{money(s.total)}</p>
            {delta !== null && (
              <p className={cx('text-sm', delta > 0 ? 'text-clay' : 'text-sage-dark')}>
                比上個月 {delta > 0 ? '+' : ''}
                {delta}%
              </p>
            )}
          </div>
          {planOut > 0 && <p className="mt-2 text-sm text-ink/70">這是已經花的。預定的固定支出還有 {money(planOut)}。</p>}
          <div className="mt-4 grid grid-cols-2 gap-4">
            <div>
              <p className="flex items-center gap-1 text-xs text-ink/70">
                <Users className="size-3" /> 共同支出
              </p>
              <p className="mt-0.5 font-sans font-semibold tabular-nums text-2xl">{money(s.shared)}</p>
              {sharedBudget && (
                <div className="mt-2 space-y-1">
                  <Bar value={s.shared} max={sharedBudget.amount} over={s.shared > sharedBudget.amount} />
                  <p className={cx('text-xs', s.shared > sharedBudget.amount ? 'text-clay' : 'text-ink/70')}>
                    {s.shared > sharedBudget.amount
                      ? `超出預算 ${money(s.shared - sharedBudget.amount)}`
                      : `預算 ${money(sharedBudget.amount)}，剩 ${money(sharedBudget.amount - s.shared)}`}
                  </p>
                </div>
              )}
            </div>
            <div>
              <p className="flex items-center gap-1 text-xs text-ink/70">
                <Lock className="size-3" /> 我的個人支出
              </p>
              <p className="mt-0.5 font-sans font-semibold tabular-nums text-2xl">{money(s.mine)}</p>
              {myBudget && (
                <div className="mt-2 space-y-1">
                  <Bar value={s.mine} max={myBudget.amount} over={s.mine > myBudget.amount} />
                  <p className={cx('text-xs', s.mine > myBudget.amount ? 'text-clay' : 'text-ink/70')}>
                    {s.mine > myBudget.amount ? `超出 ${money(s.mine - myBudget.amount)}` : `剩 ${money(myBudget.amount - s.mine)}`}
                  </p>
                </div>
              )}
            </div>
          </div>
          <button type="button" data-tour="budget" onClick={() => setBudgetOpen(true)} className="mt-4 inline-flex min-h-9 items-center gap-1.5 text-sm text-olive hover:underline">
            <SlidersHorizontal className="size-4" /> {sharedBudget ? '調整每月預算' : '設定每月預算'}
          </button>
        </div>
        {/* 類別 */}
        <section aria-label="共同支出類別" className="min-w-0">
          <SectionHeader eyebrow="By category" title="共同支出類別" />
          {catRows.length === 0 ? (
            <p className="py-2 text-sm text-ink/65">這個月還沒有共同支出。</p>
          ) : (
            <ul className="space-y-3.5">
              {catRows.map((r) => {
                const over = r.budget !== undefined && r.spent > r.budget
                return (
                  <li key={r.value}>
                    <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                      <span>{r.label}</span>
                      <span className={cx('tabular-nums', over ? 'text-clay' : 'text-ink/80')}>
                        {money(r.spent)}
                        {r.budget !== undefined && <span className="text-ink/55"> / {money(r.budget)}</span>}
                      </span>
                    </div>
                    <Bar value={r.spent} max={r.budget ?? Math.max(...catRows.map((x) => x.spent))} over={over} />
                  </li>
                )
              })}
            </ul>
          )}
        </section>
            </div>
          ) : (
            <section aria-label="收支明細">
              {look === 'calendar' ? (
                <div className="lg:grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-12">
                  <MoneyCalendar month={month} totals={totals} selected={shownDay} onSelect={setDay} />
                  <div className="mt-6 lg:mt-0">
                    <div className="flex items-baseline justify-between gap-3 border-b hairline pb-2">
                      <p className="font-serif text-lg font-semibold">{formatShort(shownDay)}</p>
                      <p className="text-xs tabular-nums text-ink/70">{dayText(shownDay)}</p>
                    </div>
                    {totals.has(shownDay) || list.some((e) => entryDate(e) === shownDay) ? <ul className="divide-y divide-ink/10">{rows(list.filter((e) => entryDate(e) === shownDay))}{planRows(shownDay)}</ul> : <p className="py-4 text-sm text-ink/65">這天沒有紀錄。</p>}
                  </div>
                </div>
              ) : list.length === 0 && plans.length === 0 ? (
          <EmptyState
            title={filter === 'all' ? (isCurrent ? '這個月還沒有紀錄' : '這個月沒有紀錄') : '這個分類沒有紀錄'}
            en={filter === 'all' ? 'Nothing here yet.' : undefined}
            action={
              isCurrent && filter === 'all' ? (
                <Button onClick={() => setAdding({})}>
                  <Plus className="size-4" /> 記第一筆
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-5">
            {groups.map(([date, items]) => (
              <div key={date}>
                <div className="mb-1 flex items-baseline justify-between border-b hairline pb-1 text-xs text-ink/70">
                  <span>{formatShort(date)}</span>
                  <span className="tabular-nums">{dayText(date)}</span>
                </div>
                <ul>{rows(items)}{planRows(date)}</ul>
              </div>
            ))}
            {!showAll && list.length > FIRST && (
              <Button variant="secondary" onClick={() => setShowAll(true)}>
                看全部 {list.length} 筆
              </Button>
            )}
          </div>
        )}
              <p className="mt-6 pr-16 text-xs text-ink/60 lg:pr-0">另一半的個人收支只有他自己看得到，不會出現在這裡，也不會算進上面的金額。</p>
            </section>
          )}

          {/* 手機：右下角的 ＋；看月曆時記在選到的那天 */}
          <button
            type="button"
            data-tour="add-expense"
            onClick={() => setAdding(addStart)}
            aria-label="記一筆"
            className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] right-5 z-20 grid size-14 place-items-center rounded-2xl bg-olive text-cream shadow-lg shadow-ink/25 active:bg-olive-dark lg:hidden"
          >
            <Plus className="size-6" aria-hidden />
          </button>
        </div>
      )}

      {tab === 'assets' && (
        <div className="space-y-10">
          <AssetsTab api={wallet} nameOf={nameOf} onAdd={setAdding} onOpen={setEditing} />
      {savings.length > 0 && (
        <section aria-label="存錢目標">
          <SectionHeader eyebrow="Savings" title="存錢目標" />
          <ul className="space-y-3">
            {savings.map(({ g, p }) => (
              <li key={g.id}>
                <button type="button" onClick={() => (setTabIntent('grow', 'goals'), onNavigate?.('grow'))} className="block w-full text-left">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-[0.9375rem]">{g.title}</span>
                    <span className="shrink-0 text-sm font-medium tabular-nums text-olive">{p.label}</span>
                  </div>
                  <ProgressBar p={p} className="mt-1.5" />
                  {p.sub && <p className="mt-1 text-xs text-ink/60">{p.sub}</p>}
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-ink/55">存錢不算支出，不會影響上面的月支出。</p>
        </section>
      )}

        </div>
      )}

      {tab === 'fixed' && (
        <div className="space-y-10 pt-2 lg:grid lg:grid-cols-2 lg:gap-12 lg:space-y-0">
          {wallet.ready && (steadyMonthly > 0 || fixedMonthly > 0) && (
            <p className="text-sm leading-relaxed text-ink/75 lg:col-span-2">
              平均每月固定收入 <span className="font-semibold tabular-nums text-leaf">{money(steadyMonthly)}</span>，固定支出 <span className="font-semibold tabular-nums text-clay">{money(fixedMonthly)}</span>
              {steadyMonthly > 0 && (
                <>
                  ，{steadyMonthly >= fixedMonthly ? '剩' : '不夠'} <span className="font-semibold tabular-nums">{money(Math.abs(steadyMonthly - fixedMonthly))}</span>
                </>
              )}
              。
            </p>
          )}
          {wallet.ready && (
            <section aria-label="固定收入" className="min-w-0">
              <SectionHeader
                eyebrow="Fixed income"
                title="固定收入"
                action={
                  <Button variant="ghost" className="min-h-9 px-3" onClick={() => setIncomeOpen(true)}>
                    <Plus className="size-4" /> 新增
                  </Button>
                }
              />
              {steady.length === 0 ? (
                <EmptyState title="還沒有固定收入" en="Money that comes every month" body="薪水、家教費這種固定進來的，加進來後到期會自動記帳。" />
              ) : (
                <ul>
                  {steady.map((f) => (
                    <li key={f.id} data-hit={`fixed_incomes:${f.id}`} className="flex items-center gap-3 border-b hairline py-3 last:border-b-0">
                      <button type="button" onClick={() => setEditingIncome(f)} className="min-w-0 flex-1 text-left">
                        <p className="flex items-center gap-1.5 text-[0.9375rem]">
                          <span className="truncate">{f.name}</span>
                          {f.visibility === 'personal' && <Lock className="size-3 shrink-0 text-ink/55" aria-label="只有我" />}
                        </p>
                        <p className="mt-0.5 text-xs text-ink/70">
                          {money(f.amount)} · {cycleLabel(f.cycle)} · {formatShort(f.next_due)}
                          {Math.abs(daysFromToday(f.next_due)) <= 7 && ` ${relativeDue(f.next_due)}`}
                          {lastDate(f) && ` · 到 ${formatShort(lastDate(f)!)} 為止`}
                          {wallet.accountOf(f.account_id) && ` · ${wallet.accountOf(f.account_id)!.name}`}
                        </p>
                      </button>
                      {f.auto_add ? (
                        <Badge tone="shared">
                          <Repeat className="size-3" /> 自動記帳
                        </Badge>
                      ) : (
                        <Button variant="secondary" className="min-h-9 shrink-0 px-3.5" loading={paying === f.id} onClick={() => void receive(f)}>
                          收到了
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {steadyOff.length > 0 && (
                <p className="mt-3 text-xs text-ink/60">
                  暫停中：
                  {steadyOff.map((f, i) => (
                    <button key={f.id} type="button" data-hit={`fixed_incomes:${f.id}`} onClick={() => setEditingIncome(f)} className="underline-offset-2 hover:underline">
                      {i > 0 && '、'}
                      {f.name}
                    </button>
                  ))}
                </p>
              )}
            </section>
          )}
        {/* 固定支出 */}
        <section aria-label="固定支出" className="min-w-0">
          <SectionHeader
            eyebrow="Fixed expenses"
            title="固定支出"
            action={
              <Button variant="ghost" className="min-h-9 px-3" onClick={() => setFixedOpen(true)}>
                <Plus className="size-4" /> 新增
              </Button>
            }
          />
          {activeFixed.length === 0 ? (
            <EmptyState title="還沒有固定支出" en="Bills that come every month" body="手機費、國民年金、房租、保險費…加進來，到期前會在首頁提醒。" />
          ) : (
            <>
              {!wallet.ready && <p className="mb-2 text-xs text-ink/70">平均每月約 {money(fixedMonthly)}</p>}
              <ul>
                {activeFixed.map((f) => {
                  const overdue = daysFromToday(f.next_due) < 0
                  return (
                    <li key={f.id} data-hit={`fixed_expenses:${f.id}`} className="flex items-center gap-3 border-b hairline py-3 last:border-b-0">
                      <button type="button" onClick={() => setEditingFixed(f)} className="min-w-0 flex-1 text-left">
                        <p className="flex items-center gap-1.5 text-[0.9375rem]">
                          <span className="truncate">{f.name}</span>
                          {f.visibility === 'personal' && <Lock className="size-3 shrink-0 text-ink/55" aria-label="只有我" />}
                        </p>
                        <p className="mt-0.5 text-xs text-ink/70">
                          {money(f.amount)} · {cycleLabel(f.cycle)} ·{' '}
                          <span className={cx(overdue && 'font-medium text-clay')}>
                            {formatShort(f.next_due)}
                            {daysFromToday(f.next_due) <= 7 && ` ${relativeDue(f.next_due)}`}
                          </span>
                          {lastDate(f) && ` · 到 ${formatShort(lastDate(f)!)} 為止`}
                          {wallet.accountOf(f.account_id) ? ` · ${wallet.accountOf(f.account_id)!.name}` : f.visibility === 'shared' && f.payer_id && ` · ${nameOf(f.payer_id)}`}
                        </p>
                      </button>
                      {f.auto_pay ? (
                        <Badge tone="shared">
                          <Repeat className="size-3" /> 自動扣款
                        </Badge>
                      ) : (
                        <Button variant="secondary" className="min-h-9 shrink-0 px-3.5" loading={paying === f.id} onClick={() => void pay(f)}>
                          已繳
                        </Button>
                      )}
                    </li>
                  )
                })}
              </ul>
            </>
          )}
          {pausedFixed.length > 0 && (
            <p className="mt-3 text-xs text-ink/60">
              暫停中：
              {pausedFixed.map((f, i) => (
                <button key={f.id} type="button" data-hit={`fixed_expenses:${f.id}`} onClick={() => setEditingFixed(f)} className="underline-offset-2 hover:underline">
                  {i > 0 && '、'}
                  {f.name}
                </button>
              ))}
            </p>
          )}
        </section>

        </div>
      )}

      <EntryForm
        open={!!adding || !!editing}
        entry={editing}
        start={adding ?? undefined}
        fin={api}
        where="finances"
        onClose={() => {
          setAdding(null)
          setEditing(null)
        }}
      />
      <FixedExpenseForm
        open={fixedOpen || !!editingFixed}
        item={editingFixed}
        accounts={wallet.ready ? wallet.accounts : null}
        onClose={() => {
          setFixedOpen(false)
          setEditingFixed(null)
        }}
        onCreate={api.addFixed}
        onUpdate={api.updateFixed}
        onDelete={api.removeFixed}
      />
      <PlanSheet
        plan={planOpen}
        onClose={() => setPlanOpen(null)}
        onEdit={() => {
          if (planOpen?.kind === 'expense') setEditingFixed(planOpen.row)
          else if (planOpen) setEditingIncome(planOpen.row)
          setPlanOpen(null)
        }}
        onSkip={() => dropPlan(planOpen!, false)}
        onEnd={() => dropPlan(planOpen!, true)}
      />
      <FixedIncomeForm
        open={incomeOpen || !!editingIncome}
        item={editingIncome}
        api={wallet}
        onClose={() => {
          setIncomeOpen(false)
          setEditingIncome(null)
        }}
      />
      <BudgetForm open={budgetOpen} api={api} onClose={() => setBudgetOpen(false)} />
    </div>
  )
}
