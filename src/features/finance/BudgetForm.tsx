import { useEffect, useState, type FormEvent } from 'react'
import { Button, Field, Modal } from '../../components/ui'
import { useToast } from '../../components/Toast'
import { useAuth } from '../../context/AuthContext'
import { toMessage } from '../../lib/errors'
import { CATEGORIES, parseAmount, type Budget, type Category } from '../../lib/finance'
import type { Visibility } from '../../lib/types'
import type { FinanceApi } from './useFinance'

type Key = string // `${visibility}:${category | 'total'}`
const keyOf = (v: Visibility, c: Category | null): Key => `${v}:${c ?? 'total'}`

export function BudgetForm({ open, api, onClose }: { open: boolean; api: FinanceApi; onClose: () => void }) {
  const { user } = useAuth()
  const toast = useToast()
  const [values, setValues] = useState<Record<Key, string>>({})
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  // 只讀取「共同」與「自己的個人」預算（RLS 本來就只會回傳這些）
  const find = (v: Visibility, c: Category | null): Budget | undefined =>
    api.budgets.find((b) => b.visibility === v && b.category === c && (v === 'shared' || b.owner_id === user?.id))

  useEffect(() => {
    if (!open) return
    const init: Record<Key, string> = {}
    for (const b of api.budgets) init[keyOf(b.visibility, b.category)] = String(b.amount)
    setValues(init)
    setErr(null)
  }, [open, api.budgets])

  const val = (v: Visibility, c: Category | null) => values[keyOf(v, c)] ?? ''
  const setVal = (v: Visibility, c: Category | null, s: string) => setValues((x) => ({ ...x, [keyOf(v, c)]: s.replace(/[^\d,]/g, '') }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    const rows: { v: Visibility; c: Category | null }[] = [
      { v: 'shared', c: null },
      ...CATEGORIES.map((c) => ({ v: 'shared' as Visibility, c: c.value })),
      { v: 'personal', c: null },
    ]
    // 先檢查全部欄位
    for (const r of rows) {
      const s = val(r.v, r.c).trim()
      if (s && s !== '0' && parseAmount(s) === null) return setErr('金額格式不正確。')
    }
    setSaving(true)
    setErr(null)
    try {
      for (const r of rows) {
        const s = val(r.v, r.c).trim()
        const amount = s ? (s === '0' ? 0 : parseAmount(s)) : null
        const existing = find(r.v, r.c)
        if (existing?.amount === amount) continue
        if (!existing && amount === null) continue
        await api.saveBudget(r.v, r.c, amount, existing)
      }
      await api.reload()
      toast('預算已更新')
      onClose()
    } catch (e2) {
      setErr(toMessage(e2))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow="Monthly budget"
      title="每月預算"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            取消
          </Button>
          <Button type="submit" form="budget-form" loading={saving}>
            儲存
          </Button>
        </div>
      }
    >
      <form id="budget-form" onSubmit={submit} className="space-y-6" noValidate>
        <Field
          label="家庭共同 · 每月總預算"
          inputMode="numeric"
          value={val('shared', null)}
          onChange={(e) => setVal('shared', null, e.target.value)}
          placeholder="例如 20000"
          hint="生活費用，不含房租、水電等固定支出。每個月都適用，可以隨時修改。"
        />

        <div>
          <p className="mb-1 text-sm font-medium text-ink/80">各類別預算（選填）</p>
          <p className="mb-3 text-xs text-ink/65">例如食材雜貨＋外食合計約 13,000–13,500。留空表示不設定。</p>
          <div className="grid grid-cols-2 gap-x-3 gap-y-2">
            {CATEGORIES.map((c) => (
              <label key={c.value} className="flex items-center gap-2 rounded-lg border border-ink/12 bg-paper px-3 py-1.5 focus-within:border-olive">
                <span className="w-[4.5em] shrink-0 text-[0.8125rem] text-ink/80">{c.label}</span>
                <input
                  inputMode="numeric"
                  value={val('shared', c.value)}
                  onChange={(e) => setVal('shared', c.value, e.target.value)}
                  placeholder="—"
                  className="w-full min-w-0 bg-transparent py-1 text-right placeholder:text-ink/45 focus:outline-none"
                  aria-label={`${c.label} 預算`}
                />
              </label>
            ))}
          </div>
        </div>

        <Field
          label="我的個人 · 每月預算"
          inputMode="numeric"
          value={val('personal', null)}
          onChange={(e) => setVal('personal', null, e.target.value)}
          placeholder="選填"
          hint="只有你看得到。"
        />

        {err && (
          <p className="rounded-lg bg-clay/5 px-3 py-2 text-sm text-clay" role="alert">
            {err}
          </p>
        )}
      </form>
    </Modal>
  )
}
