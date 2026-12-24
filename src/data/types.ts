export type AgentId = 'marketing' | 'kinh-doanh' | 'cskh' | 'it'
export type Status = 'ranh' | 'dang-lam' | 'hop' | 'loi'
export type TaskState = 'cho' | 'dang-lam' | 'xong'

export interface Agent {
  id: AgentId
  name: string
  department: string
  status: Status
  /** Dòng chữ hiển thị ở danh sách và bong bóng. */
  activity: string
  /** Lượt mô phỏng gần nhất mà agent này đổi trạng thái. */
  changedAt: number
}

export interface Task {
  id: number
  title: string
  agentId: AgentId
  state: TaskState
}

export interface Meeting {
  topic: string
  /** Số người cần có mặt trước khi cuộc họp bắt đầu. */
  size: number
  started: boolean
}

export interface Snapshot {
  tick: number
  agents: Agent[]
  tasks: Task[]
  meeting: Meeting | null
}

export const STATUS_LABEL: Record<Status, string> = {
  ranh: 'Rảnh',
  'dang-lam': 'Đang làm',
  hop: 'Đang họp',
  loi: 'Gặp lỗi',
}
