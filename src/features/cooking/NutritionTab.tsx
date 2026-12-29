import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ExternalLink, Pencil } from 'lucide-react'
import { Button, ErrorState, Field, LoadingBlock, Modal, Segmented, SelectField } from '../../components/ui'
import { useToast } from '../../components/Toast'
import { useAuth } from '../../context/AuthContext'
import { useHousehold } from '../../context/HouseholdContext'
import { supabase } from '../../lib/supabase'
import { toMessage } from '../../lib/errors'
import {
  ACTIVITIES,
  AGE_GROUPS,
  FOOD_PORTIONS,
  KCAL_RANGE,
  NUTRITION_SOURCE,
  NUTRITION_URL,
  PROTEIN_RANGE,
  SEXES,
  officialTarget,
  targetOf,
  type Activity,
  type AgeGroup,
  type NutritionTarget,
  type Sex,
} from '../../lib/nutrition'

type Draft = Pick<NutritionTarget, 'sex' | 'age_group' | 'activity' | 'kcal' | 'protein_g'>

export function useTargets(householdId: string | undefined) {
  const [rows, setRows] = useState<NutritionTarget[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  /** 資料庫還沒有這張表（phase16 還沒跑） */
  const [missing, setMissing] = useState(false)

  const load = useCallback(async () => {
    if (!householdId) return
    const { data, error } = await supabase.from('nutrition_targets').select('household_id, user_id, sex, age_group, activity, kcal, protein_g').eq('household_id', householdId)
    const gone = !!error && /does not exist|Could not find the table|schema cache/i.test(error.message)
    setMissing(gone)
    setError(error && !gone ? toMessage(error) : null)
    if (!error) setRows((data ?? []) as NutritionTarget[])
    setLoading(false)
  }, [householdId])
  useEffect(() => {
    void load()
  }, [load])

  const save = useCallback(
    async (userId: string, d: Draft) => {
      const res = rows.some((r) => r.user_id === userId)
        ? await supabase.from('nutrition_targets').update(d).eq('household_id', householdId!).eq('user_id', userId)
        : await supabase.from('nutrition_targets').insert({ ...d, household_id: householdId, user_id: userId })
      if (res.error) throw res.error
      await load()
    },
    [householdId, rows, load],
  )
  return { rows, loading, error, missing, reload: load, save }
}

function TargetForm({ name, value, onSave, onClose }: { name: string; value: NutritionTarget | null; onSave: (d: Draft) => Promise<void>; onClose: () => void }) {
  const toast = useToast()
  const [sex, setSex] = useState<Sex>(value?.sex ?? 'female')
  const [age, setAge] = useState<AgeGroup>(value?.age_group ?? '19-30')
  const [activity, setActivity] = useState<Activity>(value?.activity ?? 'light')
  const [kcal, setKcal] = useState(value?.kcal != null ? String(value.kcal) : '')
  const [protein, setProtein] = useState(value?.protein_g != null ? String(value.protein_g) : '')
  const [err, setErr] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const official = officialTarget({ sex, age_group: age, activity })

  async function submit(e: FormEvent) {
    e.preventDefault()
    const k = kcal ? Number(kcal) : null
    const p = protein ? Number(protein) : null
    if (k !== null && k < KCAL_RANGE[0]) return setErr(`熱量最低填 ${KCAL_RANGE[0]}。要吃得比這個少，請先問過醫師或營養師。`)
    if (k !== null && k > KCAL_RANGE[1]) return setErr(`熱量最多填 ${KCAL_RANGE[1]}。`)
    if (p !== null && (p < PROTEIN_RANGE[0] || p > PROTEIN_RANGE[1])) return setErr(`蛋白質請填 ${PROTEIN_RANGE[0]}～${PROTEIN_RANGE[1]} 克。`)
    setSaving(true)
    setErr(null)
    try {
      await onSave({ sex, age_group: age, activity, kcal: k, protein_g: p })
      toast('已更新營養標準')
      onClose()
    } catch (e2) {
      setErr(toMessage(e2))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      eyebrow="Daily target"
      title={`${name} 的營養標準`}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            取消
          </Button>
          <Button type="submit" form="nutrition-form" loading={saving}>
            儲存
          </Button>
        </div>
      }
    >
      <form id="nutrition-form" onSubmit={(e) => void submit(e)} className="space-y-5">
        <div>
          <p className="mb-1.5 text-sm font-medium text-ink/80">性別</p>
          <Segmented<Sex> label="性別" value={sex} onChange={setSex} options={SEXES} />
        </div>
        <SelectField label="年齡" value={age} onChange={(v) => setAge(v as AgeGroup)} options={AGE_GROUPS} />
        <div>
          <SelectField label="活動量" value={activity} onChange={(v) => setActivity(v as Activity)} options={ACTIVITIES} />
          <p className="mt-1.5 text-xs text-ink/65">{ACTIVITIES.find((a) => a.value === activity)?.hint}</p>
        </div>
        <div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="熱量（大卡）" inputMode="numeric" value={kcal} onChange={(e) => setKcal(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder={String(official.kcal)} />
            <Field label="蛋白質（克）" inputMode="numeric" value={protein} onChange={(e) => setProtein(e.target.value.replace(/\D/g, '').slice(0, 3))} placeholder={String(official.protein)} />
          </div>
          <p className="mt-1.5 text-xs text-ink/65">留空就用官方建議（淺色的數字）。醫師、營養師有另外建議，或官方更新了數字，再自己填。</p>
        </div>
        {err && (
          <p role="alert" className="text-sm text-clay">
            {err}
          </p>
        )}
      </form>
    </Modal>
  )
}

export function NutritionTab() {
  const { user } = useAuth()
  const { household, members } = useHousehold()
  const api = useTargets(household?.id)
  const [editing, setEditing] = useState<string | null>(null)

  // 自己排前面
  const people = [...members].sort((a, b) => Number(b.user_id === user?.id) - Number(a.user_id === user?.id))
  const rowOf = (id: string) => api.rows.find((r) => r.user_id === id) ?? null
  const set = people.filter((m) => rowOf(m.user_id))
  const editingMember = people.find((m) => m.user_id === editing)

  if (api.loading) return <LoadingBlock />
  if (api.error) return <ErrorState message={api.error} onRetry={() => void api.reload()} />
  if (api.missing) return <p className="rounded-lg bg-paper px-4 py-3 text-sm text-ink/75">這個功能要先到 Supabase 執行最新的 SQL，才能使用。</p>

  return (
    <section aria-label="營養標準" className="space-y-7">
      <ul className="grid grid-cols-2 gap-3">
        {people.map((m) => {
          const row = rowOf(m.user_id)
          const t = row && targetOf(row)
          return (
            <li key={m.user_id} className="rounded-xl border border-ink/10 bg-paper p-4">
              <div className="flex items-start justify-between gap-1">
                <p className="min-w-0 truncate font-medium">{m.display_name}</p>
                {row && (
                  <button type="button" onClick={() => setEditing(m.user_id)} className="-mr-2 -mt-2 grid size-9 shrink-0 place-items-center rounded-full text-olive hover:bg-ink/5" aria-label={`編輯 ${m.display_name} 的營養標準`}>
                    <Pencil className="size-3.5" />
                  </button>
                )}
              </div>
              {row && t ? (
                <>
                  <p className="text-xs text-ink/65">
                    {AGE_GROUPS.find((a) => a.value === row.age_group)?.label}・活動量{ACTIVITIES.find((a) => a.value === row.activity)?.label}
                  </p>
                  <p className="mt-3 text-sm text-ink/75">熱量{row.kcal != null && <span className="text-xs text-olive">（自訂）</span>}</p>
                  <p className="leading-tight">
                    <span className="text-2xl font-semibold tabular-nums">{t.kcal.toLocaleString()}</span> <span className="text-sm text-ink/70">大卡</span>
                  </p>
                  <p className="mt-2.5 text-sm text-ink/75">蛋白質{row.protein_g != null && <span className="text-xs text-olive">（自訂）</span>}</p>
                  <p className="leading-tight">
                    <span className="text-2xl font-semibold tabular-nums">{t.protein}</span> <span className="text-sm text-ink/70">克</span>
                  </p>
                  <p className="mt-3 text-xs leading-relaxed text-ink/65">
                    醣類 {t.carbs[0]}～{t.carbs[1]} 克
                    <br />
                    脂肪 {t.fat[0]}～{t.fat[1]} 克
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-2 text-sm text-ink/70">選好性別、年齡和活動量，就會自動算出來。</p>
                  <Button variant="secondary" className="mt-3 px-4" onClick={() => setEditing(m.user_id)}>
                    設定
                  </Button>
                </>
              )}
            </li>
          )
        })}
      </ul>

      {set.length > 0 && (
        <div>
          <h2 className="mb-1 text-[0.9375rem] font-medium">換成食物，一天大概吃多少</h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b hairline text-left text-xs text-ink/65">
                <th className="py-2 font-normal">
                  <span className="sr-only">食物</span>
                </th>
                {set.map((m) => (
                  <th key={m.user_id} className="w-20 max-w-20 truncate py-2 pl-2 text-right font-normal">
                    {m.display_name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/10">
              {FOOD_PORTIONS.map((f) => (
                <tr key={f.name}>
                  <th scope="row" className="py-2.5 text-left font-normal">
                    {f.name}
                    <span className="block text-xs text-ink/60">{f.one}</span>
                  </th>
                  {set.map((m) => (
                    <td key={m.user_id} className="whitespace-nowrap py-2.5 pl-2 text-right align-top tabular-nums">
                      {f.amount[targetOf(rowOf(m.user_id)!).level]} {f.unit}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="rounded-lg bg-paper px-4 py-3 text-sm leading-relaxed text-ink/80">
        <p className="font-medium text-ink">不想算的話，一餐這樣抓</p>
        <p className="mt-1">飯和菜差不多多，各比一個拳頭再多一點；豆、魚、蛋、肉大約一個掌心。</p>
      </div>

      <div className="space-y-1.5 text-xs leading-relaxed text-ink/60">
        <p>這是健康成人的一般建議。懷孕、生病，或想增減體重，請問醫師或營養師。</p>
        <p>
          資料來源：{NUTRITION_SOURCE}。
          <a href={NUTRITION_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-olive underline underline-offset-2">
            官方網頁 <ExternalLink className="size-3" />
          </a>
        </p>
      </div>

      {editingMember && (
        <TargetForm key={editingMember.user_id} name={editingMember.display_name} value={rowOf(editingMember.user_id)} onSave={(d) => api.save(editingMember.user_id, d)} onClose={() => setEditing(null)} />
      )}
    </section>
  )
}
