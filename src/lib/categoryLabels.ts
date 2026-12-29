// 分類名稱查詢表（不 import 其他模組，避免循環相依）。由 categories.ts 填入。
export type CatKind = 'expense' | 'income' | 'task' | 'shopping' | 'note' | 'recipe'

const labels: Record<CatKind, Map<string, string>> = {
  expense: new Map(),
  income: new Map(),
  task: new Map(),
  shopping: new Map(),
  note: new Map(),
  recipe: new Map(),
}

export function setLabels(kind: CatKind, map: Map<string, string>) {
  labels[kind] = map
}

/** 分類名稱；找不到（例如已刪除的自訂分類）回傳空字串 */
export function labelOf(kind: CatKind, value: string | null | undefined): string {
  if (!value) return ''
  return labels[kind].get(value) ?? ''
}
