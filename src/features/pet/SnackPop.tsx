import { useEffect, useRef } from 'react'
import { catPeek } from './catArt'
import { FishIcon } from './Kiwi'
import { usePet } from './PetProvider'

const FACE = { __html: catPeek() }

/** 做完一件事：Kiwi 從卡片後面探頭，「獲得小魚餅乾」。連續做好幾件會加在一起 */
export function SnackPop({ n, onDone, onOpen }: { n: number; onDone: () => void; onOpen: () => void }) {
  const { name } = usePet()
  const done = useRef(onDone)
  done.current = onDone
  useEffect(() => {
    const t = window.setTimeout(() => done.current(), 2600)
    return () => window.clearTimeout(t)
  }, [])
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(76px+env(safe-area-inset-top))] z-[65] flex justify-center px-4" role="status">
      <button type="button" onClick={onOpen} className="kiwi-pop pointer-events-auto relative mt-9">
        <span className="kiwi kiwi-pop-face" data-mood="glad" dangerouslySetInnerHTML={FACE} aria-hidden />
        <span className="relative flex items-center gap-2.5 rounded-full border border-ink/10 bg-cream py-2.5 pl-4 pr-5 shadow-lg shadow-ink/15">
          <FishIcon className="w-8" />
          <span className="text-left text-[0.9375rem] font-medium">
            獲得 {n} 個小魚餅乾！
            <span className="sr-only">點一下去餵{name}</span>
          </span>
        </span>
      </button>
    </div>
  )
}
