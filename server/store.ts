import { EventEmitter } from 'node:events'
import type {
  Agent, AgentId, Approval, CallStatus, Check, Costs, Decision, FileChange, Group, Handoff, LogEntry, LogType, ModelCall, Order, OrderLimits, OrderStep, Purpose, ReviewStats, Snapshot, Step, Task, TaskData, TaskDetail, TaskStatus,
} from '../shared/types'
import { AGENTS, profileOf } from './agents'
import { type Db, transaction } from './db'
import { vnDay, vnDayStart } from './time'
import type { PlannedStep } from './orders/plan'
import type { Change, NewFile } from './workspace'

const TASK_COLUMNS = 'id, parent_id AS parentId, agent_id AS agentId, title, status, summary, error, created_at AS createdAt, updated_at AS updatedAt, finished_at AS finishedAt'
const APPROVAL_COLUMNS = 'id, task_id AS taskId, agent_id AS agentId, kind AS "group", purpose, action, reason, cost, impact, reversible, status, note, created_at AS createdAt, decided_at AS decidedAt, (SELECT COUNT(*) FROM approvals AS other WHERE other.task_id = approvals.task_id AND other.status = \'revised\') AS revisions, (SELECT COUNT(*) FROM file_changes WHERE file_changes.approval_id = approvals.id) AS fileChanges'
const CHANGE_COLUMNS = 'id, approval_id AS approvalId, action, path, before, after'
const LOG_COLUMNS = 'id, at, type, agent_id AS agentId, task_id AS taskId, message'
const CALL_COLUMNS = 'id, at, agent_id AS agentId, task_id AS taskId, provider, model, status, input_tokens AS inputTokens, output_tokens AS outputTokens, cost_usd AS costUsd'

export interface FullTask extends Task {
  detail: string
  declaredGroup: Group | null
  result: string | null
  steps: number
  /** Cuộc trao đổi dở dang với model, dạng JSON. */
  session: string | null
  /** Số liệu đã tính, dạng JSON của StoredData. */
  data: string | null
  /** Phần trong kế hoạch của lệnh, dạng JSON của StoredStep. */
  spec: string | null
  /** Số lần Quản lý đã trả lại. */
  returns: number
}
/** Bản gửi model được giữ lại để lần sửa và bản hoàn chỉnh dùng đúng số đã duyệt. */
export interface StoredData { prompt: string; view: TaskData }
/** submitted: điều agent xin duyệt, giữ lại tới khi Quản lý kiểm tra xong. issues: lỗi QA tìm ra. */
export interface StoredStep extends Step {
  submitted?: Pick<Approval, 'group' | 'action' | 'reason' | 'cost' | 'impact' | 'reversible'>
  issues?: { file: string; problem: string; fix: string }[]
}
export interface StoredOrder {
  id: number
  taskId: number
  phase: Order['phase']
  questions: string[]
  /** null: chưa trả lời câu hỏi nào. */
  answers: string | null
  plan: PlannedStep[] | null
  /** Thư mục của lệnh trong workspace/, chưa gồm số bản. */
  folder: string | null
  version: number
  limited: string | null
}
type OrderPatch = Partial<Omit<StoredOrder, 'id' | 'taskId'>>
export const versionFolder = ({ folder, version }: Pick<StoredOrder, 'folder' | 'version'>) => `${folder}/ban-${version}`
const FULL_TASK_COLUMNS = `${TASK_COLUMNS}, detail, declared_group AS declaredGroup, result, steps, session, data, spec, returns`

type TaskPatch = Partial<Pick<FullTask, 'status' | 'summary' | 'result' | 'error' | 'finishedAt' | 'steps' | 'session' | 'data' | 'spec' | 'returns'> & { handedAt: number }>
const PATCH_COLUMN: Record<keyof TaskPatch, string> = {
  status: 'status', summary: 'summary', result: 'result', error: 'error', finishedAt: 'finished_at', steps: 'steps', session: 'session', data: 'data', spec: 'spec', returns: 'returns', handedAt: 'handed_at',
}

