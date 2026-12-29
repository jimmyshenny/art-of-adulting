import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Check, ChevronDown, Lock, Pencil, Plus, Trash2, Users } from 'lucide-react'
import { Badge, Button, ConfirmDialog, EmptyState, ErrorState, Field, LoadingBlock, Modal, SectionHeader, Segmented, SelectField, TextArea, cx } from '../../components/ui'
import { useToast } from '../../components/Toast'
import { useAuth } from '../../context/AuthContext'
import { useHousehold } from '../../context/HouseholdContext'
import { toMessage } from '../../lib/errors'
import { formatShort, todayISO } from '../../lib/dates'
import { money } from '../../lib/finance'
import type { Visibility } from '../../lib/types'
import {
  BLOOD_TYPES,
  CHECKUP_KINDS,
  addMonthsISO,
  bloodLabel,
  dueLabel,
  isActiveMed,
  type CheckupKind,
  type HealthCheckup,
  type HealthVisit,
  type Medication,
} from '../../lib/health'
import type { HealthApi } from './useHealth'

const visOptions = [
  { value: 'shared' as Visibility, label: '共同', icon: <Users className="size-3.5" /> },
  { value: 'personal' as Visibility, label: '只有我', icon: <Lock className="size-3.5" /> },
]

/* ---------------- 通用表單 ---------------- */

type FieldDef =
  | { key: string; label: string; type: 'text' | 'date' | 'number'; placeholder?: string; max?: number; required?: boolean; half?: boolean }
  | { key: string; label: string; type: 'textarea'; placeholder?: string; max?: number; rows?: number }
  | { key: string; label: string; type: 'select'; options: { value: string; label: string }[]; half?: boolean }
  | { key: string; label: string; type: 'checkbox' }

type Values = Record<string, string | boolean>

