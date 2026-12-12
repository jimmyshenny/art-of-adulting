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
  // 從搜尋跳頁時重新載入該頁，讓指定的分頁生效
  const [nonce, setNonce] = useState(0)
  const navigate = (v: typeof view) => {
    setView(v)
    setNonce((n) => n + 1)
  }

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

  return (
    <Layout view={view} setView={setView} onNavigate={navigate}>
      <div key={nonce} className="contents">
      {view === 'home' ? (
        <HomePage setView={setView} />
      ) : view === 'settings' ? (
        <SettingsPage />
      ) : view === 'finances' ? (
        <FinancePage onNavigate={navigate} />
      ) : view === 'life' ? (
        <LifePage />
      ) : view === 'cooking' ? (
        <CookingPage />
      ) : view === 'insurance' ? (
        <InsurancePage />
      ) : (
        <GrowPage />
      )}
      </div>
      <WelcomeTour open={tourOpen} onClose={() => setTourOpen(false)} view={view} navigate={navigate} />
    </Layout>
  )
}

function Gate() {
  const { loading, session, recovery } = useAuth()
  if (loading) return <FullScreenLoading />
  if (recovery) return <ResetPasswordPage />
  if (!session) return <AuthPage />
  return (
    <HouseholdProvider key={session.user.id}>
      <SignedInApp />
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
