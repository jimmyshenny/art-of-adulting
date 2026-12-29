import { memo, useMemo } from 'react'
import { catPoses } from './catArt'

/** 貓咪本人。姿勢由 catLife 直接改 data-pose；memo 起來，React 重畫時才不會蓋掉 */
export const KiwiBody = memo(function KiwiBody({ fat }: { fat: number }) {
  const html = useMemo(() => ({ __html: catPoses(fat) }), [fat])
  return <span className="kiwi-poses" dangerouslySetInnerHTML={html} />
})

export function FishIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 28" className={className} aria-hidden>
      <path d="M4 14C12 3 21 3 27 14 21 25 12 25 4 14Zm22 0 10-8v16Z" fill="#DDA56C" stroke="#A8713C" strokeWidth="2.200" strokeLinejoin="round" />
      <circle cx="10.500" cy="12.500" r="1.900" fill="#7A4F2A" />
      <path d="M17 8.500q3 5.500 0 11" fill="none" stroke="#A8713C" strokeWidth="1.800" strokeLinecap="round" />
    </svg>
  )
}

/** 晚上 10 點到早上 6 點 */
export const isNight = () => {
  const h = new Date().getHours()
  return h >= 22 || h < 6
}
