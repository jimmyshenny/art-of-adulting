import { useState, type FormEvent } from 'react'
import { Loader2, SendHorizontal } from 'lucide-react'
import { useToast } from '../../components/Toast'
import { cx } from '../../components/ui'
import { toMessage } from '../../lib/errors'
import { readNoteDraft, saveNoteDraft } from '../../lib/resume'
import { spaced } from '../pet/lines'
import { usePet } from '../pet/PetProvider'
import { MAX_CHARS, useMessages } from './MessagesProvider'

// 還沒選字的注音：一個音算一個字，選完字數字也不會跳（ㄨㄛˇ → 我，都是 1）
const ZHUYIN = /(?:[ㄅ-ㄙ][ㄧ-ㄩ]?[ㄚ-ㄦ]?|[ㄧ-ㄩ][ㄚ-ㄦ]?|[ㄚ-ㄦ])[ˊˇˋ˙ˉ ]?/g
/** 照看到的算：❤️、👨‍👩‍👧 這種也是一個字 */
const count = (s: string) => [...new Intl.Segmenter('zh', { granularity: 'grapheme' }).segment(s.replace(ZHUYIN, '字'))].length

/** 打一句話，貓咪傳過去。打到一半滑出去，回來還在 */
export function MessageInput({ onSent }: { onSent: () => void }) {
  const { me, partner, send } = useMessages()
  const { show, name } = usePet()
  const toast = useToast()
  const [text, setText] = useState(() => readNoteDraft(me))
  const [busy, setBusy] = useState(false)
  const left = MAX_CHARS - count(text.trim())

  function change(v: string) {
    setText(v)
    if (me) saveNoteDraft(me, v)
  }
  async function submit(e: FormEvent) {
    e.preventDefault()
    const body = text.trim()
    if (!body || left < 0 || busy) return
    setBusy(true)
    try {
      await send(body)
      change('')
      toast(spaced(show === 'off' ? `傳給${partner}了` : `${name}跑去跟${partner}說了`))
      onSent()
    } catch (err) {
      toast(toMessage(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)}>
      <div className="flex items-center gap-2">
        {/* 不用 maxLength 硬擋：注音還沒選字時會先佔好幾個字，快滿時會打不進去 */}
        <input
          value={text}
          onChange={(e) => change(e.target.value)}
          enterKeyHint="send"
          autoComplete="off"
          placeholder="下班順便買牛奶～"
          aria-label={spaced(`跟${partner}說一句`)}
          aria-invalid={left < 0}
          className="min-h-11 min-w-0 flex-1 rounded-full border border-ink/15 bg-cream px-4 placeholder:text-ink/50 focus:border-olive focus:outline-none"
        />
        <button type="submit" disabled={!text.trim() || left < 0 || busy} aria-label="傳出去" className="grid size-11 shrink-0 place-items-center rounded-full bg-olive text-cream transition-opacity disabled:opacity-35">
          {busy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <SendHorizontal className="size-5" aria-hidden />}
        </button>
      </div>
      <p className={cx('mt-1.5 px-1 text-xs', left < 0 ? 'text-clay' : 'text-ink/65')} role="status">
        {left < 0 ? `多了 ${-left} 個字，短一點泡泡才裝得下` : text.trim() ? `還可以打 ${left} 個字` : `${MAX_CHARS} 個字以內，會冒在對方首頁的貓咪頭上`}
      </p>
    </form>
  )
}
