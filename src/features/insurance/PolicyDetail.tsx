import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Eye, EyeOff, FileText, ImageIcon, Lock, Pencil, Upload, X } from 'lucide-react'
import { Button, ConfirmDialog, Modal, cx } from '../../components/ui'
import { useToast } from '../../components/Toast'
import { useHousehold } from '../../context/HouseholdContext'
import { toMessage } from '../../lib/errors'
import { daysFromToday, formatDateTime, formatLong, parseISODate, relativeDue } from '../../lib/dates'
import { cycleLabel, money } from '../../lib/finance'
import { DOC_TYPES, REVIEW_KINDS, fileSize, maskNumber, policyTypeLabel, type Policy, type PolicyDocument, type ReviewKind } from '../../lib/insurance'
import { fetchPolicyNumber, useDocuments, useReview, type PoliciesApi } from './useInsurance'

function Row({ label, value }: { label: string; value: ReactNode }) {
  if (value === null || value === undefined || value === '') return null
  return (
    <div className="flex gap-4 border-b hairline py-2.5 text-[0.9375rem]">
      <dt className="w-24 shrink-0 text-ink/70">{label}</dt>
      <dd className="min-w-0 flex-1 whitespace-pre-line">{value}</dd>
    </div>
  )
}

export function PolicyDetail({ policy, api, onClose, onEdit }: { policy: Policy | null; api: PoliciesApi; onClose: () => void; onEdit: (p: Policy) => void }) {
  const { nameOf } = useHousehold()
  const toast = useToast()
  const docs = useDocuments(policy)
  const review = useReview(policy?.id ?? null)
  const [number, setNumber] = useState<string | null>(null)
  const [shown, setShown] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [kind, setKind] = useState<ReviewKind>('question')
  const [text, setText] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const [delDoc, setDelDoc] = useState<PolicyDocument | null>(null)
  const [deleting, setDeleting] = useState(false)

  if (!policy) return null
  const next = api.nextPayment(policy)

  async function toggleNumber() {
    if (shown) {
      setShown(false)
      return
    }
    try {
      const n = await fetchPolicyNumber(policy!.id)
      setNumber(n)
      setShown(true)
      window.setTimeout(() => setShown(false), 30000) // 30 秒後自動遮起來
    } catch (e) {
      toast(toMessage(e), 'error')
    }
  }

  async function upload(files: FileList | null) {
    if (!files?.length) return
    setUploading(true)
    try {
      for (const f of Array.from(files).slice(0, 5)) await docs.upload(f)
      toast('已上傳')
    } catch (e) {
      toast(toMessage(e), 'error')
    } finally {
      setUploading(false)
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  async function addReview(e: FormEvent) {
    e.preventDefault()
    const body = text.trim()
    if (!body) return
    try {
      await review.add(kind, body.slice(0, 300))
      setText('')
    } catch (err) {
      toast(toMessage(err), 'error')
    }
  }

  return (
    <Modal
      open={!!policy}
      onClose={() => {
        setShown(false)
        onClose()
      }}
      eyebrow={`${policyTypeLabel(policy.policy_type)} · ${policy.insured_id ? nameOf(policy.insured_id) : '全家'}`}
      title={`${policy.insurer} ${policy.name}`}
    >
      <div className="space-y-7">
        <div className="flex items-center justify-between text-sm">
          <span className="inline-flex items-center gap-1 text-ink/70">
            {policy.visibility === 'personal' && <Lock className="size-3.5" />}
            {policy.visibility === 'personal' ? '只有我看得到' : '共同'}
          </span>
          <button type="button" onClick={() => onEdit(policy)} className="inline-flex min-h-9 items-center gap-1 text-olive">
            <Pencil className="size-3.5" /> 編輯
          </button>
        </div>

        <dl>
          <Row label="保費" value={policy.premium != null ? `${money(policy.premium)}${policy.cycle ? ` · ${cycleLabel(policy.cycle)}` : ''}` : null} />
          <Row
            label="下次繳費"
            value={
              next
                ? `${formatLong(parseISODate(next))}${Math.abs(daysFromToday(next)) <= 14 ? `，${relativeDue(next)}` : ''}${policy.fixed_expense_id ? '\n已連動財務的固定支出' : ''}`
                : null
            }
          />
          <Row label="保額" value={policy.coverage_amount != null ? money(policy.coverage_amount) : null} />
          <Row label="要保人" value={policy.policyholder} />
          <Row
            label="保單號碼"
            value={
              <span className="flex items-center gap-2">
                <span className="font-mono tracking-wider">{shown ? number || '（未填）' : number ? maskNumber(number) : '••••••'}</span>
                <button type="button" onClick={() => void toggleNumber()} className="inline-flex min-h-8 items-center gap-1 text-sm text-olive">
                  {shown ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                  {shown ? '遮起來' : '顯示'}
                </button>
              </span>
            }
          />
          <Row label="生效日" value={policy.start_date ? formatLong(parseISODate(policy.start_date)) : null} />
          <Row label="到期日" value={policy.end_date ? formatLong(parseISODate(policy.end_date)) : null} />
          <Row label="保障摘要" value={policy.coverage_summary} />
          <Row label="業務員" value={policy.agent_contact} />
          <Row label="備註" value={policy.notes} />
        </dl>

        {/* 文件 */}
        <section>
          <div className="mb-2 flex items-center justify-between">
            <p className="eyebrow">Documents · 保單文件</p>
            <Button variant="secondary" className="min-h-9 px-3" loading={uploading} onClick={() => fileInput.current?.click()}>
              <Upload className="size-4" /> 上傳
            </Button>
            <input ref={fileInput} type="file" accept={Object.keys(DOC_TYPES).join(',')} multiple className="hidden" onChange={(e) => void upload(e.target.files)} />
          </div>
          {docs.error ? (
            <p className="text-sm text-clay">{docs.error}</p>
          ) : docs.docs.length === 0 ? (
            <p className="text-sm text-ink/65">還沒有上傳文件。可以上傳保單 PDF 或拍照（每個檔案 10 MB 以內）。</p>
          ) : (
            <ul className="divide-y divide-ink/10 border-y hairline">
              {docs.docs.map((d) => (
                <li key={d.id} className="flex items-center gap-3 py-2.5">
                  {d.mime_type === 'application/pdf' ? <FileText className="size-5 shrink-0 text-wood" /> : <ImageIcon className="size-5 shrink-0 text-wood" />}
                  <button type="button" onClick={() => void docs.open(d).catch((e) => toast(toMessage(e), 'error'))} className="min-w-0 flex-1 text-left">
                    <p className="truncate text-[0.9375rem] text-olive underline-offset-2 hover:underline">{d.file_name}</p>
                    <p className="text-xs text-ink/60">
                      {fileSize(d.size_bytes)} · {nameOf(d.uploaded_by)} · {formatDateTime(d.created_at)}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDelDoc(d)}
                    className="grid size-9 place-items-center rounded-full text-ink/50 hover:text-clay"
                    aria-label={`刪除 ${d.file_name}`}
                  >
                    <X className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-ink/60">檔案放在私人空間，沒有公開網址；每次開啟都會產生 1 分鐘內有效的連結。</p>
        </section>

        {/* 待確認事項 */}
        <section>
          <p className="eyebrow mb-2">Review · 待確認事項</p>
          {REVIEW_KINDS.map((k) => {
            const list = review.items.filter((i) => i.kind === k.value)
            if (!list.length) return null
            return (
              <div key={k.value} className="mb-3">
                <p className="mb-1 text-sm font-medium text-ink/80">{k.label}</p>
                <ul>
                  {list.map((i) => (
                    <li key={i.id} className="flex items-center gap-2.5 py-1.5">
                      <input type="checkbox" className="size-5 accent-olive" checked={i.is_resolved} onChange={() => void review.toggle(i).catch((e) => toast(toMessage(e), 'error'))} aria-label="已處理" />
                      <span className={cx('flex-1 text-[0.9375rem]', i.is_resolved && 'text-ink/55 line-through')}>{i.body}</span>
                      <button type="button" onClick={() => void review.remove(i.id).catch((e) => toast(toMessage(e), 'error'))} className="grid size-8 place-items-center text-ink/45 hover:text-clay" aria-label="刪除">
                        <X className="size-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
          <form onSubmit={addReview} className="mt-2 flex flex-wrap gap-2">
            <select value={kind} onChange={(e) => setKind(e.target.value as ReviewKind)} className="rounded-lg border border-ink/15 bg-paper px-2.5 py-2 focus:border-olive focus:outline-none" aria-label="類型">
              {REVIEW_KINDS.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </select>
            <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder="例如：住院理賠要附哪些文件？" className="min-w-0 flex-1 rounded-lg border border-ink/15 bg-paper px-3 py-2 focus:border-olive focus:outline-none" aria-label="內容" />
            <Button type="submit" className="min-h-10 px-4" disabled={!text.trim()}>
              加入
            </Button>
          </form>
        </section>

        <ConfirmDialog
          open={!!delDoc}
          title="刪除這個檔案？"
          message={`「${delDoc?.file_name ?? ''}」刪除後無法復原。`}
          confirmLabel="刪除"
          danger
          loading={deleting}
          onConfirm={() => {
            if (!delDoc) return
            setDeleting(true)
            docs
              .remove(delDoc)
              .then(() => {
                toast('已刪除檔案')
                setDelDoc(null)
              })
              .catch((e) => toast(toMessage(e), 'error'))
              .finally(() => setDeleting(false))
          }}
          onCancel={() => setDelDoc(null)}
        />

        <p className="text-xs leading-relaxed text-ink/60">這裡只負責整理與提醒，不判斷保障是否足夠或適合。實際保障內容請以保單條款為準，並和業務員或專業人員確認。</p>
      </div>
    </Modal>
  )
}
