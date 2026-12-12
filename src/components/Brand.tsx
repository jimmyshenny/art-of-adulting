import { cx } from './ui'

export function Brand({ size = 'md', className }: { size?: 'sm' | 'md' | 'lg'; className?: string }) {
  return (
    <div className={cx('leading-none', className)}>
      <p
        className={cx(
          'font-serif font-semibold tracking-[0.12em] text-ink',
          size === 'lg' ? 'text-[2.125rem] sm:text-[2.625rem]' : size === 'md' ? 'text-[1.375rem]' : 'text-[0.9375rem] whitespace-nowrap',
        )}
      >
        鳴日之心 家庭小窩
      </p>
      <p className={cx('mt-2 text-[0.8125rem] tracking-[0.12em] text-olive', size === 'lg' && 'mt-3 text-sm')}><span className="whitespace-nowrap">Jimmy &amp; Shenny ·</span> <span className="whitespace-nowrap">我們的婚姻生活手冊</span></p>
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
