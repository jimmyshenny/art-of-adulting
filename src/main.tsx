import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { ToastProvider } from './components/Toast'
import { captureInviteFromUrl } from './lib/invite'
import './index.css'

// 先把邀請連結裡的邀請碼存起來（登入／註冊後會自動帶入）
captureInviteFromUrl()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastProvider>
      <App />
    </ToastProvider>
  </StrictMode>,
)
