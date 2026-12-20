import { useHealth } from '../features/health/useHealth'
import { HomeHero } from '../features/home/HomeHero'
import { useHomeHero } from '../features/home/useHomeHero'
import { HomeShopping } from '../features/life/HomeShopping'
import { useGoals } from '../features/grow/useGoals'
import { ProgressBar } from '../features/grow/GoalsTab'
import { progressOf } from '../lib/goals'
import { supabase } from '../lib/supabase'
import { setTabIntent } from '../lib/intent'
import { ANNIVERSARY_COLUMNS, sortUpcoming, type Anniversary, type Upcoming } from '../lib/memories'
import { useEffect, useMemo, useState } from 'react'
import { CalendarClock, ChevronRight, HeartPulse, CookingPot, NotebookPen, Plus, Receipt, ShoppingBasket, Sprout, Wallet } from 'lucide-react'
import { SectionHeader, cx } from '../components/ui'
import type { View } from '../components/Layout'
import { useHousehold } from '../context/HouseholdContext'
import { useAuth } from '../context/AuthContext'
import { addDaysISO, formatLong, formatShort, relativeDue, todayISO } from '../lib/dates'
import { TaskSection } from '../features/tasks/TaskList'
import { useTasks } from '../features/tasks/useTasks'
import { useFinance } from '../features/finance/useFinance'
import { ExpenseForm } from '../features/finance/ExpenseForm'
import { money, thisMonth } from '../lib/finance'
import { setLifeIntent } from '../lib/life'
import { lastExport } from '../lib/exportData'
import { MEALS, weekStart } from '../lib/cooking'
import { useMealPlan, useRecipes } from '../features/cooking/useCooking'

/** 首頁紀念日倒數：前 30 天開始顯示 */
function useSoonAnniversaries(householdId: string | undefined) {
  const [list, setList] = useState<{ a: Anniversary; u: Upcoming }[]>([])
  useEffect(() => {
    if (!householdId) return
    let active = true
    void supabase
      .from('anniversaries')
      .select(ANNIVERSARY_COLUMNS)
      .eq('household_id', householdId)
      .then(({ data, error }) => {
        if (!active || error) return
        setList(sortUpcoming((data ?? []) as Anniversary[]).filter((x) => !x.u.past && x.u.days <= 30))
      })
    return () => {
      active = false
    }
  }, [householdId])
  return list
}

