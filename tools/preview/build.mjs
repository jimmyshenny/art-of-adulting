// 用假資料做出可以操作的預覽：node tools/preview/build.mjs → tools/preview/dist
// 需要 esbuild、tailwindcss、react、react-dom、react-icons，位置見 tools/modules.mjs
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { NM } from '../modules.mjs'

const { build } = await import(`${NM}/esbuild/lib/main.js`)
const { compile } = await import(`${NM}/tailwindcss/dist/lib.mjs`)
const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '../..')
const OUT = path.join(HERE, 'dist')
fs.mkdirSync(OUT, { recursive: true })

await build({
  entryPoints: [`${ROOT}/src/main.tsx`],
  bundle: true,
  outfile: `${OUT}/app.js`,
  format: 'esm',
  jsx: 'automatic',
  loader: { '.css': 'empty' },
  define: {
    'import.meta.env.PROD': 'false',
    'import.meta.env.VITE_SUPABASE_URL': '"https://mock.supabase.co"',
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': '"sb_publishable_mock"',
    'process.env.NODE_ENV': '"production"',
  },
  alias: {
    '@supabase/supabase-js': path.join(HERE, 'mock-supabase.js'),
    'lucide-react': path.join(HERE, 'lucide-stub.js'),
  },
  nodePaths: [NM],
  logLevel: 'warning',
  minify: true,
})

// Tailwind：從原始碼抓出所有可能的 class 名稱
const files = []
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.tsx?$/.test(e.name) && files.push(path.join(d, e.name))))
walk(`${ROOT}/src`)
const candidates = new Set()
for (const f of files) for (const tok of fs.readFileSync(f, 'utf8').split(/[\s"'`{}<>;]+/)) if (tok) candidates.add(tok)

const css = fs.readFileSync(`${ROOT}/src/index.css`, 'utf8')
const compiler = await compile(css, {
  base: ROOT,
  loadStylesheet: async (id, base) => {
    const p = id === 'tailwindcss' ? `${NM}/tailwindcss/index.css` : path.resolve(base, id)
    return { path: p, base: path.dirname(p), content: fs.readFileSync(p, 'utf8') }
  },
})
fs.writeFileSync(`${OUT}/app.css`, compiler.build([...candidates]))

const html = fs
  .readFileSync(`${ROOT}/index.html`, 'utf8')
  .replace('<script type="module" src="/src/main.tsx"></script>', '<script type="module" src="./app.js"></script>')
  .replace('</head>', '<link rel="stylesheet" href="./app.css" /></head>')
  .replace('<title>鳴日之心 家庭小窩</title>', '<title>THE ART OF ADULTING</title>\n<meta name="claude:search" content="A clickable preview of a shared household app for a couple, with sign-in, household setup by invite code, a home dashboard and a shared to-do list. Uses sample data only and resets on reload. Cream, olive and serif editorial look, like a lifestyle journal or planner." />')
  .replace('<div id="root"></div>', `<div style="background:#3F5B68;color:#FFFFFF;font:13px/1.5 'DM Sans','Noto Sans TC',sans-serif;padding:8px 16px;display:flex;flex-wrap:wrap;gap:4px 14px;align-items:center;justify-content:center">
<span>預覽模式：全部是假資料，重新整理就會還原</span>
<span style="display:flex;gap:12px">
<a href="#auth" style="color:#FFFFFF;font-weight:600;text-decoration:underline">登入頁</a><a href="#onboarding" style="color:#FFFFFF;font-weight:600;text-decoration:underline">建立／加入家</a><a href="#home" style="color:#FFFFFF;font-weight:600;text-decoration:underline">首頁</a><a href="#empty" style="color:#FFFFFF;font-weight:600;text-decoration:underline">空白首頁</a></span></div>
<div id="root"></div>
<script>addEventListener('hashchange',()=>location.reload())</script>`)
fs.writeFileSync(`${OUT}/index.html`, html)
console.log('preview built')
