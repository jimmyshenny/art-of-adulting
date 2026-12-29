import { useEffect, useRef, useState } from 'react'
import { spaced } from '../pet/lines'
import { useMessages, type Message } from './MessagesProvider'

const DAY = 86400000
/** 一次有好幾句時，每句至少看這麼久才換下一句 */
const DWELL = 5000

export interface Note {
  /** 換一句時泡泡重新冒一次 */
  key: string
  text: string
  /** 沒有新的話：淡淡的邀請 */
  quiet: boolean
  setVisible: (v: boolean) => void
}

/** 貓咪頭上的泡泡現在要放哪一句。對方有好幾句沒看過時，從最早的開始一句一句冒 */
export function useNote(): Note | null {
  const { items, ready, me, partner, markSeen, setOnScreen } = useMessages()
  const [visible, setVisible] = useState(false)
  const [curId, setCurId] = useState<string | null>(null)
  const since = useRef(0)

  const theirs = items.filter((m) => m.author_id !== me)
  let i = theirs.findIndex((m) => m.id === curId)
  if (i < 0) i = theirs.findIndex((m) => !m.seen_at)
  if (i < 0) i = theirs.length - 1
  const cur: Message | undefined = theirs[i]
  const nextId = theirs[i + 1]?.id
  const id = cur?.id ?? null
  useEffect(() => {
    setCurId(id)
    since.current = Date.now()
  }, [id])

  useEffect(() => setOnScreen(visible), [visible, setOnScreen])
  // 真的在畫面上才算看過
  const unread = !!cur && !cur.seen_at
  useEffect(() => {
    if (!visible || !unread || !id) return
    const t = window.setTimeout(() => markSeen([id]), 900)
    return () => window.clearTimeout(t)
  }, [visible, unread, id, markSeen])
  useEffect(() => {
    if (!visible || !nextId) return
    const t = window.setTimeout(() => setCurId(nextId), Math.max(0, DWELL - (Date.now() - since.current)))
    return () => window.clearTimeout(t)
  }, [visible, nextId, id])

  if (!partner) return null
  if (ready === false) return { key: 'off', text: '泡泡還沒開通', quiet: true, setVisible }
  // 看過一天以後就收起來，變回小小的邀請
  const old = !!cur && !!cur.seen_at && Date.now() - Math.max(Date.parse(cur.created_at), Date.parse(cur.seen_at)) > DAY
  if (!cur || old) return { key: 'quiet', text: spaced(`跟${partner}說…`), quiet: true, setVisible }
  return { key: cur.id, text: cur.body, quiet: false, setVisible }
}

const TEXT = 'max-w-[13.5rem] break-words px-6 pb-3.5 pt-3 text-center text-[0.875rem] font-medium leading-snug text-balance'

/** 雲朵。follow：跟著貓咪，走路時收起來、停下來再冒出來 */
export function NoteCloud({ note, onOpen, follow = false }: { note: Note; onOpen: () => void; follow?: boolean }) {
  const el = useRef<HTMLButtonElement>(null)
  const { setVisible } = note
  useEffect(() => {
    if (!el.current) return
    let inView = false
    const update = () => setVisible(inView && !document.hidden)
    const io = new IntersectionObserver(
      ([e]) => {
        inView = e.isIntersecting
        update()
      },
      { threshold: 0.7 },
    )
    io.observe(el.current)
    document.addEventListener('visibilitychange', update)
    return () => {
      io.disconnect()
      document.removeEventListener('visibilitychange', update)
      setVisible(false)
    }
  }, [setVisible])
  return (
    <>
      {follow && <span className="note-dot note-dot-1" aria-hidden />}
      {follow && <span className="note-dot note-dot-2" aria-hidden />}
      <button ref={el} type="button" onClick={onOpen} data-tour="notes" aria-label={note.quiet ? note.text : `貓咪傳話：${note.text}`} className={follow ? 'note-cloud note-follow pointer-events-auto' : 'note-cloud relative block'}>
        <span key={note.key} className="note-puff relative block">
          <svg viewBox="4 1 192 92" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden>
            <path
              d="M35 80A21 21 0 0 1 18 44A24 24 0 0 1 49 17A33 30 0 0 1 104 12A29 26 0 0 1 154 21A23 22 0 0 1 183 46A20 20 0 0 1 166 80A28 18 0 0 1 122 84A29 16 0 0 1 77 84A28 18 0 0 1 35 80Z"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <span className={`relative block ${TEXT}${note.quiet ? ' text-ink/65' : ''}`}>{note.text}</span>
        </span>
      </button>
    </>
  )
}

/** 看不見的分身：句子長短不同時，幫泡泡留剛好的位置 */
export const NoteSpace = ({ text }: { text: string }) => (
  <div className="invisible flex" aria-hidden>
    <span className={TEXT}>{text}</span>
  </div>
)
