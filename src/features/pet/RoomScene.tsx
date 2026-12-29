import { memo } from 'react'

/** Kiwi 的家：窗邊小房間。晚上窗外會變成月亮和星星 */
export const RoomScene = memo(function RoomScene({ night }: { night: boolean }) {
  const c = night
    ? { wall: '#B9C7CF', floor: '#CDBFA9', line: '#DDD8CC', sky: '#3E5566', hill1: '#4F6B6B', hill2: '#41595A', frame: '#EFEAE0' }
    : { wall: '#DCE6EA', floor: '#E3D5BE', line: '#F7F3EA', sky: '#BFD8E2', hill1: '#A9C3AE', hill2: '#8FB097', frame: '#FFFDF8' }
  return (
    <svg viewBox="36 0 724 600" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full" aria-hidden>
      <rect y="-200" width="800" height="700" fill={c.wall} />
      <rect y="496" width="800" height="120" fill={c.floor} />
      <rect y="490" width="800" height="8" fill={c.line} />
      {/* 窗戶 */}
      <rect x="64" y="236" width="212" height="178" rx="14" fill={c.frame} />
      <rect x="77" y="249" width="186" height="152" rx="6" fill={c.sky} />
      {night ? (
        <g fill="#FBE9B7">
          <circle cx="222" cy="286" r="19" />
          <circle cx="231" cy="280" r="17" fill={c.sky} />
          <circle cx="110" cy="276" r="2.500" />
          <circle cx="146" cy="296" r="2" />
          <circle cx="186" cy="268" r="2.500" />
        </g>
      ) : (
        <>
          <circle cx="222" cy="288" r="20" fill="#FBE3A9" />
          <g className="kiwi-bird" fill="none" stroke="#5F7C89" strokeWidth="3.500" strokeLinecap="round" strokeLinejoin="round">
            <path d="M104 290q7-9 13 0 6-9 13 0" />
          </g>
        </>
      )}
      <path d="M77 372q46-42 93-12t93-24v65H77z" fill={c.hill1} />
      <path d="M77 386q62-26 186 0v15H77z" fill={c.hill2} />
      <path d="M170 249v152M77 322h186" stroke={c.frame} strokeWidth="8" />
      <rect x="50" y="412" width="240" height="14" rx="6" fill={c.line} />
      {/* 窗台的盆栽 */}
      <path d="M96 412v-15h38v15z" fill="#C98F6B" />
      <path d="M115 398c-4-23-21-27-27-25 2 14 12 23 27 25zm0 0c4-27 21-31 29-29-2 17-13 27-29 29zm0 0c-2-25 0-37 2-41 8 10 6 29-2 41z" fill="#6E947B" />
      {/* 貓跳台 */}
      <path d="M604 490V384" stroke="#B08A5E" strokeWidth="17" />
      <rect x="560" y="370" width="104" height="17" rx="8" fill="#EADFCB" />
      <rect x="644" y="424" width="78" height="15" rx="7" fill="#EADFCB" />
      <path d="M662 490v-52" stroke="#B08A5E" strokeWidth="12" />
      <path d="M596 402h16M596 417h16M596 432h16M596 447h16M596 462h16" stroke="#D9BF95" strokeWidth="5" strokeLinecap="round" />
      <rect x="558" y="486" width="184" height="14" rx="7" fill="#C9A877" />
      <path d="M574 387v27" stroke="#8FA9B4" strokeWidth="2.500" />
      <circle cx="574" cy="422" r="8.500" fill="#8FA9B4" />
      {/* 地毯和碗 */}
      <ellipse cx="398" cy="556" rx="250" ry="31" fill="#7F9CA9" />
      <ellipse cx="398" cy="555" rx="226" ry="24" fill="none" stroke="#C9D8DE" strokeWidth="4" strokeDasharray="14 10" />
      <path d="M78 540h88l-9 29q-2 6-10 6H97q-8 0-10-6z" fill="#637D89" />
      <ellipse cx="122" cy="540" rx="44" ry="9" fill="#4B626D" />
      <path d="M95 539q27-18 54 0z" fill="#C98F5E" />
      <path d="M113 558q9-8 17 0-8 8-17 0zm17 0 7-5v10z" fill="#EFE6D6" />
    </svg>
  )
})

export function YarnIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      <circle cx="20" cy="20" r="17" fill="#C9785A" />
      <path d="M6 14q14 4 28-2M4 22q16 6 32 0M8 31q12 0 24-3M12 6q-2 16 6 30M24 4q8 14 2 32" fill="none" stroke="#E9BBA6" strokeWidth="2.200" strokeLinecap="round" />
    </svg>
  )
}
export function WandIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      <path d="M5 36 24 13" stroke="#9A7750" strokeWidth="3.200" strokeLinecap="round" />
      <path d="M24 13c1-7 6-10 13-10 0 7-4 12-11 13Z" fill="#7F9CA9" />
      <path d="M24 13c5 1 8 5 8 11-5-1-9-4-8-11Z" fill="#E8B27C" />
      <path d="M24 13 34 5" stroke="#F8F5EF" strokeWidth="1.500" strokeLinecap="round" />
    </svg>
  )
}
export function BoxIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      <path d="M5 16h30l-2 19H7z" fill="#D9A26C" stroke="#8A5B38" strokeWidth="1.800" strokeLinejoin="round" />
      <path d="M5 16 1 23h6m28-7 4 7h-6M20 16v6" fill="#E8BC8B" stroke="#8A5B38" strokeWidth="1.800" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12 15c-1-6 0-10 2-10 2 0 3 2 4 3h4c1-1 2-3 4-3 2 0 3 4 2 10Z" fill="#2A2321" />
    </svg>
  )
}
