// 從其他地方（首頁快速新增、搜尋）跳到某一頁時，指定要打開的分頁
const key = (view: string) => `aoa.tab.${view}`

export function setTabIntent(view: string, tab: string) {
  try {
    sessionStorage.setItem(key(view), tab)
  } catch {
    /* ignore */
  }
  notifyIntent(view)
}

/** 頁面一直保持開著，所以用事件通知它「有新的分頁要求」 */
export function notifyIntent(view: string) {
  window.dispatchEvent(new CustomEvent('aoa:intent', { detail: view }))
}

export function onIntent(view: string, fn: () => void): () => void {
  const h = (e: Event) => (e as CustomEvent<string>).detail === view && fn()
  window.addEventListener('aoa:intent', h)
  return () => window.removeEventListener('aoa:intent', h)
}

export function takeTabIntent<T extends string>(view: string, allowed: readonly T[]): T | null {
  try {
    const v = sessionStorage.getItem(key(view))
    sessionStorage.removeItem(key(view))
    return v && (allowed as readonly string[]).includes(v) ? (v as T) : null
  } catch {
    return null
  }
}

/** 打開某一區設定並捲過去 */
export function openSetting(tour: string) {
  window.setTimeout(() => {
    window.dispatchEvent(new CustomEvent('aoa:open-setting', { detail: tour }))
    window.setTimeout(() => document.querySelector(`[data-tour="${tour}"]`)?.scrollIntoView({ block: 'start' }), 60)
  }, 80)
}

/** 做完一件事：讓 Kiwi 看看有沒有得到小魚餅乾 */
export const notifyPet = () => window.dispatchEvent(new Event('aoa:pet-check'))
