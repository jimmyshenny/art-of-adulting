import { useHealth } from '../features/health/useHealth'
import { HomeHero } from '../features/home/HomeHero'
import { useHomeHero } from '../features/home/useHomeHero'
import { HomeShopping } from '../features/life/HomeShopping'
import { useRealtime } from '../features/life/useLife'
import { useGoals } from '../features/grow/useGoals'
import { ProgressBar } from '../features/grow/GoalsTab'
import { progressOf } from '../lib/goals'
import { supabase } from '../lib/supabase'
import { setTabIntent } from '../lib/intent'
import { ANNIVERSARY_COLUMNS, SOON_DAYS, sortUpcoming, type Anniversary } from '../lib/memories'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { CalendarClock, ChevronRight, HeartPulse, Receipt, Timer, Wallet } from 'lucide-react'
import { SectionHeader, cx } from '../components/ui'
import type { View } from '../components/Layout'
import { useHousehold } from '../context/HouseholdContext'
import { useAuth } from '../context/AuthContext'
import { addDaysISO, formatLong, formatShort, relativeDue, useToday } from '../lib/dates'
import { dishOrder } from '../lib/dayCheck'
import { seasonFruits } from '../lib/season'
import { infoDueSoon } from '../lib/householdInfo'
import { useHouseholdInfo } from '../features/life/InfoTab'
import { NoteCloud, NoteSpace, useNote } from '../features/messages/NoteCloud'
import { NoteSheet } from '../features/messages/NoteSheet'
import { useMessages } from '../features/messages/MessagesProvider'
import { HomeCat } from '../features/pet/HomeCat'
import { usePet } from '../features/pet/PetProvider'
import { TaskSection } from '../features/tasks/TaskList'
import { useTasks } from '../features/tasks/useTasks'
import { useFinance } from '../features/finance/useFinance'
import { EntryForm, hasEntryDraft, type EntryStart } from '../features/finance/EntryForm'
import { money, thisMonth } from '../lib/finance'
import { lastExport } from '../lib/exportData'
import { MEALS, fmtMinutes, isAgain, needsAhead, totalMinutes, type MealPlanItem } from '../lib/cooking'
import { useMealPlan, useRecipes } from '../features/cooking/useCooking'

/** 首頁紀念日倒數：前 10 天開始，勾了「不提醒」的不算 */
function useSoonAnniversaries(householdId: string | undefined, today: string) {
  const [list, setList] = useState<Anniversary[]>([])
  const load = useCallback(async () => {
    if (!householdId) return
    const { data, error } = await supabase.from('anniversaries').select(ANNIVERSARY_COLUMNS).eq('household_id', householdId)
    if (!error) setList((data ?? []) as unknown as Anniversary[])
  }, [householdId])
  useEffect(() => void load(), [load])
  useRealtime('anniversaries', householdId, load) // 改了提醒，首頁馬上跟著變
  return useMemo(() => sortUpcoming(list, today).filter((x) => !x.u.past && x.u.days <= SOON_DAYS && x.a.remind !== false), [list, today])
}

