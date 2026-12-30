// 從備份檔還原（合併模式）
// - 只「新增」目前沒有的資料，不會刪除或覆蓋任何現有資料。
// - 用目前登入者的權限寫入，RLS 與欄位權限照常生效：新資料的擁有者是自己、家庭是目前的家。
// - 不會帶入原本的 id；有關聯的資料（食譜→食材、特質→研讀資料…）會重新對應到新的 id。
import { supabase } from './supabase'

type Row = Record<string, unknown>

export interface BackupFile {
  app: string
  format: number
  exported_at: string
  tables: Record<string, Row[]>
}

interface Spec {
  table: string
  label: string
  /** 可以寫入的欄位（不含 household_id） */
  cols: string[]
  /** 判斷「已經有了」用的欄位 */
  key: string[]
  /** 欄位值是使用者 id：不是目前家庭成員就清空 */
  userCols?: string[]
  /** 關聯欄位 → 對應的上層資料表 */
  fk?: Record<string, string>
  /** 只還原自己寫的（感謝、成長計畫等），欄位名稱是擁有者欄位 */
  ownOnly?: string
  /** 寫入後要另外更新的欄位（建立時不能直接寫） */
  after?: string[]
  /** 需要記錄新舊 id 對應（有子資料或被其他表參照） */
  mapIds?: boolean
}

const SPECS: Spec[] = [
  { table: 'accounts', label: '帳戶', cols: ['visibility', 'holder_id', 'name', 'kind', 'opening_balance', 'in_total', 'is_archived', 'position'], key: ['visibility', 'name'], userCols: ['holder_id'], mapIds: true },
  { table: 'incomes', label: '收入', cols: ['visibility', 'amount', 'received_on', 'category', 'description', 'notes'], key: ['visibility', 'amount', 'received_on', 'category', 'description'], fk: { account_id: 'accounts' } },
  { table: 'fixed_incomes', label: '固定收入', cols: ['visibility', 'name', 'amount', 'category', 'cycle', 'next_due', 'auto_add', 'is_active', 'notes'], after: ['skipped', 'ends_before'], key: ['visibility', 'name', 'amount', 'cycle'], fk: { account_id: 'accounts' } },
  { table: 'transfers', label: '轉帳', cols: ['kind', 'amount', 'moved_on', 'description'], key: ['from_account', 'to_account', 'amount', 'moved_on', 'description'], fk: { from_account: 'accounts', to_account: 'accounts' }, mapIds: true },
  { table: 'money_templates', label: '記帳範本', cols: ['visibility', 'kind', 'name', 'amount', 'category', 'position'], key: ['visibility', 'kind', 'name'], fk: { account_id: 'accounts' } },
  { table: 'fixed_expenses', label: '固定支出', cols: ['visibility', 'name', 'amount', 'category', 'cycle', 'next_due', 'payer_id', 'auto_pay', 'is_active', 'notes'], after: ['skipped', 'ends_before'], key: ['visibility', 'name', 'amount', 'cycle'], userCols: ['payer_id'], fk: { account_id: 'accounts' }, mapIds: true },
  { table: 'expenses', label: '支出', cols: ['visibility', 'amount', 'spent_on', 'category', 'payer_id', 'payment_method', 'description', 'notes'], key: ['visibility', 'amount', 'spent_on', 'category', 'description'], userCols: ['payer_id'], fk: { account_id: 'accounts', transfer_id: 'transfers' } },
  { table: 'budgets', label: '預算', cols: ['visibility', 'category', 'amount'], key: ['visibility', 'category'] },
  { table: 'household_tasks', label: '待辦', cols: ['visibility', 'title', 'notes', 'assignee_id', 'due_date', 'remind_on', 'priority', 'is_done', 'category', 'repeat', 'repeat_days'], key: ['visibility', 'title', 'due_date', 'is_done'], userCols: ['assignee_id'] },
  { table: 'shopping_items', label: '採買', cols: ['name', 'category', 'quantity', 'notes', 'is_bought'], key: ['name', 'quantity', 'is_bought'] },
  { table: 'household_notes', label: '筆記', cols: ['visibility', 'title', 'body', 'category', 'pinned'], key: ['visibility', 'title', 'body'] },
  { table: 'household_info', label: '重要資訊', cols: ['kind', 'title', 'model', 'store', 'phone', 'start_date', 'end_date', 'notes'], key: ['kind', 'title'] },
  { table: 'recipes', label: '食譜', cols: ['visibility', 'title', 'category', 'difficulty', 'prep_minutes', 'cook_minutes', 'servings', 'est_cost', 'tips', 'notes', 'source_url', 'tools', 'extra_categories', 'wait_note', 'food_groups', 'cuisine', 'is_salty', 'pair_with'], key: ['visibility', 'title'], mapIds: true },
  { table: 'meal_plan_items', label: '菜單', cols: ['plan_date', 'meal', 'recipe_id', 'custom_title', 'custom_cost', 'custom_portions', 'servings', 'notes'], key: ['plan_date', 'meal', 'recipe_id', 'custom_title'], fk: { recipe_id: 'recipes' } },
  { table: 'qualities', label: '特質', cols: ['title', 'en_title', 'intro', 'scriptures', 'examples', 'questions', 'practice', 'position'], key: ['title'], mapIds: true },
  { table: 'study_resources', label: '研讀資料', cols: ['quality_id', 'kind', 'title', 'url', 'source', 'note'], key: ['title', 'url'], fk: { quality_id: 'qualities' } },
  { table: 'study_notes', label: '研讀心得', cols: ['visibility', 'quality_id', 'body'], key: ['body'], fk: { quality_id: 'qualities' }, ownOnly: 'owner_id' },
  { table: 'growth_plans', label: '成長計畫', cols: ['visibility', 'month', 'weaknesses', 'quality_id', 'quality_title', 'goal'], key: ['month'], fk: { quality_id: 'qualities' }, ownOnly: 'owner_id', after: ['review_progress', 'review_note', 'reviewed_at'] },
  { table: 'gratitude_entries', label: '感謝', cols: ['visibility', 'kind', 'body', 'entry_date'], key: ['kind', 'body', 'entry_date'], ownOnly: 'owner_id' },
  { table: 'anniversaries', label: '紀念日', cols: ['visibility', 'title', 'kind', 'event_date', 'yearly', 'note', 'remind'], key: ['visibility', 'title', 'event_date'] },
  { table: 'memories', label: '回憶', cols: ['visibility', 'title', 'body', 'memory_date', 'place'], key: ['visibility', 'title', 'memory_date'] },
  { table: 'goals', label: '目標', cols: ['visibility', 'title', 'why', 'kind', 'target_count', 'unit', 'target_amount', 'habit_period', 'habit_times', 'due_date', 'status'], key: ['visibility', 'title', 'kind'], mapIds: true },
  { table: 'medications', label: '用藥', cols: ['visibility', 'name', 'dosage', 'frequency', 'start_date', 'end_date', 'notes'], key: ['owner_id', 'name', 'start_date'], ownOnly: 'owner_id' },
  { table: 'health_visits', label: '看診紀錄', cols: ['visibility', 'visit_date', 'clinic', 'department', 'reason', 'doctor_notes', 'prescription', 'cost', 'next_visit', 'claimable'], key: ['owner_id', 'visit_date', 'reason'], ownOnly: 'owner_id' },
  { table: 'health_checkups', label: '定期檢查', cols: ['visibility', 'kind', 'title', 'last_date', 'interval_months', 'next_due', 'notes'], key: ['owner_id', 'title'], ownOnly: 'owner_id' },
  { table: 'insurance_policies', label: '保單', cols: ['visibility', 'insured_id', 'insurer', 'name', 'policy_type', 'policyholder', 'policy_number', 'coverage_amount', 'premium', 'cycle', 'next_payment', 'start_date', 'end_date', 'coverage_summary', 'notes', 'agent_contact', 'fixed_expense_id'], key: ['insurer', 'name', 'start_date'], userCols: ['insured_id'], fk: { fixed_expense_id: 'fixed_expenses' }, mapIds: true },
]

