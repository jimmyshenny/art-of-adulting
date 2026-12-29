import type { View } from './components/Layout'
import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { settleAutoPaymentsOnce } from './features/finance/useFinance'
import { Layout, useView } from './components/Layout'
import { Button, ErrorState } from './components/ui'
import { AuthProvider, useAuth } from './context/AuthContext'
import { HouseholdProvider, useHousehold } from './context/HouseholdContext'
import { configError } from './lib/supabase'
import { AuthPage } from './pages/AuthPage'
import { GrowPage } from './pages/GrowPage'
import { FinancePage } from './pages/FinancePage'
import { LifePage } from './pages/LifePage'
import { CookingPage } from './pages/CookingPage'
import { InsurancePage } from './pages/InsurancePage'
import { HomePage } from './pages/HomePage'
import { OnboardingPage } from './pages/OnboardingPage'
import { ResetPasswordPage } from './pages/ResetPasswordPage'
import { SettingsPage } from './pages/SettingsPage'
import { WelcomeTour, hasSeenTour } from './components/WelcomeTour'
import { setTabIntent } from './lib/intent'
import { MessagesProvider } from './features/messages/MessagesProvider'
import { KiwiRoom } from './features/pet/KiwiRoom'
import { PetProvider, usePet } from './features/pet/PetProvider'

function FullScreenLoading() {
  return (
    <div className="grid min-h-dvh place-items-center" role="status">
      <div className="flex flex-col items-center gap-3 text-ink/65">
        <p className="font-serif text-lg tracking-[0.12em] text-ink">鳴日之心 家庭小窩</p>
        <Loader2 className="size-5 animate-spin" aria-label="載入中" />
      </div>
    </div>
  )
}

/** 貓咪的家：點貓咪打開，每一頁都可以 */
function CatHome() {
  const { roomOpen, closeRoom } = usePet()
  return roomOpen ? <KiwiRoom onClose={closeRoom} /> : null
}

const ALL_VIEWS: View[] = ['home', 'finances', 'life', 'cooking', 'insurance', 'grow', 'settings']

function SignedInApp() {
  const { status, error, reload, household } = useHousehold()
  const { signOut, user } = useAuth()
  // 第一次進入家庭時顯示使用導覽；設定頁也可以再打開
  const [tourOpen, setTourOpen] = useState(false)
  useEffect(() => {
    if (status === 'ready' && user && !hasSeenTour(user.id)) setTourOpen(true)
  }, [status, user])
  useEffect(() => {
    const open = () => setTourOpen(true)
    window.addEventListener('aoa:tour', open)
    return () => window.removeEventListener('aoa:tour', open)
  }, [])
  const [view, setView] = useView()
  // 頁面開過就一直留著（只是藏起來），切回來不用再轉圈等待
  const [opened, setOpened] = useState<Set<View>>(() => new Set([view]))
  useEffect(() => setOpened((s) => (s.has(view) ? s : new Set(s).add(view))), [view])
  // 首頁載好之後，背景先把其他頁準備好
  useEffect(() => {
    if (status !== 'ready') return
    const t = window.setTimeout(() => setOpened(new Set(ALL_VIEWS)), 2500)
    return () => window.clearTimeout(t)
  }, [status])
  const navigate = (v: View) => setView(v)

  // 點通知打開 App：網址帶 ?view=…&tab=…，或 App 已開著時由 Service Worker 通知
  useEffect(() => {
    const openUrl = (href: string) => {
      try {
        const u = new URL(href, window.location.href)
        const v = u.searchParams.get('view') as View | null
        const tab = u.searchParams.get('tab')
        if (v && tab) setTabIntent(v, tab)
        if (v && ALL_VIEWS.includes(v)) setView(v)
      } catch {
        /* ignore */
      }
    }
    const first = new URL(window.location.href)
    if (first.searchParams.get('tab')) {
      openUrl(first.href)
      first.searchParams.delete('tab')
      window.history.replaceState(null, '', first.pathname + first.search)
    }
    const onMsg = (e: MessageEvent) => e.data?.type === 'open' && typeof e.data.url === 'string' && openUrl(e.data.url)
    navigator.serviceWorker?.addEventListener('message', onMsg)
    return () => navigator.serviceWorker?.removeEventListener('message', onMsg)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 每天第一次打開時，把到期的自動扣款補記成支出
  useEffect(() => {
    if (household?.id) void settleAutoPaymentsOnce(household.id)
  }, [household?.id])

  if (status === 'loading') return <FullScreenLoading />
  if (status === 'error')
    return (
      <div className="mx-auto max-w-md space-y-4 px-5 py-20">
        <ErrorState message={error ?? '載入失敗'} onRetry={() => void reload()} />
        <Button variant="secondary" onClick={() => void signOut()}>
          登出
        </Button>
      </div>
    )
  if (status === 'none') return <OnboardingPage />

  // 點貓咪傳來的話：回首頁看泡泡
  const openBoard = () => {
    navigate('home')
    window.setTimeout(() => document.querySelector('[data-tour="notes"]')?.scrollIntoView({ block: 'center' }), 80)
  }

  return (
    <MessagesProvider onOpen={openBoard}>
      <Layout view={view} setView={setView} onNavigate={navigate}>
        {ALL_VIEWS.map((v) =>
          opened.has(v) ? (
            <div key={v} hidden={view !== v}>
              {v === 'home' ? (
                <HomePage setView={setView} />
              ) : v === 'settings' ? (
                <SettingsPage />
              ) : v === 'finances' ? (
                <FinancePage onNavigate={navigate} />
              ) : v === 'life' ? (
                <LifePage />
              ) : v === 'cooking' ? (
                <CookingPage />
              ) : v === 'insurance' ? (
                <InsurancePage />
              ) : (
                <GrowPage />
              )}
            </div>
          ) : null,
        )}
        <WelcomeTour open={tourOpen} onClose={() => setTourOpen(false)} view={view} navigate={navigate} />
      </Layout>
      <CatHome />
    </MessagesProvider>
  )
}

function Gate() {
  const { loading, session, recovery } = useAuth()
  if (loading) return <FullScreenLoading />
  if (recovery) return <ResetPasswordPage />
  if (!session) return <AuthPage />
  return (
    <HouseholdProvider key={session.user.id}>
      <PetProvider>
        <SignedInApp />
      </PetProvider>
    </HouseholdProvider>
  )
}

export default function App() {
  if (configError) {
    return (
      <div className="mx-auto max-w-md px-5 py-20">
        <ErrorState message={configError} />
      </div>
    )
  }
  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  )
}
