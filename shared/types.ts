/** Kiểu dữ liệu và nhãn dùng chung cho backend và giao diện. */

export const AGENT_IDS = ['dev', 'marketing', 'sales', 'support', 'it', 'pm', 'design', 'qa'] as const
export type AgentId = (typeof AGENT_IDS)[number]
export type AgentStatus = 'working' | 'idle' | 'meeting' | 'waiting' | 'error'
export type TaskStatus = 'queued' | 'running' | 'delegating' | 'awaiting' | 'done' | 'failed' | 'paused' | 'rejected'

/** Số lần gọi model tối đa cho một việc, để agent không lặp mãi. */
export const MAX_STEPS = 6
/** Số việc tối đa PM được chia từ một mục tiêu. */
export const MAX_CHILDREN = 6

/** Bốn nhóm luôn phải chờ duyệt. "unsure": không chắc, nên cũng phải chờ duyệt. */
export const GROUPS = ['none', 'money', 'ads', 'accounts', 'release', 'unsure'] as const
export type Group = (typeof GROUPS)[number]

export const GROUP_LABEL: Record<Group, string> = {
  none: 'Chỉ đọc',
  money: 'Tiền',
  ads: 'Quảng cáo',
  accounts: 'Tài khoản',
  release: 'Phát hành',
  unsure: 'Chưa rõ nhóm',
}

interface StatusStyle { label: string; color: string; icon: string }

/** Nơi duy nhất khai báo màu trạng thái, kể cả cho văn phòng 3D. */
export const AGENT_STATUS: Record<AgentStatus, StatusStyle> = {
  working: { label: 'Đang làm', color: '#5fd68a', icon: '●' },
  idle: { label: 'Rảnh', color: '#a5bdc6', icon: '○' },
  meeting: { label: 'Đang họp', color: '#b9a2ff', icon: '◆' },
  waiting: { label: 'Chờ duyệt', color: '#f5b942', icon: '!' },
  error: { label: 'Lỗi', color: '#ff7a6b', icon: '▲' },
}

export const TASK_STATUS: Record<TaskStatus, StatusStyle> = {
  queued: { ...AGENT_STATUS.idle, label: 'Chờ làm' },
  running: AGENT_STATUS.working,
  /** Chỉ PM: đã giao việc, đang chờ các agent khác làm xong. */
  delegating: { ...AGENT_STATUS.meeting, label: 'Chờ các agent khác' },
  awaiting: AGENT_STATUS.waiting,
  done: { label: 'Hoàn thành', color: AGENT_STATUS.working.color, icon: '✓' },
  failed: AGENT_STATUS.error,
  paused: { label: 'Tạm dừng vì hết ngân sách', color: AGENT_STATUS.waiting.color, icon: '‖' },
  rejected: { label: 'Đã từ chối', color: AGENT_STATUS.idle.color, icon: '✕' },
}

export type LogType = 'task' | 'approval' | 'call' | 'error' | 'budget' | 'system'
export const LOG_LABEL: Record<LogType, string> = {
  task: 'Công việc',
  approval: 'Phê duyệt',
  call: 'Gọi model',
  error: 'Lỗi',
  budget: 'Ngân sách',
  system: 'Hệ thống',
}

export interface Agent {
  id: AgentId
  name: string
  department: string
  role: string
  permission: string
  status: AgentStatus
  /** Tên việc đang làm, đang chờ duyệt, đang chờ agent khác hoặc vừa lỗi. null khi rảnh. */
  currentTask: string | null
  currentTaskId: number | null
  costToday: number
}

export interface Task {
  id: number
  /** Việc PM đã chia ra việc này. null khi Tổng giám đốc giao thẳng. */
  parentId: number | null
  agentId: AgentId
  title: string
  status: TaskStatus
  summary: string | null
  error: string | null
  createdAt: number
  updatedAt: number
  finishedAt: number | null
}

export interface TaskDetail extends Task {
  detail: string
  result: string | null
  /** Số lần đã gọi model kể từ lúc giao, duyệt hoặc chạy lại gần nhất. */
  steps: number
  parent: Pick<Task, 'id' | 'title'> | null
  children: Task[]
  approvals: Approval[]
}

export type ApprovalStatus = 'pending' | 'approved' | 'rejected'

export interface Approval {
  id: number
  taskId: number
  agentId: AgentId
  group: Group
  action: string
  reason: string
  cost: string
  impact: string
  reversible: string
  status: ApprovalStatus
  note: string | null
  createdAt: number
  decidedAt: number | null
}

export interface LogEntry {
  id: number
  at: number
  type: LogType
  agentId: AgentId | null
  taskId: number | null
  message: string
}

/** reserved: đang gọi. unknown: mất kết nối giữa chừng, tính theo mức tối đa. */
export type CallStatus = 'reserved' | 'ok' | 'error' | 'unknown'

export interface ModelCall {
  id: number
  at: number
  agentId: AgentId
  taskId: number
  provider: string
  model: string
  status: CallStatus
  inputTokens: number
  outputTokens: number
  costUsd: number
}

export interface Costs {
  /** Ngày theo giờ Việt Nam, YYYY-MM-DD. */
  day: string
  limitUsd: number
  spentUsd: number
  /** Đang giữ trước cho các lần gọi chưa xong. */
  reservedUsd: number
  enforced: boolean
  week: { day: string; costUsd: number }[]
  byAgent: { agentId: AgentId; calls: number; inputTokens: number; outputTokens: number; costUsd: number }[]
  recentCalls: ModelCall[]
}

export interface Snapshot {
  mode: { simulated: boolean; provider: string; model: string }
  agents: Agent[]
  tasks: Task[]
  approvals: Approval[]
  recentLogs: LogEntry[]
  costs: Costs
  doneToday: number
}
