import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Pencil, Phone, Plus, Trash2 } from 'lucide-react'
import { Button, ErrorState, Field, LoadingBlock, Modal, SectionHeader, TextArea, cx } from '../../components/ui'
import { useToast } from '../../components/Toast'
import { useHousehold } from '../../context/HouseholdContext'
import { supabase } from '../../lib/supabase'
import { toMessage } from '../../lib/errors'
import { INFO_COLUMNS, INFO_KINDS, untilText, type HouseholdInfo, type InfoInput, type InfoKind } from '../../lib/householdInfo'
import { useRealtime } from './useLife'

const slash = (iso: string) => iso.replace(/-/g, '/')

export function useHouseholdInfo(householdId: string | undefined) {
  const [items, setItems] = useState<HouseholdInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  /** 資料庫還沒有這張表（phase17 還沒跑） */
  const [missing, setMissing] = useState(false)

  const load = useCallback(async () => {
    if (!householdId) return
    const { data, error } = await supabase.from('household_info').select(INFO_COLUMNS).eq('household_id', householdId).order('end_date', { ascending: true, nullsFirst: false }).order('title')
    const gone = !!error && /does not exist|Could not find the table|schema cache/i.test(error.message)
    setMissing(gone)
    setError(error && !gone ? toMessage(error) : null)
    if (!error) setItems((data ?? []) as HouseholdInfo[])
    setLoading(false)
  }, [householdId])
  useEffect(() => {
    void load()
  }, [load])
  useRealtime('household_info', missing ? undefined : householdId, load)

  const save = useCallback(
    async (id: string | null, input: InfoInput) => {
      const { kind, ...patch } = input
      const res = id
        ? await supabase.from('household_info').update(patch).eq('id', id)
        : await supabase.from('household_info').insert({ ...patch, kind, household_id: householdId })
      if (res.error) throw res.error
      await load()
    },
    [householdId, load],
  )
  const remove = useCallback(
    async (id: string) => {
      const { error } = await supabase.from('household_info').delete().eq('id', id)
      if (error) throw error
      await load()
    },
    [load],
  )
  return { items, loading, error, missing, reload: load, save, remove }
}
type InfoApi = ReturnType<typeof useHouseholdInfo>

function InfoForm({ kind, item, api, onClose }: { kind: InfoKind; item: HouseholdInfo | null; api: InfoApi; onClose: () => void }) {
  const toast = useToast()
  const k = INFO_KINDS.find((x) => x.value === kind)!
  const [title, setTitle] = useState(item?.title ?? '')
  const [model, setModel] = useState(item?.model ?? '')
  const [store, setStore] = useState(item?.store ?? '')
  const [phone, setPhone] = useState(item?.phone ?? '')
  const [start, setStart] = useState(item?.start_date ?? '')
  const [end, setEnd] = useState(item?.end_date ?? '')
  const [notes, setNotes] = useState(item?.notes ?? '')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) return setErr('請填名稱。')
    if (kind === 'date' && !end) return setErr('請選日期。')
    if (start && end && end < start) return setErr('保固到期日要在購買日之後。')
    const t = (s: string) => s.trim() || null
    setBusy(true)
    setErr(null)
    try {
      await api.save(item?.id ?? null, { kind, title: title.trim(), model: t(model), store: t(store), phone: t(phone), start_date: start || null, end_date: end || null, notes: t(notes) })
      toast(item ? '已更新' : '已新增')
      onClose()
    } catch (e2) {
      setErr(toMessage(e2))
    } finally {
      setBusy(false)
    }
  }

  async function del() {
    if (!item) return
    if (!asking) return setAsking(true)
    setBusy(true)
    try {
      await api.remove(item.id)
      toast(`已刪除「${item.title}」`)
      onClose()
    } catch (e2) {
      setErr(toMessage(e2))
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={() => !busy && onClose()}
      eyebrow={k.en}
      title={`${item ? '編輯' : '新增'}${k.label}`}
      footer={
        <div className="flex items-center gap-2">
          {item && (
            <Button variant="ghost" className="mr-auto px-3 text-clay hover:bg-clay/10" onClick={() => void del()} disabled={busy}>
              <Trash2 className="size-4" /> {asking ? '確定刪除？' : '刪除'}
            </Button>
          )}
          <Button variant="secondary" className={item ? '' : 'ml-auto'} onClick={onClose} disabled={busy}>
            取消
          </Button>
          <Button type="submit" form="info-form" loading={busy}>
            儲存
          </Button>
        </div>
      }
    >
      <form id="info-form" onSubmit={(e) => void submit(e)} className="space-y-4" noValidate>
        <Field label="名稱" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder={k.titlePlaceholder} />
        {kind === 'appliance' && (
          <>
            <Field label="品牌、型號（選填）" value={model} onChange={(e) => setModel(e.target.value)} maxLength={80} placeholder="例如：日立 RAS-28NJP" />
            <div className="grid grid-cols-2 gap-3">
              <Field label="購買日（選填）" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
              <Field label="保固到（選填）" type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
            </div>
            <Field label="在哪裡買的（選填）" value={store} onChange={(e) => setStore(e.target.value)} maxLength={80} placeholder="例如：全國電子 中壢店" />
          </>
        )}
        {kind === 'date' && <Field label="日期" type="date" value={end} onChange={(e) => setEnd(e.target.value)} hint="30 天內會出現在首頁。" />}
        {kind !== 'date' && <Field label={kind === 'appliance' ? '客服電話（選填）' : '電話'} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={40} placeholder="0912-345-678" />}
        <TextArea label="備註（選填）" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder={kind === 'appliance' ? '例如：保固書放在玄關抽屜' : kind === 'contact' ? '例如：週日不接電話' : '例如：要提前兩個月通知房東'} />
        <p className="text-xs text-ink/60">請不要寫身分證、護照號碼或密碼。</p>
        {err && (
          <p role="alert" className="text-sm text-clay">
            {err}
          </p>
        )}
      </form>
    </Modal>
  )
}

