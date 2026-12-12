// 從其他地方（首頁快速新增、搜尋）跳到某一頁時，指定要打開的分頁
const key = (view: string) => `aoa.tab.${view}`

export function setTabIntent(view: string, tab: string) {
  try {
    sessionStorage.setItem(key(view), tab)
  } catch {
    /* ignore */
  }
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
