import { useMemo, useState } from 'react'
import { CalendarClock, ChevronRight, CookingPot, NotebookPen, Plus, Receipt, ShieldCheck, ShoppingBasket, Wallet } from 'lucide-react'
import { SectionHeader, cx } from '../components/ui'
import type { View } from '../components/Layout'
import { useHousehold } from '../context/HouseholdContext'
import { addDaysISO, formatLong, formatShort, relativeDue, todayISO } from '../lib/dates'
import { TaskSection } from '../features/tasks/TaskList'
import { useTasks } from '../features/tasks/useTasks'
import { useFinance } from '../features/finance/useFinance'
import { ExpenseForm } from '../features/finance/ExpenseForm'
import { money, thisMonth } from '../lib/finance'
import { setLifeIntent } from '../lib/life'
import { MEALS, weekStart } from '../lib/cooking'
import { useMealPlan, useRecipes } from '../features/cooking/useCooking'

function Stat({ value, label, tone }: { value: number; label: string; tone?: 'warn' }) {
  return (
    <div className="border-l hairline px-4 first:border-l-0 first:pl-0">
      <p className={cx('font-serif text-[34px] leading-none', tone === 'warn' && value > 0 ? 'text-clay' : 'text-ink')}>{value}</p>
      <p className="mt-1.5 text-xs text-ink/55">{label}</p>
    </div>
  )
}