export function InfoTab() {
  const { household } = useHousehold()
  const api = useHouseholdInfo(household?.id)
  const [form, setForm] = useState<{ kind: InfoKind; item: HouseholdInfo | null } | null>(null)

  if (api.loading) return <LoadingBlock />
  if (api.error) return <ErrorState message={api.error} onRetry={() => void api.reload()} />
  if (api.missing) return <p className="rounded-lg bg-paper px-4 py-3 text-sm text-ink/75">這個功能要先到 Supabase 執行最新的 SQL，才能使用。</p>

  return (
    <div className="space-y-9">
      {INFO_KINDS.map((k) => {
        const list = api.items.filter((i) => i.kind === k.value)
        return (
          <section key={k.value} aria-label={k.label}>
            <SectionHeader
              eyebrow={k.en}
              title={k.label}
              action={
                <Button variant="ghost" className="min-h-9 px-3" onClick={() => setForm({ kind: k.value, item: null })} aria-label={`新增${k.label}`}>
                  <Plus className="size-4" /> 新增
                </Button>
              }
            />
            {list.length === 0 ? (
              <p className="text-sm text-ink/60">{k.empty}</p>
            ) : (
              <ul className="-mt-2 divide-y divide-ink/10">
                {list.map((i) => {
                  const u = i.end_date ? untilText(i.end_date) : null
                  const tel = i.phone?.replace(/[^\d+#*,]/g, '')
                  return (
                    <li key={i.id} data-hit={`household_info:${i.id}`} className="flex items-center gap-2 py-3">
                      <button type="button" onClick={() => setForm({ kind: k.value, item: i })} className="min-w-0 flex-1 text-left" aria-label={`編輯「${i.title}」`}>
                        <p className="text-[0.9375rem] font-medium">{i.title}</p>
                        {u && (
                          <p className="mt-0.5 text-sm text-ink/75">
                            {k.value === 'appliance' ? '保固到 ' : ''}
                            {slash(i.end_date!)} · <span className={cx(u.tone === 'late' && 'text-clay', u.tone === 'soon' && 'font-medium text-olive')}>{u.text}</span>
                          </p>
                        )}
                        {[i.model, i.store, i.start_date && `${slash(i.start_date)} 買`].some(Boolean) && (
                          <p className="mt-0.5 text-xs text-ink/65">{[i.model, i.store, i.start_date && `${slash(i.start_date)} 買`].filter(Boolean).join(' · ')}</p>
                        )}
                        {i.phone && <p className="mt-0.5 text-sm tabular-nums text-ink/75">{i.phone}</p>}
                        {i.notes && <p className="mt-0.5 whitespace-pre-line text-xs text-ink/65">{i.notes}</p>}
                      </button>
                      {tel ? (
                        <a href={`tel:${tel}`} className="grid size-11 shrink-0 place-items-center rounded-full border border-ink/15 bg-paper text-olive" aria-label={`打電話給${i.title}`}>
                          <Phone className="size-4" />
                        </a>
                      ) : (
                        <Pencil className="mr-3 size-3.5 shrink-0 text-ink/35" aria-hidden />
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        )
      })}
      {form && <InfoForm key={form.item?.id ?? form.kind} kind={form.kind} item={form.item} api={api} onClose={() => setForm(null)} />}
    </div>
  )
}