export function HomePage({ setView }: { setView: (v: View) => void }) {
  const { household, nameOf } = useHousehold()
  const { user } = useAuth()
  const api = useTasks(household?.id)
  const fin = useFinance(household?.id, thisMonth())
  const mealPlan = useMealPlan(household?.id, weekStart())
  const recipes = useRecipes(household?.id)
  const soon = useSoonAnniversaries(household?.id)
  const heroApi = useHomeHero(household?.id)
  const health = useHealth(household?.id)
  const goalsApi = useGoals(household?.id)
  // 首頁只放共同、進行中的前 2 個目標（還沒完成的優先）
  const homeGoals = useMemo(
    () =>
      goalsApi.goals
        .filter((g) => g.status === 'active' && g.visibility === 'shared')
        .map((g) => ({ g, p: progressOf(g, goalsApi.entriesOf(g.id), goalsApi.stepsOf(g.id)) }))
        .sort((a, b) => Number(a.p.reached) - Number(b.p.reached))
        .slice(0, 2),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [goalsApi.goals, goalsApi.entries, goalsApi.steps],
  )
  const [formOpen, setFormOpen] = useState(false)
  const [expenseOpen, setExpenseOpen] = useState(false)
  const now = new Date()
  const today = todayISO(now)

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
    // 健康：回診日、定期檢查到期（自己的，加上對方共同的）
    const who = (id: string) => (id === user?.id ? '' : `${nameOf(id)} · `)
    const revisits = health.visits
      .filter((v) => v.next_visit && v.next_visit >= today && v.next_visit <= until)
      .map((v) => ({
        id: `v-${v.id}`,
        date: v.next_visit!,
        title: `回診：${v.reason}`,
        sub: `${who(v.owner_id)}${[v.clinic, v.department].filter(Boolean).join(' ') || '看診'}`,
        overdue: false,
        bill: false,
        health: true,
      }))
    const checks = health.checkups
      .filter((c) => c.next_due && c.next_due <= until)
      .map((c) => ({
        id: `c-${c.id}`,
        date: c.next_due!,
        title: c.title,
        sub: `${who(c.owner_id)}定期檢查`,
        overdue: c.next_due! < today,
        bill: false,
        health: true,
      }))
    return [...tasks, ...bills, ...revisits, ...checks].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 8)
  }, [api.open, fin.fixed, health.visits, health.checkups, today, user?.id, nameOf])

  // 超過 30 天沒備份（或用了一個月還沒備份過）就提醒
  const last = lastExport()
  const since = last ?? household?.created_at ?? null
  const needBackup = since ? Date.now() - new Date(since).getTime() > 30 * 86400000 : false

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


  return (
    <div className="space-y-10">
      <p className="eyebrow mb-4">{formatLong(now)} · Today</p>
      {/* 今日數字：一進來先看到 */}
      {needBackup && (
        <button type="button" onClick={() => setView('settings')} className="flex w-full items-center justify-between rounded-xl border border-clay/30 bg-clay/5 px-4 py-3 text-left text-sm text-clay">
          <span>{last ? '已經超過一個月沒有備份資料了' : '還沒有備份過資料'}，花 10 秒下載一份吧</span>
          <ChevronRight className="size-4 shrink-0" />
        </button>
      )}

      <HomeHero
        api={heroApi}
        soon={soon}
        onOpenSettings={() => (setTabIntent('settings', 'home-hero'), setView('settings'))}
        onOpenMemories={() => (setTabIntent('grow', 'memories'), setView('grow'))}
      />


      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:gap-12">
        <div className="min-w-0 space-y-10">
          {/* 待辦清單 */}
          <TaskSection api={api} formOpen={formOpen} setFormOpen={setFormOpen} />
          {/* 購買清單 */}
          <HomeShopping onOpenAll={() => (setTabIntent('life', 'shopping'), setView('life'))} />
        </div>

        <div className="min-w-0 space-y-10">
          {/* 接下來兩週 */}
          <section aria-label="接下來兩週">
            <SectionHeader eyebrow="Upcoming" title="接下來兩週" />
            {upcoming.length === 0 ? (
              <p className="py-2 text-sm text-ink/65">兩週內沒有到期或提醒的事項。</p>
            ) : (
              <ol>
                {upcoming.map((u) => (
                  <li key={u.id} className="flex gap-4 border-b hairline py-3 last:border-b-0">
                    <div className="w-16 shrink-0">
                      <p className={cx('font-sans font-semibold tabular-nums text-xl leading-none', u.overdue && 'text-clay')}>{formatShort(u.date).split('（')[0]}</p>
                      <p className="mt-1 text-[0.6875rem] text-ink/60">{relativeDue(u.date)}</p>
                    </div>
                    <button
                      type="button"
                      disabled={!u.bill && !('health' in u)}
                      onClick={() => ('health' in u ? (setTabIntent('insurance', 'health'), setView('insurance')) : setView('finances'))}
                      className="min-w-0 text-left disabled:cursor-default"
                    >
                      <p className="truncate text-[0.9375rem]">{u.title}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-ink/65">
                        {'health' in u ? <HeartPulse className="size-3" aria-hidden /> : u.bill ? <Receipt className="size-3" aria-hidden /> : <CalendarClock className="size-3" aria-hidden />}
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
              {quick.map(({ label, zh, icon: Icon, onClick }) => (
                <button
                  key={label}
                  type="button"
                  onClick={onClick}
                  className="flex min-w-[104px] shrink-0 flex-col items-start gap-3 rounded-xl border border-olive/50 bg-paper px-3.5 py-3 text-left transition-colors hover:border-olive"
                >
                  <Icon className="size-5 text-olive" aria-hidden />
                  <span>
                    <span className="block text-[0.9375rem] font-medium leading-tight">{zh}</span>
                    <span className="mt-0.5 block font-serif text-[0.8125rem] italic">{label}</span>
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
                <ChevronRight className="size-4 text-ink/55" />
              </div>
              <p className="mt-1.5 font-sans font-semibold tabular-nums text-[1.75rem] leading-none">
                {money(sharedSpent)}
                {sharedBudget && <span className="text-base text-ink/60"> / {money(sharedBudget.amount)}</span>}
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
                <ChevronRight className="size-4 text-ink/55" />
              </div>
              {todayMeals.length === 0 ? (
                <p className="mt-1.5 text-sm text-ink/65">今天還沒排菜，去排一下 →</p>
              ) : (
                <ul className="mt-1.5 space-y-1">
                  {todayMeals.map((m) => (
                    <li key={m.id} className="flex gap-3 text-[0.9375rem]">
                      <span className="w-9 shrink-0 text-xs leading-6 text-ink/65">{MEALS.find((x) => x.value === m.meal)?.label}</span>
                      <span>{recipes.recipes.find((r) => r.id === m.recipe_id)?.title ?? m.custom_title}</span>
                    </li>
                  ))}
                </ul>
              )}
            </button>
          </section>

          {/* 我們的目標 */}
          {homeGoals.length > 0 && (
            <section aria-label="我們的目標">
              <SectionHeader eyebrow="Our goals" title="我們的目標" />
              <ul className="space-y-3">
                {homeGoals.map(({ g, p }) => (
                  <li key={g.id}>
                    <button type="button" onClick={() => (setTabIntent('grow', 'goals'), setView('grow'))} className="block w-full text-left">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="truncate text-[0.9375rem]">{g.title}</span>
                        <span className="shrink-0 text-sm font-medium tabular-nums text-olive">{p.label}</span>
                      </div>
                      <ProgressBar p={p} className="mt-1.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* 一起成長 */}
          <section aria-label="一起成長">
            <button type="button" onClick={() => setView('grow')} className="flex w-full items-center gap-3 border-b hairline pb-4 text-left">
              <Sprout className="size-4 text-wood" aria-hidden />
              <span className="text-[0.9375rem]">一起成長</span>
              <span className="font-serif text-sm italic text-olive/80">Grow Together</span>
              <ChevronRight className="ml-auto size-4 text-ink/55" />
            </button>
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
