import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Lock, Users } from 'lucide-react'
import { cx } from './ui'
import type { View } from './Layout'
import { setTabIntent } from '../lib/intent'
import { useAuth } from '../context/AuthContext'
import { useHousehold } from '../context/HouseholdContext'

// 第一次進入家庭時的操作導覽：一步一步帶到實際的按鈕，正在講的地方亮、其他暗下來。
// 看過就記在這台裝置（每個帳號分開）。
const key = (uid: string) => `aoa.tour.v2.${uid}`

export function hasSeenTour(uid: string) {
  try {
    return localStorage.getItem(key(uid)) === 'done'
  } catch {
    return true
  }
}
function markSeen(uid: string) {
  try {
    localStorage.setItem(key(uid), 'done')
  } catch {
    /* ignore */
  }
}

interface Step {
  view?: View
  /** 先切到那一頁的哪個分頁 */
  tab?: string
  target?: string // CSS selector；沒有就顯示在畫面中間
  optional?: boolean // 找不到目標就跳過這一步
  title: string
  body: ReactNode
  example?: ReactNode // 範例
}

const Chip = ({ shared, children }: { shared: boolean; children: ReactNode }) => (
  <span className={cx('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs', shared ? 'border-sage/40 bg-sage/10 text-sage-dark' : 'border-wood/30 bg-linen/30 text-wood')}>
    {shared ? <Users className="size-3" /> : <Lock className="size-3" />}
    {children}
  </span>
)

