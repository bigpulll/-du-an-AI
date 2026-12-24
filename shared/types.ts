/** Kiểu dữ liệu và nhãn dùng chung cho backend và giao diện. */

export const AGENT_IDS = ['dev', 'marketing', 'sales', 'support', 'it', 'pm', 'design', 'qa', 'art', 'liveops', 'ua'] as const
export type AgentId = (typeof AGENT_IDS)[number]
/** Các agent làm việc trên số liệu trong workspace/data. Hiện toàn bộ là dữ liệu giả, giao diện phải ghi rõ. */
export const FAKE_DATA_AGENTS: readonly AgentId[] = ['support', 'liveops', 'ua']
export const FAKE_DATA_LABEL = 'Dữ liệu giả'
export type AgentStatus = 'working' | 'idle' | 'meeting' | 'waiting' | 'error'
export type TaskStatus = 'queued' | 'running' | 'delegating' | 'awaiting' | 'done' | 'failed' | 'paused' | 'rejected'

/** Số lần gọi model tối đa cho một việc, để agent không lặp mãi. */
export const MAX_STEPS = 6
/** Số việc tối đa PM được chia từ một mục tiêu. */
export const MAX_CHILDREN = 6
/** Số lần Tổng giám đốc được yêu cầu agent làm lại một việc. */
export const MAX_REVISIONS = 2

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

export type LogType = 'task' | 'file' | 'approval' | 'call' | 'error' | 'budget' | 'system'
export const LOG_LABEL: Record<LogType, string> = {
  task: 'Công việc',
  file: 'File',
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
  /** Được tạo file và đề xuất sửa file. false: chỉ đọc. */
  writes: boolean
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
  /** Số liệu do mã tính cho việc này, đã ẩn thông tin cá nhân. */
  data: TaskData | null
  /** Đề xuất ghi đè, xoá file đi kèm từng lần xin duyệt. */
  fileChanges: FileChange[]
  /** File việc này đã tạo, đường dẫn trong workspace/. */
  createdFiles: string[]
}

export interface DataTable { title: string; columns: string[]; rows: string[][] }
export interface TaskData {
  /** Ngày mới nhất có trong dữ liệu, YYYY-MM-DD. */
  asOf: string
  findings: string[]
  tables: DataTable[]
  /** Các số model viết ra mà không có trong số liệu hay tài liệu nó được đọc. */
  unmatched: string[]
}

/** Ticket phải do người thật xử lý. Tên, email, số điện thoại và mã giao dịch đã được ẩn. */
export interface Handoff {
  id: number
  ticketId: string
  taskId: number
  reason: string
  title: string
  body: string
  createdAt: number
}

/** Một thay đổi file trong workspace/. Chỉ được áp dụng khi lần xin duyệt đi kèm được đồng ý. */
export interface FileChange {
  id: number
  approvalId: number
  action: 'overwrite' | 'delete'
  path: string
  before: string
  /** null khi xoá. */
  after: string | null
}

export type ApprovalStatus = 'pending' | 'approved' | 'revised' | 'rejected'
export type Decision = Exclude<ApprovalStatus, 'pending'>

/** Tên gọi thống nhất cho ba quyết định. */
export const DECISION: Record<Decision, { label: string; icon: string }> = {
  approved: { label: 'Đồng ý', icon: '✓' },
  revised: { label: 'Yêu cầu sửa', icon: '↺' },
  rejected: { label: 'Từ chối', icon: '✕' },
}

/** Một lần đưa kết quả lên cho Tổng giám đốc xem. Việc làm lại thì có thêm một dòng mới. */
export interface Approval {
  id: number
  taskId: number
  agentId: AgentId
  /** none: kết quả thường, đồng ý là xong. Nhóm khác: đồng ý thì agent soạn tiếp bản hoàn chỉnh. */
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
  /** Số lần việc này đã bị yêu cầu sửa. */
  revisions: number
  /** Số file sẽ bị ghi đè hoặc xoá nếu đồng ý. */
  fileChanges: number
}

export interface ReviewStats { agentId: AgentId; approved: number; revised: number; rejected: number }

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
  week: { day: string; costUsd: number }[]
  byAgent: { agentId: AgentId; calls: number; inputTokens: number; outputTokens: number; costUsd: number }[]
  recentCalls: ModelCall[]
}

export interface Snapshot {
  mode: {
    provider: string
    model: string
    /** Tên biến API key còn thiếu trong .env. Còn thiếu thì không giao việc được. */
    missingKey: string | null
    /** Đã hết lượt gọi hôm nay, tới lúc này các việc tự chạy tiếp. null khi còn lượt. */
    quotaResetAt: number | null
  }
  agents: Agent[]
  tasks: Task[]
  approvals: Approval[]
  /** Mọi quyết định từ trước tới nay, đủ cả agent chưa có quyết định nào. */
  reviews: ReviewStats[]
  /** Ticket đang chờ người thật, cũ nhất trước. */
  handoffs: Handoff[]
  recentLogs: LogEntry[]
  costs: Costs
  doneToday: number
  /** Đường dẫn đầy đủ của workspace/ trên máy đang chạy backend. null khi công cụ file chưa được bật. */
  workspace: string | null
}
