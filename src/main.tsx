import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { ToastProvider } from './components/Toast'
import { captureInviteFromUrl } from './lib/invite'
import './index.css'
import { applyAppearance } from './lib/appearance'

// 先套用字體大小與深淺色，避免畫面閃一下
applyAppearance()

// 先把邀請連結裡的邀請碼存起來（登入／註冊後會自動帶入）
captureInviteFromUrl()

// 離線可看：註冊 Service Worker（只在正式網站）
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => undefined)
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastProvider>
      <App />
    </ToastProvider>
  </StrictMode>,
)
