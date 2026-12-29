// 點搜尋結果之後，真的帶到那一筆：
// 1. 各頁用 useHit 把那一筆露出來（切分頁、打開收起來的區塊、換月份、打開食譜）
// 2. 清單上標了 data-hit="資料表:id" 的那一列會捲到畫面中間並亮一下
import { useEffect, useRef } from 'react'

export interface Hit {
  table: string
  id: string
  /** 搜尋的字 */
  q: string
  /** 那一筆的日期（支出要換到那個月） */
  date?: string
}
const FRESH = 6000
let pending: (Hit & { at: number }) | null = null

/** 屬於 table 的搜尋結果被點了；頁面還沒打開過也會補執行一次 */
export function useHit(table: string, reveal: (h: Hit) => void) {
  const fn = useRef(reveal)
  fn.current = reveal
  useEffect(() => {
    let done = 0
    const go = () => {
      if (!pending || pending.table !== table || pending.at === done || Date.now() - pending.at > FRESH) return
      done = pending.at
      fn.current(pending)
    }
    go()
    window.addEventListener('aoa:hit', go)
    return () => window.removeEventListener('aoa:hit', go)
  }, [table])
}

/** 這幾種會直接打開內容，不用在清單上找 */
const OPENS = new Set(['recipes', 'recipe_search', 'qualities'])

export function openHit(h: Hit, onMissing: () => void) {
  const mine = { ...h, at: Date.now() }
  pending = mine
  window.setTimeout(() => window.dispatchEvent(new Event('aoa:hit')), 0)
  if (OPENS.has(h.table)) return
  const find = () => [...document.querySelectorAll<HTMLElement>(`[data-hit="${h.table}:${CSS.escape(h.id)}"]`)].find((el) => el.offsetParent !== null)
  const started = Date.now()
  const tick = () => {
    if (pending !== mine) return // 又點了別的
    const el = find()
    if (el) {
      el.scrollIntoView({ block: 'center' })
      el.classList.remove('hit-flash')
      void el.offsetWidth
      el.classList.add('hit-flash')
      window.setTimeout(() => el.classList.remove('hit-flash'), 2600)
      return
    }
    if (Date.now() - started > FRESH) return onMissing()
    window.setTimeout(tick, 120)
  }
  window.setTimeout(tick, 80)
}