export function HomePage({ setView }: { setView: (v: View) => void }) {
  const { household, nameOf } = useHousehold()
  const { user } = useAuth()
  const api = useTasks(household?.id)
  const fin = useFinance(household?.id, thisMonth())
  const today = useToday()
  const soon = useSoonAnniversaries(household?.id, today)
  const mealPlan = useMealPlan(household?.id, today)
  const recipes = useRecipes(household?.id)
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
  const [resuming] = useState(() => hasEntryDraft(user?.id, 'home'))
  const [expenseOpen, setExpenseOpen] = useState(resuming)
  const [entryStart, setEntryStart] = useState<EntryStart>({ resume: resuming })
  const [allUpcoming, setAllUpcoming] = useState(false)
  const info = useHouseholdInfo(household?.id)

  // 接下來：帳單、回診、定期檢查、快到期的東西（待辦上面已經有了，不重複列）
  const upcoming = useMemo(() => {
    const until = addDaysISO(today, 14)
    const bills = fin.fixed
      .filter((f) => f.is_active && f.next_due <= until)
      .map((f) => ({
        id: `f-${f.id}`,
        date: f.next_due,
        title: f.name,
        sub: `${money(f.amount)}${f.auto_pay ? ' · 自動扣款' : ' · 要繳費'}${f.visibility === 'personal' ? ' · 只有我' : ''}`,
        overdue: f.next_due < today,
        go: () => (setTabIntent('finances', 'fixed'), setView('finances')),
        icon: Receipt,
      }))
    // 健康：回診日、定期檢查到期（自己的，加上對方共同的）
    const openHealth = () => (setTabIntent('insurance', 'health'), setView('insurance'))
    const who = (id: string) => (id === user?.id ? '' : `${nameOf(id)} · `)
    const revisits = health.visits
      .filter((v) => v.next_visit && v.next_visit >= today && v.next_visit <= until)
      .map((v) => ({
        id: `v-${v.id}`,
        date: v.next_visit!,
        title: `回診：${v.reason}`,
        sub: `${who(v.owner_id)}${[v.clinic, v.department].filter(Boolean).join(' ') || '看診'}`,
        overdue: false,
        go: openHealth,
        icon: HeartPulse,
      }))
    const checks = health.checkups
      .filter((c) => c.next_due && c.next_due <= until)
      .map((c) => ({
        id: `c-${c.id}`,
        date: c.next_due!,
        title: c.title,
        sub: `${who(c.owner_id)}定期檢查`,
        overdue: c.next_due! < today,
        go: openHealth,
        icon: HeartPulse,
      }))
    const expiring = info.items.filter(infoDueSoon).map((i) => ({
      id: `i-${i.id}`,
      date: i.end_date!,
      title: i.title,
      sub: i.kind === 'appliance' ? '保固到期' : '重要日期',
      overdue: i.end_date! < today,
      go: () => (setTabIntent('life', 'info'), setView('life')),
      icon: CalendarClock,
    }))
    return [...bills, ...revisits, ...checks, ...expiring].sort((a, b) => a.date.localeCompare(b.date))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fin.fixed, health.visits, health.checkups, info.items, today, user?.id, nameOf])

  // 超過 30 天沒備份（或用了一個月還沒備份過）就提醒
  const last = lastExport()
  const since = last ?? household?.created_at ?? null
  const needBackup = since ? Date.now() - new Date(since).getTime() > 30 * 86400000 : false

  const recipeOf = (m: MealPlanItem) => recipes.recipes.find((r) => r.id === m.recipe_id)
  const mealOrder = { breakfast: 0, lunch: 1, dinner: 2 } as const
  const todayMeals = mealPlan.items.filter((m) => m.plan_date === today).sort((a, b) => mealOrder[a.meal] - mealOrder[b.meal] || dishOrder(a, recipeOf(a)) - dishOrder(b, recipeOf(b)))
  // 明天要煮、今天就要先準備的（冰一晚、醃好幾個小時…）
  const tomorrow = addDaysISO(today, 1)
  const prepTonight = mealPlan.items.filter((m) => m.plan_date === tomorrow).flatMap((m) => {
    const r = recipeOf(m)
    return r && needsAhead(r) && !isAgain(m, r, mealPlan.items) ? [{ id: m.id, meal: MEALS.find((x) => x.value === m.meal)?.label ?? '', r }] : []
  })

  // 讓 Kiwi 知道家裡今天的事，牠會拿來聊天
  const pet = usePet()
  const messages = useMessages()
  const note = useNote()
  const [noteOpen, setNoteOpen] = useState(false)
  const lastNote = messages.items.filter((m) => m.author_id !== messages.me).at(-1)
  const noteHint = lastNote && Date.now() - new Date(lastNote.created_at).getTime() < 12 * 3600000 ? `${nameOf(lastNote.author_id)}叫我跟你說：${lastNote.body.replace(/[\n|]+/g, ' ').slice(0, 30)}` : ''
  const dinner = todayMeals.find((m) => m.meal === 'dinner')
  const dinnerName = dinner ? (recipeOf(dinner)?.title ?? dinner.custom_title) : null
  const coming = soon[0]
  const seasonal = seasonFruits(Number(today.slice(5, 7)))
    .filter((p) => p.months.length < 12)
    .map((p) => p.name)
  const petHints = [
    noteHint,
    dinnerName ? `晚餐是${dinnerName}嗎？好香喔` : '今天晚餐吃什麼呀？',
    coming ? (coming.u.days === 0 ? `今天是${coming.a.title}耶！` : `再 ${coming.u.days} 天就是${coming.a.title}`) : '',
    api.loading ? '' : api.open.length === 0 ? '待辦都做完了，好厲害' : `還有 ${api.open.length} 件待辦，慢慢來`,
    prepTonight.length ? `記得先準備明天的${prepTonight[0].r.title}` : '',
    seasonal.length ? `現在的${seasonal[Number(today.slice(8)) % seasonal.length]}正好吃` : '',
  ].filter(Boolean)
  const petHintKey = petHints.join('|')
  const { setHints } = pet
  useEffect(() => setHints(petHintKey ? petHintKey.split('|') : []), [petHintKey, setHints])

  // 照片正下方就是貓咪時，泡泡浮在照片下緣，中間不用留那麼高；有紀念日倒數就不疊，免得擋到字
  const float = !!note && pet.show !== 'off' && heroApi.loaded && !heroApi.missing && soon.length === 0

  const sharedSpent = fin.expenses.filter((e) => e.visibility === 'shared').reduce((t, e) => t + e.amount, 0)
  const sharedBudget = fin.budgets.find((b) => b.visibility === 'shared' && b.category === null)

  return (
    <div className="space-y-10">
      {/* 記一筆放在日期旁邊，菜單再長也不會被擠下去 */}
      <div className="mb-4 flex items-center justify-between gap-3">
        {/* 字調很大放不下時，「Today」會掉到第二行被藏起來，按鈕維持在同一排 */}
        <p className="eyebrow flex h-4 min-w-0 flex-wrap overflow-hidden leading-4">
          <span className="whitespace-nowrap">{formatLong()}</span>
          <span className="whitespace-nowrap pl-1.5">· Today</span>
        </p>
        <button
          type="button"
          onClick={() => setExpenseOpen(true)}
          className="relative inline-flex min-h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-ink/15 bg-paper px-3 text-xs font-medium text-ink/85 before:absolute before:-inset-x-1 before:-inset-y-1.5 before:content-['']"
        >
          <Wallet className="size-3.5" aria-hidden /> 記一筆
        </button>
      </div>
      {needBackup && (
        <button type="button" onClick={() => (setTabIntent('settings', 'backup'), setView('settings'))} className="flex w-full items-center justify-between rounded-xl border border-clay/30 bg-clay/5 px-4 py-3 text-left text-sm text-clay">
          <span>{last ? '已經超過一個月沒有備份資料了' : '還沒有備份過資料'}，花 10 秒下載一份吧</span>
          <ChevronRight className="size-4 shrink-0" />
        </button>
      )}

      <HomeHero
        api={heroApi}
        soon={soon}
        lift={float}
        onOpenSettings={() => (setTabIntent('settings', 'home-hero'), setView('settings'))}
        onOpenMemories={() => (setTabIntent('grow', 'memories'), setView('grow'))}
      />

      {/* 今日料理：貓咪在卡片上走，頭上的泡泡是對方說的話 */}
      <section aria-label="今日料理" className={cx(pet.show !== 'off' && (float ? 'pt-12' : note ? '-mt-7' : 'pt-8'))}>
        {note && pet.show !== 'off' && !float && (
          <div className="pb-[68px]">
            <NoteSpace text={note.text} />
          </div>
        )}
        {note && pet.show === 'off' && (
          <div className="mb-3">
            <NoteCloud note={note} onOpen={() => setNoteOpen(true)} />
          </div>
        )}
        {noteOpen && <NoteSheet onClose={() => setNoteOpen(false)} />}
        <div className="relative">
          <HomeCat pulse={messages.pulse} bubble={note && <NoteCloud follow note={note} onOpen={() => setNoteOpen(true)} />} />
          <button type="button" onClick={() => setView('cooking')} className="block w-full rounded-xl border border-ink/10 bg-paper px-4 py-3.5 text-left">
            <div className="flex items-center justify-between">
              <p className="eyebrow">Today’s meals · 今日料理</p>
              <ChevronRight className="size-4 text-ink/55" />
            </div>
            {todayMeals.length === 0 ? (
              <p className="mt-1.5 text-sm text-ink/65">今天還沒排菜，去排一下 →</p>
            ) : (
              <ul className="mt-2 space-y-1">
                {todayMeals.map((m, n) => {
                  const r = recipeOf(m)
                  const time = r ? [totalMinutes(r) ? fmtMinutes(totalMinutes(r)) : '', r.wait_note ?? ''].filter(Boolean).join('＋') : ''
                  return (
                    <li key={m.id} className="flex gap-3 text-[0.9375rem]">
                      <span className="w-8 shrink-0 text-xs leading-6 text-ink/65">{todayMeals[n - 1]?.meal === m.meal ? '' : MEALS.find((x) => x.value === m.meal)?.label}</span>
                      <span className="min-w-0 flex-1">{r?.title ?? m.custom_title}</span>
                      {time && <span className="shrink-0 text-xs leading-6 text-ink/60">{time}</span>}
                    </li>
                  )
                })}
              </ul>
            )}
            {prepTonight.length > 0 && (
              <div className="mt-3 space-y-1 border-t hairline pt-2.5">
                {prepTonight.map((p) => (
                  <p key={p.id} className="flex gap-1.5 text-sm text-ink/80">
                    <Timer className="mt-0.5 size-4 shrink-0 text-olive" aria-hidden />
                    <span>
                      今天先準備：明天{p.meal}的<span className="font-medium">{p.r.title}</span>（{p.r.wait_note}）
                    </span>
                  </p>
                ))}
              </div>
            )}
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:gap-12">
        <div className="min-w-0 space-y-10">
          {/* 待辦清單 */}
          <TaskSection api={api} formOpen={formOpen} setFormOpen={setFormOpen} limit={5} onMore={() => (setTabIntent('life', 'tasks'), setView('life'))} />
          {/* 購買清單 */}
          <HomeShopping onOpenAll={() => (setTabIntent('life', 'shopping'), setView('life'))} />
        </div>

        <div className="min-w-0 space-y-10">
          {/* 接下來：帳單、回診看兩週內，保固和重要日期看 30 天內 */}
          <section aria-label="接下來">
            <SectionHeader eyebrow="Upcoming" title="接下來" />
            {upcoming.length === 0 ? (
              <p className="text-sm text-ink/65">最近沒有要繳的帳單、回診或到期的東西。</p>
            ) : (
              <ol>
                {upcoming.slice(0, allUpcoming ? undefined : 5).map((u) => (
                  <li key={u.id} className="flex gap-4 border-b hairline py-3 last:border-b-0">
                    <div className="w-16 shrink-0">
                      <p className={cx('font-sans font-semibold tabular-nums text-xl leading-none', u.overdue && 'text-clay')}>{formatShort(u.date).split('（')[0]}</p>
                      <p className="mt-1 text-[0.6875rem] text-ink/60">{relativeDue(u.date)}</p>
                    </div>
                    <button type="button" onClick={u.go} className="min-w-0 flex-1 text-left">
                      <p className="truncate text-[0.9375rem]">{u.title}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-ink/65">
                        <u.icon className="size-3" aria-hidden />
                        {u.sub}
                      </p>
                    </button>
                  </li>
                ))}
              </ol>
            )}
            {upcoming.length > 5 && !allUpcoming && (
              <button type="button" onClick={() => setAllUpcoming(true)} className="mt-1 inline-flex min-h-10 items-center text-sm text-olive">
                還有 {upcoming.length - 5} 件，全部顯示
              </button>
            )}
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
        </div>
      </div>
      <EntryForm open={expenseOpen} entry={null} start={entryStart} fin={fin} where="home" onClose={() => (setExpenseOpen(false), setEntryStart({}))} />
    </div>
  )
}
