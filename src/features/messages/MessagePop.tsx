import { useEffect, useRef } from 'react'
import { catPeek } from '../pet/catArt'
import { spaced } from '../pet/lines'
import { usePet } from '../pet/PetProvider'

const FACE = { __html: catPeek() }

/** 正在看別頁時收到留言：貓咪探頭說給你聽，點一下回首頁看 */
export function MessagePop({ from, body, onDone, onOpen }: { from: string; body: string; onDone: () => void; onOpen: () => void }) {
  const { show } = usePet()
  const done = useRef(onDone)
  done.current = onDone
  useEffect(() => {
    const t = window.setTimeout(() => done.current(), 6000)
    return () => window.clearTimeout(t)
  }, [])
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(76px+env(safe-area-inset-top))] z-[65] flex justify-center px-4" role="status">
      <button type="button" onClick={onOpen} className="kiwi-pop note-pop pointer-events-auto relative mt-9 max-w-sm">
        {show !== 'off' && <span className="kiwi kiwi-pop-face" data-mood="glad" dangerouslySetInnerHTML={FACE} aria-hidden />}
        <span className="note-bubble relative block rounded-2xl px-5 py-3 text-left shadow-lg shadow-ink/15">
          <span className="block text-xs text-ink/70">{spaced(`${from}說`)}</span>
          <span className="mt-0.5 line-clamp-3 whitespace-pre-line break-words font-medium">{body}</span>
        </span>
      </button>
    </div>
  )
}
