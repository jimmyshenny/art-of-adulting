// 開著視窗時，後面的頁面不要跟著滑。
// 用數的：開一個加一、關一個減一，視窗疊在一起、關的順序不同都不會算錯。
// 另外有保險：手指一碰、或換頁時，畫面上其實沒有視窗的話就放開，不會整個 App 滑不動。
import { useEffect } from 'react'

let count = 0

const onScreen = () => [...document.querySelectorAll('[role="dialog"]')].some((el) => el.getClientRects().length > 0)

export function syncScrollLock() {
  document.body.style.overflow = count > 0 && onScreen() ? 'hidden' : ''
}

export function useScrollLock(on: boolean) {
  useEffect(() => {
    if (!on) return
    count++
    syncScrollLock()
    return () => {
      count--
      syncScrollLock()
    }
  }, [on])
}

const check = () => {
  if (count > 0 || document.body.style.overflow) syncScrollLock()
}
document.addEventListener('touchstart', check, { passive: true, capture: true })
document.addEventListener('visibilitychange', check)
