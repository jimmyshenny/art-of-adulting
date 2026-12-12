import { useEffect, useRef, useState } from 'react'
import { Loader2, Search, X } from 'lucide-react'
import { useHousehold } from '../context/HouseholdContext'
import { cleanQuery, searchAll, type SearchHit } from '../lib/search'

/** 把關鍵字標出來 */
function Mark({ text, q }: { text: string; q: string }) {
  if (!q) return <>{text}</>
  const i = text.toLowerCase().indexOf(q.toLowerCase())
  if (i < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded-sm bg-olive/15 px-0.5 text-ink">{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  )
}

export function SearchDialog({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (hit: SearchHit) => void }) {
  const { household } = useHousehold()
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<SearchHit[] | null>(null)
  const [loading, setLoading] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const seq = useRef(0)

  useEffect(() => {
    if (!open) return
    setQ('')
    setHits(null)
    window.setTimeout(() => input.current?.focus(), 50)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])

  // 停止輸入 0.3 秒後才搜尋
  useEffect(() => {
    if (!open || !household) return
    const clean = cleanQuery(q)
    if (!clean) {
      setHits(null)
      setLoading(false)
      return
    }
    setLoading(true)
    const my = ++seq.current
    const t = window.setTimeout(async () => {
      const r = await searchAll(household.id, clean).catch(() => [])
      if (my === seq.current) {
        setHits(r)
        setLoading(false)
      }
    }, 300)
    return () => window.clearTimeout(t)
  }, [q, open, household])

  if (!open) return null
  const clean = cleanQuery(q)
  const groups: [string, SearchHit[]][] = []
  for (const h of hits ?? []) {
    const g = groups.find((x) => x[0] === h.group)
    if (g) g[1].push(h)
    else groups.push([h.group, [h]])
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-cream sm:items-center sm:bg-black/45 sm:p-6 sm:pt-[10vh]" role="dialog" aria-modal="true" aria-label="搜尋">
      <div className="pt-safe flex h-full w-full flex-col bg-cream sm:h-auto sm:max-h-[75vh] sm:max-w-xl sm:rounded-2xl sm:shadow-2xl">
        <div className="flex items-center gap-2 border-b hairline px-4 py-3">
          <Search className="size-5 shrink-0 text-ink/55" aria-hidden />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="搜尋待辦、支出、筆記、食譜、保單…"
            className="min-w-0 flex-1 bg-transparent py-2 text-[1.0625rem] placeholder:text-ink/45 focus:outline-none"
            aria-label="搜尋"
            enterKeyHint="search"
          />
          {loading && <Loader2 className="size-4 animate-spin text-ink/50" aria-hidden />}
          <button type="button" onClick={onClose} className="grid size-10 place-items-center rounded-full text-ink/65 hover:bg-ink/5" aria-label="關閉搜尋">
            <X className="size-5" />
          </button>
        </div>

        <div className="pb-safe flex-1 overflow-y-auto px-4 py-3">
          {!clean ? (
            <p className="py-6 text-center text-sm text-ink/60">輸入關鍵字，例如「保險」「全聯」「耐心」</p>
          ) : hits === null ? null : hits.length === 0 ? (
            <p className="py-6 text-center text-sm text-ink/60">找不到「{clean}」相關的資料</p>
          ) : (
            <div className="space-y-5">
              {groups.map(([g, list]) => (
                <section key={g}>
                  <p className="eyebrow mb-1">
                    {g} · {list.length}
                  </p>
                  <ul className="divide-y divide-ink/10">
                    {list.map((h) => (
                      <li key={h.id}>
                        <button type="button" onClick={() => onPick(h)} className="block w-full py-2.5 text-left hover:bg-ink/3">
                          <p className="text-[0.9375rem] font-medium">
                            <Mark text={h.title} q={clean} />
                          </p>
                          {h.snippet && h.snippet !== h.title && (
                            <p className="mt-0.5 line-clamp-2 text-sm text-ink/70">
                              <Mark text={h.snippet} q={clean} />
                            </p>
                          )}
                          {h.meta && <p className="mt-0.5 text-xs text-ink/55">{h.meta}</p>}
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
              <p className="text-xs text-ink/50">每一類最多顯示 8 筆。另一半的個人資料不會出現在搜尋結果裡。</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
