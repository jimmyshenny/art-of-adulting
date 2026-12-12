import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, CookingPot, House, Lock, Search, Settings, ShieldCheck, Smartphone, Sofa, Sprout, Users, Wallet, X } from 'lucide-react'
import { Button, cx } from './ui'
import { useAuth } from '../context/AuthContext'
import { useHousehold } from '../context/HouseholdContext'

// 第一次進入家庭時的使用導覽。看過就記在這台裝置（每個帳號分開）。
const key = (uid: string) => `aoa.tour.v1.${uid}`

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
  icon: ReactNode
  eyebrow: string
  title: string
  body: ReactNode
}

const Point = ({ children }: { children: ReactNode }) => (
  <li className="flex gap-2.5">
    <span className="mt-2 size-1.5 shrink-0 rounded-full bg-olive" aria-hidden />
    <span>{children}</span>
  </li>
)

const Chip = ({ shared, children }: { shared: boolean; children: ReactNode }) => (
  <span className={cx('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs', shared ? 'border-sage/40 bg-sage/10 text-sage-dark' : 'border-wood/30 bg-linen/30 text-wood')}>
    {shared ? <Users className="size-3" /> : <Lock className="size-3" />}
    {children}
  </span>
)

export function WelcomeTour({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useAuth()
  const { household, members, profile } = useHousehold()
  const [i, setI] = useState(0)
  const touch = useRef<number | null>(null)

  const me = profile?.display_name || '你'
  const partner = members.find((m) => m.user_id !== user?.id)?.display_name
  const isIOS = typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent)
  const standalone = typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone)

  const steps: Step[] = [
    {
      icon: <House className="size-7" />,
      eyebrow: 'Welcome',
      title: `歡迎，${me}`,
      body: (
        <>
          <p>
            你已經加入「{household?.name ?? '我們的家'}」
            {partner ? `，和 ${partner} 一起使用` : ''}。
          </p>
          <p className="mt-3">任何一個人新增或修改，另一個人的手機會馬上同步。花一分鐘看看怎麼用吧。</p>
        </>
      ),
    },
    {
      icon: <Users className="size-7" />,
      eyebrow: 'Shared & Personal',
      title: '共同 和 只有我',
      body: (
        <>
          <p>每一筆資料都可以選誰看得到：</p>
          <ul className="mt-3 space-y-3">
            <Point>
              <Chip shared>共同</Chip> 兩個人都看得到、都能修改。
            </Point>
            <Point>
              <Chip shared={false}>只有我</Chip> 只有自己看得到，適合個人記帳，或偷偷準備驚喜。
            </Point>
          </ul>
          <p className="mt-3 text-ink/70">只有建立的人可以改「共同／只有我」。</p>
        </>
      ),
    },
    {
      icon: <House className="size-7" />,
      eyebrow: 'Home',
      title: '首頁：今天要知道的事',
      body: (
        <ul className="space-y-2.5">
          <Point>最上面是紀念日倒數，前 30 天開始出現。</Point>
          <Point>待辦清單：在輸入框打字，按 ＋ 就能快速新增。</Point>
          <Point>接下來兩週：要做的事和要繳的費用。</Point>
          <Point>本月預算、今日料理、我們的目標。</Point>
        </ul>
      ),
    },
    {
      icon: <Wallet className="size-7" />,
      eyebrow: 'Finances',
      title: '財務',
      body: (
        <ul className="space-y-2.5">
          <Point>按「記一筆」記下支出，可以選分類、誰付的。</Point>
          <Point>固定支出：電話費、保費、國民年金等，快到期時會出現在首頁；設成自動扣款的，到期會自動記帳。</Point>
          <Point>每個月的預算和各分類花費，一眼看完。</Point>
        </ul>
      ),
    },
    {
      icon: <Sofa className="size-7" />,
      eyebrow: 'Life',
      title: '生活',
      body: (
        <ul className="space-y-2.5">
          <Point>採買清單：誰去買都可以，買好就打勾。</Point>
          <Point>家務待辦：可以設每週、每月重複，指定誰負責。</Point>
          <Point>筆記：要討論的事、計畫、決定，都記在這裡。</Point>
        </ul>
      ),
    },
    {
      icon: <CookingPot className="size-7" />,
      eyebrow: 'Cooking',
      title: '料理',
      body: (
        <ul className="space-y-2.5">
          <Point>食譜庫：存下我們會煮的菜、食材和步驟。</Point>
          <Point>本週菜單：可以輸入一週預算，自動排菜單。</Point>
          <Point>菜單需要的食材，一鍵加進採買清單。</Point>
        </ul>
      ),
    },
    {
      icon: <ShieldCheck className="size-7" />,
      eyebrow: 'Insurance',
      title: '保險',
      body: (
        <ul className="space-y-2.5">
          <Point>保單、保障內容、繳費日都整理在一起。</Point>
          <Point>保單號碼平常會隱藏，按「顯示」才看得到。</Point>
          <Point>保單文件放在私人空間，只有你們看得到。</Point>
        </ul>
      ),
    },
    {
      icon: <Sprout className="size-7" />,
      eyebrow: 'Grow Together',
      title: '成長',
      body: (
        <ul className="space-y-2.5">
          <Point>
            <b className="font-medium">這個月</b>：寫下想改進的地方、要培養的特質，月底回顧。
          </Point>
          <Point>
            <b className="font-medium">目標</b>：一起立目標，例如多 1 個聖經學生、在家辦交往。
          </Point>
          <Point>
            <b className="font-medium">感謝</b>：記下感謝耶和華、感謝對方的事。
          </Point>
          <Point>
            <b className="font-medium">回憶</b>：紀念日和照片回憶。
          </Point>
          <Point>
            <b className="font-medium">研讀</b>：特質庫和研讀資料。
          </Point>
        </ul>
      ),
    },
    {
      icon: <Smartphone className="size-7" />,
      eyebrow: 'Tips',
      title: '幾個小技巧',
      body: (
        <ul className="space-y-3">
          <Point>
            <Search className="mr-1 inline size-4 align-[-2px]" />
            右上角放大鏡可以搜尋全部資料。
          </Point>
          <Point>
            <Settings className="mr-1 inline size-4 align-[-2px]" />
            點右上角頭像進設定：改名字、改密碼、字體大小、深色模式、備份。
          </Point>
          {!standalone && (
            <Point>
              {isIOS ? '用 Safari 按「分享」→「加入主畫面」' : '在瀏覽器選單按「加到主畫面」'}，就能像 App 一樣打開，沒網路也看得到上次的資料。
            </Point>
          )}
          <Point>想再看一次這個導覽：設定 → 使用導覽。</Point>
        </ul>
      ),
    },
  ]

  useEffect(() => {
    if (!open) return
    setI(0)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [open])

  if (!open) return null
  const last = i === steps.length - 1
  const step = steps[i]

  const finish = () => {
    if (user) markSeen(user.id)
    onClose()
  }
  const go = (d: number) => setI((v) => Math.max(0, Math.min(steps.length - 1, v + d)))

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col bg-cream sm:items-center sm:justify-center sm:bg-black/45 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="使用導覽"
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') go(1)
        if (e.key === 'ArrowLeft') go(-1)
        if (e.key === 'Escape') finish()
      }}
      tabIndex={-1}
    >
      <div
        className="pt-safe pb-safe flex h-full w-full flex-col bg-cream sm:h-auto sm:max-w-md sm:rounded-3xl sm:shadow-2xl"
        onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touch.current === null) return
          const dx = e.changedTouches[0].clientX - touch.current
          touch.current = null
          if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1)
        }}
      >
        <div className="flex items-center justify-between px-4 pt-3">
          <button type="button" onClick={() => go(-1)} className={cx('grid size-10 place-items-center rounded-full text-ink/60', i === 0 && 'invisible')} aria-label="上一步">
            <ChevronLeft className="size-5" />
          </button>
          <p className="text-xs tabular-nums text-ink/55">
            {i + 1} / {steps.length}
          </p>
          <button type="button" onClick={finish} className="flex h-10 items-center gap-1 rounded-full px-3 text-sm text-ink/60" aria-label="跳過導覽">
            {last ? <X className="size-5" /> : '跳過'}
          </button>
        </div>

        <div className="flex flex-1 flex-col justify-center px-7 py-6 sm:min-h-[26rem]" aria-live="polite">
          <div className="mb-5 grid size-14 place-items-center rounded-2xl bg-olive text-cream">{step.icon}</div>
          <p className="eyebrow mb-1.5">{step.eyebrow}</p>
          <h2 className="mb-4 text-2xl font-semibold leading-snug">{step.title}</h2>
          <div className="text-[0.9375rem] leading-relaxed text-ink/85">{step.body}</div>
        </div>

        <div className="px-7 pb-6">
          <div className="mb-5 flex justify-center gap-1.5" aria-hidden>
            {steps.map((_, n) => (
              <span key={n} className={cx('h-1.5 rounded-full transition-all', n === i ? 'w-5 bg-olive' : 'w-1.5 bg-ink/20')} />
            ))}
          </div>
          <Button onClick={() => (last ? finish() : go(1))} className="w-full">
            {last ? '開始使用' : '下一步'}
          </Button>
        </div>
      </div>
    </div>
  )
}
