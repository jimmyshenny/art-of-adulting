import { useEffect, useState, type FormEvent } from 'react'
import { Lock, Trash2, Users } from 'lucide-react'
import { Button, ConfirmDialog, Field, Modal, Segmented, cx } from '../../components/ui'
import { useToast } from '../../components/Toast'
import { useAuth } from '../../context/AuthContext'
import { useHousehold } from '../../context/HouseholdContext'
import { toMessage } from '../../lib/errors'
import { ACCOUNT_KINDS, looksLikeNumber, type Account, type AccountKind } from '../../lib/accounts'
import type { Visibility } from '../../lib/types'
import type { MoneyApi } from './useMoney'

/** 計入餘額／不計入餘額 */
export function InTotal({ value, onChange, disabled }: { value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <Segmented<'yes' | 'no'>
      label="要不要算進餘額"
      value={value ? 'yes' : 'no'}
      onChange={(v) => onChange(v === 'yes')}
      disabled={disabled}
      options={[
        { value: 'yes', label: '計入餘額' },
        { value: 'no', label: '不計入餘額' },
      ]}
    />
  )
}

export interface AccountStart {
  name?: string
  kind?: AccountKind
}

/** 輸入的金額：可以是 0 或負的；空白當 0 */
function readBalance(s: string): number | null {
  const t = s.replace(/[,\s]/g, '').replace(/[−－]/g, '-')
  if (!t) return 0
  const n = Number(t)
  return Number.isFinite(n) && Math.abs(n) <= 100_000_000 ? Math.round(n) : null
}

