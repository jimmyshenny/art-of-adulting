// Supabase Edge Function：send-push
// 由資料庫（pg_net）呼叫，把動態通知送到手機。
// - GET：回傳公開金鑰（VAPID public key），讓 App 開啟通知時使用（公開金鑰本來就可以公開）
// - POST：必須帶正確的 x-push-secret，否則一律拒絕
// 需要的 Secrets（Supabase → Edge Functions → Secrets）：
//   VAPID_PUBLIC_KEY、VAPID_PRIVATE_KEY、VAPID_SUBJECT（mailto:你的信箱）、PUSH_WEBHOOK_SECRET
// 部署時請關閉「Verify JWT」（改用上面的密語驗證）。
import webpush from 'npm:web-push@3.6.7'

// 去掉複製時可能多出來的空白、換行、引號
const clean = (v: string | undefined) => (v ?? '').trim().replace(/^["']|["']$/g, '').replace(/\s+/g, '')
const PUBLIC_KEY = clean(Deno.env.get('VAPID_PUBLIC_KEY'))
const PRIVATE_KEY = clean(Deno.env.get('VAPID_PRIVATE_KEY'))
let SUBJECT = clean(Deno.env.get('VAPID_SUBJECT'))
if (SUBJECT && !/^(mailto:|https:\/\/)/i.test(SUBJECT)) SUBJECT = SUBJECT.includes('@') ? `mailto:${SUBJECT}` : `https://${SUBJECT}`
if (!SUBJECT) SUBJECT = 'mailto:admin@example.com'
const SECRET = clean(Deno.env.get('PUSH_WEBHOOK_SECRET'))

/** 檢查金鑰格式（不印出金鑰本身） */
function checkKeys(): string | null {
  const b64 = /^[A-Za-z0-9_-]+$/
  if (!PUBLIC_KEY) return 'VAPID_PUBLIC_KEY 沒有設定'
  if (!PRIVATE_KEY) return 'VAPID_PRIVATE_KEY 沒有設定'
  if (!b64.test(PUBLIC_KEY) || PUBLIC_KEY.length < 85 || PUBLIC_KEY.length > 90) return `VAPID_PUBLIC_KEY 格式不對（長度 ${PUBLIC_KEY.length}，應該約 87）`
  if (!b64.test(PRIVATE_KEY) || PRIVATE_KEY.length < 42 || PRIVATE_KEY.length > 45) return `VAPID_PRIVATE_KEY 格式不對（長度 ${PRIVATE_KEY.length}，應該約 43）`
  return null
}
const APP_URL = 'https://jimmyshenny.github.io/art-of-adulting/'

const cors = {
  'Access-Control-Allow-Origin': 'https://jimmyshenny.github.io',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type',
}

// 每種資料的中文名字，和點通知後要打開哪一頁
const ENTITY: Record<string, { label: string; view: string; tab?: string }> = {
  task: { label: '待辦', view: 'life', tab: 'tasks' },
  shopping: { label: '採買', view: 'life', tab: 'shopping' },
  note: { label: '筆記', view: 'life', tab: 'notes' },
  expense: { label: '支出', view: 'finances' },
  income: { label: '收入', view: 'finances' },
  fixed_income: { label: '固定收入', view: 'finances', tab: 'fixed' },
  account: { label: '帳戶', view: 'finances', tab: 'assets' },
  fixed: { label: '固定支出', view: 'finances' },
  budget: { label: '預算', view: 'finances' },
  recipe: { label: '食譜', view: 'cooking' },
  meal: { label: '菜單', view: 'cooking' },
  policy: { label: '保單', view: 'insurance' },
  anniversary: { label: '紀念日', view: 'grow', tab: 'memories' },
  memory: { label: '回憶', view: 'grow', tab: 'memories' },
  photo: { label: '照片', view: 'grow', tab: 'memories' },
  goal: { label: '目標', view: 'grow', tab: 'goals' },
  goal_entry: { label: '目標紀錄', view: 'grow', tab: 'goals' },
  goal_step: { label: '步驟', view: 'grow', tab: 'goals' },
  gratitude: { label: '感謝', view: 'grow', tab: 'thanks' },
  plan: { label: '成長計畫', view: 'grow', tab: 'month' },
  category: { label: '分類', view: 'settings' },
  notice: { label: '公告', view: 'settings' },
  home: { label: '首頁照片與經文', view: 'home' },
  message: { label: '留言', view: 'home' },
  health: { label: '健康紀錄', view: 'insurance' },
}

interface Msg {
  test?: boolean
  actor?: string
  entity?: string
  action?: string
  title?: string | null
  detail?: string | null
  id?: string
}

// 沒寫備註的支出、收入會帶分類代號過來，換成看得懂的字（自訂分類查不到名字就不寫）
const CATEGORY: Record<string, string> = {
  food: '食材雜貨',
  dining: '外食',
  transport: '交通',
  household: '居家',
  shopping: '購物',
  entertainment: '娛樂',
  medical: '醫療',
  insurance: '保險與年金',
  bills: '帳單與通訊',
  gifts: '禮物',
  travel: '旅行',
  other: '其他',
  salary: '薪水',
  bonus: '獎金',
  interest: '利息投資',
  gift: '禮金',
  refund: '退款',
}
const MONEY = ['expense', 'income', 'budget']
const word = (m: Msg) => (!m.title ? '' : !MONEY.includes(m.entity ?? '') ? m.title : /^c:/.test(m.title) ? '' : (CATEGORY[m.title] ?? m.title))

/** 每一種通知都長一樣：
 *    鳴鳴新增了留言       ← 誰、做了什麼
 *    from 家庭小窩        ← iPhone 自己加的，網站拿不掉，所以標題不再重複寫 App 名字
 *    ❤️羊羊              ← 內容
 */
function compose(m: Msg): { title: string; body: string; url: string; tag: string } {
  if (m.test) return { title: '通知設定成功', body: '之後對方更新共同的東西時，會在這裡通知你。', url: APP_URL, tag: 'test' }
  const e = ENTITY[m.entity ?? ''] ?? { label: '', view: 'home' }
  const del = m.action === 'delete'
  const money = m.detail?.startsWith('NT$') ? m.detail : ''
  let what: string
  let body = [m.entity === 'budget' && m.title === 'total' ? '每月總預算' : word(m), money].filter(Boolean).join('　')

  if (!e.label) what = '更新了家庭小窩' // 之後新加的功能，還沒有名字也能看
  else if (m.entity === 'health') what = del ? '刪除了一筆健康紀錄' : '更新了健康紀錄'
  else if (m.entity === 'home') what = '更新了首頁的照片或經文'
  else if (m.entity === 'photo') what = del ? '刪除了回憶的一張照片' : '在回憶加了照片'
  else if (m.entity === 'goal_entry') what = money ? '存了一筆目標' : '記錄了一次目標'
  else if (m.entity === 'gratitude') what = m.action === 'insert' ? `寫了一則${m.detail === 'jehovah' ? '感謝耶和華' : '感謝'}` : del ? '刪除了一則感謝' : '修改了一則感謝'
  else
    what =
      {
        insert: `新增了${e.label}`,
        update: `修改了${e.label}`,
        delete: `刪除了${e.label}`,
        complete: `完成了${e.label}`,
        reopen: m.entity === 'shopping' ? '把採買改回還沒買' : `把${e.label}改回未完成`,
        bought: '買好了',
        share: `分享了${e.label}`,
        unshare: `把${e.label}改成只有自己看得到`,
      }[m.action ?? ''] ?? `更新了${e.label}`
  // 菜單多寫是哪一天的
  const day = m.entity === 'meal' ? /^\d{4}-(\d{2})-(\d{2})/.exec(m.detail ?? '') : null
  if (day) body = `${Number(day[1])}/${Number(day[2])}　${body}`

  const actor = m.actor || '對方'
  let title = `${actor}${/[A-Za-z0-9]$/.test(actor) ? ' ' : ''}${what}`
  if (m.entity === 'notice') {
    title = '系統公告'
    body = [m.title, m.detail].filter(Boolean).join('\n')
  }
  const params = new URLSearchParams({ view: e.view })
  if (e.tab) params.set('tab', e.tab)
  return { title, body, url: `${APP_URL}?${params}`, tag: m.id ?? 'activity' }
}

function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false
  let r = 0
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return r === 0
}

Deno.serve(async (req) => {
  try {
    return await handle(req)
  } catch (e) {
    console.log('send-push crashed', String((e as Error)?.message ?? e))
    return Response.json({ ok: false, error: `send-push 發生錯誤：${String((e as Error)?.message ?? e).slice(0, 200)}` }, { status: 500 })
  }
})

async function handle(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors })

  if (req.method === 'GET') {
    return new Response(JSON.stringify({ publicKey: PUBLIC_KEY || null }), {
      headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'max-age=300' },
    })
  }

  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 })
  if (!SECRET || !timingSafeEqual(req.headers.get('x-push-secret') ?? '', SECRET)) {
    return new Response('forbidden', { status: 403 })
  }
  const keyProblem = checkKeys()
  if (keyProblem) return Response.json({ ok: false, error: keyProblem }, { status: 500 })

  let payload: { subscriptions?: { endpoint: string; p256dh: string; auth: string }[]; message?: Msg }
  try {
    payload = await req.json()
  } catch {
    return new Response('bad json', { status: 400 })
  }
  const subs = (payload.subscriptions ?? []).filter((s) => typeof s?.endpoint === 'string' && s.endpoint.startsWith('https://')).slice(0, 20)
  const note = compose(payload.message ?? {})

  try {
    webpush.setVapidDetails(SUBJECT, PUBLIC_KEY, PRIVATE_KEY)
  } catch (e) {
    return Response.json({ ok: false, error: `金鑰或信箱設定有問題：${String((e as Error)?.message ?? e).slice(0, 200)}` }, { status: 500 })
  }
  const results = await Promise.allSettled(
    subs.map((s) =>
      webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(note), { TTL: 60 * 60 * 24, urgency: 'normal' }),
    ),
  )
  const sent = results.filter((r) => r.status === 'fulfilled').length
  // 失敗原因（只留狀態碼和簡短說明，不含金鑰或訂閱網址），方便除錯
  const errors = results
    .filter((r): r is PromiseRejectedResult => r.status === 'rejected')
    .map((r) => {
      const e = r.reason as { statusCode?: number; body?: string; message?: string }
      return { status: e?.statusCode ?? null, reason: String(e?.body || e?.message || 'unknown').slice(0, 200) }
    })
  if (errors.length) console.log('push failed', JSON.stringify(errors))
  return new Response(JSON.stringify({ sent, failed: errors.length, subscriptions: subs.length, errors, subject: SUBJECT.startsWith('mailto:') || SUBJECT.startsWith('https://') ? 'ok' : 'invalid' }), {
    headers: { 'Content-Type': 'application/json' },
  })
}
