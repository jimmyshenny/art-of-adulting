import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Bell, X } from 'lucide-react'
import { Avatar, cx } from '../../components/ui'
import type { View } from '../../components/Layout'
import { useAuth } from '../../context/AuthContext'
import { useHousehold } from '../../context/HouseholdContext'
import { setTabIntent } from '../../lib/intent'
import { activityTarget, describe, timeAgo, useActivity, type Activity } from './useActivity'

/** 小鈴鐺：對方動了共同資料時出現紅點，點開看最近的動態 */
export function ActivityBell({ onNavigate, className }: { onNavigate: (v: View) => void; className?: string }) {
  const { user } = useAuth()
  const { household, nameOf } = useHousehold()
  const api = useActivity(household?.id, user?.id)
  const [open, setOpen] = useState(false)
  const seenAtOpen = useRef('')

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open])

  if (api.missing) return null

  function toggle() {
    if (!open) {
      seenAtOpen.current = api.seen // 打開時記住哪些是新的，好標出來
      api.markSeen()
      void api.reload()
    }
    setOpen((v) => !v)
  }

  function go(a: Activity) {
    const t = activityTarget(a)
    if (t.lifeTab) setTabIntent('life', t.lifeTab)
    if (t.growTab) setTabIntent('grow', t.growTab)
    setOpen(false)
    if (a.action !== 'delete' && a.action !== 'unshare') {
      onNavigate(t.view)
      // 公告：帶到設定頁的通知區塊
      if (a.entity === 'notice') window.setTimeout(() => document.querySelector('[data-tour="notify"]')?.scrollIntoView({ block: 'start' }), 80)
    }
  }

  // 依日期分組
  const groups: [string, Activity[]][] = []
  const today = new Date().toDateString()
  const yesterday = new Date(Date.now() - 86400000).toDateString()
  for (const a of api.items) {
    const d = new Date(a.created_at)
    const k = d.toDateString() === today ? '今天' : d.toDateString() === yesterday ? '昨天' : `${d.getMonth() + 1}/${d.getDate()}`
    const g = groups.find((x) => x[0] === k)
    if (g) g[1].push(a)
    else groups.push([k, [a]])
  }

  return (
    <>
      <button
        type="button"
        onClick={toggle}
        data-tour="bell"
        className={cx('relative grid size-10 place-items-center rounded-full text-ink/75 hover:bg-ink/5', className)}
        aria-label={api.unread ? `動態，有 ${api.unread} 則新的` : '動態'}
      >
        <Bell className="size-5" />
        {api.unread > 0 && <span className="absolute right-2 top-2 size-2.5 rounded-full bg-clay ring-2 ring-cream" aria-hidden />}
      </button>

      {open &&
        createPortal(
        <div className="fixed inset-0 z-50 flex flex-col bg-cream sm:items-start sm:bg-black/30 sm:p-6 sm:pt-[8vh]" role="dialog" aria-modal="true" aria-label="動態" onClick={() => setOpen(false)}>
          <div
            className="pt-safe flex h-full w-full flex-col bg-cream sm:ml-[15rem] sm:h-auto sm:max-h-[75vh] sm:max-w-md sm:rounded-2xl sm:shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b hairline px-5 py-3">
              <div>
                <p className="eyebrow">Activity</p>
                <h2 className="text-lg font-semibold">動態</h2>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="grid size-10 place-items-center rounded-full text-ink/65 hover:bg-ink/5" aria-label="關閉">
                <X className="size-5" />
              </button>
            </div>
            <div className="pb-safe flex-1 overflow-y-auto px-5 py-3">
              {api.items.length === 0 ? (
                <p className="py-10 text-center text-sm text-ink/60">最近沒有新的動態。對方新增、修改或刪除共同的東西時，會顯示在這裡。</p>
              ) : (
                <div className="space-y-5">
                  {groups.map(([day, list]) => (
                    <section key={day}>
                      <p className="eyebrow mb-1">{day}</p>
                      <ul className="divide-y divide-ink/10">
                        {list.map((a) => {
                          const d = describe(a)
                          const isNew = a.created_at > seenAtOpen.current
                          const system = !a.actor_id
                          const name = system ? '系統公告' : nameOf(a.actor_id)
                          return (
                            <li key={a.id}>
                              <button type="button" onClick={() => go(a)} className="flex w-full items-start gap-3 py-3 text-left">
                                {system ? (
                                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-olive text-cream" aria-hidden>
                                    <Bell className="size-4" />
                                  </span>
                                ) : (
                                  <Avatar name={name} size="sm" />
                                )}
                                <div className="min-w-0 flex-1">
                                  <p className="text-[0.9375rem] leading-snug">
                                    <span className="font-medium">{name}</span>
                                    {system ? <span className="block">{d.text}</span> : <> {d.text}</>}
                                  </p>
                                  <p className="mt-0.5 text-xs text-ink/55">
                                    {timeAgo(a.created_at)}
                                    {d.sub && ` · ${d.sub}`}
                                  </p>
                                </div>
                                {isNew && <span className="mt-2 size-2 shrink-0 rounded-full bg-clay" aria-label="新的" />}
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    </section>
                  ))}
                  <p className="pb-2 text-xs text-ink/50">只顯示對方對「共同」資料的變動和系統公告，保留 30 天。</p>
                </div>
              )}
            </div>
          </div>
        </div>,
          document.body,
        )}
    </>
  )
}
