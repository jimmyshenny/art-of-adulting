import { useEffect, useState, type FormEvent } from 'react'
import { Button, Modal } from '../../components/ui'
import { useToast } from '../../components/Toast'
import { toMessage } from '../../lib/errors'
import { todayISO } from '../../lib/dates'
import { calc } from '../../lib/calc'
import { money } from '../../lib/finance'
import type { Account } from '../../lib/accounts'
import { AccountPicker } from './AccountPicker'
import { AmountField } from './AmountField'
import { DateChip } from './DateChip'
import { Keypad } from './Keypad'
import type { MoneyApi } from './useMoney'

/** 調整餘額：讓某一天的餘額等於輸入的金額。差額可以從別的帳戶來，也可以不指定 */
export function AdjustForm({ account, api, onClose }: { account: Account | null; api: MoneyApi; onClose: () => void }) {
  const toast = useToast()
  const [date, setDate] = useState(todayISO)
  const [amount, setAmount] = useState('')
  const [source, setSource] = useState('')
  const [was, setWas] = useState<number | null>(null)
  const [pad, setPad] = useState(true)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const id = account?.id
  const card = account?.kind === 'card'
  // 信用卡看的是「還沒繳多少」
  const show = (n: number) => (card ? -n || 0 : n)

  useEffect(() => {
    if (!id) return
    setDate(todayISO())
    setAmount('')
    setSource('')
    setPad(true)
    setErr(null)
  }, [id])
  useEffect(() => {
    if (!id || !date) return
    let on = true
    setWas(null)
    api
      .balanceOn(id, date)
      .then((n) => on && setWas(n))
      .catch((e) => on && setErr(toMessage(e)))
    return () => {
      on = false
    }
  }, [id, date, account?.balance]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!account) return null
  const typed = amount ? calc(amount) : null
  const diff = typed === null || was === null ? null : show(typed) - was
  const others = api.accounts.filter((a) => !a.is_archived && a.id !== account.id)
  const from = others.find((a) => a.id === source)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (diff === null) return setErr('請輸入正確的餘額。')
    if (diff === 0) return setErr('和原本的一樣，不用調整。')
    if (Math.abs(diff) > 10_000_000) return setErr('一次最多調整 10,000,000 元。')
    setSaving(true)
    setErr(null)
    try {
      const other = source || null
      await api.addAdjust({ from_account: diff > 0 ? other : id!, to_account: diff > 0 ? id! : other, amount: Math.abs(diff), moved_on: date, description: '餘額調整' })
      toast(`「${account!.name}」調整好了`)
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
      eyebrow={account.name}
      title="調整餘額"
      footer={
        <>
          {err && (
            <p className="mb-2 rounded-lg bg-clay/8 px-3 py-2 text-sm text-clay" role="alert">
              {err}
            </p>
          )}
          {pad && <Keypad value={amount} onChange={setAmount} onHide={() => setPad(false)} />}
          <Button type="submit" form="adjust-form" className="w-full" loading={saving}>
            調整
          </Button>
        </>
      }
    >
      <form id="adjust-form" onSubmit={submit} className="space-y-5" noValidate>
        <div className="flex items-center justify-between gap-3">
          <DateChip value={date} onChange={(v) => v && setDate(v)} />
          <p className="text-sm text-ink/70">
            {card ? '原本未繳' : '原本'} <span className="font-medium tabular-nums text-ink">{was === null ? '…' : money(show(was))}</span>
          </p>
        </div>
        <AmountField id="adjust-amount" label={card ? '實際還沒繳的卡費' : '實際的餘額'} value={amount} onChange={setAmount} active={pad} onActive={() => setPad(true)} autoFocus />
        {others.length > 0 && <AccountPicker label="差額從哪個帳戶調整" accounts={others} value={source} onChange={setSource} none="不指定" />}
        <p className="text-xs leading-relaxed text-ink/65">
          {diff ? (
            <>
              「{account.name}」會{diff > 0 !== card ? '增加' : '減少'} {money(Math.abs(diff))}
              {from ? `，「${from.name}」${diff > 0 ? '扣掉' : '加上'}同樣的金額` : ''}。
            </>
          ) : (
            '和實際的對不起來時用這個。'
          )}
          會留下一筆「餘額調整」，不算支出或收入。
        </p>
      </form>
    </Modal>
  )
}
