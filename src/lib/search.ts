// 全站搜尋：用目前登入者的權限查詢（RLS 會自動過濾掉另一半的個人資料）
import { supabase } from './supabase'
import { money } from './finance'
import { accountKindLabel, incomeLabel, type AccountKind } from './accounts'
import { fmtQty } from './cooking'
import { searchRecipe } from './pantry'
import type { View } from '../components/Layout'

export interface SearchHit {
  id: string
  group: string
  title: string
  snippet: string
  meta: string
  view: View
  /** 那一筆的日期（支出要換到那個月） */
  date?: string
  /** 「看全部 N 道」這種 */
  total?: number
  /** 生活頁要打開的分頁 */
  lifeTab?: 'shopping' | 'tasks' | 'notes' | 'info'
  growTab?: 'month' | 'goals' | 'thanks' | 'memories' | 'qualities' | 'resources'
}

interface Source {
  table: string
  group: string
  columns: string[]
  select: string
  view: View
  lifeTab?: SearchHit['lifeTab']
  growTab?: SearchHit['growTab']
  order?: string
  toHit: (r: Record<string, unknown>) => Omit<SearchHit, 'id' | 'group' | 'view' | 'snippet' | 'lifeTab' | 'growTab' | 'total'> & { text: string }
}

const s = (v: unknown) => (v === null || v === undefined ? '' : String(v))

