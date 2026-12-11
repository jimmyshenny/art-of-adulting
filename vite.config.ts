import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// 只在正式建置時加入 Content-Security-Policy，限制網頁只能連到自己的 Supabase 專案
function cspPlugin(supabaseUrl: string): Plugin {
  const host = supabaseUrl.replace(/^https?:\/\//, '').replace(/\/$/, '')
  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    `img-src 'self' data: blob: https://${host}`,
    `connect-src 'self' https://${host} wss://${host}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')
  return {
    name: 'inject-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        '<!-- CSP -->',
        `<meta http-equiv="Content-Security-Policy" content="${policy}" />`,
      )
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  return {
    // 相對路徑：不論 repo 叫什麼名字，GitHub Pages 都能正確載入
    base: './',
    plugins: [react(), tailwindcss(), cspPlugin(env.VITE_SUPABASE_URL ?? '')],
  }
})
