const KEY = 'aoa.pendingInvite'

/** 從網址 ?invite=XXXX 讀出邀請碼，暫存後把網址清乾淨 */
export function captureInviteFromUrl(): void {
  const url = new URL(window.location.href)
  const code = url.searchParams.get('invite')
  if (!code) return
  const clean = normalizeCode(code)
  if (clean.length === 12) sessionStorage.setItem(KEY, clean)
  url.searchParams.delete('invite')
  history.replaceState(null, '', url.pathname + url.search + url.hash)
}

export function getPendingInvite(): string | null {
  return sessionStorage.getItem(KEY)
}

export function clearPendingInvite(): void {
  sessionStorage.removeItem(KEY)
}

export function normalizeCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '')
}

/** ABCD-EFGH-JKLM */
export function formatCode(code: string): string {
  return normalizeCode(code).replace(/(.{4})(?=.)/g, '$1-')
}

export function inviteLink(code: string): string {
  return `${window.location.origin}${window.location.pathname}?invite=${formatCode(code)}`
}
