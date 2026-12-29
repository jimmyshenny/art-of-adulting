import { useEffect, useState, type ReactNode } from 'react'
import { CookingPot, House, Search, Settings, HeartPulse, Sofa, Sprout, Wallet, WifiOff } from 'lucide-react'
import { readLastView, saveView } from '../lib/resume'
import { syncScrollLock } from '../lib/scrollLock'
import { Brand } from './Brand'
import { Avatar, cx } from './ui'
import { useHousehold } from '../context/HouseholdContext'
import { SearchDialog } from './SearchDialog'
import { ActivityBell } from '../features/activity/ActivityBell'
import { useToast } from './Toast'
import { openHit } from '../lib/hit'
import { setTabIntent } from '../lib/intent'
import { onOfflineServed } from '../lib/offlineCache'
import { NavCat } from '../features/pet/NavCat'
import { useMessages } from '../features/messages/MessagesProvider'

export type View = 'home' | 'finances' | 'life' | 'cooking' | 'insurance' | 'grow' | 'settings'

export const NAV: { view: Exclude<View, 'settings'>; label: string; zh: string; icon: typeof House }[] = [
  { view: 'home', label: 'Home', zh: '首頁', icon: House },
  { view: 'finances', label: 'Finances', zh: '財務', icon: Wallet },
  { view: 'life', label: 'Home & Life', zh: '生活', icon: Sofa },
  { view: 'cooking', label: 'Cooking', zh: '料理', icon: CookingPot },
  { view: 'insurance', label: 'Health', zh: '健康', icon: HeartPulse },
  { view: 'grow', label: 'Grow Together', zh: '成長', icon: Sprout },
]

const VIEWS: View[] = ['home', 'finances', 'life', 'cooking', 'insurance', 'grow', 'settings']

function readView(): View {
  const v = new URLSearchParams(window.location.search).get('view') as View | null
  return v && VIEWS.includes(v) ? v : 'home'
}

/** 剛打開：網址有指定（例如點通知）就照網址；不然 30 分鐘內回到上次那一頁 */
function firstView(): View {
  const v = readView()
  if (v !== 'home' || new URL(window.location.href).searchParams.has('view')) return v
  const last = readLastView() as View | null
  return last && VIEWS.includes(last) ? last : v
}

/** 用 ?view= 記錄目前頁面，手機的「返回」也能用 */
export function useView(): [View, (v: View) => void] {
  const [view, setViewState] = useState<View>(firstView)
  useEffect(() => {
    saveView(view)
    syncScrollLock() // 換頁後，藏起來那一頁的視窗不算
  }, [view])
  // 滑出去的時候記一下時間，30 分鐘內回來都接回這一頁
  useEffect(() => {
    const mark = () => document.visibilityState === 'hidden' && saveView(view)
    document.addEventListener('visibilitychange', mark)
    return () => document.removeEventListener('visibilitychange', mark)
  }, [view])
  useEffect(() => {
    const onPop = () => setViewState(readView())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  const setView = (v: View) => {
    if (v === view) return
    const url = new URL(window.location.href)
    if (v === 'home') url.searchParams.delete('view')
    else url.searchParams.set('view', v)
    history.pushState(null, '', url.pathname + url.search)
    setViewState(v)
    window.scrollTo({ top: 0 })
  }
  return [view, setView]
}

function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine)
  const [cached, setCached] = useState(false)
  useEffect(() => onOfflineServed(setCached), [])
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online && !cached
}