/** 只跟著「這次新增的上層資料」一起還原的子資料 */
const CHILDREN: { table: string; parent: string; parentCol: string; cols: string[]; ownOnly?: string }[] = [
  { table: 'recipe_ingredients', parent: 'recipes', parentCol: 'recipe_id', cols: ['position', 'name', 'quantity', 'unit', 'note'] },
  { table: 'recipe_steps', parent: 'recipes', parentCol: 'recipe_id', cols: ['position', 'body', 'minutes', 'heat', 'tip', 'kind'] },
  { table: 'recipe_ratings', parent: 'recipes', parentCol: 'recipe_id', cols: ['rating', 'comment'], ownOnly: 'user_id' },
  { table: 'cooking_logs', parent: 'recipes', parentCol: 'recipe_id', cols: ['cooked_on', 'adjust'], ownOnly: 'user_id' },
  { table: 'goal_entries', parent: 'goals', parentCol: 'goal_id', cols: ['entry_date', 'amount', 'count', 'note'] },
  { table: 'goal_steps', parent: 'goals', parentCol: 'goal_id', cols: ['title', 'position', 'is_done'] },
  { table: 'insurance_review_items', parent: 'insurance_policies', parentCol: 'policy_id', cols: ['kind', 'body', 'is_resolved'] },
]