function buildSteps(me: string, partner: string | undefined, householdName: string, standalone: boolean, isIOS: boolean): Step[] {
  return [
    {
      title: `歡迎，${me}`,
      body: (
        <>
          你已經加入「{householdName}」{partner ? `，和 ${partner} 一起使用` : ''}。任何一個人新增或修改，另一個人的手機會馬上同步。
          <br />
          接下來會一步一步帶你看實際的按鈕在哪裡，大約 2 分鐘。
        </>
      ),
    },
    {
      title: '先認識：共同 和 只有我',
      body: (
        <div className="space-y-2">
          <p>
            <Chip shared>共同</Chip> 兩個人都看得到、都能改。
          </p>
          <p>
            <Chip shared={false}>只有我</Chip> 只有自己看得到，適合個人記帳或準備驚喜。
          </p>
          <p className="text-ink/65">之後在每個新增畫面都可以選。</p>
        </div>
      ),
    },
    { view: 'home', target: '[data-tour="nav-home"]', title: '首頁', body: '每天打開先看這裡：今日料理、待辦、購買清單、接下來要繳的帳單和回診，還有紀念日倒數。' },
    { view: 'home', target: 'section[aria-label="今日料理"]', title: '我們的貓咪', body: '牠會在卡片上走來走去、睡覺、打滾。完成待辦、買好東西、煮菜、寫感謝，都會得到小魚餅乾；點牠就能去牠的家，餵點心、摸摸牠、陪牠玩。' },
    { view: 'home', target: '[data-tour="notes"]', optional: true, title: '貓咪的泡泡', body: '對方跟你說的話，會冒在貓咪頭上。點泡泡，或點貓咪到牠的家，都能說一句給對方。', example: '下班順便買牛奶回來～' },
    {
      view: 'home',
      target: '[aria-label="快速新增待辦"]',
      title: '快速新增待辦',
      body: '在這裡打字，按右邊的 ＋ 就新增了。想設日期、負責人、每週重複，按上方的「詳細新增」。',
      example: '週六早上倒垃圾',
    },
    { view: 'home', target: 'button[aria-label^="目前："]', title: '新增前先選誰看得到', body: '點這個標籤，可以在「共同」和「只有我」之間切換。' },
    { view: 'home', target: '[role="radiogroup"][aria-label="篩選"]', title: '篩選待辦', body: '只想看兩個人共同的事，或只看自己的，切換這裡。' },
    {
      view: 'finances',
      tab: 'entries',
      target: '[data-tour="add-expense"]',
      title: '記一筆',
      body: '花了錢、有收入、帳戶之間轉帳都按這裡。金額可以直接用加減乘除算；常記的可以存成「常用」，下次點一下就填好。',
      example: '120+65 · 外食 · 共同帳戶付',
    },
    { view: 'finances', tab: 'summary', target: '[data-tour="budget"]', title: '每月預算', body: '設定每個月共同的預算，也可以替各分類設預算，快超過時看得到。', example: '每月共同預算 20,000' },
    {
      view: 'finances',
      tab: 'assets',
      target: 'section[aria-label="資產庫"]',
      title: '資產庫',
      body: '把銀行、錢包、信用卡加進來。記帳時選用哪個付，餘額就會自動扣掉；和實際對不起來時，點帳戶按「調整餘額」。選「只有我」的帳戶，另一半看不到。',
      example: '共同帳戶 · 家用錢包 · 信用卡',
    },
    {
      view: 'finances',
      tab: 'fixed',
      target: 'section[aria-label="固定支出"]',
      title: '固定支出',
      body: '每個月都要繳的放這裡。快到期會出現在首頁；勾「自動扣款」的，到期會自動記帳。',
      example: '手機費 499 · 每月 15 號 · 自動扣款',
    },
    { view: 'life', target: '[role="radiogroup"][aria-label="生活"]', title: '生活', body: '四個分頁：採買清單、家庭任務（家務待辦，可以設重複、指定負責人）、筆記，還有重要資訊（家電保固、聯絡人、到期日）。' },
    { view: 'life', target: '[aria-label="新增採買項目"]', title: '採買清單', body: '輸入要買的東西，誰去買都可以，買好就打勾。', example: '牛奶 x2' },
    {
      view: 'cooking',
      target: '[data-tour="meal-plan"]',
      title: '依預算排菜單',
      body: '先在「食譜庫」存幾道會煮的菜，再輸入預算、選排幾天，就會自動排菜單，配菜會挑風格搭、不會太鹹的。也可以填家裡有的食材，會先把它們用掉。每天下面會顯示份量夠不夠，點開就能加菜。缺的食材可以一鍵加進採買清單。',
      example: '這週食物預算 3,000',
    },
    {
      view: 'insurance',
      target: '[role="radiogroup"][aria-label="健康"]',
      title: '健康',
      body: '「健康紀錄」有健康資料卡（血型、過敏、緊急聯絡人）、正在吃的藥、看診紀錄、洗牙和疫苗提醒，回診日會出現在首頁。「保險」整理保單和繳費日，保單號碼平常會隱藏。',
      example: '洗牙 · 每 6 個月一次 · 按「做完了」自動算下次',
    },
    {
      view: 'grow',
      target: '[role="radiogroup"][aria-label="成長"]',
      title: '成長',
      body: '這個月：想改進的地方和要培養的特質。目標：一起立的目標。感謝：感謝耶和華、感謝對方。回憶：紀念日和照片。研讀：特質庫和資料。',
      example: '目標：多 1 個聖經學生 · 今年在家辦 3 次交往',
    },
    { view: 'home', target: '[data-tour="search"]', title: '搜尋', body: '忘記記在哪裡？用放大鏡搜尋全部資料，點結果會直接跳過去。', example: '保險、全聯、耐心' },
    {
      view: 'home',
      target: '[data-tour="bell"]',
      optional: true,
      title: '動態小鈴鐺',
      body: '對方新增、修改或刪除「共同」的東西時，鈴鐺會出現紅點。點開就能看到是什麼，點一則會直接跳到那一頁。「只有我」的資料不會出現在這裡。',
      example: 'Jimmy 買好了「牛奶 x2」· 5 分鐘前',
    },
    { view: 'home', target: '[data-tour="nav-settings"]', title: '設定', body: '點這裡進設定。接下來看幾個重要的設定。' },
    { view: 'settings', target: '[data-tour="invite"]', optional: true, title: '邀請另一半', body: '按「產生邀請碼」，把連結傳給對方。每組 7 天內有效、只能用一次。' },
    {
      view: 'settings',
      target: '[data-tour="categories"]',
      title: '增加類別',
      body: '按「管理分類」，可以新增自己的類別，也能改名、隱藏不用的、調整順序。支出、收入、待辦、採買、筆記、食譜都可以設定，兩個人看到的一樣。',
      example: '新增支出類別：寵物、孝親',
    },
    { view: 'settings', target: '[data-tour="appearance"]', title: '外觀', body: '字太小就調「大」或「特大」；晚上用可以切成深色。只會改這支手機。' },
    {
      view: 'settings',
      target: '[data-tour="backup"]',
      title: '備份（很重要）',
      body: '免費方案沒有自動備份，建議每個月按一次「下載完整備份」，把檔案存到雲端硬碟。超過 30 天沒備份，首頁會提醒。照片和保單文件不在備份檔裡，要另外保存。',
    },
    {
      view: 'settings',
      target: '[data-tour="restore"]',
      title: '從備份還原',
      body: '選之前下載的備份檔，會先列出會補回哪些資料，確認後才寫入。只會補回缺少的，不會刪除或覆蓋現有資料。',
    },
    {
      view: 'settings',
      target: '[data-tour="guide"]',
      title: '想再看一次',
      body: (
        <>
          隨時可以在這裡重新打開導覽。
          {!standalone && (
            <>
              <br />
              小提醒：{isIOS ? '用 Safari 按「分享」→「加入主畫面」' : '在瀏覽器選單按「加到主畫面」'}，就能像 App 一樣打開，沒網路也看得到上次的資料。
            </>
          )}
        </>
      ),
    },
    { view: 'home', title: '準備好了', body: '開始使用吧！先試著新增一件待辦，或記一筆今天的支出。' },
  ]
}