const SOURCES: Source[] = [
  {
    table: 'household_tasks',
    group: '待辦',
    columns: ['title', 'notes'],
    select: 'id, title, notes, is_done, due_date',
    view: 'life',
    lifeTab: 'tasks',
    order: 'created_at',
    toHit: (r) => ({ title: s(r.title), text: `${s(r.title)} ${s(r.notes)}`, meta: `${r.is_done ? '已完成' : '進行中'}${r.due_date ? ` · ${s(r.due_date)}` : ''}` }),
  },
  {
    table: 'expenses',
    group: '支出',
    columns: ['description', 'notes'],
    select: 'id, description, notes, amount, spent_on',
    view: 'finances',
    order: 'spent_on',
    toHit: (r) => ({ title: s(r.description) || '支出', text: `${s(r.description)} ${s(r.notes)}`, meta: `${money(Number(r.amount))} · ${s(r.spent_on)}`, date: s(r.spent_on) }),
  },
  {
    table: 'incomes',
    group: '收入',
    columns: ['description', 'notes'],
    select: 'id, description, notes, category, amount, received_on',
    view: 'finances',
    order: 'received_on',
    toHit: (r) => ({ title: s(r.description) || incomeLabel(s(r.category)), text: `${s(r.description)} ${s(r.notes)}`, meta: `${money(Number(r.amount))} · ${s(r.received_on)}`, date: s(r.received_on) }),
  },
  {
    table: 'fixed_incomes',
    group: '固定收入',
    columns: ['name', 'notes'],
    select: 'id, name, notes, amount, next_due',
    view: 'finances',
    toHit: (r) => ({ title: s(r.name), text: `${s(r.name)} ${s(r.notes)}`, meta: `${money(Number(r.amount))} · 下次 ${s(r.next_due)}` }),
  },
  {
    table: 'accounts',
    group: '資產庫',
    columns: ['name'],
    select: 'id, name, kind',
    view: 'finances',
    toHit: (r) => ({ title: s(r.name), text: s(r.name), meta: accountKindLabel(s(r.kind) as AccountKind) }),
  },
  {
    table: 'fixed_expenses',
    group: '固定支出',
    columns: ['name', 'notes'],
    select: 'id, name, notes, amount, next_due',
    view: 'finances',
    toHit: (r) => ({ title: s(r.name), text: `${s(r.name)} ${s(r.notes)}`, meta: `${money(Number(r.amount))} · 下次 ${s(r.next_due)}` }),
  },
  {
    table: 'shopping_items',
    group: '採買',
    columns: ['name', 'notes'],
    select: 'id, name, notes, is_bought, quantity',
    view: 'life',
    lifeTab: 'shopping',
    order: 'created_at',
    toHit: (r) => ({ title: s(r.name), text: `${s(r.name)} ${s(r.notes)}`, meta: `${r.is_bought ? '已買' : '還沒買'}${r.quantity ? ` · ${s(r.quantity)}` : ''}` }),
  },
  {
    table: 'household_notes',
    group: '筆記',
    columns: ['title', 'body'],
    select: 'id, title, body, updated_at',
    view: 'life',
    lifeTab: 'notes',
    order: 'updated_at',
    toHit: (r) => ({ title: s(r.title), text: `${s(r.title)} ${s(r.body)}`, meta: s(r.updated_at).slice(0, 10) }),
  },
  {
    table: 'household_info',
    group: '重要資訊',
    columns: ['title', 'model', 'store', 'notes'],
    select: 'id, title, model, store, phone, end_date, notes',
    view: 'life',
    lifeTab: 'info',
    toHit: (r) => ({ title: s(r.title), text: `${s(r.title)} ${s(r.model)} ${s(r.store)} ${s(r.notes)}`, meta: s(r.phone) || s(r.end_date) }),
  },
  {
    table: 'recipes',
    group: '食譜',
    columns: ['title', 'tips', 'notes'],
    select: 'id, title, tips, notes',
    view: 'cooking',
    toHit: (r) => ({ title: s(r.title), text: `${s(r.title)} ${s(r.tips)} ${s(r.notes)}`, meta: '' }),
  },
  {
    table: 'insurance_policies',
    group: '保險',
    // 不搜尋保單號碼（敏感欄位）
    columns: ['insurer', 'name', 'coverage_summary', 'notes'],
    select: 'id, insurer, name, coverage_summary, notes',
    view: 'insurance',
    toHit: (r) => ({ title: `${s(r.insurer)} ${s(r.name)}`, text: `${s(r.insurer)} ${s(r.name)} ${s(r.coverage_summary)} ${s(r.notes)}`, meta: '' }),
  },
  {
    table: 'goals',
    group: '目標',
    columns: ['title', 'why'],
    select: 'id, title, why, status',
    view: 'grow',
    growTab: 'goals',
    order: 'created_at',
    toHit: (r) => ({ title: s(r.title), text: `${s(r.title)} ${s(r.why)}`, meta: r.status === 'done' ? '已完成' : r.status === 'archived' ? '已封存' : '進行中' }),
  },
  {
    table: 'anniversaries',
    group: '紀念日',
    columns: ['title', 'note'],
    select: 'id, title, note, event_date',
    view: 'grow',
    growTab: 'memories',
    toHit: (r) => ({ title: s(r.title), text: `${s(r.title)} ${s(r.note)}`, meta: s(r.event_date) }),
  },
  {
    table: 'memories',
    group: '回憶',
    columns: ['title', 'body', 'place'],
    select: 'id, title, body, place, memory_date',
    view: 'grow',
    growTab: 'memories',
    order: 'memory_date',
    toHit: (r) => ({ title: s(r.title), text: `${s(r.title)} ${s(r.place)} ${s(r.body)}`, meta: `${s(r.memory_date)}${r.place ? ` · ${s(r.place)}` : ''}` }),
  },
  {
    table: 'gratitude_entries',
    group: '感謝',
    columns: ['body'],
    select: 'id, body, kind, entry_date',
    view: 'grow',
    growTab: 'thanks',
    order: 'entry_date',
    toHit: (r) => ({ title: r.kind === 'jehovah' ? '感謝耶和華' : '感謝對方', text: s(r.body), meta: s(r.entry_date) }),
  },
  {
    table: 'growth_plans',
    group: '成長計畫',
    columns: ['quality_title', 'weaknesses', 'goal', 'review_note'],
    select: 'id, quality_title, weaknesses, goal, review_note, month',
    view: 'grow',
    growTab: 'month',
    order: 'month',
    toHit: (r) => ({ title: s(r.quality_title), text: `${s(r.quality_title)} ${s(r.weaknesses)} ${s(r.goal)} ${s(r.review_note)}`, meta: s(r.month).slice(0, 7) }),
  },
  {
    table: 'study_notes',
    group: '研讀心得',
    columns: ['body'],
    select: 'id, body, created_at',
    view: 'grow',
    growTab: 'qualities',
    order: 'created_at',
    toHit: (r) => ({ title: '研讀心得', text: s(r.body), meta: s(r.created_at).slice(0, 10) }),
  },
  {
    table: 'study_resources',
    group: '研讀資料',
    columns: ['title', 'source', 'note'],
    select: 'id, title, source, note',
    view: 'grow',
    growTab: 'resources',
    toHit: (r) => ({ title: s(r.title), text: `${s(r.title)} ${s(r.source)} ${s(r.note)}`, meta: s(r.source) }),
  },
  {
    table: 'qualities',
    group: '特質',
    columns: ['title', 'en_title', 'intro', 'examples', 'questions'],
    select: 'id, title, en_title, intro, examples, questions',
    view: 'grow',
    growTab: 'qualities',
    toHit: (r) => ({ title: s(r.title), text: `${s(r.title)} ${s(r.en_title)} ${s(r.intro)} ${s(r.examples)} ${s(r.questions)}`, meta: s(r.en_title) }),
  },
]