/** 子資料：屬於這次新增的上層資料；評分和做菜紀錄只取自己的（另一半的請他自己還原） */
function childRows(backup: BackupFile, c: (typeof CHILDREN)[number], newIds: Set<string>, myId: string, members: Set<string>): Row[] {
  return (backup.tables[c.table] ?? []).filter((r) => {
    if (!newIds.has(String(r[c.parentCol]))) return false
    if (!c.ownOnly) return true
    const owner = r[c.ownOnly] as string | undefined
    return !owner || owner === myId || !members.has(owner)
  })
}

const MAX_BYTES = 20 * 1024 * 1024

export async function readBackupFile(file: File): Promise<BackupFile> {
  if (file.size > MAX_BYTES) throw new Error('檔案太大了（超過 20 MB），這不像是這個 App 的備份檔。')
  let data: unknown
  try {
    data = JSON.parse(await file.text())
  } catch {
    throw new Error('讀不懂這個檔案，請選「下載完整備份」產生的 .json 檔。')
  }
  const b = data as Partial<BackupFile>
  if (!b || typeof b !== 'object' || b.app !== 'THE ART OF ADULTING' || typeof b.tables !== 'object' || b.tables === null) {
    throw new Error('這不是這個 App 的備份檔。')
  }
  if (b.format !== 1) throw new Error('這個備份檔的版本太新，請先重新整理 App 再試一次。')
  for (const [k, v] of Object.entries(b.tables)) {
    if (!Array.isArray(v)) throw new Error(`備份檔內容有問題（${k}）。`)
  }
  return b as BackupFile
}

const norm = (v: unknown) => (v === null || v === undefined ? '' : Array.isArray(v) ? v.join(',') : String(v).trim())
const keyOf = (r: Row, cols: string[]) => cols.map((c) => norm(r[c])).join('␟')

async function fetchExisting(table: string, householdId: string, cols: string[]): Promise<Row[] | null> {
  const out: Row[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from(table)
      .select(['id', ...cols].join(', '))
      .eq('household_id', householdId)
      .range(from, from + 999)
    if (error) return null // 資料表還沒建立 → 整張略過
    out.push(...((data ?? []) as unknown as Row[]))
    if (!data || data.length < 1000) return out
  }
}

interface PlanItem {
  spec: Spec
  rows: Row[] // 要新增的（舊資料，含舊 id）
  skipped: number // 已經有了
  unavailable: boolean // 資料庫還沒有這張表
}

export interface RestorePlan {
  items: PlanItem[]
  /** 舊 id → 現有資料的 id（已經存在的上層資料） */
  existingMap: Record<string, Record<string, string>>
  childCounts: Record<string, number>
  documents: number
  partnerOnly: number
  exportedAt: string
}

export interface PlanSummary {
  label: string
  add: number
  skip: number
  unavailable: boolean
}

export function summarize(plan: RestorePlan): PlanSummary[] {
  return plan.items
    .filter((i) => i.rows.length || i.skipped || i.unavailable)
    .map((i) => ({ label: i.spec.label, add: i.rows.length, skip: i.skipped, unavailable: i.unavailable }))
}

/** 先比對，算出會新增幾筆、略過幾筆（還不會寫入任何資料） */
export async function planRestore(backup: BackupFile, householdId: string, myId: string, memberIds: string[]): Promise<RestorePlan> {
  const members = new Set(memberIds)
  const existingMap: Record<string, Record<string, string>> = {}
  const items: PlanItem[] = []
  let partnerOnly = 0

  for (const spec of SPECS) {
    const src = backup.tables[spec.table] ?? []
    const existing = src.length ? await fetchExisting(spec.table, householdId, spec.key) : []
    if (existing === null) {
      items.push({ spec, rows: [], skipped: 0, unavailable: true })
      continue
    }
    const fkMapped = (r: Row): Row => {
      if (!spec.fk) return r
      const copy = { ...r }
      for (const [col, parent] of Object.entries(spec.fk)) {
        const old = r[col] as string | null
        if (old) copy[col] = existingMap[parent]?.[old] ?? `new:${old}`
      }
      return copy
    }
    const have = new Map<string, string>()
    for (const e of existing) have.set(keyOf(e, spec.key), String(e.id))
    const seen = new Set<string>()
    const rows: Row[] = []
    let skipped = 0
    existingMap[spec.table] = {}
    for (const r of src) {
      if (spec.ownOnly) {
        const owner = r[spec.ownOnly] as string | undefined
        // 是另一半寫的就不還原（請對方用自己的備份）；舊帳號（已不在家裡）視為自己的
        if (owner && owner !== myId && members.has(owner)) {
          partnerOnly++
          continue
        }
      }
      const k = keyOf(fkMapped(r), spec.key)
      const hit = have.get(k)
      if (hit) {
        existingMap[spec.table][String(r.id)] = hit
        skipped++
      } else if (seen.has(k)) {
        skipped++
      } else {
        seen.add(k)
        rows.push(r)
      }
    }
    items.push({ spec, rows, skipped, unavailable: false })
  }

  const newParents: Record<string, Set<string>> = {}
  for (const i of items) if (i.spec.mapIds) newParents[i.spec.table] = new Set(i.rows.map((r) => String(r.id)))
  const childCounts: Record<string, number> = {}
  for (const c of CHILDREN) {
    childCounts[c.table] = childRows(backup, c, newParents[c.parent] ?? new Set(), myId, members).length
  }

  return {
    items,
    existingMap,
    childCounts,
    documents: (backup.tables.insurance_documents ?? []).length + (backup.tables.memory_photos ?? []).length,
    partnerOnly,
    exportedAt: backup.exported_at,
  }
}

