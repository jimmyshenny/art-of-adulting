import { ChevronRight, ImagePlus } from 'lucide-react'
import { cx } from '../../components/ui'
import { yearsText, type Anniversary, type Upcoming } from '../../lib/memories'
import type { useHomeHero } from './useHomeHero'

const focusClass = { top: 'object-top', center: 'object-center', bottom: 'object-bottom' } as const

/** 首頁最上面：合照＋經文，下面一條紀念日倒數 */
export function HomeHero({
  api,
  soon,
  lift,
  onOpenSettings,
  onOpenMemories,
}: {
  api: ReturnType<typeof useHomeHero>
  soon: { a: Anniversary; u: Upcoming }[]
  /** 貓咪的泡泡會浮在照片下緣：經文往上讓一點，才不會被蓋住 */
  lift: boolean
  onOpenSettings: () => void
  onOpenMemories: () => void
}) {
  if (api.missing || !api.loaded) return soon.length ? <Countdown soon={soon} onOpen={onOpenMemories} /> : null
  const h = api.hero

  const photo = h.photo ? (
    <img src={h.photo} alt="我們的合照" className={cx('size-full object-cover', focusClass[h.photo_focus])} />
  ) : (
    <button type="button" onClick={onOpenSettings} className="flex size-full flex-col items-center justify-center gap-1.5 bg-paper text-ink/50">
      <ImagePlus className="size-6" />
      <span className="text-xs">放一張合照</span>
    </button>
  )

  return (
    <section aria-label="我們" className="space-y-2.5">
      {h.layout === 'overlay' ? (
        <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-paper sm:aspect-[16/9]">
          {photo}
          <div className={cx('pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 via-black/25 to-transparent px-5 pt-16 text-white', lift ? 'pb-14' : 'pb-5')}>
            <p className="font-serif text-xl leading-snug tracking-wide">{h.verse_text}</p>
            {h.verse_ref && <p className="mt-1 text-xs tracking-[0.15em] opacity-85">{h.verse_ref}</p>}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 overflow-hidden rounded-3xl bg-paper">
          <div className="aspect-[4/5] overflow-hidden">{photo}</div>
          <div className={cx('flex flex-col justify-center px-4 pt-5 sm:px-6', lift ? 'pb-14' : 'pb-5')}>
            <span className="mb-3 block h-px w-6 bg-olive/50" aria-hidden />
            <p className="font-serif text-lg leading-relaxed tracking-wide text-ink sm:text-xl">{h.verse_text}</p>
            {h.verse_ref && <p className="mt-2 text-xs tracking-[0.15em] text-olive">{h.verse_ref}</p>}
          </div>
        </div>
      )}
      {soon.length > 0 && <Countdown soon={soon} onOpen={onOpenMemories} />}
    </section>
  )
}

function Countdown({ soon, onOpen }: { soon: { a: Anniversary; u: Upcoming }[]; onOpen: () => void }) {
  return (
    <div className="space-y-2">
      {soon.slice(0, 2).map(({ a, u }) => (
        <button
          key={a.id}
          type="button"
          onClick={onOpen}
          className={cx('flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left', u.days === 0 ? 'border-olive bg-olive text-cream' : 'border-ink/12 bg-cream')}
        >
          <span className={cx('shrink-0 text-sm font-semibold tabular-nums', u.days === 0 ? '' : 'text-olive')}>{u.days === 0 ? '今天' : u.days === 1 ? '明天' : `${u.days} 天後`}</span>
          <span className="min-w-0 flex-1 truncate text-[0.9375rem]">
            {u.days === 0 ? `是${a.title}` : a.title}
            <span className={cx('ml-1.5 text-xs', u.days === 0 ? 'opacity-85' : 'text-ink/55')}>
              {[u.date.slice(5).replace('-', '/'), yearsText(a.kind, u.years)].filter(Boolean).join(' · ')}
            </span>
          </span>
          <ChevronRight className="size-4 shrink-0 opacity-60" />
        </button>
      ))}
    </div>
  )
}
