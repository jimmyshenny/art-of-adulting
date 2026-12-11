// 與 supabase/phase1.sql 的資料表一一對應

export type Visibility = 'personal' | 'shared'
export type MemberRole = 'owner' | 'member'
export type TaskPriority = 'low' | 'normal' | 'high'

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
}

/** 更新任務時可以送出的欄位（和資料庫欄位授權一致） */
export type TaskUpdate = Partial<
  Pick<Task, 'visibility' | 'title' | 'notes' | 'assignee_id' | 'due_date' | 'remind_on' | 'priority' | 'is_done'>
>

export const TASK_COLUMNS =
  'id, household_id, owner_id, visibility, title, notes, assignee_id, due_date, remind_on, priority, is_done, completed_at, completed_by, updated_by, created_at, updated_at'

export const INVITATION_COLUMNS =
  'id, code_hint, invited_by, expires_at, used_by, used_at, revoked_at, created_at'
