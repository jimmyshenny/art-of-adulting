// Kiwi 的動作：散步、打滾、追球、逗貓棒、鑽紙箱、踩奶、睡覺、炸毛。直接改 DOM，不經過 React，動起來才順
import type { Pose } from './catArt'
import type { LineKind } from './lines'

type Mood = 'idle' | 'glad' | 'sleep'
type Move = 'walk' | 'roll' | 'stretch' | 'sit' | 'box' | 'ball' | 'knead' | 'blink' | 'puff' | 'nap' | 'bird' | 'scratch'
export interface CatOptions {
  /** 自己會做的事和比重 */
  moves: Partial<Record<Move, number>>
  /** 走動範圍的最右邊（0～1） */
  maxX?: number
  /** 晚上了，比較常在睡覺 */
  night: () => boolean
  /** 剛從別的地方點進來：接著剛剛在做的事（在睡就繼續睡） */
  follow?: boolean
  /** 說話；null＝動作做完了，可以聊別的 */
  onSay?: (kind: LineKind | null) => void
}
export interface CatLife {
  touch: (part: 'head' | 'chin' | 'body') => void
  /** 順著毛摸，摸越久反應越多 */
  stroke: () => void
  slowBlink: () => void
  eat: (howMany: number) => void
  throwBall: () => void
  enterBox: () => void
  /** 逗貓棒的位置（0～1），null＝收起來 */
  wand: (x: number | null) => void
  goTo: (x: number) => void
  cheer: () => void
  destroy: () => void
}

const REDUCED = '(prefers-reduced-motion: reduce)'
/** 最後一次看到牠在做什麼，打開牠的家時接著演 */
let lastPose: Pose = 'sit'
const FX = ['r-jump', 'r-purr', 'r-eat', 'r-puff', 'r-blink', 'r-shake']