export function AccountForm({ open, account, start, api, onClose }: { open: boolean; account: Account | null; start?: AccountStart; api: MoneyApi; onClose: () => void }) {
  const toast = useToast()
  const { user } = useAuth()
  const { members } = useHousehold()
  const me = user?.id ?? ''
  const [name, setName] = useState('')
  const [kind, setKind] = useState<AccountKind>('bank')
  const [visibility, setVisibility] = useState<Visibility>('shared')
  /** 誰的帳戶；空白＝共用 */
  const [holder, setHolder] = useState('')
  const [balance, setBalance] = useState('')
  const [inTotal, setInTotal] = useState(true)
  const [archived, setArchived] = useState(false)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [confirmDel, setConfirmDel] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(account?.name ?? start?.name ?? '')
    setKind(account?.kind ?? start?.kind ?? 'bank')
    setVisibility(account?.visibility ?? 'shared')
    setHolder(account?.holder_id ?? '')
    setBalance('')
    setInTotal(account?.in_total ?? true)
    setArchived(account?.is_archived ?? false)
    setErr(null)
  }, [open, account]) // eslint-disable-line react-hooks/exhaustive-deps

  async function submit(e: FormEvent) {
    e.preventDefault()
    const n = name.trim()
    if (!n) return setErr('請輸入名稱。')
    if (looksLikeNumber(n)) return setErr('名稱裡的數字太長，看起來像帳號或卡號。為了安全，寫名稱就好。')
    const typed = readBalance(balance)
    if (typed === null) return setErr('金額請填數字。')
    const now = kind === 'card' ? -typed : typed // 信用卡填「還沒繳多少」，存成負的
    setSaving(true)
    setErr(null)
    try {
      if (account) {
        await api.updateAccount(account.id, { ...(account.visibility === 'shared' ? { holder_id: holder || null } : {}), name: n, kind, in_total: inTotal, is_archived: archived })
        toast('已儲存變更')
      } else {
        await api.addAccount({ name: n, kind, visibility: holder === me ? visibility : 'shared', holder_id: holder || null, opening_balance: now, in_total: inTotal, is_archived: false })
        toast(`「${n}」加進資產庫了`)
      }
      onClose()
    } catch (e2) {
      setErr(toMessage(e2))
    } finally {
      setSaving(false)
    }
  }

  async function doDelete() {
    if (!account) return
    setSaving(true)
    try {
      await api.removeAccount(account.id)
      toast('已刪除')
      setConfirmDel(false)
      onClose()
    } catch (e) {
      setConfirmDel(false)
      setErr(toMessage(e))
    } finally {
      setSaving(false)
    }
  }

  const check = (label: string, note: string, checked: boolean, onChange: (v: boolean) => void) => (
    <label className="flex min-h-11 cursor-pointer items-start gap-3">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 size-5 accent-olive" />
      <span>
        <span className="block text-[0.9375rem]">{label}</span>
        <span className="block text-xs text-ink/70">{note}</span>
      </span>
    </label>
  )

  return (
    <>
      <Modal
        open={open && !confirmDel}
        onClose={onClose}
        eyebrow={account ? 'Edit account' : 'New account'}
        title={account ? '編輯帳戶' : '新增帳戶'}
        footer={
          <div className="flex items-center justify-between gap-2">
            {account ? (
              <Button variant="ghost" className="px-3 text-clay hover:bg-clay/10" onClick={() => setConfirmDel(true)}>
                <Trash2 className="size-4" /> 刪除
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button variant="secondary" onClick={onClose} disabled={saving}>
                取消
              </Button>
              <Button type="submit" form="account-form" loading={saving}>
                儲存
              </Button>
            </div>
          </div>
        }
      >
        <form id="account-form" onSubmit={submit} className="space-y-5" noValidate>
          <div>
            <p className="mb-2 text-sm font-medium text-ink/80">種類</p>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="種類">
              {ACCOUNT_KINDS.map((k) => (
                <button key={k.value} type="button" onClick={() => setKind(k.value)} aria-pressed={kind === k.value} className={cx('min-h-9 rounded-full border px-3.5 text-[0.8125rem]', kind === k.value ? 'border-olive bg-olive text-cream' : 'border-ink/15 bg-paper text-ink/80')}>
                  {k.label}
                </button>
              ))}
            </div>
          </div>
          <Field label="名稱" value={name} onChange={(e) => setName(e.target.value)} maxLength={20} placeholder={`例如：${ACCOUNT_KINDS.find((k) => k.value === kind)?.example}`} hint="寫名稱就好，不要放帳號或卡號。" />
          {!account && <Field
            label={kind === 'card' ? '現在還沒繳的卡費（NT$）' : '現在裡面有多少（NT$）'}
            inputMode="decimal"
            value={balance}
            onChange={(e) => setBalance(e.target.value.replace(/[^\d,.\-−－]/g, ''))}
            placeholder="0"
            hint="之後記帳會自動加減，不用再改。"
          />}
          {account?.visibility === 'personal' ? (
            <p className="flex items-center gap-1.5 text-sm text-ink/70">
              <Lock className="size-3.5" aria-hidden /> 我的帳戶，只有我看得到。
            </p>
          ) : (
            <div className="space-y-2">
              <p className="text-sm font-medium text-ink/80">誰的帳戶</p>
              <Segmented label="誰的帳戶" value={holder} onChange={setHolder} options={[{ value: '', label: '共用', icon: <Users className="size-3.5" /> }, ...members.map((m) => ({ value: m.user_id, label: m.display_name }))]} />
              {!account && holder === me && (
                <Segmented<Visibility>
                  label="誰看得到"
                  value={visibility}
                  onChange={setVisibility}
                  options={[
                    { value: 'shared', label: '兩個人都看得到' },
                    { value: 'personal', label: '只有我看得到', icon: <Lock className="size-3.5" /> },
                  ]}
                />
              )}
              <p className="text-xs text-ink/65">
                {!account && holder === me && visibility === 'personal' ? '另一半看不到這個帳戶和餘額。新增後就不能改。' : `兩個人都看得到餘額，也都可以用它記帳。${!account && holder === me ? '新增後就不能改成只有我看得到。' : ''}`}
              </p>
            </div>
          )}
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-ink/80">要不要算進餘額</p>
            <InTotal value={inTotal} onChange={setInTotal} />
            <p className="text-xs text-ink/65">定存、儲蓄險、代墊這種不能隨時用的錢，可以選「不計入」。</p>
          </div>
          {account && check('不再使用', '記帳時不會出現，以前的紀錄都留著。', archived, setArchived)}
          {err && (
            <p className="rounded-lg bg-clay/5 px-3 py-2 text-sm text-clay" role="alert">
              {err}
            </p>
          )}
        </form>
      </Modal>
      <ConfirmDialog open={confirmDel} title="刪除這個帳戶？" message={`「${account?.name ?? ''}」還沒有用過才能刪除。已經有紀錄的，請改勾「不再使用」。`} confirmLabel="刪除" danger loading={saving} onConfirm={doDelete} onCancel={() => setConfirmDel(false)} />
    </>
  )
}