const VISIT_MS = 12_000
/** Số lệnh gần nhất gửi cho giao diện, ngoài các lệnh chưa xong. */
const ORDERS_SHOWN = 12

/** Mọi câu lệnh SQL nằm ở đây. Phát 'change' sau mỗi lần ghi để đẩy realtime. */
export class Store extends EventEmitter {
  private inTransaction = false

  constructor(readonly db: Db, readonly now: () => number = Date.now) {
    super()
    // Dữ liệu cũ vẫn giữ, chỉ cập nhật tên và mô tả theo bản mới.
    const insert = db.prepare(`
      INSERT INTO agents (id, name, department, role, permission, position) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET name = excluded.name, department = excluded.department, role = excluded.role, permission = excluded.permission, position = excluded.position
    `)
    AGENTS.forEach((agent, index) => insert.run(agent.id, agent.name, agent.name, agent.role, agent.writes ? 'Đọc và tạo file. Ghi đè, xoá phải chờ duyệt' : 'Chỉ đọc', index))
  }

  /** Gộp nhiều lệnh ghi: hoặc xong hết, hoặc không ghi gì. Gọi bên trong một giao dịch khác thì nhập vào giao dịch đó. */
  transaction<T>(work: () => T): T {
    if (this.inTransaction) return work()
    this.inTransaction = true
    try {
      return transaction(this.db, work)
    } finally {
      this.inTransaction = false
    }
  }

  private changed() {
    this.emit('change')
  }

  // --- Nhật ký

  log(type: LogType, message: string, agentId: AgentId | null = null, taskId: number | null = null) {
    this.db.prepare('INSERT INTO logs (at, type, agent_id, task_id, message) VALUES (?, ?, ?, ?, ?)').run(this.now(), type, agentId, taskId, message)
    this.changed()
  }

  logs(filter: { agentId?: AgentId; type?: LogType; before?: number; limit: number }): LogEntry[] {
    return this.db.prepare(`
      SELECT ${LOG_COLUMNS} FROM logs
      WHERE (@agentId IS NULL OR agent_id = @agentId) AND (@type IS NULL OR type = @type) AND (@before IS NULL OR id < @before)
      ORDER BY id DESC LIMIT @limit
    `).all({ agentId: null, type: null, before: null, ...definedOnly(filter) }) as unknown[] as LogEntry[]
  }

  // --- Agent

  agentIds(): AgentId[] {
    return (this.db.prepare('SELECT id FROM agents ORDER BY position').all() as { id: AgentId }[]).map((row) => row.id)
  }

  setMood(id: AgentId, mood: 'idle' | 'meeting' | 'error') {
    if (this.db.prepare('UPDATE agents SET mood = ? WHERE id = ? AND mood <> ?').run(mood, id, mood).changes) this.changed()
  }

  agents(): Agent[] {
    const rows = this.db.prepare('SELECT id, name, department, role, permission, mood FROM agents ORDER BY position').all() as
      (Omit<Agent, 'writes' | 'visiting' | 'status' | 'currentTask' | 'currentTaskId' | 'costToday'> & { mood: 'idle' | 'meeting' | 'error' })[]
    const latest = this.db.prepare('SELECT id, title FROM tasks WHERE agent_id = ? AND status = ? ORDER BY updated_at DESC, id DESC LIMIT 1')
    const cost = this.db.prepare("SELECT COALESCE(SUM(cost_usd), 0) AS total FROM costs WHERE day = ? AND agent_id = ? AND status <> 'reserved'")
    const day = vnDay(this.now())
    const visiting = this.visit()?.agentId ?? null

    return rows.map(({ mood, ...agent }) => {
      const find = (status: TaskStatus) => latest.get(agent.id, status) as { id: number; title: string } | undefined
      const running = find('running')
      const delegating = find('delegating')
      const waiting = find('awaiting')
      // Có kết quả chờ duyệt thì ở phòng Tổng giám đốc, chỉ về bàn khi có việc khác để làm.
      const status = running ? 'working' : waiting ? 'waiting' : mood === 'error' ? 'error' : delegating || mood === 'meeting' ? 'meeting' : 'idle'
      const task = status === 'working' ? running : status === 'meeting' ? delegating : status === 'waiting' ? waiting : status === 'error' ? find('failed') : undefined
      return {
        ...agent,
        writes: profileOf(agent.id).writes ?? false,
        status,
        currentTask: task?.title ?? null,
        currentTaskId: task?.id ?? null,
        visiting: agent.id === 'pm' && status === 'meeting' ? visiting : null,
        costToday: (cost.get(day, agent.id) as { total: number }).total,
      }
    })
  }

