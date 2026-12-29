import { useEffect, useRef, type ReactNode } from 'react'
import { startCat, type CatLife } from './catLife'
import { FishIcon, KiwiBody, isNight } from './Kiwi'
import { usePet } from './PetProvider'
import { YarnIcon } from './RoomScene'

/** 首頁：在「今日料理」卡片的上緣走來走去。點牠打開牠的家。
 *  bubble：頭上的泡泡，跟著牠走；pulse 變了（傳話、收到話）就開心跳一下 */
export function HomeCat({ bubble, pulse = 0 }: { bubble?: ReactNode; pulse?: number }) {
  const { pet, show, fat, name, snacks, openRoom, roomOpen } = usePet()
  const stage = useRef<HTMLDivElement>(null)
  const life = useRef<CatLife | null>(null)
  const on = show !== 'off' && !roomOpen
  useEffect(() => {
    if (!on || !stage.current) return
    const l = startCat(stage.current, { night: isNight, maxX: 0.98, moves: { walk: 4, sit: 2.5, ball: 1.5, nap: 1.2, stretch: 1.2, roll: 1.2, knead: 1, blink: 1, box: 1, puff: 0.4 } })
    life.current = l
    return () => {
      l.destroy()
      life.current = null
    }
  }, [on])
  // 有新的點心，開心跳一下（剛打開 App 讀到的不算）
  const earned = pet?.earned ?? null
  const before = useRef(earned)
  useEffect(() => {
    if (earned !== null && before.current !== null && earned > before.current) life.current?.cheer()
    before.current = earned
  }, [earned])

  const told = useRef(pulse)
  useEffect(() => {
    if (pulse !== told.current) life.current?.cheer()
    told.current = pulse
  }, [pulse])

  if (show === 'off') return null
  return (
    <div className="pointer-events-none absolute inset-x-3 bottom-full h-[70px]">
      {on && (
        <div ref={stage} className="kiwi kiwi-out absolute inset-y-0 left-0 right-16 [container-type:inline-size]" style={{ ['--cw' as string]: '84px' }}>
          <span data-cat="ball" className="kiwi-ball" aria-hidden>
            <YarnIcon className="size-full" />
          </span>
          <div data-cat="walker" className="kiwi-walker">
            <button type="button" data-cat="body" data-pose="sit" onClick={openRoom} className="kiwi-body pointer-events-auto" aria-label={`打開${name}的家`}>
              <KiwiBody fat={fat} />
            </button>
            {bubble}
          </div>
        </div>
      )}
      {snacks > 0 && (
        <button type="button" onClick={openRoom} className="pointer-events-auto absolute bottom-2 right-0 flex min-h-9 items-center gap-1 rounded-full bg-paper px-2.5 text-sm font-medium tabular-nums" aria-label={`有 ${snacks} 個小魚餅乾，去餵${name}`}>
          <FishIcon className="w-6" /> {snacks}
        </button>
      )}
    </div>
  )
}
