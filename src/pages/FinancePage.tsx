import type { View } from '../components/Layout'
import { useHit } from '../lib/hit'
import { useGoals } from '../features/grow/useGoals'
import { ProgressBar } from '../features/grow/GoalsTab'
import { progressOf } from '../lib/goals'
import { setTabIntent } from '../lib/intent'
import { allItems } from '../lib/categories'
import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Lock, Plus, Repeat, SlidersHorizontal, Users } from 'lucide-react'
import { Badge, Button, EmptyState, ErrorState, LoadingBlock, Segmented, SectionHeader, cx } from '../components/ui'
import { useToast } from '../components/Toast'
import { useAuth } from '../context/AuthContext'
import { useHousehold } from '../context/HouseholdContext'
import { toMessage } from '../lib/errors'
import { formatShort, relativeDue, todayISO, daysFromToday } from '../lib/dates'
import {
  categoryLabel,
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
import { ExpenseForm } from '../features/finance/ExpenseForm'
import { FixedExpenseForm } from '../features/finance/FixedExpenseForm'
import { useFinance } from '../features/finance/useFinance'

type Filter = 'all' | 'shared' | 'personal'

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

  const [filter, setFilter] = useState<Filter>('all')
  // 搜尋到的支出：換到那個月
  useHit('expenses', (h) => {
    setFilter('all')
    if (h.date) setMonth(h.date.slice(0, 7) as typeof month)
  })
  const [expenseOpen, setExpenseOpen] = useState(false)
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null)
  const [fixedOpen, setFixedOpen] = useState(false)
  const [editingFixed, setEditingFixed] = useState<FixedExpense | null>(null)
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
  const fixedMonthly = activeFixed.reduce((t, f) => t + monthlyAverage(f.amount, f.cycle), 0)

  const list = api.expenses.filter((e) => filter === 'all' || e.visibility === filter)
  const groups = useMemo(() => {
    const m = new Map<string, Expense[]>()
    for (const e of list) m.set(e.spent_on, [...(m.get(e.spent_on) ?? []), e])
    return [...m.entries()]
  }, [list])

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

  if (api.loading) return <LoadingBlock />
  if (api.error) return <ErrorState message={api.error} onRetry={() => void api.reload()} />

  return (
    <div className="space-y-10">
      <h1 className="sr-only">家庭財務</h1>

      {/* 月份與本月總覽 */}
      <section aria-label="本月總覽">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => setMonth((m) => shiftMonth(m, -1))} className="grid size-10 place-items-center rounded-full hover:bg-ink/5" aria-label="上個月">
              <ChevronLeft className="size-5" />
            </button>
            <p className="min-w-[7.5em] text-center text-[0.9375rem] font-medium">{monthLabel(month)}</p>
            <button type="button" onClick={() => setMonth((m) => shiftMonth(m, 1))} className="grid size-10 place-items-center rounded-full hover:bg-ink/5" aria-label="下個月">
              <ChevronRight className="size-5" />
            </button>
          </div>
          <Button className="min-h-10 px-4" data-tour="add-expense" onClick={() => setExpenseOpen(true)}>
            <Plus className="size-4" /> 記一筆
          </Button>
        </div>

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
      </section>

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

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-12">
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
              <p className="mb-2 text-xs text-ink/70">平均每月約 {money(fixedMonthly)}</p>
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
                          {f.visibility === 'shared' && f.payer_id && ` · ${nameOf(f.payer_id)}`}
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

      {/* 明細 */}
      <section aria-label="支出明細">
        <SectionHeader
          eyebrow="Expenses"
          title="支出明細"
          action={
            <Segmented<Filter>
              label="篩選"
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: '全部' },
                { value: 'shared', label: '共同' },
                { value: 'personal', label: '我的' },
              ]}
            />
          }
        />
        {list.length === 0 ? (
          <EmptyState
            title={api.expenses.length === 0 ? (isCurrent ? '這個月還沒有支出' : '這個月沒有紀錄') : '這個分類沒有支出'}
            en={api.expenses.length === 0 ? 'No expenses yet.' : undefined}
            action={
              isCurrent && api.expenses.length === 0 ? (
                <Button onClick={() => setExpenseOpen(true)}>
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
                  <span className="tabular-nums">{money(items.reduce((t, e) => t + e.amount, 0))}</span>
                </div>
                <ul>
                  {items.map((e) => (
                    <li key={e.id} data-hit={`expenses:${e.id}`}>
                      <button type="button" onClick={() => setEditingExpense(e)} className="flex w-full items-center gap-3 py-2.5 text-left">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[0.9375rem]">{e.description || categoryLabel(e.category)}</p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-ink/70">
                            {e.visibility === 'shared' ? (
                              <Badge tone="shared">
                                <Users className="size-3" /> 共同
                              </Badge>
                            ) : (
                              <Badge tone="personal">
                                <Lock className="size-3" /> 只有我
                              </Badge>
                            )}
                            <span>{categoryLabel(e.category)}</span>
                            {e.visibility === 'shared' && e.payer_id && <span>· {nameOf(e.payer_id)} 付</span>}
                            {e.fixed_expense_id && <span>· 固定支出</span>}
                          </p>
                        </div>
                        <span className="shrink-0 font-sans font-semibold tabular-nums text-lg tabular-nums">{money(e.amount)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
        <p className="mt-6 text-xs text-ink/60">另一半的個人支出只有他自己看得到，不會出現在這裡，也不會算進上面的金額。</p>
      </section>

      <ExpenseForm
        open={expenseOpen || !!editingExpense}
        expense={editingExpense}
        onClose={() => {
          setExpenseOpen(false)
          setEditingExpense(null)
        }}
        onCreate={api.addExpense}
        onUpdate={api.updateExpense}
        onDelete={api.removeExpense}
      />
      <FixedExpenseForm
        open={fixedOpen || !!editingFixed}
        item={editingFixed}
        onClose={() => {
          setFixedOpen(false)
          setEditingFixed(null)
        }}
        onCreate={api.addFixed}
        onUpdate={api.updateFixed}
        onDelete={api.removeFixed}
      />
      <BudgetForm open={budgetOpen} api={api} onClose={() => setBudgetOpen(false)} />
    </div>
  )
}
