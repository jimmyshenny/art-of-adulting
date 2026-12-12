// 外觀設定：字體大小、深淺色。存在這台裝置（每個人、每支手機可以不一樣）
export type FontScale = 'normal' | 'large' | 'xlarge'
export type ThemeMode = 'light' | 'dark' | 'system'

export const FONT_SCALES: { value: FontScale; label: string; size: string }[] = [
  { value: 'normal', label: '標準', size: '100%' },
  { value: 'large', label: '大', size: '112.5%' },
  { value: 'xlarge', label: '特大', size: '125%' },
]
export const THEMES: { value: ThemeMode; label: string }[] = [
  { value: 'light', label: '淺色' },
  { value: 'dark', label: '深色' },
  { value: 'system', label: '跟手機一樣' },
]

const KEY = 'aoa.appearance'

export interface Appearance {
  font: FontScale
  theme: ThemeMode
}

export function readAppearance(): Appearance {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return {
      font: FONT_SCALES.some((f) => f.value === v.font) ? v.font : 'normal',
      theme: THEMES.some((t) => t.value === v.theme) ? v.theme : 'light',
    }
  } catch {
    return { font: 'normal', theme: 'light' }
  }
}

const media = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null

export function applyAppearance(a: Appearance = readAppearance()) {
  const root = document.documentElement
  root.style.fontSize = FONT_SCALES.find((f) => f.value === a.font)?.size ?? '100%'
  const dark = a.theme === 'dark' || (a.theme === 'system' && !!media?.matches)
  root.dataset.theme = dark ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#1C1A17' : '#FFFFFF')
}

export function saveAppearance(a: Appearance) {
  try {
    localStorage.setItem(KEY, JSON.stringify(a))
  } catch {
    /* ignore */
  }
  applyAppearance(a)
}

// 「跟手機一樣」時，手機切換深淺色就跟著變
media?.addEventListener?.('change', () => {
  if (readAppearance().theme === 'system') applyAppearance()
})
