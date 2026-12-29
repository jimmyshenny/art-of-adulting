import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent, type ReactNode } from 'react'
import { Pencil } from 'lucide-react'
import { Button, Modal, cx } from '../../components/ui'
import { useToast } from '../../components/Toast'
import { useAuth } from '../../context/AuthContext'
import { useHousehold } from '../../context/HouseholdContext'
import { MessageInput } from '../messages/MessageInput'
import { useMessages } from '../messages/MessagesProvider'
import { NoteSheet } from '../messages/NoteSheet'
import { toMessage } from '../../lib/errors'
import { timeAgo } from '../activity/useActivity'
import { startCat, type CatLife } from './catLife'
import { chat, say, spaced, type LineKind } from './lines'
import { FishIcon, KiwiBody, isNight } from './Kiwi'
import { usePet } from './PetProvider'
import { BoxIcon, RoomScene, WandIcon, YarnIcon } from './RoomScene'

const SHAPES: [number, string][] = [[0.25, '輕巧'], [0.55, '剛剛好'], [0.85, '圓潤']]

/** 點 Kiwi 打開：摸摸、餵點心、毛線球、逗貓棒、紙箱 */
export function KiwiRoom({ onClose }: { onClose: () => void }) {
  const { pet, name, snacks, fat, missing, hints, feed, rename } = usePet()
  const { user } = useAuth()
  const { nameOf } = useHousehold()
  const toast = useToast()
  const [night] = useState(isNight)
  const stage = useRef<HTMLDivElement>(null)
  const feather = useRef<HTMLSpanElement>(null)
  const life = useRef<CatLife | null>(null)
  const [bubble, setBubble] = useState('')
  const spokeAt = useRef(0)
  const holdUntil = useRef(0) // 剛答應幫忙傳話，先別急著聊別的
  const { ready, partner, items } = useMessages()
  const [notesOpen, setNotesOpen] = useState(false)
  const [wand, setWand] = useState(false)
  const [feeding, setFeeding] = useState(false)
  const meals = useRef({ n: 0, at: 0 })
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(name)

  // 聊天用的話：家裡今天的事＋誰剛剛餵過
  const fedBy = pet?.last_fed_by && pet.last_fed_at ? { who: pet.last_fed_by === user?.id ? '你' : nameOf(pet.last_fed_by), ago: timeAgo(pet.last_fed_at), mine: pet.last_fed_by === user?.id, at: new Date(pet.last_fed_at).getTime() } : null
  const talk = useRef({ snacks, hints: [] as string[] })
  talk.current = { snacks, hints: [...hints, ...(fedBy && !fedBy.mine && Date.now() - fedBy.at < 12 * 3600000 ? [`${fedBy.who} ${fedBy.ago}餵過我了`] : [])] }
  const speak = useCallback((kind: LineKind | null) => {
    if (Date.now() < holdUntil.current) return
    spokeAt.current = Date.now()
    setBubble(kind ? say(kind) : chat({ ...talk.current, hour: new Date().getHours() }))
  }, [])

  useEffect(() => {
    if (!stage.current) return
    const l = startCat(stage.current, {
      night: isNight,
      follow: true,
      onSay: speak,
      moves: { walk: 3, sit: 2.5, ball: 2, roll: 1.2, stretch: 0.8, box: 1.2, knead: 1, blink: 1, bird: night ? 0 : 1, scratch: 1, nap: night ? 2 : 0.5, puff: 0.5 },
    })
    life.current = l
    if (!spokeAt.current) speak(null)
    const t = window.setInterval(() => {
      if (Date.now() - spokeAt.current > 7000) speak(stage.current?.dataset.mood === 'sleep' ? 'zzz' : null)
    }, 2000)
    return () => {
      window.clearInterval(t)
      l.destroy()
    }
  }, [speak, night])

  /* ---- 手指：摸、順毛、長按、逗貓棒；眼睛跟著看 ---- */
  const touch = useRef<{ x: number; y: number; far: number; long: number; done: boolean } | null>(null)
  const at = (e: PointerEvent) => {
    const r = stage.current!.getBoundingClientRect()
    return { x: (e.clientX - r.left) / r.width, px: e.clientX - r.left, py: e.clientY - r.top }
  }
  function look(e: PointerEvent) {
    const s = stage.current!
    const w = s.querySelector('[data-cat=walker]')!.getBoundingClientRect()
    const dx = e.clientX - (w.left + w.width / 2)
    const dy = e.clientY - (w.top + w.height * 0.4)
    const d = Math.max(60, Math.hypot(dx, dy))
    s.style.setProperty('--lx', `${((dx / d) * 2.6).toFixed(2)}px`)
    s.style.setProperty('--ly', `${((dy / d) * 2.2).toFixed(2)}px`)
  }
  function moveFeather(e: PointerEvent) {
    const p = at(e)
    if (feather.current) feather.current.style.transform = `translate(${p.px}px, ${p.py}px)`
    life.current?.wand(Math.min(1, Math.max(0, p.x)))
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    look(e)
    const el = e.target as HTMLElement
    if (el.closest('[data-cat=ball]')) return
    if (wand) {
      e.currentTarget.setPointerCapture(e.pointerId)
      return moveFeather(e)
    }
    if (!el.closest('[data-cat=body]')) {
      const { x } = at(e)
      return life.current?.goTo(x)
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    const t = { x: e.clientX, y: e.clientY, far: 0, long: 0, done: false }
    t.long = window.setTimeout(() => {
      if (t.far < 14 && touch.current === t) {
        t.done = true
        life.current?.slowBlink()
      }
    }, 600)
    touch.current = t
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    look(e)
    if (wand) return moveFeather(e)
    const t = touch.current
    if (!t) return
    t.far += Math.hypot(e.clientX - t.x, e.clientY - t.y)
    t.x = e.clientX
    t.y = e.clientY
    if (t.far > 48) {
      t.far = 15
      t.done = true
      life.current?.stroke()
    }
  }
  function up(e: PointerEvent<HTMLDivElement>) {
    const t = touch.current
    touch.current = null
    if (!t) return
    window.clearTimeout(t.long)
    if (t.done || e.type === 'pointercancel') return
    // 摸到哪裡：上面是頭，頭和身體中間是下巴（牠不喜歡），下面是身體
    const w = stage.current!.querySelector('[data-cat=walker]')!.getBoundingClientRect()
    const y = (e.clientY - w.top) / w.height
    const x = (e.clientX - w.left) / w.width
    life.current?.touch(y < 0.5 ? 'head' : y < 0.62 && x > 0.35 && x < 0.65 ? 'chin' : 'body')
  }

  /* ---- 玩具 ---- */
  const stopWand = () => {
    setWand(false)
    life.current?.wand(null)
  }
  function toggleWand() {
    if (wand) return stopWand()
    setWand(true)
    const s = stage.current!
    if (feather.current) feather.current.style.transform = `translate(${s.clientWidth * 0.75}px, ${s.clientHeight * 0.45}px)`
    life.current?.wand(0.75)
  }
  async function giveSnack() {
    if (wand) stopWand()
    if (!snacks) return speak('noSnack')
    setFeeding(true)
    try {
      if (await feed()) {
        const m = meals.current
        m.n = Date.now() - m.at < 60000 ? m.n + 1 : 1
        m.at = Date.now()
        life.current?.eat(m.n)
      } else speak('noSnack')
    } catch (e) {
      toast(toMessage(e), 'error')
    } finally {
      setFeeding(false)
    }
  }
  function passOn() {
    life.current?.cheer()
    holdUntil.current = Date.now() + 4000
    spokeAt.current = Date.now()
    setBubble(spaced(`好，我去跟${partner}說！`))
  }
  async function saveName(e: FormEvent) {
    e.preventDefault()
    const n = draft.trim()
    if (!n) return
    try {
      await rename(n)
      setEditing(false)
      toast(`以後就叫${n}`)
    } catch (e2) {
      toast(toMessage(e2), 'error')
    }
  }

  const kg = (3.2 + 4.8 * fat).toFixed(1)
  const shape = SHAPES.find(([f]) => fat < f)?.[1] ?? '圓滾滾'
  const body = useMemo(() => <KiwiBody fat={fat} />, [fat])

  return (
    <Modal open onClose={onClose} eyebrow="Our little cat" title={name}>
      <div
        ref={stage}
        className="kiwi relative -mx-5 -mt-5 h-[300px] select-none overflow-hidden"
        style={{ ['--cw' as string]: '168px', touchAction: wand ? 'none' : 'pan-y' }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onContextMenu={(e) => e.preventDefault()}
      >
        <RoomScene night={night} />
        <p className="kiwi-bubble" role="status">
          {bubble}
        </p>
        <button type="button" data-cat="ball" onClick={() => (wand && stopWand(), life.current?.throwBall())} className="kiwi-ball" aria-label="丟毛線球">
          <YarnIcon className="size-9" />
        </button>
        <div data-cat="walker" className="kiwi-walker bottom-3">
          <button type="button" data-cat="body" data-pose="sit" className="kiwi-body touch-none" onClick={(e) => e.detail === 0 && life.current?.touch('head')} aria-label={`摸摸${name}`}>
            {body}
          </button>
          <FishIcon className="kiwi-drop" />
        </div>
        <span ref={feather} className={cx('kiwi-feather', !wand && 'hidden')} aria-hidden>
          <WandIcon className="size-16" />
        </span>
      </div>

      <div className="mt-4 grid grid-cols-4 gap-2">
        <Toy label={snacks ? `餵點心 ×${snacks}` : '餵點心'} onClick={() => void giveSnack()} disabled={feeding || missing} main={snacks > 0}>
          <FishIcon className="w-9" />
        </Toy>
        <Toy label="毛線球" onClick={() => (wand && stopWand(), life.current?.throwBall())}>
          <YarnIcon className="size-8" />
        </Toy>
        <Toy label={wand ? '收起來' : '逗貓棒'} onClick={toggleWand} on={wand}>
          <WandIcon className="size-8" />
        </Toy>
        <Toy label="紙箱" onClick={() => (wand && stopWand(), life.current?.enterBox())}>
          <BoxIcon className="size-8" />
        </Toy>
      </div>
      <p className="mt-3 text-center text-sm text-ink/70">{wand ? '手指在房間裡滑動，牠會追過去' : '點一下摸摸牠，順著毛滑、按住不放也可以'}</p>

      {partner && ready && (
        <section aria-label="請貓咪傳話" className="mt-5 border-t hairline pt-4">
          <div className="mb-2 flex items-center justify-between gap-3 text-sm">
            <p className="font-medium">{spaced(`請${name}跟${partner}說`)}</p>
            {items.length > 0 && (
              <button type="button" onClick={() => setNotesOpen(true)} className="-my-3 min-h-11 shrink-0 text-xs text-olive">
                之前說過的
              </button>
            )}
          </div>
          <MessageInput onSent={passOn} />
          {notesOpen && <NoteSheet onClose={() => setNotesOpen(false)} />}
        </section>
      )}

      <div className="mt-5 border-t hairline pt-4 text-sm">
        {missing ? (
          <p className="text-ink/75">要先到 Supabase 執行最新的 SQL，才能餵點心和改名字。</p>
        ) : (
          <>
            {editing ? (
              <form onSubmit={(e) => void saveName(e)} className="flex items-center gap-2">
                <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={12} aria-label="貓咪的名字" className="min-w-0 flex-1 rounded-lg border border-ink/15 bg-cream px-3 py-2" />
                <Button type="submit" className="min-h-10 shrink-0 px-4" disabled={!draft.trim()}>
                  儲存
                </Button>
              </form>
            ) : (
              <button type="button" onClick={() => (setDraft(name), setEditing(true))} className="flex min-h-9 items-center gap-1.5 font-medium">
                {name} · {kg} 公斤 · {shape} <Pencil className="size-3.5 text-ink/45" aria-label="改名字" />
              </button>
            )}
            {fedBy && (
              <p className="mt-0.5 text-ink/70">
                {spaced(`${fedBy.who} ${fedBy.ago}餵過，總共吃了 ${pet!.eaten} 個`)}
              </p>
            )}
            <p className="mt-2 text-xs leading-relaxed text-ink/60">完成待辦、買好採買、記下「煮過了」、寫感謝或回憶，各得 1 個小魚餅乾。沒做也不會扣，牠也不會變瘦。</p>
          </>
        )}
      </div>
    </Modal>
  )
}

function Toy({ label, onClick, children, disabled, on, main }: { label: string; onClick: () => void; children: ReactNode; disabled?: boolean; on?: boolean; main?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={on}
      className={cx('flex min-h-[76px] flex-col items-center justify-center gap-1 rounded-2xl border text-xs transition-colors disabled:opacity-60', on ? 'border-olive bg-olive text-cream' : main ? 'border-olive/50 bg-cream font-medium text-ink' : 'border-ink/12 bg-cream text-ink/80')}
    >
      <span className="grid h-9 place-items-center">{children}</span>
      {label}
    </button>
  )
}