/** stage 裡面要有 [data-cat=walker]（會移動的）和 [data-cat=body]（貓）；有 [data-cat=ball] 才會玩球 */
export function startCat(stage: HTMLElement, opt: CatOptions): CatLife {
  const walker = stage.querySelector<HTMLElement>('[data-cat=walker]')!
  const body = stage.querySelector<HTMLElement>('[data-cat=body]')!
  const ball = stage.querySelector<HTMLElement>('[data-cat=ball]')
  const calm = window.matchMedia?.(REDUCED)
  const max = opt.maxX ?? 1
  const timers = new Set<number>()
  let plan = 0 // 接下來要做的事
  let busy = 0 // 正在回應你（摸、餵），這時候不會自己亂跑
  let furT = 0
  let spot = 0.5
  let toy = 0.86
  let napping = false
  let strokes = 0
  let strokeT = 0
  let heartAt = 0
  let wandX: number | null = null
  let bats = 0

  const later = (fn: () => void, ms: number) => {
    const t = window.setTimeout(() => {
      timers.delete(t)
      fn()
    }, ms)
    timers.add(t)
    return t
  }
  const cancel = (t: number) => {
    window.clearTimeout(t)
    timers.delete(t)
  }
  const next = (fn: () => void, ms: number) => {
    cancel(plan)
    plan = later(fn, ms)
  }
  const pose = (p: Pose) => (body.dataset.pose = lastPose = p)
  const mood = (m: Mood) => (stage.dataset.mood = m)
  const face = (left: boolean) => body.classList.toggle('left', left)
  const room = () => stage.clientWidth - walker.offsetWidth
  const put = (x: number, ms = 0) => {
    walker.style.transition = ms ? `left ${ms}ms linear` : 'none'
    walker.style.left = `calc((100% - var(--cw)) * ${x})`
    walker.style.setProperty('--x', String(x)) // 頭上的泡泡靠這個避免超出畫面
  }
  const visible = () => !document.hidden && stage.offsetParent !== null
  const free = () => visible() && !busy && wandX === null && !calm?.matches

  /** 停在現在走到的地方 */
  function halt() {
    cancel(plan)
    const r = room()
    if (r > 0) spot = Math.min(1, Math.max(0, (walker.getBoundingClientRect().left - stage.getBoundingClientRect().left) / r))
    put(spot)
    void walker.offsetWidth
  }
  function walkTo(to: number, then: () => void, speed = 0.075) {
    halt()
    const x = Math.min(max, Math.max(0, to))
    const ms = (Math.abs(x - spot) * room()) / speed
    if (ms < 120 || calm?.matches) {
      spot = x
      put(x)
      return then()
    }
    face(x < spot)
    pose('walk')
    put(x, ms)
    next(() => {
      spot = x
      then()
    }, ms)
  }
  const rest = (ms = 1800 + Math.random() * 3000) => {
    stage.classList.remove(...FX)
    mood('idle')
    pose('sit')
    next(roam, ms)
  }
  /** 睡覺：睡一陣子，醒來伸懶腰；晚上睡比較久 */
  function nap() {
    napping = true
    mood('sleep')
    pose('sleep')
    opt.onSay?.('zzz')
    next(wake, opt.night() ? 90000 : 25000 + Math.random() * 25000)
  }
  function wake() {
    napping = false
    if (!visible()) return next(roam, 2500)
    opt.onSay?.('stretch')
    hold('stretch', 2400)
  }
  /** 每次看到牠，都在做不同的事 */
  function arrive() {
    cancel(plan)
    cancel(busy)
    busy = 0
    napping = false
    stage.classList.remove('ball-on')
    spot = Math.random() * max
    put(spot)
    face(Math.random() < 0.5)
    mood('idle')
    if (calm?.matches) return void pose(opt.night() ? 'sleep' : 'sit')
    if (Math.random() < (opt.night() ? 0.65 : 0.2)) return nap()
    // 其他的機會一樣大，才不會老是在走路
    const kinds = (Object.keys(opt.moves) as Move[]).filter((m) => opt.moves[m] && m !== 'nap' && m !== 'puff')
    act(kinds[Math.floor(Math.random() * kinds.length)])
  }
  function hold(p: Pose, ms: number, m: Mood = 'idle') {
    stage.classList.remove(...FX)
    pose(p)
    mood(m)
    next(() => rest(), ms)
  }
  /** 自己決定接下來做什麼 */
  function roam() {
    if (!free()) return next(roam, 2500)
    mood('idle')
    const list = Object.entries(opt.moves) as [Move, number][]
    let n = Math.random() * list.reduce((t, [, w]) => t + w, 0)
    act(list.find(([, w]) => (n -= w) < 0)?.[0] ?? 'sit')
  }
  function act(move: Move) {
    if (move === 'walk') walkTo(Math.random() * max, rest)
    else if (move === 'roll') hold('roll', 2800, 'glad')
    else if (move === 'stretch') hold('stretch', 2400)
    else if (move === 'box') hold('box', 4200)
    else if (move === 'knead') hold('knead', 3200, 'glad')
    else if (move === 'blink') (fx('r-blink'), next(() => rest(), 2600))
    else if (move === 'puff') startle()
    else if (move === 'nap') nap()
    else if (move === 'bird') walkTo(0.12, () => (face(true), opt.onSay?.('bird'), hold('sit', 4500)))
    else if (move === 'scratch') walkTo(0.86, () => (face(false), opt.onSay?.('scratch'), hold('play', 3200, 'glad')))
    else if (move === 'ball' && ball) (kick(), hunt(1))
    else rest()
  }

  /* ---- 效果 ---- */
  function fx(name: string) {
    stage.classList.remove(...FX)
    void stage.offsetWidth
    stage.classList.add(name)
  }
  function hearts(n: number) {
    if (calm?.matches) return
    for (let i = 0; i < n; i++) {
      const s = document.createElement('span')
      s.className = 'kiwi-heart'
      s.textContent = '♥'
      s.style.left = `${38 + Math.random() * 24}%`
      s.style.animationDelay = `${i * 0.16}s`
      walker.append(s)
      later(() => s.remove(), 1900 + i * 160)
    }
  }
  /** 毛蓬起來，過一陣子再順回去 */
  function puff() {
    cancel(furT)
    stage.classList.add('puff')
    furT = later(() => stage.classList.remove('puff'), 14000 + Math.random() * 8000)
  }
  function startle() {
    pose('sit')
    fx('r-puff')
    puff()
    opt.onSay?.('puff')
    next(() => rest(), 1900)
  }
  /** 回應你：做完動作才回到平常的樣子 */
  function react(o: { fx?: string; pose?: Pose; mood?: Mood; say?: LineKind; ms: number; then?: () => void }) {
    cancel(busy)
    halt()
    napping = false
    pose(o.pose ?? 'sit')
    mood(o.mood ?? 'glad')
    if (o.fx) fx(o.fx)
    if (o.say) opt.onSay?.(o.say)
    busy = later(() => {
      busy = 0
      stage.classList.remove(...FX)
      if (o.then) return o.then()
      opt.onSay?.(null)
      rest(1500)
    }, o.ms)
  }

  /* ---- 毛線球 ---- */
  function kick() {
    if (!ball) return
    stage.classList.add('ball-on')
    let x = toy
    while (Math.abs(x - toy) < 0.3) x = 0.05 + Math.random() * 0.9
    const d = Math.abs(x - toy)
    ball.style.setProperty('--turn', `${(x - toy) * 900}deg`)
    ball.style.transitionDuration = `${500 + d * 700}ms`
    ball.style.left = `calc((100% - ${ball.offsetWidth}px) * ${x})`
    toy = x
  }
  function hunt(times: number) {
    const r = room()
    const w = walker.offsetWidth
    const size = ball?.offsetWidth ?? 0
    const bx = toy * (stage.clientWidth - size) + size / 2
    const left = bx < spot * r + w / 2
    walkTo(
      (bx - w * (left ? 0.22 : 0.78)) / Math.max(1, r),
      () => {
        face(left)
        pose('play')
        mood('glad')
        next(() => {
          if (times > 0) {
            kick()
            hunt(times - 1)
          } else {
            stage.classList.remove('ball-on')
            opt.onSay?.(null)
            if (Math.random() < 0.5) hold('roll', 2600, 'glad')
            else rest()
          }
        }, 1000)
      },
      0.11,
    )
  }

  /* ---- 逗貓棒：追著手指跑，追到就撲 ---- */
  function chase() {
    if (wandX === null) return rest(900)
    const r = Math.max(1, room())
    const target = Math.min(max, Math.max(0, (wandX * stage.clientWidth - walker.offsetWidth / 2) / r))
    halt()
    const gap = (target - spot) * r
    if (Math.abs(gap) > 26 && !calm?.matches) {
      const ms = Math.abs(gap) / 0.19
      face(gap < 0)
      mood('idle')
      pose('walk')
      put(target, ms)
      next(chase, Math.min(ms, 200))
      return
    }
    face(wandX * stage.clientWidth < spot * r + walker.offsetWidth / 2)
    pose('play')
    mood('glad')
    bats++
    if (bats % 6 === 0) {
      fx('r-jump')
      hearts(2)
      opt.onSay?.('catch')
      next(chase, 900)
    } else next(chase, 340)
  }

  // 換頁回來、重新打開 App 時，換一件事做
  let shown = visible()
  let away = 0
  const seen = new ResizeObserver(() => {
    const now = stage.clientWidth > 0
    if (now && !shown) arrive()
    shown = now
  })
  seen.observe(stage)
  const onVisible = () => {
    if (document.hidden) away = Date.now()
    else if (Date.now() - away > 20000 && shown) arrive()
  }
  document.addEventListener('visibilitychange', onVisible)

  if (opt.follow) {
    put(spot)
    if (lastPose === 'sleep') nap()
    else rest(2500)
  } else arrive()

  return {
    touch(part) {
      if (napping) return react({ fx: 'r-blink', mood: 'idle', say: 'wake', ms: 2600 })
      if (part === 'chin') return react({ fx: 'r-shake', mood: 'idle', say: 'chin', ms: 1800 })
      if (body.dataset.pose === 'roll') return react({ pose: 'roll', say: 'belly', ms: 2400 })
      const n = Math.random()
      if (n < 0.12) {
        puff()
        return react({ fx: 'r-puff', mood: 'idle', say: 'puff', ms: 2000 })
      }
      if (part === 'head') {
        hearts(3)
        return react({ fx: 'r-purr', say: 'purr', ms: 2000 })
      }
      if (n < 0.55) {
        hearts(1)
        return react({ fx: 'r-jump', say: 'jump', ms: 1600 })
      }
      return react({ pose: 'roll', say: 'roll', ms: 2800 })
    },
    stroke() {
      cancel(strokeT)
      strokeT = later(() => (strokes = 0), 2500)
      strokes++
      if (Date.now() - heartAt > 220) {
        heartAt = Date.now()
        hearts(1)
      }
      if (strokes === 5) return react({ pose: 'knead', say: 'knead', ms: 3400 })
      if (strokes >= 9) {
        strokes = 0
        return react({ pose: 'roll', say: 'roll', ms: 3000 })
      }
      if (strokes === 1 || !busy) react({ fx: 'r-purr', say: 'purr', ms: 1900 })
    },
    slowBlink() {
      react({ fx: 'r-blink', mood: 'idle', say: 'blink', ms: 2800 })
      later(() => hearts(1), 1500)
    },
    eat(n) {
      react({
        fx: 'r-eat',
        say: n >= 6 ? 'full' : n >= 3 ? 'more' : 'eat',
        ms: 2100,
        // 吃完不會每次都一樣：打滾、慢慢眨眼、踩一踩，或舔舔嘴巴
        then: () => {
          const x = Math.random()
          if (n >= 6) return react({ pose: 'roll', ms: 3200 })
          if (x < 0.25) return react({ pose: 'roll', say: 'after', ms: 2600 })
          if (x < 0.5) return react({ fx: 'r-blink', mood: 'idle', say: 'blink', ms: 2800 })
          if (x < 0.7) return react({ pose: 'knead', say: 'knead', ms: 2800 })
          return react({ say: 'after', ms: 2000 })
        },
      })
    },
    throwBall() {
      cancel(busy)
      busy = 0
      napping = false
      mood('idle')
      opt.onSay?.('ball')
      kick()
      hunt(2)
    },
    enterBox() {
      react({ pose: 'box', mood: 'idle', say: 'box', ms: 4200, then: () => react({ fx: 'r-jump', say: 'boxOut', ms: 1700 }) })
    },
    wand(x) {
      const start = wandX === null && x !== null
      wandX = x
      if (start) {
        cancel(busy)
        busy = 0
        napping = false
        bats = 0
        opt.onSay?.('wand')
        chase()
      } else if (x === null) {
        halt()
        opt.onSay?.(null)
        rest(900)
      }
    },
    goTo(x) {
      if (busy || wandX !== null) return
      napping = false
      mood('idle')
      walkTo((x * stage.clientWidth - walker.offsetWidth / 2) / Math.max(1, room()), () => rest())
    },
    cheer() {
      hearts(2)
      react({ fx: 'r-jump', ms: 1300 })
    },
    destroy() {
      timers.forEach((t) => window.clearTimeout(t))
      timers.clear()
      seen.disconnect()
      document.removeEventListener('visibilitychange', onVisible)
    },
  }
}
