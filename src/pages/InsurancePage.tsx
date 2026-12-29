import { useEffect, useState } from 'react'
import { HealthTab } from '../features/health/HealthTab'
import { useHealth } from '../features/health/useHealth'
import { useHit } from '../lib/hit'
import { onIntent, takeTabIntent } from '../lib/intent'
import { Lock, Plus } from 'lucide-react'
import { Button, EmptyState, ErrorState, LoadingBlock, Segmented, cx } from '../components/ui'
import { useHousehold } from '../context/HouseholdContext'
import { daysFromToday, formatShort, relativeDue } from '../lib/dates'
import { cycleLabel, money } from '../lib/finance'
import { policyTypeLabel, yearlyPremium, type Policy } from '../lib/insurance'
import { usePolicies } from '../features/insurance/useInsurance'
import { PolicyForm } from '../features/insurance/PolicyForm'
import { PolicyDetail } from '../features/insurance/PolicyDetail'

function PolicySection() {
  const { household, members, nameOf } = useHousehold()
  const api = usePolicies(household?.id)
  const [who, setWho] = useState<string>('all') // all | user_id | family
  useHit('insurance_policies', () => setWho('all'))
  const [viewing, setViewing] = useState<Policy | null>(null)
  const [editing, setEditing] = useState<Policy | null>(null)
  const [creating, setCreating] = useState(false)

  const list = api.policies.filter((p) => who === 'all' || (who === 'family' ? !p.insured_id : p.insured_id === who))
  const yearly = api.policies.reduce((t, p) => t + yearlyPremium(p), 0)
  const upcoming = api.policies
    .map((p) => ({ p, due: api.nextPayment(p) }))
    .filter((x): x is { p: Policy; due: string } => !!x.due && daysFromToday(x.due) >= -30)
    .sort((a, b) => a.due.localeCompare(b.due))[0]

  // 讓打開中的詳細頁拿到最新資料
  const current = viewing ? (api.policies.find((p) => p.id === viewing.id) ?? null) : null

  if (api.loading) return <LoadingBlock />
  if (api.error) return <ErrorState message={api.error} onRetry={() => void api.reload()} />

  return (
    <div className="space-y-8">

      <section aria-label="保險總覽" className="border-y hairline py-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="eyebrow">Next premium</p>
            {upcoming ? (
              <>
                <p className={cx('mt-1.5 font-sans font-semibold tabular-nums text-[1.875rem] leading-none', daysFromToday(upcoming.due) < 0 && 'text-clay')}>
                  {formatShort(upcoming.due).split('（')[0]} <span className="text-base text-ink/70">{relativeDue(upcoming.due)}</span>
                </p>
                <p className="mt-1.5 text-sm text-ink/75">
                  {upcoming.p.insurer} {upcoming.p.name}
                  {upcoming.p.premium != null && ` · ${money(upcoming.p.premium)}`}
                </p>
              </>
            ) : (
              <p className="mt-1.5 text-sm text-ink/65">沒有填繳費日的保單。</p>
            )}
          </div>
          <Button className="min-h-10 shrink-0 px-4" data-tour="add-policy" onClick={() => setCreating(true)}>
            <Plus className="size-4" /> 新增
          </Button>
        </div>
        <div className="mt-4 flex gap-8 text-sm">
          <div>
            <p className="text-ink/70">保單</p>
            <p className="font-sans font-semibold tabular-nums text-2xl">{api.policies.length}</p>
          </div>
          <div>
            <p className="text-ink/70">每年保費</p>
            <p className="font-sans font-semibold tabular-nums text-2xl">{money(yearly)}</p>
          </div>
          <div>
            <p className="text-ink/70">平均每月</p>
            <p className="font-sans font-semibold tabular-nums text-2xl">{money(yearly / 12)}</p>
          </div>
        </div>
      </section>

      <section aria-label="保單">
        <div className="-mx-5 mb-4 flex gap-1.5 overflow-x-auto px-5 pb-1 sm:mx-0 sm:px-0">
          {[{ value: 'all', label: '全部' }, ...members.map((m) => ({ value: m.user_id, label: m.display_name })), { value: 'family', label: '全家' }].map((o) => (
            <button
              key={o.value}
              type="button"
              onClick={() => setWho(o.value)}
              aria-pressed={who === o.value}
              className={cx('min-h-9 shrink-0 rounded-full border px-3.5 text-[0.8125rem]', who === o.value ? 'border-olive bg-olive text-cream' : 'border-ink/15 bg-paper text-ink/75')}
            >
              {o.label}
            </button>
          ))}
        </div>

        {list.length === 0 ? (
          <EmptyState
            title={api.policies.length === 0 ? '還沒有整理保單' : '這個分類沒有保單'}
            en={api.policies.length === 0 ? 'Keep every policy in one place.' : undefined}
            body={api.policies.length === 0 ? '把保單資料、保費和文件整理在這裡，繳費前會提醒你們。' : undefined}
            action={
              api.policies.length === 0 ? (
                <Button onClick={() => setCreating(true)}>
                  <Plus className="size-4" /> 新增第一份保單
                </Button>
              ) : undefined
            }
          />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {list.map((p) => {
              const due = api.nextPayment(p)
              return (
                <li key={p.id} data-hit={`insurance_policies:${p.id}`} className="rounded-xl">
                  <button type="button" onClick={() => setViewing(p)} className="block h-full w-full rounded-xl border border-ink/10 bg-paper p-4 text-left hover:border-olive/40">
                    <p className="flex items-center gap-1.5 text-xs text-ink/65">
                      {policyTypeLabel(p.policy_type)} · {p.insured_id ? nameOf(p.insured_id) : '全家'}
                      {p.visibility === 'personal' && <Lock className="size-3" aria-label="只有我" />}
                    </p>
                    <p className="mt-0.5 text-[1.0625rem] font-medium">{p.name}</p>
                    <p className="text-sm text-ink/72">{p.insurer}</p>
                    <p className="mt-2.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-ink/70">
                      {p.premium != null && (
                        <span>
                          {money(p.premium)}
                          {p.cycle && ` / ${cycleLabel(p.cycle)}`}
                        </span>
                      )}
                      {due && <span className={cx(daysFromToday(due) < 0 && 'text-clay')}>下次 {formatShort(due)}</span>}
                      {p.coverage_amount != null && <span>保額 {money(p.coverage_amount)}</span>}
                    </p>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        <p className="mt-6 text-xs leading-relaxed text-ink/60">個人保單只有建立的人看得到。這裡只整理與提醒，不判斷保障是否適合，實際內容以保單條款為準。</p>
      </section>

      <PolicyDetail
        policy={current}
        api={api}
        onClose={() => setViewing(null)}
        onEdit={(p) => {
          setViewing(null)
          setEditing(p)
        }}
      />
      <PolicyForm
        open={creating || !!editing}
        policy={editing}
        api={api}
        onClose={() => {
          setCreating(false)
          setEditing(null)
        }}
      />
    </div>
  )
}

type HealthTabId = 'health' | 'policies'

/** 「健康」頁：健康紀錄＋保險 */
export function InsurancePage() {
  const { household } = useHousehold()
  const healthApi = useHealth(household?.id)
  const [tab, setTab] = useState<HealthTabId>(() => takeTabIntent<HealthTabId>('insurance', ['health', 'policies']) ?? 'health')
  const [seen, setSeen] = useState<Set<HealthTabId>>(() => new Set([tab]))
  useEffect(() => setSeen((x) => (x.has(tab) ? x : new Set(x).add(tab))), [tab])
  useEffect(
    () =>
      onIntent('insurance', () => {
        const t = takeTabIntent<HealthTabId>('insurance', ['health', 'policies'])
        if (t) setTab(t)
      }),
    [],
  )
  return (
    <div>
      <h1 className="sr-only">健康</h1>
      <div className="mb-6">
        <Segmented<HealthTabId>
          label="健康"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'health', label: '健康紀錄' },
            { value: 'policies', label: '保險' },
          ]}
        />
      </div>
      {seen.has('health') && (
        <div hidden={tab !== 'health'}>
          <HealthTab api={healthApi} />
        </div>
      )}
      {seen.has('policies') && (
        <div hidden={tab !== 'policies'}>
          <PolicySection />
        </div>
      )}
    </div>
  )
}