  // --- Công việc

  createTask(input: { agentId: AgentId; title: string; detail: string; group: Group | null; parentId?: number; step?: StoredStep; status?: 'queued' | 'blocked' }): number {
    const now = this.now()
    const { lastInsertRowid } = this.db.prepare(`
      INSERT INTO tasks (parent_id, agent_id, title, detail, declared_group, spec, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(input.parentId ?? null, input.agentId, input.title, input.detail, input.group, input.step ? JSON.stringify(input.step) : null, input.status ?? 'queued', now, now)
    this.changed()
    return Number(lastInsertRowid)
  }

  task(id: number) {
    return this.db.prepare(`SELECT ${FULL_TASK_COLUMNS} FROM tasks WHERE id = ?`).get(id) as FullTask | undefined
  }

  taskDetail(id: number): TaskDetail | undefined {
    const task = this.task(id)
    if (!task) return undefined
    const { declaredGroup: _group, session: _session, data, spec, returns: _returns, ...rest } = task
    const parent = task.parentId === null ? undefined : this.task(task.parentId)
    return {
      ...rest,
      parent: parent ? { id: parent.id, title: parent.title } : null,
      children: this.db.prepare(`SELECT ${TASK_COLUMNS} FROM tasks WHERE parent_id = ? ORDER BY id`).all(id) as unknown[] as Task[],
      data: data === null ? null : (JSON.parse(data) as StoredData).view,
      approvals: this.approvalsOf(id),
      fileChanges: this.db.prepare(`SELECT ${CHANGE_COLUMNS} FROM file_changes WHERE task_id = ? AND approval_id IS NOT NULL ORDER BY id`).all(id) as unknown[] as FileChange[],
      step: spec === null ? null : stepView(JSON.parse(spec) as StoredStep),
      checks: this.checksOf(id),
      draftFiles: this.draftFiles(id),
      createdFiles: (this.db.prepare('SELECT path FROM created_files WHERE task_id = ? ORDER BY rowid').all(id) as { path: string }[]).map((row) => row.path),
    }
  }

  childrenOf(id: number) {
    return this.db.prepare(`SELECT ${FULL_TASK_COLUMNS} FROM tasks WHERE parent_id = ? ORDER BY id`).all(id) as unknown[] as FullTask[]
  }

  tasksWith(status: TaskStatus) {
    return this.db.prepare(`SELECT ${FULL_TASK_COLUMNS} FROM tasks WHERE status = ? ORDER BY id`).all(status) as unknown[] as FullTask[]
  }

  /**
   * Quản lý lần lượt đi tới từng agent vừa được giao việc, mỗi nơi VISIT_MS. Chỉ để hiện trong Văn phòng 3D:
   * agent bắt đầu làm ngay chứ không đợi. Trả về nơi đang đứng và lúc rời đi, null khi không đi đâu.
   */
  visit(): { agentId: AgentId; until: number } | null {
    const now = this.now()
    const handed = this.db.prepare(`
      SELECT agent_id AS agentId, handed_at AS at FROM tasks WHERE handed_at > ? AND parent_id IN (SELECT id FROM tasks WHERE status = 'delegating') ORDER BY handed_at, id
    `).all(now - 10 * VISIT_MS) as unknown[] as { agentId: AgentId; at: number }[]
    let until = 0
    for (const { agentId, at } of handed) {
      until = Math.max(at, until) + VISIT_MS
      if (until > now) return { agentId, until }
    }
    return null
  }

  /** Việc cũ nhất đang chờ của mỗi agent chưa bận. */
  nextTasks(): FullTask[] {
    return this.db.prepare(`
      SELECT ${FULL_TASK_COLUMNS} FROM tasks WHERE id IN (
        SELECT MIN(id) FROM tasks WHERE status = 'queued'
        AND agent_id NOT IN (SELECT agent_id FROM tasks WHERE status = 'running') GROUP BY agent_id
      ) ORDER BY id
    `).all() as unknown[] as FullTask[]
  }

  /** Chỉ ghi khi việc đang đúng trạng thái `from`. Trả về false nếu không phải. */
  moveTask(id: number, from: TaskStatus[], patch: TaskPatch): boolean {
    const keys = Object.keys(patch) as (keyof TaskPatch)[]
    const { changes } = this.db.prepare(`
      UPDATE tasks SET ${keys.map((key) => `${PATCH_COLUMN[key]} = ?`).join(', ')}, updated_at = ?
      WHERE id = ? AND status IN (${from.map(() => '?').join(', ')})
    `).run(...keys.map((key) => patch[key] ?? null), this.now(), id, ...from)
    if (changes) this.changed()
    return changes > 0
  }

  // --- Phê duyệt

  createApproval(input: { purpose?: Purpose } & Pick<Approval, 'taskId' | 'agentId' | 'group' | 'action' | 'reason' | 'cost' | 'impact' | 'reversible'>) {
    const { lastInsertRowid } = this.db.prepare(`
      INSERT INTO approvals (task_id, agent_id, kind, purpose, action, reason, cost, impact, reversible, status, created_at)
      VALUES (@taskId, @agentId, @group, @purpose, @action, @reason, @cost, @impact, @reversible, 'pending', @now)
    `).run({ purpose: 'result', ...input, now: this.now() })
    // Các đề xuất file soạn trong lần làm này đi cùng thẻ duyệt này.
    this.db.prepare('UPDATE file_changes SET approval_id = ? WHERE task_id = ? AND approval_id IS NULL').run(lastInsertRowid, input.taskId)
    this.changed()
  }

  approval(id: number) {
    return this.db.prepare(`SELECT ${APPROVAL_COLUMNS} FROM approvals WHERE id = ?`).get(id) as Approval | undefined
  }

  approvalsOf(taskId: number) {
    return this.db.prepare(`SELECT ${APPROVAL_COLUMNS} FROM approvals WHERE task_id = ? ORDER BY id`).all(taskId) as unknown[] as Approval[]
  }

  decideApproval(id: number, status: Decision, note: string | null): boolean {
    const { changes } = this.db.prepare("UPDATE approvals SET status = ?, note = ?, decided_at = ? WHERE id = ? AND status = 'pending'").run(status, note, this.now(), id)
    if (changes) this.changed()
    return changes > 0
  }

  /** Lệnh dừng thì không còn gì để quyết định. */
  withdrawApprovals(rootId: number) {
    const { changes } = this.db.prepare(`
      UPDATE approvals SET status = 'withdrawn', decided_at = ? WHERE status = 'pending' AND task_id IN (SELECT id FROM tasks WHERE id = ? OR parent_id = ?)
    `).run(this.now(), rootId, rootId)
    if (changes) this.changed()
  }

  /** Ghi chú gần nhất Tổng giám đốc để lại cho agent này ở các việc khác, mới nhất trước. */
  notesFor(agentId: AgentId, exceptTaskId: number, limit: number) {
    return this.db.prepare(`
      SELECT approvals.status, approvals.note, tasks.title FROM approvals JOIN tasks ON tasks.id = approvals.task_id
      WHERE approvals.agent_id = ? AND approvals.task_id <> ? AND approvals.status <> 'pending' AND approvals.note <> ''
      ORDER BY approvals.decided_at DESC, approvals.id DESC LIMIT ?
    `).all(agentId, exceptTaskId, limit) as unknown[] as { status: Decision; note: string; title: string }[]
  }

  // --- Lệnh do Quản lý điều hành

  private readOrder(where: string, value: number): StoredOrder | undefined {
    const row = this.db.prepare(`SELECT id, task_id AS taskId, phase, questions, answers, plan, folder, version, limited FROM orders WHERE ${where} = ?`).get(value)
    if (!row) return undefined
    const { questions, plan, ...rest } = row as unknown as Omit<StoredOrder, 'questions' | 'plan'> & { questions: string; plan: string | null }
    return { ...rest, questions: JSON.parse(questions) as string[], plan: plan === null ? null : JSON.parse(plan) as PlannedStep[] }
  }

  order(id: number) {
    return this.readOrder('id', id)
  }

  orderOf(rootId: number) {
    return this.readOrder('task_id', rootId)
  }

  createOrder(rootId: number): StoredOrder {
    this.db.prepare('INSERT INTO orders (task_id) VALUES (?)').run(rootId)
    this.changed()
    return this.orderOf(rootId)!
  }

  patchOrder(id: number, patch: OrderPatch) {
    const entries = Object.entries(patch).map(([key, value]) => [key, Array.isArray(value) ? JSON.stringify(value) : value] as const)
    this.db.prepare(`UPDATE orders SET ${entries.map(([key]) => `${key} = ?`).join(', ')} WHERE id = ?`).run(...entries.map(([, value]) => value), id)
    this.changed()
  }

  /** File của bản mới nhất, đường dẫn tính trong thư mục của bản đó. */
  orderFiles(order: Pick<StoredOrder, 'taskId' | 'folder' | 'version'>): string[] {
    if (!order.folder) return []
    const prefix = `${versionFolder(order)}/`
    const rows = this.db.prepare('SELECT DISTINCT path FROM created_files JOIN tasks ON tasks.id = created_files.task_id WHERE tasks.parent_id = ? ORDER BY path').all(order.taskId) as { path: string }[]
    return rows.filter(({ path }) => path.startsWith(prefix)).map(({ path }) => path.slice(prefix.length))
  }

  private recentOrders(): Order[] {
    const roots = this.db.prepare(`
      SELECT ${FULL_TASK_COLUMNS} FROM tasks WHERE id IN (SELECT task_id FROM orders)
        AND (status NOT IN ('done', 'rejected', 'stopped') OR id IN (SELECT task_id FROM orders ORDER BY id DESC LIMIT ${ORDERS_SHOWN})) ORDER BY id DESC
    `).all() as unknown[] as FullTask[]
    return roots.map((root) => {
      const order = this.orderOf(root.id)!
      const { calls, spent } = this.orderUsage(root.id)
      const files = this.orderFiles(order)
      const children = this.childrenOf(root.id)
      const steps = children.length ? children.map((task): OrderStep => ({
        ...stepView(JSON.parse(task.spec!) as StoredStep),
        taskId: task.id, agentId: task.agentId, title: task.title, detail: task.detail, status: task.status, returns: task.returns,
        problem: task.status === 'done' ? null : task.error ?? this.checksOf(task.id).findLast((check) => !check.passed)?.reason ?? null,
      })) : (order.plan ?? []).map((step): OrderStep => ({ ...step, taskId: null, status: 'blocked', returns: 0, problem: null }))
      return {
        id: order.id, taskId: root.id, title: root.title, status: root.status, phase: order.phase,
        questions: order.answers === null ? order.questions : [],
        steps, folder: files.length ? versionFolder(order) : null, files, calls, costUsd: spent, createdAt: root.createdAt, finishedAt: root.finishedAt,
      }
    })
  }

  addCheck(taskId: number, passed: boolean, reason: string) {
    this.db.prepare('INSERT INTO checks (task_id, at, passed, reason) VALUES (?, ?, ?, ?)').run(taskId, this.now(), passed ? 1 : 0, reason)
    this.changed()
  }

  checksOf(taskId: number): Check[] {
    return (this.db.prepare('SELECT id, at, passed, reason FROM checks WHERE task_id = ? ORDER BY id').all(taskId) as { id: number; at: number; passed: number; reason: string }[])
      .map((row) => ({ ...row, passed: row.passed === 1 }))
  }

  /** Bản sau của cùng một file thay cho bản trước. */
  draftFile(taskId: number, { path, content }: NewFile) {
    this.db.prepare('INSERT INTO draft_files (task_id, path, content) VALUES (?, ?, ?) ON CONFLICT (task_id, path) DO UPDATE SET content = excluded.content').run(taskId, path, content)
    this.changed()
  }

  draftFiles(taskId: number): NewFile[] {
    return (this.db.prepare('SELECT path, content FROM draft_files WHERE task_id = ? ORDER BY path').all(taskId) as unknown[] as NewFile[]).map((row) => ({ ...row }))
  }

  dropDraftFiles(taskId: number) {
    this.db.prepare('DELETE FROM draft_files WHERE task_id = ?').run(taskId)
  }

  // --- Ticket cho người thật

  /** Trả về false nếu ticket đã được chuyển từ trước, kể cả khi đã xử lý xong. */
  addHandoff({ ticketId, taskId, reason, title, body }: Omit<Handoff, 'id' | 'createdAt'>): boolean {
    const { changes } = this.db.prepare(`
      INSERT INTO handoffs (ticket_id, task_id, reason, title, body, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (ticket_id) DO NOTHING
    `).run(ticketId, taskId, reason, title, body, this.now())
    if (changes) this.changed()
    return Number(changes) > 0
  }

  /** Trả về null nếu không có, hoặc đã xử lý rồi. */
  closeHandoff(id: number): { ticketId: string; taskId: number } | null {
    const row = this.db.prepare('UPDATE handoffs SET handled_at = ? WHERE id = ? AND handled_at IS NULL RETURNING ticket_id AS ticketId, task_id AS taskId').get(this.now(), id)
    if (row) this.changed()
    return (row as { ticketId: string; taskId: number } | undefined) ?? null
  }

  handoffs(): Handoff[] {
    return this.db.prepare(`
      SELECT id, ticket_id AS ticketId, task_id AS taskId, reason, title, body, created_at AS createdAt FROM handoffs WHERE handled_at IS NULL ORDER BY id
    `).all() as unknown[] as Handoff[]
  }

  hasDigest(day: string): boolean {
    return this.db.prepare('SELECT 1 FROM digests WHERE day = ?').get(day) !== undefined
  }

  addDigest(day: string, taskId: number) {
    this.db.prepare('INSERT INTO digests (day, task_id) VALUES (?, ?)').run(day, taskId)
  }

  // --- Đề xuất thay đổi file

  recordCreated(taskId: number, path: string) {
    this.db.prepare('INSERT OR IGNORE INTO created_files (task_id, path) VALUES (?, ?)').run(taskId, path)
  }

  /** Đề xuất sau của cùng một file thay cho đề xuất trước. */
  draftChange(taskId: number, { action, path, before, after }: Change) {
    this.db.prepare('DELETE FROM file_changes WHERE task_id = ? AND approval_id IS NULL AND path = ?').run(taskId, path)
    this.db.prepare('INSERT INTO file_changes (task_id, action, path, before, after) VALUES (?, ?, ?, ?, ?)').run(taskId, action, path, before, after)
  }

  hasDrafts(taskId: number): boolean {
    return this.db.prepare('SELECT 1 FROM file_changes WHERE task_id = ? AND approval_id IS NULL LIMIT 1').get(taskId) !== undefined
  }

  /** Đề xuất chưa gắn với thẻ duyệt nào. */
  pendingChanges(taskId: number) {
    return this.db.prepare(`SELECT ${CHANGE_COLUMNS} FROM file_changes WHERE task_id = ? AND approval_id IS NULL ORDER BY id`).all(taskId) as unknown[] as FileChange[]
  }

  dropDrafts(taskId: number) {
    this.db.prepare('DELETE FROM file_changes WHERE task_id = ? AND approval_id IS NULL').run(taskId)
  }

  changesOf(approvalId: number) {
    return this.db.prepare(`SELECT ${CHANGE_COLUMNS} FROM file_changes WHERE approval_id = ? ORDER BY id`).all(approvalId) as unknown[] as FileChange[]
  }

  reviews(): ReviewStats[] {
    const total = (status: Decision) => `COUNT(CASE WHEN approvals.status = '${status}' THEN 1 END) AS ${status}`
    return this.db.prepare(`
      SELECT agents.id AS agentId, ${total('approved')}, ${total('revised')}, ${total('rejected')}
      FROM agents LEFT JOIN approvals ON approvals.agent_id = agents.id GROUP BY agents.id ORDER BY agents.position
    `).all() as unknown[] as ReviewStats[]
  }

  // --- Chi phí

  /** Lượt gọi và tiền của một lệnh, gồm mọi việc con. Lần gọi chắc chắn không bị tính tiền thì không tính lượt. */
  orderUsage(rootId: number): { stopped: boolean; calls: number; spent: number; reserved: number } {
    const row = this.db.prepare(`
      SELECT (SELECT status = 'stopped' FROM tasks WHERE id = @rootId) AS stopped,
             COUNT(CASE WHEN status <> 'error' THEN 1 END) AS calls,
             COALESCE(SUM(CASE WHEN status <> 'reserved' THEN cost_usd END), 0) AS spent,
             COALESCE(SUM(CASE WHEN status = 'reserved' THEN cost_usd END), 0) AS reserved
      FROM costs WHERE task_id IN (SELECT id FROM tasks WHERE id = @rootId OR parent_id = @rootId)
    `).get({ rootId }) as { stopped: number; calls: number; spent: number; reserved: number }
    return { ...row, stopped: row.stopped === 1 }
  }

  spentOn(day: string): { spent: number; reserved: number } {
    return this.db.prepare(`
      SELECT COALESCE(SUM(CASE WHEN status <> 'reserved' THEN cost_usd END), 0) AS spent,
             COALESCE(SUM(CASE WHEN status = 'reserved' THEN cost_usd END), 0) AS reserved
      FROM costs WHERE day = ?
    `).get(day) as { spent: number; reserved: number }
  }

  reserveCall(input: Pick<ModelCall, 'agentId' | 'taskId' | 'provider' | 'model' | 'costUsd'>): number {
    const now = this.now()
    const { lastInsertRowid } = this.db.prepare(`
      INSERT INTO costs (at, day, agent_id, task_id, provider, model, status, input_tokens, output_tokens, cost_usd)
      VALUES (?, ?, ?, ?, ?, ?, 'reserved', 0, 0, ?)
    `).run(now, vnDay(now), input.agentId, input.taskId, input.provider, input.model, input.costUsd)
    this.changed()
    return Number(lastInsertRowid)
  }

  settleCall(id: number, result: Pick<ModelCall, 'model' | 'inputTokens' | 'outputTokens' | 'costUsd'> & { status: Exclude<CallStatus, 'reserved'> }) {
    this.db.prepare('UPDATE costs SET status = ?, model = ?, input_tokens = ?, output_tokens = ?, cost_usd = ? WHERE id = ?')
      .run(result.status, result.model, result.inputTokens, result.outputTokens, result.costUsd, id)
    this.changed()
  }

  /** Các lần gọi dở dang khi backend tắt đột ngột: giữ nguyên mức tối đa vì có thể đã bị tính tiền. */
  settleInterruptedCalls(): number {
    return this.db.prepare("UPDATE costs SET status = 'unknown' WHERE status = 'reserved'").run().changes as number
  }

  costs(limitUsd: number): Costs {
    const now = this.now()
    const day = vnDay(now)
    const { spent, reserved } = this.spentOn(day)
    const byDay = new Map((this.db.prepare("SELECT day, SUM(cost_usd) AS cost FROM costs WHERE status <> 'reserved' AND day >= ? GROUP BY day")
      .all(vnDay(now - 6 * 86_400_000)) as { day: string; cost: number }[]).map((row) => [row.day, row.cost]))
    return {
      day,
      limitUsd,
      spentUsd: spent,
      reservedUsd: reserved,
      week: Array.from({ length: 7 }, (_, index) => vnDay(now - (6 - index) * 86_400_000)).map((d) => ({ day: d, costUsd: byDay.get(d) ?? 0 })),
      byAgent: this.db.prepare(`
        SELECT a.id AS agentId, COUNT(c.id) AS calls, COALESCE(SUM(c.input_tokens), 0) AS inputTokens,
               COALESCE(SUM(c.output_tokens), 0) AS outputTokens, COALESCE(SUM(c.cost_usd), 0) AS costUsd
        FROM agents a LEFT JOIN costs c ON c.agent_id = a.id AND c.day = ? AND c.status <> 'reserved'
        GROUP BY a.id ORDER BY a.position
      `).all(day) as Costs['byAgent'],
      recentCalls: this.db.prepare(`SELECT ${CALL_COLUMNS} FROM costs ORDER BY id DESC LIMIT 30`).all() as unknown[] as ModelCall[],
    }
  }

  // --- Ảnh chụp toàn bộ, gửi cho giao diện

  snapshot(mode: Snapshot['mode'], limitUsd: number, workspace: string | null, orderLimits: OrderLimits): Snapshot {
    return {
      mode,
      workspace,
      agents: this.agents(),
      orders: this.recentOrders(),
      orderLimits,
      tasks: this.db.prepare(`
        SELECT ${TASK_COLUMNS} FROM tasks WHERE status NOT IN ('done', 'rejected', 'stopped')
          OR id IN (SELECT id FROM tasks WHERE status IN ('done', 'rejected', 'stopped') ORDER BY finished_at DESC, id DESC LIMIT 60)
        ORDER BY updated_at DESC, id DESC
      `).all() as unknown[] as Task[],
      approvals: this.db.prepare(`
        SELECT ${APPROVAL_COLUMNS} FROM approvals WHERE status = 'pending'
          OR id IN (SELECT id FROM approvals WHERE status <> 'pending' ORDER BY decided_at DESC, id DESC LIMIT 30)
        ORDER BY created_at, id
      `).all() as unknown[] as Approval[],
      reviews: this.reviews(),
      handoffs: this.handoffs(),
      recentLogs: this.logs({ limit: 40 }),
      costs: this.costs(limitUsd),
      doneToday: (this.db.prepare("SELECT COUNT(*) AS total FROM tasks WHERE status = 'done' AND finished_at >= ?").get(vnDayStart(this.now())) as { total: number }).total,
    }
  }
}

/** Phần cho giao diện, bỏ những gì chỉ backend cần. */
const stepView = ({ submitted: _submitted, issues: _issues, ...step }: StoredStep): Step => step
const definedOnly = <T extends object>(value: T) => Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined))
