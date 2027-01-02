// 找測試要用的套件在哪裡：先看 TOOLS_MODULES，再看專案自己的，最後看 Claude 環境預裝的 /opt/npm-tools
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const has = (d) => d && ['esbuild', 'playwright', 'react-icons', 'tailwindcss'].every((m) => fs.existsSync(path.join(d, m)))
export const NM = [process.env.TOOLS_MODULES, path.join(ROOT, 'node_modules'), path.join(ROOT, 'tools/node_modules'), '/opt/npm-tools/node_modules'].find(has)
if (!NM) throw new Error('找不到測試要用的套件。請看 tools/README.md 的「需要的套件」。')
export const { chromium } = await import(`${NM}/playwright/index.mjs`)

/** 讓頁面以為現在是某個時間（時鐘照樣會走）。測試裡寫死日期時用，才不會換個月就找不到 */
export const startAt = (page, iso) =>
  page.addInitScript((t0) => {
    const Real = Date
    const shift = t0 - Real.now()
    globalThis.Date = class extends Real {
      constructor(...a) {
        if (a.length) super(...a)
        else super(Real.now() + shift)
      }
      static now() {
        return Real.now() + shift
      }
    }
  }, Date.parse(iso))
