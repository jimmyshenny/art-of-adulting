// 記帳用的小計算機：只認得數字和 ＋－×÷，自己算，不用 eval
export type CalcKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '00' | '.' | '+' | '−' | '×' | '÷' | '=' | 'back' | 'clear'

const OPS = '+−×÷'
const isOp = (c: string | undefined) => !!c && OPS.includes(c)
const MAX_LEN = 40

/** 有沒有算式（不是單純一個數字） */
export const hasOp = (s: string) => /[+−×÷]/.test(s)

/** 用鍵盤打字、貼上時整理成看得懂的樣子 */
export function cleanExpr(raw: string): string {
  const s = raw
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[*xX＊✕]/g, '×')
    .replace(/[/／]/g, '÷')
    .replace(/[-－–—]/g, '−')
    .replace(/＋/g, '+')
    .replace(/[^\d.+−×÷]/g, '')
  let out = ''
  for (const c of s) {
    if (isOp(c)) {
      if (!out) continue
      out = isOp(out[out.length - 1]) ? out.slice(0, -1) + c : out + c
    } else if (c === '.' && /\d*\.\d*$/.test(out)) continue
    else out += c
  }
  return out.slice(0, MAX_LEN)
}

/** 算出結果（四捨五入到元）。先乘除後加減；最後多按的符號不算。算不出來回傳 null */
export function calc(expr: string): number | null {
  let s = expr
  while (isOp(s[s.length - 1])) s = s.slice(0, -1)
  if (!s) return null
  const nums = s.split(/[+−×÷]/).map((x) => (x === '.' ? NaN : Number(x)))
  const ops = [...s].filter(isOp)
  if (nums.length !== ops.length + 1 || nums.some((n) => !Number.isFinite(n))) return null
  const list: number[] = [nums[0]]
  ops.forEach((op, i) => {
    const n = nums[i + 1]
    if (op === '×') list.push(list.pop()! * n)
    else if (op === '÷') list.push(n === 0 ? NaN : list.pop()! / n)
    else list.push(op === '−' ? -n : n)
  })
  const sum = list.reduce((a, b) => a + b, 0)
  return Number.isFinite(sum) ? Math.round(sum + Math.sign(sum) * 1e-9) : null
}

/** 按一個鍵之後的算式 */
export function pressKey(expr: string, key: CalcKey): string {
  if (key === 'clear') return ''
  if (key === 'back') return expr.slice(0, -1)
  if (key === '=') {
    const v = calc(expr)
    return v === null || v <= 0 ? expr : String(v)
  }
  if (expr.length >= MAX_LEN) return expr
  if (isOp(key)) return !expr ? expr : isOp(expr[expr.length - 1]) ? expr.slice(0, -1) + key : expr + key
  const cur = expr.split(/[+−×÷]/).pop() ?? ''
  if (key === '.') return cur.includes('.') ? expr : expr + (cur ? '.' : '0.')
  if (cur.replace('.', '').length >= 8) return expr
  if (cur === '0') return key === '0' || key === '00' ? expr : expr.slice(0, -1) + key
  if (key === '00' && !cur) return expr
  return expr + key
}
