// 與 supabase/phase1.sql 的資料表一一對應

export type Visibility = 'personal' | 'shared'
export type MemberRole = 'owner' | 'member'
export type TaskPriority = 'low' | 'normal' | 'high'
export type TaskRepeat = 'none' | 'weekly' | 'biweekly' | 'monthly' | 'custom'
/** 自訂分類存成 c:<id> */
export type CustomCategory = `c:${string}`
export type TaskCategory = 'cleaning' | 'laundry' | 'shopping' | 'bills' | 'repairs' | 'administration' | 'other' | CustomCategory

export const TASK_CATEGORIES: { value: TaskCategory; label: string }[] = [
  { value: 'cleaning', label: '打掃' },
  { value: 'laundry', label: '洗衣' },
  { value: 'shopping', label: '採買' },
  { value: 'bills', label: '帳單' },
  { value: 'repairs', label: '修繕' },
  { value: 'administration', label: '行政' },
  { value: 'other', label: '其他' },
]
export const TASK_REPEATS: { value: TaskRepeat; label: string }[] = [
  { value: 'none', label: '不重複' },
  { value: 'weekly', label: '每週' },
  { value: 'biweekly', label: '每兩週' },
  { value: 'monthly', label: '每月' },
  { value: 'custom', label: '自訂天數' },
]
export function repeatLabel(r: TaskRepeat, days: number | null): string {
  if (r === 'custom') return `每 ${days ?? 7} 天`
  return TASK_REPEATS.find((x) => x.value === r)?.label ?? ''
}

export interface Profile {
  id: string
  display_name: string
  avatar_url: string | null
}

export interface Household {
  id: string
  name: string
  created_by: string
  created_at: string
}

export interface Member {
  user_id: string
  role: MemberRole
  joined_at: string
  display_name: string
  avatar_url: string | null
}

export interface Invitation {
  id: string
  code_hint: string
  invited_by: string
  expires_at: string
  used_by: string | null
  used_at: string | null
  revoked_at: string | null
  created_at: string
}

export interface Task {
  id: string
  household_id: string
  owner_id: string
  visibility: Visibility
  title: string
  notes: string | null
  assignee_id: string | null
  due_date: string | null
  remind_on: string | null
  priority: TaskPriority
  category: TaskCategory | null
  repeat: TaskRepeat
  repeat_days: number | null
  is_done: boolean
  completed_at: string | null
  completed_by: string | null
  updated_by: string | null
  created_at: string
  updated_at: string
}

/** 新增任務時可以送出的欄位（owner_id 由資料庫自動帶入目前登入者） */
export interface TaskInsert {
  household_id: string
  visibility: Visibility
  title: string
  notes: string | null
  assignee_id: string | null
  due_date: string | null
  remind_on: string | null
  priority: TaskPriority
  category?: TaskCategory | null
  repeat?: TaskRepeat
  repeat_days?: number | null
}

/** 更新任務時可以送出的欄位（和資料庫欄位授權一致） */
export type TaskUpdate = Partial<
  Pick<Task, 'visibility' | 'title' | 'notes' | 'assignee_id' | 'due_date' | 'remind_on' | 'priority' | 'is_done' | 'category' | 'repeat' | 'repeat_days'>
>

export const TASK_COLUMNS =
  'id, household_id, owner_id, visibility, title, notes, assignee_id, due_date, remind_on, priority, category, repeat, repeat_days, is_done, completed_at, completed_by, updated_by, created_at, updated_at'

export const INVITATION_COLUMNS =
  'id, code_hint, invited_by, expires_at, used_by, used_at, revoked_at, created_at'
