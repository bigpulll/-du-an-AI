/** Kiểu dữ liệu và nhãn dùng chung cho backend và giao diện. */

export const AGENT_IDS = ['dev', 'marketing', 'sales', 'support', 'it', 'pm', 'design', 'qa', 'art', 'liveops', 'ua'] as const
export type AgentId = (typeof AGENT_IDS)[number]
/** Các agent làm việc trên số liệu trong workspace/data. Hiện toàn bộ là dữ liệu giả, giao diện phải ghi rõ. */
export const FAKE_DATA_AGENTS: readonly AgentId[] = ['support', 'liveops', 'ua']
export const FAKE_DATA_LABEL = 'Dữ liệu giả'
export type AgentStatus = 'working' | 'idle' | 'meeting' | 'waiting' | 'error'
export type TaskStatus = 'queued' | 'running' | 'delegating' | 'awaiting' | 'done' | 'failed' | 'paused' | 'rejected' | 'blocked' | 'checking' | 'stopped'

/** Số lần gọi model tối đa cho một việc, để agent không lặp mãi. */
export const MAX_STEPS = 6
/** Quản lý và các agent tạo được file: dùng model mạnh, được nhiều lượt hơn và viết dài hơn. */
export const STRONG_AGENTS: readonly AgentId[] = ['pm', 'dev', 'marketing', 'design', 'qa', 'art']
export const STRONG_STEPS = 10
export const maxSteps = (agentId: AgentId) => (STRONG_AGENTS.includes(agentId) ? STRONG_STEPS : MAX_STEPS)
/** Số lần Quản lý được trả lại một việc trước khi phải hỏi Tổng giám đốc. */
export const MAX_RETURNS = 2
/** Số vòng Lập trình sửa lỗi sau khi QA rà sản phẩm cuối. */
export const MAX_FIX_ROUNDS = 2
/** Số câu Quản lý được hỏi lại, và chỉ hỏi một lần cho mỗi lệnh. */
export const MAX_QUESTIONS = 3
/** Mỗi lượt gọi chỉ viết được khoảng một file, mà mỗi việc có STRONG_STEPS lượt. */
export const MAX_OUTPUTS = 4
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
  /** Chỉ Quản lý: đang điều hành một lệnh. Trong Văn phòng 3D thì đang đi giao việc, hoặc ngồi ở bàn mình theo dõi. */
  meeting: { label: 'Đang điều hành', color: '#b9a2ff', icon: '◆' },
  waiting: { label: 'Chờ duyệt', color: '#f5b942', icon: '!' },
  error: { label: 'Lỗi', color: '#ff7a6b', icon: '▲' },
}

export const TASK_STATUS: Record<TaskStatus, StatusStyle> = {
  queued: { ...AGENT_STATUS.idle, label: 'Chờ làm' },
  running: AGENT_STATUS.working,
  /** Chỉ Quản lý: đã giao việc, đang chờ các agent khác làm xong. */
  delegating: { ...AGENT_STATUS.meeting, label: 'Đang thực hiện' },
  /** Việc trong lệnh, chưa đủ đầu vào. */
  blocked: { ...AGENT_STATUS.idle, label: 'Chờ việc trước' },
  checking: { ...AGENT_STATUS.meeting, label: 'Quản lý đang kiểm tra' },
  awaiting: AGENT_STATUS.waiting,
  done: { label: 'Hoàn thành', color: AGENT_STATUS.working.color, icon: '✓' },
  failed: AGENT_STATUS.error,
  paused: { label: 'Tạm dừng vì hết ngân sách', color: AGENT_STATUS.waiting.color, icon: '‖' },
  rejected: { label: 'Đã từ chối', color: AGENT_STATUS.idle.color, icon: '✕' },
  stopped: { label: 'Đã dừng', color: AGENT_STATUS.idle.color, icon: '■' },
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
  /** Chỉ Quản lý: đang đi giao việc cho agent này. */
  visiting: AgentId | null
}

export interface Task {
  id: number
  /** Lệnh của Quản lý mà việc này thuộc về. null khi Tổng giám đốc giao thẳng. */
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
  /** Việc này trong kế hoạch của lệnh. null khi được giao thẳng, hoặc là chính lệnh đó. */
  step: Step | null
  /** Các lần Quản lý kiểm tra, cũ nhất trước. */
  checks: Check[]
  /** File mới còn là bản nháp, chưa có trong workspace/. */
  draftFiles: { path: string; content: string }[]
}

/** work: việc trong kế hoạch. qa: rà sản phẩm cuối. fix: sửa lỗi QA tìm ra. */
export type StepKind = 'work' | 'qa' | 'fix'
export interface Step {
  /** Số thứ tự trong lệnh, từ 1. */
  no: number
  kind: StepKind
  inputs: string
  /** Tên file phải tạo, tính trong thư mục sản phẩm của lệnh. */
  outputs: string[]
  criteria: string[]
  /** Số thứ tự các việc phải xong trước. */
  dependsOn: number[]
  /** Khác none: xong thì phải chờ Tổng giám đốc duyệt. */
  group: Group
}

export interface Check { id: number; at: number; passed: boolean; reason: string }

export interface OrderStep extends Step {
  /** null khi kế hoạch chưa được duyệt. */
  taskId: number | null
  agentId: AgentId
  title: string
  detail: string
  status: TaskStatus
  returns: number
  /** Lý do gần nhất Quản lý trả lại, hoặc lý do việc không chạy. */
  problem: string | null
}

/** Một lệnh của Tổng giám đốc do Quản lý điều hành. */
export interface Order {
  id: number
  /** Việc của Quản lý mang lệnh này. */
  taskId: number
  title: string
  status: TaskStatus
  /** plan: hỏi lại và lập kế hoạch. work: các agent đang làm. report: viết báo cáo hoặc đã xong. */
  phase: 'plan' | 'work' | 'report'
  /** Câu hỏi đang chờ trả lời. */
  questions: string[]
  steps: OrderStep[]
  /** Thư mục bản mới nhất trong workspace/. null khi chưa có file nào. */
  folder: string | null
  files: string[]
  calls: number
  costUsd: number
  createdAt: number
  finishedAt: number | null
}

export interface OrderLimits { tasks: number; calls: number; usd: number }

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

/** withdrawn: lệnh bị dừng trước khi có quyết định. */
export type ApprovalStatus = 'pending' | 'approved' | 'revised' | 'rejected' | 'withdrawn'
export type Decision = Exclude<ApprovalStatus, 'pending' | 'withdrawn'>
/** result: kết quả một việc. plan: kế hoạch của lệnh. stuck: việc Quản lý đã trả lại đủ số lần mà chưa đạt. */
export type Purpose = 'result' | 'plan' | 'stuck'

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
  purpose: Purpose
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
    /** Model của STRONG_AGENTS. Trùng model khi chỉ dùng một. */
    strongModel: string
    /** Tên biến API key còn thiếu trong .env. Còn thiếu thì không giao việc được. */
    missingKey: string | null
    /** Đã hết lượt gọi hôm nay, tới lúc này các việc tự chạy tiếp. null khi còn lượt. */
    quotaResetAt: number | null
  }
  agents: Agent[]
  tasks: Task[]
  /** Mới nhất trước. */
  orders: Order[]
  orderLimits: OrderLimits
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