function HealthForm({
  open,
  title,
  fields,
  initial,
  onClose,
  onSubmit,
  onDelete,
  extra,
  submitLabel = '儲存',
}: {
  open: boolean
  title: string
  fields: FieldDef[]
  initial: Values
  onClose: () => void
  onSubmit: (v: Values) => Promise<void>
  onDelete?: () => Promise<void>
  extra?: (v: Values, set: (k: string, val: string | boolean) => void) => ReactNode
  submitLabel?: string
}) {
  const toast = useToast()
  const [v, setV] = useState<Values>(initial)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [lastOpen, setLastOpen] = useState(false)
  if (open !== lastOpen) {
    setLastOpen(open)
    if (open) setV(initial)
  }
  const set = (k: string, val: string | boolean) => setV((o) => ({ ...o, [k]: val }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    for (const f of fields) if ('required' in f && f.required && !String(v[f.key] ?? '').trim()) return toast(`請填「${f.label}」`, 'error')
    setSaving(true)
    try {
      await onSubmit(v)
      onClose()
    } catch (err) {
      toast(toMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  const render = (f: FieldDef) => {
    if (f.type === 'textarea')
      return <TextArea key={f.key} label={f.label} value={String(v[f.key] ?? '')} onChange={(e) => set(f.key, e.target.value)} maxLength={f.max} rows={f.rows ?? 3} placeholder={f.placeholder} />
    if (f.type === 'select') return <SelectField key={f.key} label={f.label} value={String(v[f.key] ?? '')} onChange={(x) => set(f.key, x)} options={f.options} />
    if (f.type === 'checkbox')
      return (
        <label key={f.key} className="flex items-center gap-3 text-sm">
          <input type="checkbox" checked={!!v[f.key]} onChange={(e) => set(f.key, e.target.checked)} className="size-5 accent-[var(--color-olive)]" />
          {f.label}
        </label>
      )
    return (
      <Field
        key={f.key}
        label={f.label}
        type={f.type === 'number' ? 'text' : f.type}
        inputMode={f.type === 'number' ? 'numeric' : undefined}
        value={String(v[f.key] ?? '')}
        onChange={(e) => set(f.key, e.target.value)}
        maxLength={f.max}
        placeholder={f.placeholder}
      />
    )
  }

  // 相鄰兩個 half 放同一列
  const rows: FieldDef[][] = []
  for (const f of fields) {
    const prev = rows[rows.length - 1]
    if ('half' in f && f.half && prev && prev.length === 1 && 'half' in prev[0] && prev[0].half) prev.push(f)
    else rows.push([f])
  }

  return (
    <>
      <Modal
        open={open}
        onClose={() => !saving && onClose()}
        eyebrow="Health"
        title={title}
        footer={
          <>
            {onDelete && (
              <Button variant="ghost" onClick={() => setDeleting(true)} className="mr-auto text-clay!">
                <Trash2 className="size-4" /> 刪除
              </Button>
            )}
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              取消
            </Button>
            <Button type="submit" form="health-form" loading={saving}>
              {submitLabel}
            </Button>
          </>
        }
      >
        <form id="health-form" onSubmit={submit} className="space-y-4" noValidate>
          {rows.map((r, i) => (r.length === 2 ? <div key={i} className="grid grid-cols-2 gap-3">{r.map(render)}</div> : render(r[0])))}
          {extra?.(v, set)}
          <div>
            <p className="mb-2 text-sm font-medium text-ink/80">誰看得到</p>
            <Segmented<Visibility> label="誰看得到" value={(v.visibility as Visibility) ?? 'shared'} onChange={(x) => set('visibility', x)} options={visOptions} />
          </div>
        </form>
      </Modal>
      {onDelete && (
        <ConfirmDialog
          open={deleting}
          title="刪除這筆紀錄？"
          message="刪除後無法復原。"
          confirmLabel="刪除"
          danger
          onConfirm={() =>
            void onDelete()
              .then(() => {
                setDeleting(false)
                onClose()
                toast('已刪除')
              })
              .catch((e) => toast(toMessage(e), 'error'))
          }
          onCancel={() => setDeleting(false)}
        />
      )}
    </>
  )
}

const s = (v: string | boolean | undefined) => (typeof v === 'string' ? v.trim() || null : null)
const n = (v: string | boolean | undefined) => {
  const x = typeof v === 'string' ? Number(v.replace(/[^\d]/g, '')) : NaN
  return Number.isFinite(x) && String(v).trim() !== '' ? x : null
}

/* ---------------- 小元件 ---------------- */

function Section({ eyebrow, title, action, children }: { eyebrow: string; title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <SectionHeader eyebrow={eyebrow} title={title} action={action} />
      {children}
    </section>
  )
}

function Line({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex gap-3 py-2">
      <dt className="w-20 shrink-0 text-sm text-ink/60">{label}</dt>
      <dd className={cx('min-w-0 flex-1 whitespace-pre-line text-[0.9375rem]', !value && 'text-ink/40')}>{value || '未填'}</dd>
    </div>
  )
}

const PersonalTag = ({ v }: { v: Visibility }) => (v === 'personal' ? <Lock className="ml-1 inline size-3.5 text-ink/45" aria-label="只有我" /> : null)

/* ---------------- 分頁 ---------------- */

type FormState =
  | { kind: 'profile' }
  | { kind: 'med'; item: Medication | null }
  | { kind: 'visit'; item: HealthVisit | null }
  | { kind: 'checkup'; item: HealthCheckup | null }
  | { kind: 'done'; item: HealthCheckup }
  | null

export function HealthTab({ api }: { api: HealthApi }) {
  const { user } = useAuth()
  const { members, nameOf } = useHousehold()
  const toast = useToast()
  const [who, setWho] = useState<string>(user?.id ?? '')
  const [form, setForm] = useState<FormState>(null)
  const [viewVisit, setViewVisit] = useState<HealthVisit | null>(null)
  const [viewCheckupId, setViewCheckupId] = useState<string | null>(null)
  const [showPastMeds, setShowPastMeds] = useState(false)
  const mine = who === user?.id
  const today = todayISO()

  const profile = api.profiles.find((p) => p.owner_id === who) ?? null
  const meds = useMemo(() => api.meds.filter((m) => m.owner_id === who), [api.meds, who])
  const activeMeds = meds.filter((m) => isActiveMed(m, today))
  const pastMeds = meds.filter((m) => !isActiveMed(m, today))
  const visits = api.visits.filter((v) => v.owner_id === who)
  const checkups = api.checkups.filter((c) => c.owner_id === who)
  const historyOf = (id: string) => api.visits.filter((v) => v.checkup_id === id)
  const viewCheckup = api.checkups.find((c) => c.id === viewCheckupId) ?? null

  if (api.missing) return <ErrorState message="資料庫還沒更新：請先在 Supabase 執行 phase12_health.sql。" />
  if (api.loading) return <LoadingBlock />
  if (api.error) return <ErrorState message={api.error} onRetry={() => void api.reload()} />

  const people = [...members].sort((a) => (a.user_id === user?.id ? -1 : 1))

  /** 打開看診紀錄：自己的可以編輯，對方的只能看 */
  const openVisit = (v: HealthVisit) => (mine ? setForm({ kind: 'visit', item: v }) : setViewVisit(v))

  const addBtn = (onClick: () => void, label = '新增') =>
    mine ? (
      <Button variant="ghost" onClick={onClick} className="min-h-9! px-3">
        <Plus className="size-4" /> {label}
      </Button>
    ) : null

  return (
    <div className="space-y-9">
      {people.length > 1 && (
        <Segmented<string>
          label="看誰的健康紀錄"
          value={who}
          onChange={setWho}
          options={people.map((m) => ({ value: m.user_id, label: m.user_id === user?.id ? '我' : nameOf(m.user_id) }))}
        />
      )}
      {!mine && <p className="-mt-6 text-xs text-ink/55">只會看到對方設成「共同」的紀錄；健康資料只有本人可以修改。</p>}

      {/* 健康資料卡 */}
      <Section
        eyebrow="Health card"
        title="健康資料卡"
        action={
          mine ? (
            <Button variant="ghost" onClick={() => setForm({ kind: 'profile' })} className="min-h-9! px-3">
              <Pencil className="size-4" /> {profile ? '編輯' : '填寫'}
            </Button>
          ) : null
        }
      >
        {profile ? (
          <dl className="divide-y divide-ink/10 rounded-2xl bg-paper px-4 py-1">
            <Line label="血型" value={profile.blood_type ? bloodLabel(profile.blood_type) : null} />
            <Line label="過敏" value={profile.allergies} />
            <Line label="慢性病" value={profile.conditions} />
            <Line label="常看醫師" value={profile.doctors} />
            <Line label="緊急聯絡" value={profile.emergency_contact} />
            {profile.notes && <Line label="備註" value={profile.notes} />}
          </dl>
        ) : (
          <EmptyState
            title={mine ? '還沒填健康資料卡' : '對方還沒填，或設成只有自己看得到'}
            body={mine ? '血型、過敏、慢性病、常看的醫師、緊急聯絡人。陪對方看急診時，打開就看得到。' : undefined}
            action={mine ? <Button onClick={() => setForm({ kind: 'profile' })}>填寫資料卡</Button> : undefined}
          />
        )}
      </Section>

      {/* 用藥 */}
      <Section eyebrow="Medications" title="正在吃的藥" action={addBtn(() => setForm({ kind: 'med', item: null }))}>
        {activeMeds.length === 0 ? (
          <p className="py-2 text-sm text-ink/60">目前沒有。</p>
        ) : (
          <ul className="-mt-2 divide-y divide-ink/10 border-b hairline">
            {activeMeds.map((m) => (
              <li key={m.id}>
                <button type="button" disabled={!mine} onClick={() => setForm({ kind: 'med', item: m })} className="block w-full py-2.5 text-left disabled:cursor-default">
                  <p className="text-[0.9375rem] font-medium">
                    {m.name}
                    <PersonalTag v={m.visibility} />
                  </p>
                  <p className="text-xs text-ink/65">
                    {[m.dosage, m.frequency, m.end_date ? `吃到 ${formatShort(m.end_date)}` : '長期'].filter(Boolean).join(' · ')}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        )}
        {pastMeds.length > 0 && (
          <>
            <button type="button" onClick={() => setShowPastMeds((x) => !x)} className="mt-2 inline-flex items-center gap-1 text-sm text-olive">
              <ChevronDown className={cx('size-4 transition-transform', showPastMeds && 'rotate-180')} /> 以前吃過的藥（{pastMeds.length}）
            </button>
            {showPastMeds && (
              <ul className="mt-1 divide-y divide-ink/10 opacity-75">
                {pastMeds.map((m) => (
                  <li key={m.id}>
                    <button type="button" disabled={!mine} onClick={() => setForm({ kind: 'med', item: m })} className="block w-full py-2 text-left text-sm disabled:cursor-default">
                      {m.name} <span className="text-xs text-ink/55">{[m.start_date && formatShort(m.start_date), m.end_date && formatShort(m.end_date)].filter(Boolean).join(' – ')}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </Section>

      {/* 定期檢查與疫苗 */}
      <Section eyebrow="Check-ups" title="定期檢查與疫苗" action={addBtn(() => setForm({ kind: 'checkup', item: null }))}>
        {checkups.length === 0 ? (
          <p className="py-2 text-sm text-ink/60">{mine ? '可以加上洗牙、眼科、年度健檢、疫苗，快到期時首頁會提醒。' : '目前沒有。'}</p>
        ) : (
          <ul className="-mt-2 divide-y divide-ink/10 border-b hairline">
            {checkups.map((c) => {
              const d = dueLabel(c.next_due, today)
              return (
                <li key={c.id} className="flex items-center gap-3 py-2.5">
                  <button type="button" onClick={() => setViewCheckupId(c.id)} className="min-w-0 flex-1 text-left">
                    <p className="text-[0.9375rem] font-medium">
                      {c.title}
                      <PersonalTag v={c.visibility} />
                    </p>
                    <p className="text-xs text-ink/65">
                      {c.next_due ? `下次 ${formatShort(c.next_due)} · ` : ''}
                      <span className={cx(d.tone === 'late' && 'text-clay', d.tone === 'soon' && 'font-medium text-olive')}>{d.text}</span>
                      {c.last_date && ` · 上次 ${formatShort(c.last_date)}`}
                      {historyOf(c.id).length > 0 && ` · ${historyOf(c.id).length} 次紀錄`}
                    </p>
                  </button>
                  {mine && (
                    <Button variant="secondary" onClick={() => setForm({ kind: 'done', item: c })} className="min-h-9! shrink-0 px-3">
                      <Check className="size-4" /> 做完了
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Section>

      {/* 看診紀錄 */}
      <Section eyebrow="Visits" title="看診紀錄" action={addBtn(() => setForm({ kind: 'visit', item: null }))}>
        {visits.length === 0 ? (
          <p className="py-2 text-sm text-ink/60">目前沒有。</p>
        ) : (
          <ul className="-mt-2 divide-y divide-ink/10 border-b hairline">
            {visits.map((v) => (
              <li key={v.id}>
                <button type="button" onClick={() => openVisit(v)} className="block w-full py-2.5 text-left">
                  <p className="text-xs text-ink/60">
                    {formatShort(v.visit_date)} {v.visit_date.slice(0, 4) !== today.slice(0, 4) && v.visit_date.slice(0, 4)}
                    {(v.clinic || v.department) && ` · ${[v.clinic, v.department].filter(Boolean).join(' ')}`}
                  </p>
                  <p className="text-[0.9375rem] font-medium">
                    {v.reason}
                    <PersonalTag v={v.visibility} />
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {v.checkup_id && <Badge tone="neutral">定期檢查</Badge>}
                    {v.next_visit && v.next_visit >= today && <Badge tone="shared">回診 {formatShort(v.next_visit)}</Badge>}
                    {v.claimable && <Badge tone="personal">可申請理賠</Badge>}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {/* 表單 */}
      <HealthForm
        open={form?.kind === 'profile'}
        title="健康資料卡"
        fields={[
          { key: 'blood_type', label: '血型', type: 'select', options: BLOOD_TYPES },
          { key: 'allergies', label: '過敏（藥物、食物）', type: 'textarea', max: 500, rows: 2, placeholder: '例如：盤尼西林、蝦子' },
          { key: 'conditions', label: '慢性病、要注意的身體狀況', type: 'textarea', max: 500, rows: 2, placeholder: '例如：氣喘' },
          { key: 'doctors', label: '常看的診所和醫師', type: 'textarea', max: 500, rows: 2, placeholder: '例如：XX 皮膚科 王醫師' },
          { key: 'emergency_contact', label: '緊急聯絡人', type: 'text', max: 200, placeholder: '例如：媽媽 0912-345-678' },
          { key: 'notes', label: '備註', type: 'textarea', max: 500, rows: 2 },
        ]}
        initial={{
          blood_type: profile?.blood_type ?? '',
          allergies: profile?.allergies ?? '',
          conditions: profile?.conditions ?? '',
          doctors: profile?.doctors ?? '',
          emergency_contact: profile?.emergency_contact ?? '',
          notes: profile?.notes ?? '',
          visibility: profile?.visibility ?? 'shared',
        }}
        onClose={() => setForm(null)}
        onSubmit={async (v) => {
          await api.save(
            'health_profiles',
            { blood_type: s(v.blood_type), allergies: s(v.allergies), conditions: s(v.conditions), doctors: s(v.doctors), emergency_contact: s(v.emergency_contact), notes: s(v.notes), visibility: v.visibility },
            profile?.id,
          )
          toast('健康資料卡已儲存')
        }}
      />

      <HealthForm
        open={form?.kind === 'med'}
        title={form?.kind === 'med' && form.item ? '編輯用藥' : '新增用藥'}
        fields={[
          { key: 'name', label: '藥名', type: 'text', max: 80, required: true, placeholder: '例如：抗組織胺' },
          { key: 'dosage', label: '劑量', type: 'text', max: 80, half: true, placeholder: '1 顆' },
          { key: 'frequency', label: '多久吃一次', type: 'text', max: 80, half: true, placeholder: '早晚各一次' },
          { key: 'start_date', label: '開始', type: 'date', half: true },
          { key: 'end_date', label: '吃到（長期就空白）', type: 'date', half: true },
          { key: 'notes', label: '備註', type: 'textarea', max: 300, rows: 2, placeholder: '例如：飯後吃' },
        ]}
        initial={(() => {
          const m = form?.kind === 'med' ? form.item : null
          return { name: m?.name ?? '', dosage: m?.dosage ?? '', frequency: m?.frequency ?? '', start_date: m?.start_date ?? today, end_date: m?.end_date ?? '', notes: m?.notes ?? '', visibility: m?.visibility ?? 'shared' }
        })()}
        onClose={() => setForm(null)}
        onSubmit={async (v) => {
          const m = form?.kind === 'med' ? form.item : null
          await api.save('medications', { name: s(v.name), dosage: s(v.dosage), frequency: s(v.frequency), start_date: s(v.start_date), end_date: s(v.end_date), notes: s(v.notes), visibility: v.visibility }, m?.id)
          toast(m ? '已更新' : '已新增用藥')
        }}
        onDelete={form?.kind === 'med' && form.item ? () => api.remove('medications', (form.item as Medication).id) : undefined}
      />

      <HealthForm
        open={form?.kind === 'visit'}
        title={form?.kind === 'visit' && form.item ? '編輯看診紀錄' : '新增看診紀錄'}
        fields={[
          { key: 'visit_date', label: '看診日期', type: 'date', required: true, half: true },
          { key: 'cost', label: '費用', type: 'number', half: true, placeholder: '例如 150' },
          { key: 'clinic', label: '診所／醫院', type: 'text', max: 80, half: true },
          { key: 'department', label: '科別', type: 'text', max: 40, half: true, placeholder: '例如：皮膚科' },
          { key: 'reason', label: '看什麼', type: 'text', max: 200, required: true, placeholder: '例如：皮膚過敏' },
          { key: 'doctor_notes', label: '醫生怎麼說', type: 'textarea', max: 1000, rows: 3 },
          { key: 'prescription', label: '拿了什麼藥', type: 'textarea', max: 500, rows: 2 },
          { key: 'next_visit', label: '下次回診（會出現在首頁）', type: 'date' },
          { key: 'claimable', label: '可以申請保險理賠', type: 'checkbox' },
        ]}
        initial={(() => {
          const x = form?.kind === 'visit' ? form.item : null
          return {
            visit_date: x?.visit_date ?? today,
            cost: x?.cost != null ? String(x.cost) : '',
            clinic: x?.clinic ?? '',
            department: x?.department ?? '',
            reason: x?.reason ?? '',
            doctor_notes: x?.doctor_notes ?? '',
            prescription: x?.prescription ?? '',
            next_visit: x?.next_visit ?? '',
            claimable: x?.claimable ?? false,
            visibility: x?.visibility ?? 'shared',
          }
        })()}
        onClose={() => setForm(null)}
        onSubmit={async (v) => {
          const x = form?.kind === 'visit' ? form.item : null
          await api.save(
            'health_visits',
            {
              visit_date: s(v.visit_date),
              cost: n(v.cost),
              clinic: s(v.clinic),
              department: s(v.department),
              reason: s(v.reason),
              doctor_notes: s(v.doctor_notes),
              prescription: s(v.prescription),
              next_visit: s(v.next_visit),
              claimable: !!v.claimable,
              visibility: v.visibility,
            },
            x?.id,
          )
          toast(x ? '已更新' : '已新增看診紀錄')
        }}
        onDelete={form?.kind === 'visit' && form.item ? () => api.remove('health_visits', (form.item as HealthVisit).id) : undefined}
      />

      <HealthForm
        open={form?.kind === 'checkup'}
        title={form?.kind === 'checkup' && form.item ? '編輯定期檢查' : '新增定期檢查或疫苗'}
        fields={[
          { key: 'kind', label: '種類', type: 'select', options: CHECKUP_KINDS.map((k) => ({ value: k.value, label: k.label })), half: true },
          { key: 'title', label: '名稱', type: 'text', max: 60, required: true, half: true },
          { key: 'last_date', label: '上次', type: 'date', half: true },
          { key: 'interval_months', label: '每幾個月一次', type: 'number', half: true, placeholder: '例如 6' },
          { key: 'next_due', label: '下次（不填會自動算）', type: 'date' },
          { key: 'notes', label: '備註', type: 'textarea', max: 300, rows: 2 },
        ]}
        initial={(() => {
          const c = form?.kind === 'checkup' ? form.item : null
          return {
            kind: c?.kind ?? 'dental',
            title: c?.title ?? '洗牙',
            last_date: c?.last_date ?? '',
            interval_months: c?.interval_months != null ? String(c.interval_months) : c ? '' : '6',
            next_due: c?.next_due ?? '',
            notes: c?.notes ?? '',
            visibility: c?.visibility ?? 'shared',
          }
        })()}
        extra={(v, set) =>
          form?.kind === 'checkup' && !form.item ? (
            <div className="-mt-1 flex flex-wrap gap-1.5">
              {CHECKUP_KINDS.filter((k) => k.title).map((k) => (
                <button
                  key={k.value}
                  type="button"
                  onClick={() => {
                    set('kind', k.value)
                    set('title', k.title)
                    set('interval_months', k.months ? String(k.months) : '')
                  }}
                  className={cx('rounded-full border px-3 py-1 text-xs', v.title === k.title ? 'border-olive bg-olive/10 text-olive' : 'border-ink/15 text-ink/70')}
                >
                  {k.title}
                </button>
              ))}
            </div>
          ) : null
        }
        onClose={() => setForm(null)}
        onSubmit={async (v) => {
          const c = form?.kind === 'checkup' ? form.item : null
          const months = n(v.interval_months)
          if (months !== null && (months < 1 || months > 120)) throw new Error('間隔請填 1～120 個月')
          const last = s(v.last_date)
          const next = s(v.next_due) ?? (last && months ? addMonthsISO(last, months) : null)
          await api.save('health_checkups', { kind: v.kind as CheckupKind, title: s(v.title), last_date: last, interval_months: months, next_due: next, notes: s(v.notes), visibility: v.visibility }, c?.id)
          toast(c ? '已更新' : '已新增')
        }}
        onDelete={form?.kind === 'checkup' && form.item ? () => api.remove('health_checkups', (form.item as HealthCheckup).id) : undefined}
      />

      {/* 做完定期檢查：留一筆紀錄 */}
      <HealthForm
        open={form?.kind === 'done'}
        title={form?.kind === 'done' ? `${form.item.title}・做完了` : ''}
        submitLabel="記錄"
        fields={[
          { key: 'visit_date', label: '檢查日期', type: 'date', required: true, half: true },
          { key: 'cost', label: '費用', type: 'number', half: true, placeholder: '例如 150' },
          { key: 'clinic', label: '診所／醫院', type: 'text', max: 80 },
          { key: 'doctor_notes', label: '結果／醫生怎麼說', type: 'textarea', max: 1000, rows: 3, placeholder: '例如：牙齦有點發炎，記得用牙線' },
          { key: 'claimable', label: '可以申請保險理賠', type: 'checkbox' },
          { key: 'next_due', label: '下次（不填會自動算）', type: 'date' },
        ]}
        initial={(() => {
          const c = form?.kind === 'done' ? form.item : null
          const last = c ? historyOf(c.id)[0] : undefined
          return { visit_date: today, cost: '', clinic: last?.clinic ?? '', doctor_notes: '', next_due: '', claimable: false, visibility: c?.visibility ?? 'shared' }
        })()}
        extra={(v) => {
          const c = form?.kind === 'done' ? form.item : null
          const d = typeof v.visit_date === 'string' ? v.visit_date : ''
          if (!c?.interval_months || !d || s(v.next_due)) return null
          return <p className="-mt-2 text-xs text-ink/60">下次會排在 {formatShort(addMonthsISO(d, c.interval_months))}（每 {c.interval_months} 個月）</p>
        }}
        onClose={() => setForm(null)}
        onSubmit={async (v) => {
          if (form?.kind !== 'done') return
          const c = form.item
          const date = s(v.visit_date) ?? today
          const cost = n(v.cost)
          await api.save(
            'health_visits',
            {
              visit_date: date,
              cost,
              clinic: s(v.clinic),
              reason: c.title,
              doctor_notes: s(v.doctor_notes),
              claimable: !!v.claimable,
              visibility: v.visibility,
              ...(api.linked ? { checkup_id: c.id } : {}),
            },
            undefined,
            false,
          )
          // 補記以前的檢查時，不要把「上次」往回改
          const last = c.last_date && c.last_date > date ? c.last_date : date
          const next = s(v.next_due) ?? (c.interval_months ? addMonthsISO(last, c.interval_months) : c.next_due)
          await api.save('health_checkups', { last_date: last, next_due: next }, c.id)
          toast(next ? `已記錄，下次是 ${formatShort(next)}` : '已記錄')
        }}
      />

      {/* 定期檢查：歷次紀錄 */}
      <Modal
        open={!!viewCheckup}
        onClose={() => setViewCheckupId(null)}
        eyebrow={viewCheckup ? (CHECKUP_KINDS.find((k) => k.value === viewCheckup.kind)?.label ?? '定期檢查') : ''}
        title={viewCheckup?.title ?? ''}
        footer={
          viewCheckup && viewCheckup.owner_id === user?.id ? (
            <>
              <Button
                variant="ghost"
                className="mr-auto"
                onClick={() => {
                  const c = viewCheckup
                  setViewCheckupId(null)
                  setForm({ kind: 'checkup', item: c })
                }}
              >
                <Pencil className="size-4" /> 編輯
              </Button>
              <Button
                onClick={() => {
                  const c = viewCheckup
                  setViewCheckupId(null)
                  setForm({ kind: 'done', item: c })
                }}
              >
                <Check className="size-4" /> 做完了
              </Button>
            </>
          ) : undefined
        }
      >
        {viewCheckup && (
          <div className="space-y-5">
            <dl className="divide-y divide-ink/10">
              <Line label="多久一次" value={viewCheckup.interval_months ? `每 ${viewCheckup.interval_months} 個月` : null} />
              <Line label="上次" value={viewCheckup.last_date ? formatShort(viewCheckup.last_date) : null} />
              <Line label="下次" value={viewCheckup.next_due ? `${formatShort(viewCheckup.next_due)}（${dueLabel(viewCheckup.next_due, today).text}）` : null} />
              {viewCheckup.notes && <Line label="備註" value={viewCheckup.notes} />}
            </dl>
            <div>
              <h4 className="mb-2 text-sm font-semibold">歷次紀錄</h4>
              {!api.linked ? (
                <p className="text-sm text-ink/60">要先在 Supabase 執行 phase12b_checkup_records.sql，才會留下每次的紀錄。</p>
              ) : historyOf(viewCheckup.id).length === 0 ? (
                <p className="text-sm text-ink/60">{viewCheckup.owner_id === user?.id ? '還沒有紀錄。做完檢查按「做完了」，就會記在這裡。' : '還沒有紀錄，或設成只有本人看得到。'}</p>
              ) : (
                <ul className="divide-y divide-ink/10 border-y hairline">
                  {historyOf(viewCheckup.id).map((v) => (
                    <li key={v.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setViewCheckupId(null)
                          openVisit(v)
                        }}
                        className="block w-full py-2.5 text-left"
                      >
                        <p className="text-xs text-ink/60">
                          {v.visit_date.replaceAll('-', '/')}
                          {v.clinic && ` · ${v.clinic}`}
                          {v.cost != null && ` · ${money(v.cost)}`}
                          <PersonalTag v={v.visibility} />
                        </p>
                        <p className="line-clamp-2 text-[0.9375rem]">{v.doctor_notes ?? <span className="text-ink/45">（沒有寫結果）</span>}</p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* 看對方的看診紀錄（唯讀） */}
      <Modal open={!!viewVisit} onClose={() => setViewVisit(null)} eyebrow={viewVisit ? formatShort(viewVisit.visit_date) : ''} title={viewVisit?.reason ?? ''}>
        {viewVisit && (
          <dl className="divide-y divide-ink/10">
            <Line label="診所" value={[viewVisit.clinic, viewVisit.department].filter(Boolean).join(' ') || null} />
            <Line label="醫生說" value={viewVisit.doctor_notes} />
            <Line label="拿的藥" value={viewVisit.prescription} />
            <Line label="費用" value={viewVisit.cost != null ? money(viewVisit.cost) : null} />
            <Line label="回診" value={viewVisit.next_visit ? formatShort(viewVisit.next_visit) : null} />
          </dl>
        )}
      </Modal>
    </div>
  )
}