export function HomePage({ setView }: { setView: (v: View) => void }) {
  const { household } = useHousehold()
  const api = useTasks(household?.id)
  const fin = useFinance(household?.id, thisMonth())
  const mealPlan = useMealPlan(household?.id, weekStart())
  const recipes = useRecipes(household?.id)
  const [formOpen, setFormOpen] = useState(false)
  const [expenseOpen, setExpenseOpen] = useState(false)
  const now = new Date()
  const today = todayISO(now)

  const stats = useMemo(() => {
    const open = api.open
    const in7 = addDaysISO(today, 7)
    return {
      today: open.filter((t) => t.due_date === today || t.remind_on === today).length,
      overdue: open.filter((t) => t.due_date && t.due_date < today).length,
      week: open.filter((t) => t.due_date && t.due_date > today && t.due_date <= in7).length,
      shared: open.filter((t) => t.visibility === 'shared').length,
    }
  }, [api.open, today])

  // 接下來兩週：待辦 + 固定支出
  const upcoming = useMemo(() => {
    const until = addDaysISO(today, 14)
    const tasks = api.open
      .filter((t) => (t.due_date && t.due_date <= until) || (t.remind_on && t.remind_on >= today && t.remind_on <= until))
      .map((t) => ({
        id: `t-${t.id}`,
        date: (t.due_date ?? t.remind_on)!,
        title: t.title,
        sub: `${t.due_date ? '截止' : '提醒'}${t.visibility === 'personal' ? ' · 只有我' : ''}`,
        overdue: t.due_date !== null && t.due_date < today,
        bill: false,
      }))
    const bills = fin.fixed
      .filter((f) => f.is_active && f.next_due <= until)
      .map((f) => ({
        id: `f-${f.id}`,
        date: f.next_due,
        title: f.name,
        sub: `${money(f.amount)}${f.auto_pay ? ' · 自動扣款' : ' · 要繳費'}${f.visibility === 'personal' ? ' · 只有我' : ''}`,
        overdue: f.next_due < today,
        bill: true,
      }))
    return [...tasks, ...bills].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 8)
  }, [api.open, fin.fixed, today])

  const mealOrder = { breakfast: 0, lunch: 1, dinner: 2 } as const
  const todayMeals = mealPlan.items.filter((m) => m.plan_date === today).sort((a, b) => mealOrder[a.meal] - mealOrder[b.meal])

  const sharedSpent = fin.expenses.filter((e) => e.visibility === 'shared').reduce((t, e) => t + e.amount, 0)
  const sharedBudget = fin.budgets.find((b) => b.visibility === 'shared' && b.category === null)

  const quick = [
    { label: 'Add Task', zh: '新增待辦', icon: Plus, onClick: () => setFormOpen(true) },
    { label: 'Add Expense', zh: '記一筆支出', icon: Wallet, onClick: () => setExpenseOpen(true) },
    { label: 'Add Grocery', zh: '加入採買', icon: ShoppingBasket, onClick: () => (setLifeIntent('grocery'), setView('life')) },
    { label: 'Add Meal', zh: '安排料理', icon: CookingPot, onClick: () => setView('cooking') },
    { label: 'Add Note', zh: '寫筆記', icon: NotebookPen, onClick: () => (setLifeIntent('note'), setView('life')) },
  ]

  const comingRows: { label: string; zh: string; view: View; phase: number; icon: typeof Wallet }[] = [
    { label: 'Insurance & admin', zh: '保險與行政', view: 'insurance', phase: 3, icon: ShieldCheck },
  ]

  return (
    <div className="space-y-10">
      {/* 今日數字：一進來先看到 */}
      <section aria-label="今日總覽">
        <p className="eyebrow mb-3">{formatLong(now)} · Today</p>
        <div className="grid grid-cols-4 border-y hairline py-4">
          <Stat value={stats.today} label="今天" />
          <Stat value={stats.overdue} label="逾期" tone="warn" />
          <Stat value={stats.week} label="7 天內" />
          <Stat value={stats.shared} label="共同" />
        </div>
      </section>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:gap-12">
        {/* 待辦清單 */}
        <TaskSection api={api} formOpen={formOpen} setFormOpen={setFormOpen} />

        <div className="min-w-0 space-y-10">
          {/* 接下來兩週 */}
          <section aria-label="接下來兩週">
            <SectionHeader eyebrow="Upcoming" title="接下來兩週" />
            {upcoming.length === 0 ? (
              <p className="py-2 text-sm text-ink/50">兩週內沒有到期或提醒的事項。</p>
            ) : (
              <ol>
                {upcoming.map((u) => (
                  <li key={u.id} className="flex gap-4 border-b hairline py-3 last:border-b-0">
                    <div className="w-16 shrink-0">
                      <p className={cx('font-serif text-xl leading-none', u.overdue && 'text-clay')}>{formatShort(u.date).split('（')[0]}</p>
                      <p className="mt-1 text-[11px] text-ink/45">{relativeDue(u.date)}</p>
                    </div>
                    <button type="button" disabled={!u.bill} onClick={() => setView('finances')} className="min-w-0 text-left disabled:cursor-default">
                      <p className="truncate text-[15px]">{u.title}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-ink/50">
                        {u.bill ? <Receipt className="size-3" aria-hidden /> : <CalendarClock className="size-3" aria-hidden />}
                        {u.sub}
                      </p>
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {/* 快速新增 */}
          <section aria-label="快速新增">
            <SectionHeader eyebrow="Quick actions" title="快速新增" />
            <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
              {quick.map(({ label, zh, icon: Icon, onClick, phase }) => (
                <button
                  key={label}
                  type="button"
                  onClick={onClick}
                  disabled={!onClick}
                  className={cx(
                    'flex min-w-[104px] shrink-0 flex-col items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors',
                    onClick ? 'border-olive/50 bg-paper hover:border-olive' : 'cursor-not-allowed border-dashed border-ink/15 text-ink/40',
                  )}
                >
                  <Icon className={cx('size-5', onClick ? 'text-olive' : 'text-ink/30')} aria-hidden />
                  <span>
                    <span className="block text-[15px] font-medium leading-tight">{zh}</span>
                    <span className="mt-0.5 block font-serif text-[13px] italic">{phase ? `Phase ${phase} 開放` : label}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* 本月預算 */}
          <section aria-label="本月預算">
            <button type="button" onClick={() => setView('finances')} className="block w-full border-y hairline py-4 text-left">
              <div className="flex items-center justify-between">
                <p className="eyebrow">Monthly budget · 本月共同支出</p>
                <ChevronRight className="size-4 text-ink/40" />
              </div>
              <p className="mt-1.5 font-serif text-[28px] leading-none">
                {money(sharedSpent)}
                {sharedBudget && <span className="text-base text-ink/45"> / {money(sharedBudget.amount)}</span>}
              </p>
              {sharedBudget ? (
                <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-ink/10">
                  <div
                    className={cx('h-full rounded-full', sharedSpent > sharedBudget.amount ? 'bg-clay' : 'bg-olive')}
                    style={{ width: `${Math.min(100, sharedBudget.amount ? (sharedSpent / sharedBudget.amount) * 100 : 0)}%` }}
                  />
                </div>
              ) : (
                <p className="mt-1.5 text-xs text-olive">還沒設定每月預算 →</p>
              )}
            </button>
          </section>

          {/* 今日料理 */}
          <section aria-label="今日料理">
            <button type="button" onClick={() => setView('cooking')} className="block w-full border-b hairline pb-4 text-left">
              <div className="flex items-center justify-between">
                <p className="eyebrow">Today’s meals · 今日料理</p>
                <ChevronRight className="size-4 text-ink/40" />
              </div>
              {todayMeals.length === 0 ? (
                <p className="mt-1.5 text-sm text-ink/50">今天還沒排菜，去排一下 →</p>
              ) : (
                <ul className="mt-1.5 space-y-1">
                  {todayMeals.map((m) => (
                    <li key={m.id} className="flex gap-3 text-[15px]">
                      <span className="w-9 shrink-0 text-xs leading-6 text-ink/50">{MEALS.find((x) => x.value === m.meal)?.label}</span>
                      <span>{recipes.recipes.find((r) => r.id === m.recipe_id)?.title ?? m.custom_title}</span>
                    </li>
                  ))}
                </ul>
              )}
            </button>
          </section>

          {/* 即將開放 */}
          <section aria-label="即將開放">
            <ul className="divide-y divide-ink/10 border-y hairline">
              {comingRows.map(({ label, zh, view, phase, icon: Icon }) => (
                <li key={view}>
                  <button type="button" onClick={() => setView(view)} className="flex w-full items-center gap-3 py-3 text-left text-ink/55 hover:text-ink">
                    <Icon className="size-4 text-wood" aria-hidden />
                    <span className="text-[15px]">{zh}</span>
                    <span className="font-serif text-sm italic text-olive/80">{label}</span>
                    <span className="ml-auto whitespace-nowrap text-xs text-olive">Phase {phase} 開放</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
      <ExpenseForm
        open={expenseOpen}
        expense={null}
        onClose={() => setExpenseOpen(false)}
        onCreate={fin.addExpense}
        onUpdate={fin.updateExpense}
        onDelete={fin.removeExpense}
      />
    </div>
  )
}