export function Layout({ view, setView, onNavigate, children }: { view: View; setView: (v: View) => void; onNavigate: (v: View) => void; children: ReactNode }) {
  const { profile, household } = useHousehold()
  const online = useOnline()
  const { unseen } = useMessages()
  // 在別頁時，首頁的圖示點一個小點：有留言還沒看
  const dot = (v: View) => v === 'home' && view !== 'home' && unseen > 0 && <span className="absolute -right-1.5 -top-1 size-2.5 rounded-full bg-clay ring-2 ring-paper" aria-label="有新留言" />
  const [searching, setSearching] = useState(false)
  const toast = useToast()
  // 鈴鐺只放一個：桌面在側邊欄、手機在上方列
  const [wide, setWide] = useState(() => window.matchMedia?.('(min-width: 1024px)').matches ?? false)
  useEffect(() => {
    const m = window.matchMedia?.('(min-width: 1024px)')
    if (!m) return
    const on = () => setWide(m.matches)
    m.addEventListener?.('change', on)
    return () => m.removeEventListener?.('change', on)
  }, [])
  const me = profile?.display_name || '我'

  return (
    <div className="min-h-dvh lg:flex">
      {/* 桌面：側邊欄 */}
      <aside className="sticky top-0 hidden h-dvh w-72 shrink-0 flex-col border-r hairline bg-paper/60 px-7 py-9 lg:flex">
        <Brand size="sm" />
        <div className="mt-8 flex items-center gap-1">
          <button
            type="button"
            onClick={() => setSearching(true)}
            data-tour="search"
            className="flex flex-1 items-center gap-2 rounded-lg border border-ink/15 bg-cream px-3 py-2 text-left text-sm text-ink/60 hover:border-olive"
          >
            <Search className="size-4" /> 搜尋
          </button>
          {wide && <ActivityBell onNavigate={onNavigate} />}
        </div>
        <nav className="mt-8 flex flex-col gap-0.5" aria-label="主要功能">
          {NAV.map(({ view: v, label, zh, icon: Icon }, i) => {
            const active = view === v
            return (
              <button
                key={v}
                type="button"
                data-tour={`nav-${v}`}
                onClick={() => setView(v)}
                aria-current={active ? 'page' : undefined}
                className={cx(
                  'group flex items-center gap-3 border-l-2 py-2.5 pl-4 text-left transition-colors',
                  active ? 'border-olive text-ink' : 'border-transparent text-ink/70 hover:text-ink',
                )}
              >
                <span className="w-5 font-sans font-semibold tabular-nums text-sm text-wood/80">{String(i + 1).padStart(2, '0')}</span>
                <span className="relative">
                  <Icon className={cx('size-4', active ? 'text-olive' : 'text-ink/55')} aria-hidden />
                  {dot(v)}
                </span>
                <span className="whitespace-nowrap text-[0.9375rem] font-medium">{zh}</span>
                <span className="ml-auto whitespace-nowrap pr-1 font-serif text-[0.8125rem] italic text-ink/50">{label}</span>
              </button>
            )
          })}
        </nav>
        <button
          type="button"
          onClick={() => setView('settings')}
          className={cx(
            'mt-auto flex items-center gap-3 rounded-xl border px-3 py-3 text-left transition-colors',
            view === 'settings' ? 'border-olive/40 bg-paper' : 'border-transparent hover:bg-paper',
          )}
        >
          <Avatar name={me} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{me}</span>
            <span className="block truncate text-xs text-ink/65">{household?.name}</span>
          </span>
          <Settings className="size-4 text-ink/55" aria-hidden />
        </button>
      </aside>

      <div className="min-w-0 flex-1">
        {/* 手機：上方列 */}
        <header className="pt-safe sticky top-0 z-30 border-b hairline bg-cream/90 backdrop-blur lg:hidden">
          <div className="flex h-14 items-center justify-between px-5">
            <div className="-ml-2.5 flex min-w-0 items-center gap-0.5">
              {!wide && <ActivityBell onNavigate={onNavigate} />}
              <button type="button" onClick={() => setView('home')} className="truncate font-serif text-[1.0625rem] font-semibold tracking-[0.12em]">
                鳴日之心 家庭小窩
              </button>
            </div>
            <div className="-mr-1.5 flex items-center">
              <button type="button" data-tour="search" onClick={() => setSearching(true)} aria-label="搜尋" className="grid size-10 place-items-center text-ink/75">
                <Search className="size-5" />
              </button>
              <button type="button" data-tour="nav-settings" onClick={() => setView('settings')} aria-label="帳號與家庭設定" className="p-1.5">
                <Avatar name={me} size="sm" />
              </button>
            </div>
          </div>
        </header>

        {!online && (
          <div className="flex items-center justify-center gap-2 bg-wood px-4 py-2 text-center text-sm text-cream" role="status">
            <WifiOff className="size-4 shrink-0" /> 離線中：顯示上次載入的資料，暫時不能新增或修改
          </div>
        )}

        <main className="mx-auto w-full max-w-5xl px-5 pb-[calc(96px+env(safe-area-inset-bottom))] pt-6 sm:px-8 lg:px-12 lg:pb-16 lg:pt-12">
          {children}
        </main>

        {/* 手機：底部導覽列 */}
        {/* 平板橫放、電腦沒有下方工具列：Kiwi 走在畫面最下面 */}
        <div className="pointer-events-none fixed bottom-0 left-72 right-0 z-20 hidden h-0 lg:block">
          <NavCat active={view !== 'home'} />
        </div>

        <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t hairline bg-paper/95 backdrop-blur lg:hidden" aria-label="主要功能">
          <NavCat active={view !== 'home'} />
          <div className="grid grid-cols-6">
            {NAV.map(({ view: v, zh, icon: Icon }) => {
              const active = view === v
              return (
                <button
                  key={v}
                  type="button"
                  data-tour={`nav-${v}`}
                  onClick={() => setView(v)}
                  aria-current={active ? 'page' : undefined}
                  className={cx('flex h-16 flex-col items-center justify-center gap-1 text-[0.6875rem] transition-colors', active ? 'text-olive' : 'text-ink/60')}
                >
                  <span className="relative">
                    <Icon className="size-[22px]" strokeWidth={active ? 2 : 1.6} aria-hidden />
                    {dot(v)}
                  </span>
                  <span className={cx(active && 'font-medium')}>{zh}</span>
                </button>
              )
            })}
          </div>
        </nav>
      </div>
      <SearchDialog
        open={searching}
        onClose={() => setSearching(false)}
        onPick={(h, q) => {
          if (h.lifeTab) setTabIntent('life', h.lifeTab)
          if (h.growTab) setTabIntent('grow', h.growTab)
          if (h.view === 'insurance') setTabIntent('insurance', 'policies')
          setSearching(false)
          onNavigate(h.view)
          const [table, id] = h.id.split(':')
          openHit({ table, id, q, date: h.date }, () => toast('找不到這一筆，可能剛被刪除，或是很久以前的紀錄。', 'error'))
        }}
      />
    </div>
  )
}