function findVisible(selector: string): HTMLElement | null {
  for (const el of Array.from(document.querySelectorAll<HTMLElement>(selector))) {
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden') return el
  }
  return null
}

const PAD = 8

/** 太高的目標只取上面一段，避免說明卡片蓋住重點 */
function measure(el: HTMLElement): DOMRect {
  const r = el.getBoundingClientRect()
  const max = window.innerHeight * 0.3
  return r.height > window.innerHeight * 0.4 ? new DOMRect(r.left, r.top, r.width, max) : r
}

export function WelcomeTour({ open, onClose, view, navigate }: { open: boolean; onClose: () => void; view: View; navigate: (v: View) => void }) {
  const { user } = useAuth()
  const { household, members, profile } = useHousehold()
  const [i, setI] = useState(0)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const [moving, setMoving] = useState(false)
  const [lost, setLost] = useState(false) // 找不到目標：卡片放中間
  const dir = useRef(1)
  const target = useRef<HTMLElement | null>(null)
  const card = useRef<HTMLDivElement>(null)
  const [cardH, setCardH] = useState(220)
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight })

  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent)
  const standalone = !!(window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone)
  const steps = buildSteps(
    profile?.display_name || '你',
    members.find((m) => m.user_id !== user?.id)?.display_name,
    household?.name ?? '我們的家',
    standalone,
    isIOS,
  )
  const step = steps[i]
  const last = i === steps.length - 1

  useEffect(() => {
    if (open) {
      setI(0)
      dir.current = 1
    }
  }, [open])

  // 換步驟：切到該頁 → 等目標出現 → 捲到畫面中間 → 量位置
  useEffect(() => {
    if (!open) return
    let cancelled = false
    target.current = null
    setRect(null)
    setLost(false)
    if (step.view && step.view !== view) {
      navigate(step.view)
      return // 換頁後 view 改變會再跑一次
    }
    if (step.view && step.tab) setTabIntent(step.view, step.tab)
    if (!step.target) return
    setMoving(true)
    const started = Date.now()
    const tick = () => {
      if (cancelled) return
      const el = findVisible(step.target!)
      if (el) {
        target.current = el
        // 很高的區塊只亮上半部，說明卡片放在下面
        const tall = el.getBoundingClientRect().height > window.innerHeight * 0.4
        if (tall) window.scrollBy({ top: el.getBoundingClientRect().top - 90, behavior: 'auto' })
        else el.scrollIntoView({ block: 'center', behavior: 'auto' })
        requestAnimationFrame(() => {
          if (cancelled) return
          setRect(measure(el))
          setMoving(false)
        })
        return
      }
      if (Date.now() - started > 2000) {
        setMoving(false)
        setLost(true)
        // 找不到：可略過的就跳過，其他就放在畫面中間說明
        if (step.optional) setI((v) => Math.max(0, Math.min(steps.length - 1, v + dir.current)))
        return
      }
      window.setTimeout(tick, 100)
    }
    tick()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, i, view])

  // 捲動或轉向時跟著更新位置
  useEffect(() => {
    if (!open) return
    const update = () => {
      setVp({ w: window.innerWidth, h: window.innerHeight })
      if (target.current) setRect(measure(target.current))
    }
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [open])

  useLayoutEffect(() => {
    if (card.current) setCardH(card.current.offsetHeight)
  }, [i, rect, open, vp])

  const finish = useCallback(() => {
    if (user) markSeen(user.id)
    onClose()
    navigate('home')
  }, [user, onClose, navigate])

  const go = (d: number) => {
    dir.current = d
    setI((v) => Math.max(0, Math.min(steps.length - 1, v + d)))
  }

  if (!open) return null
  // 目標還在找、還沒量好位置時先不顯示卡片，避免跳來跳去
  const ready = !moving && (!step.target || !!rect || lost)

  // 說明卡片位置：目標在下半部就放上面，反之放下面
  const cardW = Math.min(360, vp.w - 24)
  let cardStyle: CSSProperties
  if (rect) {
    const above = rect.top + rect.height / 2 > vp.h / 2
    const left = Math.max(12, Math.min(rect.left + rect.width / 2 - cardW / 2, vp.w - cardW - 12))
    cardStyle = above
      ? { left, width: cardW, top: Math.max(12, rect.top - PAD - 14 - cardH) }
      : { left, width: cardW, top: Math.min(vp.h - cardH - 12, rect.bottom + PAD + 14) }
  } else {
    cardStyle = { left: (vp.w - cardW) / 2, width: cardW, top: Math.max(12, (vp.h - cardH) / 2) }
  }

  return (
    <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label="操作導覽">
      {/* 擋住底下的點擊 */}
      <div className="absolute inset-0" />
      {rect ? (
        <div
          className="tour-hole pointer-events-none fixed rounded-2xl"
          style={{ left: rect.left - PAD, top: rect.top - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 }}
        />
      ) : (
        <div className="pointer-events-none fixed inset-0 bg-black/60" />
      )}

      <div
        ref={card}
        key={i}
        className={cx('fixed rounded-2xl bg-cream p-5 text-ink shadow-2xl', ready ? 'tour-card-in' : 'invisible')}
        style={cardStyle}
        aria-live="polite"
      >
        <div className="mb-2 flex items-center justify-between">
          <p className="text-xs tabular-nums text-ink/55">
            {i + 1} / {steps.length}
          </p>
          {!last && (
            <button type="button" onClick={finish} className="-mr-2 px-2 py-1 text-sm text-ink/55">
              跳過
            </button>
          )}
        </div>
        <h2 className="mb-2 text-lg font-semibold leading-snug">{step.title}</h2>
        <div className="text-[0.9375rem] leading-relaxed text-ink/85">{step.body}</div>
        {step.example && (
          <p className="mt-3 rounded-xl border border-dashed border-olive/40 bg-paper px-3 py-2 text-sm text-ink/80">
            <span className="mr-1.5 text-xs font-medium text-olive">範例</span>
            {step.example}
          </p>
        )}
        <div className="mt-4 flex items-center gap-2">
          {i > 0 && (
            <button type="button" onClick={() => go(-1)} className="min-h-10 rounded-full px-4 text-sm text-ink/70">
              上一步
            </button>
          )}
          <button type="button" onClick={() => (last ? finish() : go(1))} className="ml-auto min-h-10 rounded-full bg-olive px-5 text-sm font-medium text-cream">
            {last ? '開始使用' : '下一步'}
          </button>
        </div>
      </div>
    </div>
  )
}
