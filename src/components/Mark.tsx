/** 把關鍵字標出來 */
export function Mark({ text, q }: { text: string; q?: string }) {
  const k = q?.trim()
  const i = k ? text.toLowerCase().indexOf(k.toLowerCase()) : -1
  if (!k || i < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded-sm bg-olive/20 px-0.5 text-ink">{text.slice(i, i + k.length)}</mark>
      {text.slice(i + k.length)}
    </>
  )
}
