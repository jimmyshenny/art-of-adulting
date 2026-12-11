import { Loader2 } from 'lucide-react'
import { Layout, useView } from './components/Layout'
import { Button, ErrorState } from './components/ui'
import { AuthProvider, useAuth } from './context/AuthContext'
import { HouseholdProvider, useHousehold } from './context/HouseholdContext'
import { configError } from './lib/supabase'
import { AuthPage } from './pages/AuthPage'
import { ComingSoonPage } from './pages/ComingSoonPage'
import { HomePage } from './pages/HomePage'
import { OnboardingPage } from './pages/OnboardingPage'
import { ResetPasswordPage } from './pages/ResetPasswordPage'
import { SettingsPage } from './pages/SettingsPage'

function FullScreenLoading() {
  return (
    <div className="grid min-h-dvh place-items-center" role="status">
      <div className="flex flex-col items-center gap-3 text-ink/50">
        <p className="font-serif text-lg tracking-[0.14em] text-ink">THE ART OF ADULTING</p>
        <Loader2 className="size-5 animate-spin" aria-label="載入中" />
      </div>
    </div>
  )
}

function SignedInApp() {
  const { status, error, reload } = useHousehold()
  const { signOut } = useAuth()
  const [view, setView] = useView()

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
    <Layout view={view} setView={setView}>
      {view === 'home' ? (
        <HomePage setView={setView} />
      ) : view === 'settings' ? (
        <SettingsPage />
      ) : (
        <ComingSoonPage view={view} />
      )}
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