export interface RestoreResult {
  added: number
  failed: number
  firstError: string | null
}

/** 真的寫入。onProgress(完成筆數, 總筆數) */
export async function runRestore(
  backup: BackupFile,
  plan: RestorePlan,
  householdId: string,
  myId: string,
  memberIds: string[],
  onProgress?: (done: number, total: number) => void,
): Promise<RestoreResult> {
  const members = new Set(memberIds)
  const idMap: Record<string, Record<string, string>> = {}
  for (const [t, m] of Object.entries(plan.existingMap)) idMap[t] = { ...m }
  const total = plan.items.reduce((n, i) => n + i.rows.length, 0) + Object.values(plan.childCounts).reduce((a, b) => a + b, 0)
  let done = 0
  let added = 0
  let failed = 0
  let firstError: string | null = null
  const fail = (msg: string, n = 1) => {
    failed += n
    firstError ??= msg
  }
  const tick = (n = 1) => onProgress?.((done += n), total)

  const build = (spec: Spec, r: Row): Row | null => {
    const out: Row = { household_id: householdId }
    for (const c of spec.cols) if (c in r) out[c] = r[c]
    for (const c of spec.userCols ?? []) if (out[c] && !members.has(String(out[c]))) out[c] = null
    for (const [col, parent] of Object.entries(spec.fk ?? {})) {
      if (!(col in r)) continue // 比較舊的備份沒有這個欄位
      const old = r[col] as string | null
      out[col] = old ? (idMap[parent]?.[old] ?? null) : null
    }
    if (spec.table === 'transfers' && (out.kind === 'adjust' ? !out.from_account && !out.to_account : !out.from_account || !out.to_account)) return null // 另一半的個人帳戶：請他用自己的備份還原
    if (spec.table === 'meal_plan_items' && !out.recipe_id && !out.custom_title) return null
    return out
  }

  for (const item of plan.items) {
    const { spec, rows } = item
    if (!rows.length) continue
    idMap[spec.table] ??= {}
    const oneByOne = spec.mapIds || spec.after
    if (oneByOne) {
      for (const r of rows) {
        const payload = build(spec, r)
        if (!payload) {
          tick()
          continue
        }
        const { data, error } = await supabase.from(spec.table).insert(payload).select('id').single()
        if (error || !data) fail(error?.message ?? '寫入失敗')
        else {
          added++
          const newId = String((data as Row).id)
          idMap[spec.table][String(r.id)] = newId
          if (spec.after) {
            const upd: Row = {}
            for (const c of spec.after) if (r[c] !== null && r[c] !== undefined) upd[c] = r[c]
            if (Object.keys(upd).length) await supabase.from(spec.table).update(upd).eq('id', newId)
          }
        }
        tick()
      }
    } else {
      const payloads = rows.map((r) => build(spec, r)).filter((x): x is Row => !!x)
      tick(rows.length - payloads.length)
      for (let i = 0; i < payloads.length; i += 200) {
        const chunk = payloads.slice(i, i + 200)
        const { error } = await supabase.from(spec.table).insert(chunk)
        if (error) fail(error.message, chunk.length)
        else added += chunk.length
        tick(chunk.length)
      }
    }
  }

  // 子資料：只跟著這次新增的食譜／保單
  for (const c of CHILDREN) {
    const newIds = new Set(plan.items.find((i) => i.spec.table === c.parent)?.rows.map((r) => String(r.id)) ?? [])
    const src = childRows(backup, c, newIds, myId, members)
    const payloads: Row[] = []
    for (const r of src) {
      const parentId = idMap[c.parent]?.[String(r[c.parentCol])]
      if (!parentId) continue
      const out: Row = { [c.parentCol]: parentId }
      for (const col of c.cols) if (col in r) out[col] = r[col]
      payloads.push(out)
    }
    tick(src.length - payloads.length)
    for (let i = 0; i < payloads.length; i += 200) {
      const chunk = payloads.slice(i, i + 200)
      const { error } = await supabase.from(c.table).insert(chunk)
      if (error) fail(error.message, chunk.length)
      else added += chunk.length
      tick(chunk.length)
    }
  }

  return { added, failed, firstError }
}
