import { cx } from './ui'

export function Brand({ size = 'md', className }: { size?: 'sm' | 'md' | 'lg'; className?: string }) {
  return (
    <div className={cx('leading-none', className)}>
      <p
        className={cx(
          'font-serif font-semibold tracking-[0.14em] text-ink',
          size === 'lg' ? 'text-[34px] sm:text-[42px]' : size === 'md' ? 'text-[22px]' : 'text-[15px] whitespace-nowrap',
        )}
      >
        THE ART OF ADULTING
      </p>
      <p className={cx('mt-2 text-[13px] tracking-[0.12em] text-olive', size === 'lg' && 'mt-3 text-sm')}><span className="whitespace-nowrap">Jimmy &amp; Shenny ·</span> <span className="whitespace-nowrap">我們的婚姻生活手冊</span></p>
    </div>
  )
}

/** 小小的分隔裝飾 */
export function Ornament({ className }: { className?: string }) {
  return (
    <div className={cx('flex items-center gap-3 text-wood/70', className)} aria-hidden>
      <span className="h-px flex-1 bg-wood/30" />
      <span className="font-serif text-sm italic">&amp;</span>
      <span className="h-px flex-1 bg-wood/30" />
    </div>
  )
}
