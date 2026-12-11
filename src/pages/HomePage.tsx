import { useMemo, useState } from 'react'
import { ArrowUpRight, CalendarClock, CookingPot, NotebookPen, Plus, ShieldCheck, ShoppingBasket, Wallet } from 'lucide-react'
import { Ornament } from '../components/Brand'
import { SectionHeader, cx } from '../components/ui'
import type { View } from '../components/Layout'
import { useHousehold } from '../context/HouseholdContext'
import { addDaysISO, formatLong, formatShort, greeting, relativeDue, todayISO } from '../lib/dates'
import { TaskSection } from '../features/tasks/TaskList'
import { useTasks } from '../features/tasks/useTasks'

const REMINDERS = [
  { zh: '一天一點點，慢慢建立我們的小生活。', en: 'Building our little life, one day at a time.' },
  { zh: '一起完成的小事，都會慢慢累積。', en: 'Small things, done together, add up.' },
  { zh: '整齊的家，從一件小事開始。', en: 'A tidy home starts with one little task.' },
  { zh: '今天也對彼此多一點耐心。', en: 'Be patient with each other today.' },
]

function Stat({ value, label, tone }: { value: number; label: string; tone?: 'warn' }) {
  return (
    <div className="border-l hairline px-4 first:border-l-0 first:pl-0">
      <p className={cx('font-serif text-[40px] leading-none', tone === 'warn' && value > 0 ? 'text-clay' : 'text-ink')}>{value}</p>
      <p className="mt-1.5 text-xs text-ink/55">{label}</p>
    </div>
  )
}

export function HomePage({ setView }: { setView: (v: View) => void }) {
  const { household } = useHousehold()
  const api = useTasks(household?.id)
  const [formOpen, setFormOpen] = useState(false)
  const now = new Date()
  const hello = greeting(now)
  const today = todayISO(now)
  const reminder = REMINDERS[now.getDate() % REMINDERS.length]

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

  const upcoming = useMemo(() => {
    const until = addDaysISO(today, 14)
    return api.open
      .filter((t) => (t.due_date && t.due_date <= until) || (t.remind_on && t.remind_on >= today && t.remind_on <= until))
      .slice(0, 6)
  }, [api.open, today])

  const quick = [
    { label: 'Add Task', zh: '新增待辦', icon: Plus, onClick: () => setFormOpen(true) },
    { label: 'Add Expense', zh: '記一筆支出', icon: Wallet, phase: 2 },
    { label: 'Add Grocery', zh: '加入採買', icon: ShoppingBasket, phase: 2 },
    { label: 'Add Meal', zh: '安排料理', icon: CookingPot, phase: 3 },
    { label: 'Add Note', zh: '寫筆記', icon: NotebookPen, phase: 2 },
  ]

  const comingRows: { label: string; zh: string; view: View; phase: number; icon: typeof Wallet }[] = [
    { label: 'Monthly budget', zh: '本月預算', view: 'finances', phase: 2, icon: Wallet },
    { label: 'Today’s meals', zh: '今日料理', view: 'cooking', phase: 3, icon: CookingPot },
    { label: 'Insurance & admin', zh: '保險與行政', view: 'insurance', phase: 3, icon: ShieldCheck },
  ]

  return (
    <div className="space-y-12">
      {/* A. Welcome */}
      <section>
        <p className="eyebrow">
          {formatLong(now)} · {hello.en}
        </p>
        <h1 className="mt-3 font-serif text-[38px] font-semibold leading-[1.15] sm:text-[56px]">
          {hello.zh}，
          <br />
          <span className="text-olive">{household?.name}</span>
        </h1>
        <p className="mt-5 text-[17px] leading-relaxed text-ink/75">{reminder.zh}</p>
        <p className="mt-1 font-serif text-[15px] italic text-olive">{reminder.en}</p>
      </section>

      {/* B. Today's overview */}
      <section aria-label="今日總覽">
        <SectionHeader eyebrow="Today’s overview" title="今天" />
        <div className="grid grid-cols-4">
          <Stat value={stats.today} label="今天" />
          <Stat value={stats.overdue} label="逾期" tone="warn" />
          <Stat value={stats.week} label="7 天內" />
          <Stat value={stats.shared} label="共同" />
        </div>
        <ul className="mt-6 divide-y divide-ink/10 border-y hairline">
          {comingRows.map(({ label, zh, view, phase, icon: Icon }) => (
            <li key={view}>
              <button type="button" onClick={() => setView(view)} className="flex w-full items-center gap-3 py-3 text-left text-ink/55 hover:text-ink">
                <Icon className="size-4 text-wood/70" aria-hidden />
                <span className="text-[15px]">{zh}</span>
                <span className="font-serif text-sm italic text-olive/80">{label}</span>
                <span className="ml-auto whitespace-nowrap text-xs text-olive">Phase {phase} 開放</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      {/* D. Quick actions */}
      <section aria-label="快速新增">
        <SectionHeader eyebrow="Quick actions" title="快速新增" />
        <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:px-0">
          {quick.map(({ label, zh, icon: Icon, onClick, phase }) => (
            <button
              key={label}
              type="button"
              onClick={onClick}
              disabled={!onClick}
              title={phase ? `Phase ${phase} 開放` : undefined}
              className={cx(
                'flex min-w-[104px] shrink-0 flex-col items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors',
                onClick ? 'border-olive/40 bg-paper hover:border-olive' : 'cursor-not-allowed border-dashed border-ink/15 text-ink/40',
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

      <div className="grid gap-12 lg:grid-cols-[1.4fr_1fr]">
        {/* C. Shared to-do */}
        <TaskSection api={api} formOpen={formOpen} setFormOpen={setFormOpen} />

        {/* E. Upcoming */}
        <section aria-labelledby="upcoming-title">
          <SectionHeader eyebrow="Upcoming" title="接下來兩週" />
          {upcoming.length === 0 ? (
            <p className="py-4 text-sm text-ink/50">兩週內沒有到期或提醒的事項。新增待辦時填上日期，就會出現在這裡。</p>
          ) : (
            <ol className="space-y-0">
              {upcoming.map((t) => {
                const date = t.due_date ?? t.remind_on!
                const overdue = t.due_date !== null && t.due_date < today
                return (
                  <li key={t.id} className="flex gap-4 border-b hairline py-3 last:border-b-0">
                    <div className="w-16 shrink-0">
                      <p className={cx('font-serif text-xl leading-none', overdue && 'text-clay')}>{formatShort(date).split('（')[0]}</p>
                      <p className="mt-1 text-[11px] text-ink/45">{relativeDue(date)}</p>
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-[15px]">{t.title}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-ink/50">
                        <CalendarClock className="size-3" aria-hidden />
                        {t.due_date ? '截止' : '提醒'}
                        {t.visibility === 'personal' && ' · 只有我'}
                      </p>
                    </div>
                  </li>
                )
              })}
            </ol>
          )}
          <button type="button" onClick={() => setView('life')} className="mt-5 inline-flex items-center gap-1 text-sm text-olive hover:underline">
            帳單、保險繳費提醒會在之後的階段加入 <ArrowUpRight className="size-3.5" />
          </button>
        </section>
      </div>

      <Ornament />
      <div className="pb-4 text-center">
        <p className="text-[15px] text-ink/60">有一點條理，有一點自己，更多的是我們。</p>
        <p className="mt-1 font-serif text-sm italic text-olive">A little organized, a little personal, and a lot of us.</p>
      </div>
    </div>
  )
}
