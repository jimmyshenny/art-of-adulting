// 一次跑完畫面測試：node tools/ui/run.mjs            （全部）
//                   node tools/ui/run.mjs ui note     （只跑這幾個）
//                   node tools/ui/run.mjs --serve     （只開預覽：http://localhost:8765）
// 會先用假資料重建預覽。截圖在 /tmp/pr1.png～pr5.png。
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const DIST = path.join(HERE, '../preview/dist')
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' }
const SLOW = ['monkey', 'kiwi'] // 要跑好幾分鐘，點名才跑

await import('../preview/build.mjs')
const server = http.createServer((req, res) => {
  const name = path.basename(new URL(req.url, 'http://x').pathname) || 'index.html'
  const file = path.join(DIST, name)
  if (!fs.existsSync(file)) return res.writeHead(404).end()
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' }).end(fs.readFileSync(file))
})
await new Promise((ok, no) => server.once('error', no).listen(8765, ok))

const args = process.argv.slice(2)
if (args.includes('--serve')) console.log('預覽：http://localhost:8765/?mock=home')
else {
  const all = fs.readdirSync(HERE).filter((f) => f.endsWith('.mjs') && f !== 'run.mjs').map((f) => f.slice(0, -4))
  let bad = 0
  for (const t of args.length ? args : all.filter((x) => !SLOW.includes(x))) {
    const out = await new Promise((done) => {
      let s = ''
      const p = spawn(process.execPath, [path.join(HERE, `${t}.mjs`)], { timeout: 300000 })
      p.stdout.on('data', (d) => (s += d))
      p.stderr.on('data', (d) => (s += d))
      p.on('close', (code) => done({ s, code }))
    })
    // 沒過的樣子：程式中斷、印出 ✗、或頁面有錯誤
    const fail = out.code !== 0 || /✗/.test(out.s) || /(錯誤|ERR)\s*\[\s*['"]/.test(out.s) || /^\[\s*['"]/m.test(out.s)
    if (fail) bad++
    console.log(`${fail ? '✗' : '✓'} ${t}`)
    if (fail || args.length) console.log(out.s.trim().split('\n').map((l) => `    ${l.slice(0, 220)}`).join('\n'))
  }
  console.log(bad ? `有 ${bad} 個沒過` : '全部通過')
  server.close()
  process.exit(bad ? 1 : 0)
}
