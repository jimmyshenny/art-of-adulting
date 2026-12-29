import { useEffect, useRef, useState } from 'react'
import { KiwiBody, isNight } from './Kiwi'
import { usePet } from './PetProvider'

type Act = { pose: string; mood: string; x: number; ms: number; left: boolean; puff: boolean }
const OUT = -0.35

/** 其他頁：偶爾從畫面外走進來，在下方工具列上（平板橫放和電腦是畫面最下面）散步、坐一下或睡一下，再走出去 */
export function NavCat({ active }: { active: boolean }) {
  const { show, fat, name, openRoom, roomOpen } = usePet()
  const lane = useRef<HTMLDivElement>(null)
  const [act, setAct] = useState<Act | null>(null)
  const on = active && show === 'all' && !roomOpen

  useEffect(() => {
    if (!on || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    let t = 0
    const wait = (fn: () => void, ms: number) => (t = window.setTimeout(fn, ms))
    // 正在打字、開著視窗、或看不到工具列時，不出來打擾
    const quiet = () => document.hidden || !lane.current?.offsetParent || !!document.querySelector('[role=dialog]') || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '')
    const again = () => {
      setAct(null)
      wait(visit, 45000 + Math.random() * 60000)
    }
    function visit() {
      if (quiet()) return wait(visit, 8000)
      const w = lane.current!.clientWidth
      const fromLeft = Math.random() < 0.5
      const start = fromLeft ? OUT : 1 - OUT
      const stop = 0.15 + Math.random() * 0.7
      const end = fromLeft ? 1 - OUT : OUT
      const time = (a: number, b: number) => (Math.abs(b - a) * w) / 0.05
      const puff = Math.random() < 0.12
      const go = (from: number, to: number, then: () => void) => {
        setAct({ pose: 'walk', mood: 'idle', x: from, ms: 0, left: to < from, puff: false })
        wait(() => {
          setAct({ pose: 'walk', mood: 'idle', x: to, ms: time(from, to), left: to < from, puff: false })
          wait(then, time(from, to))
        }, 60)
      }
      go(start, stop, () => {
        const r = Math.random()
        const [pose, mood, ms] = isNight() || r < 0.3 ? ['sleep', 'sleep', 9000] : r < 0.5 ? ['roll', 'glad', 3000] : r < 0.65 ? ['stretch', 'idle', 2400] : r < 0.8 ? ['knead', 'glad', 3200] : ['sit', 'idle', 3500]
        setAct({ pose: pose as string, mood: mood as string, x: stop, ms: 0, left: end < stop, puff })
        wait(() => go(stop, end, again), ms as number)
      })
    }
    wait(visit, 7000 + Math.random() * 12000)
    return () => {
      window.clearTimeout(t)
      setAct(null)
    }
  }, [on])

  return (
    <div ref={lane} className="pointer-events-none absolute inset-x-0 bottom-full h-16 overflow-hidden [container-type:inline-size]">
      {on && act && (
        <div className={`kiwi kiwi-out absolute inset-0${act.puff ? ' puff r-puff' : ''}`} data-mood={act.mood} style={{ ['--cw' as string]: '68px' }}>
          <div className="kiwi-walker" style={{ left: 0, translate: `calc((100cqw - var(--cw)) * ${act.x})`, transition: act.ms ? `translate ${act.ms}ms linear` : 'none' }}>
            <button type="button" data-pose={act.pose} onClick={openRoom} className={`kiwi-body pointer-events-auto${act.left ? ' left' : ''}`} aria-label={`打開${name}的家`} tabIndex={-1}>
              <KiwiBody fat={fat} />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
