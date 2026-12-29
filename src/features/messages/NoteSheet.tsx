import { useEffect, useState } from 'react'
import { ConfirmDialog, Modal } from '../../components/ui'
import { useToast } from '../../components/Toast'
import { useHousehold } from '../../context/HouseholdContext'
import { toMessage } from '../../lib/errors'
import { timeAgo } from '../activity/useActivity'
import { spaced } from '../pet/lines'
import { MessageInput } from './MessageInput'
import { useMessages, type Message } from './MessagesProvider'

/** 點泡泡打開：上面說一句，下面是之前說過的（新的在前面） */
export function NoteSheet({ onClose }: { onClose: () => void }) {
  const { items, ready, more, loadOlder, me, partner, markSeen, takeBack } = useMessages()
  const { nameOf } = useHousehold()
  const toast = useToast()
  const [undo, setUndo] = useState<Message | null>(null)
  const [busy, setBusy] = useState(false)

  const unread = items.filter((m) => m.author_id !== me && !m.seen_at).map((m) => m.id).join()
  useEffect(() => {
    if (unread) markSeen(unread.split(','))
  }, [unread, markSeen])

  async function confirmUndo() {
    if (!undo) return
    setBusy(true)
    try {
      await takeBack(undo.id)
      setUndo(null)
      toast('收回了')
    } catch (e) {
      toast(toMessage(e), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Modal open onClose={onClose} eyebrow="Little notes" title={spaced(`跟${partner ?? '對方'}說一句`)}>
        {ready === false ? (
          <p className="text-sm leading-relaxed text-ink/80">要先到 Supabase 的 SQL Editor 執行一次 phase26_messages.sql，再重新打開 App。</p>
        ) : (
          <>
            <MessageInput onSent={onClose} />
            {items.length > 0 && (
              <section aria-label="之前說過的" className="mt-6">
                <p className="border-b hairline pb-2 text-sm font-medium text-ink/75">之前說過的</p>
                <ul className="divide-y divide-ink/10">
                  {[...items].reverse().map((m) => {
                    const mine = m.author_id === me
                    return (
                      <li key={m.id} className="flex items-start gap-3 py-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="whitespace-pre-line break-words text-[0.9375rem] leading-relaxed">{m.body}</p>
                          <p className="text-xs text-ink/65">
                            {mine ? '你' : nameOf(m.author_id) || '前成員'} · {timeAgo(m.created_at)}
                            {mine && ` · ${m.seen_at ? spaced(`${partner ?? '對方'}看過了`) : '還沒看'}`}
                          </p>
                        </div>
                        {mine && (
                          <button type="button" onClick={() => setUndo(m)} className="-my-1 min-h-10 shrink-0 px-1 text-xs text-ink/65">
                            收回
                          </button>
                        )}
                      </li>
                    )
                  })}
                </ul>
                {more && (
                  <button type="button" onClick={loadOlder} className="mt-1 min-h-10 text-sm text-olive">
                    看更早的
                  </button>
                )}
              </section>
            )}
          </>
        )}
      </Modal>
      <ConfirmDialog
        open={!!undo}
        title="收回這句話？"
        message={
          <>
            「{undo?.body}」兩邊都會消失。{undo?.seen_at ? spaced(`${partner ?? '對方'}已經看過了。`) : '如果對方的手機已經跳出通知，通知不會跟著收回。'}
          </>
        }
        confirmLabel="收回"
        danger
        loading={busy}
        onConfirm={() => void confirmUndo()}
        onCancel={() => setUndo(null)}
      />
    </>
  )
}