/** 移除會影響查詢語法的符號 */
export function cleanQuery(q: string): string {
  return q.replace(/[%_,()"'\\*:.]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 50)
}

/** 取出關鍵字附近的一小段文字 */
function snippet(text: string, q: string): string {
  const t = text.replace(/\s+/g, ' ').trim()
  const i = t.toLowerCase().indexOf(q.toLowerCase())
  if (i < 0) return t.slice(0, 60)
  const start = Math.max(0, i - 18)
  return `${start > 0 ? '…' : ''}${t.slice(start, i + q.length + 36)}${i + q.length + 36 < t.length ? '…' : ''}`
}

/** 用到這個食材的食譜：雞蛋 → 番茄炒蛋、蒸蛋…（水煮蛋、蛋液也算） */
async function searchIngredients(householdId: string, q: string): Promise<SearchHit[]> {
  const LIMIT = 6
  const [rec, ing] = await Promise.all([
    supabase.from('recipes').select('id, title').eq('household_id', householdId).limit(1000),
    // 名稱裡有任一個字的先拿回來，再仔細比對
    supabase
      .from('recipe_ingredients')
      .select('recipe_id, name, quantity, unit')
      .or([...new Set([q, ...(q.length > 1 ? [q.slice(-1)] : [])])].map((x) => `name.ilike.%${x}%`).join(','))
      .limit(1000),
  ])
  if (rec.error || ing.error) return []
  const rows = (ing.data ?? []) as unknown as { recipe_id: string; name: string; quantity: number | null; unit: string | null }[]
  const found = ((rec.data ?? []) as unknown as { id: string; title: string }[])
    .filter((r) => !r.title.includes(q)) // 菜名就有的，已經在「食譜」那一組
    .flatMap((r) => {
      const mine = rows.filter((x) => x.recipe_id === r.id)
      const via = searchRecipe(q, '', mine.map((x) => x.name))
      if (!via?.length) return []
      const text = mine
        .filter((x) => via.includes(x.name))
        .map((x) => `${x.name} ${fmtQty(x.quantity === null ? null : Number(x.quantity), x.unit)}`.trim())
        .join('、')
      return [{ r, text }]
    })
    .sort((a, b) => a.r.title.localeCompare(b.r.title, 'zh-Hant'))
  const group = `用到「${q}」的食譜`
  const hits: SearchHit[] = found.slice(0, LIMIT).map(({ r, text }) => ({ id: `recipes:${r.id}`, group, title: r.title, snippet: `食材：${text}`, meta: '', view: 'cooking' }))
  if (found.length > LIMIT) hits.push({ id: 'recipe_search:all', group, title: `看全部 ${found.length} 道`, snippet: '', meta: '', view: 'cooking', total: found.length })
  return hits
}

export async function searchAll(householdId: string, raw: string): Promise<SearchHit[]> {
  const q = cleanQuery(raw)
  if (!q) return []
  const pattern = `%${q}%`
  const byFood = searchIngredients(householdId, q).catch(() => [])
  const results = await Promise.all(
    SOURCES.map(async (src) => {
      let query = supabase
        .from(src.table)
        .select(src.select)
        .eq('household_id', householdId)
        .or(src.columns.map((c) => `${c}.ilike.${pattern}`).join(','))
        .limit(8)
      if (src.order) query = query.order(src.order, { ascending: false })
      const { data, error } = await query
      if (error) return [] // 還沒建立的資料表就略過
      return ((data ?? []) as unknown as Record<string, unknown>[]).map((r) => {
        const h = src.toHit(r)
        return {
          id: `${src.table}:${s(r.id)}`,
          group: src.group,
          title: h.title,
          snippet: snippet(h.text, q),
          meta: h.meta,
          date: h.date,
          view: src.view,
          lifeTab: src.lifeTab,
          growTab: src.growTab,
        } satisfies SearchHit
      })
    }),
  )
  // 食材比對到的，接在「食譜」後面；備註裡剛好提到、下面又有的就不重複
  const food = await byFood
  const foodIds = new Set(food.map((h) => h.id))
  const at = SOURCES.findIndex((x) => x.table === 'recipes')
  return [...results.slice(0, at).flat(), ...results[at].filter((h) => h.title.includes(q) || !foodIds.has(h.id)), ...food, ...results.slice(at + 1).flat()]
}
