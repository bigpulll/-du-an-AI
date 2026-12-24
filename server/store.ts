import { EventEmitter } from 'node:events'
import type {
  Agent, AgentId, Approval, CallStatus, Costs, Decision, FileChange, Group, Handoff, LogEntry, LogType, ModelCall, ReviewStats, Snapshot, Task, TaskData, TaskDetail, TaskStatus,
} from '../shared/types'
import { AGENTS, profileOf } from './agents'
import { type Db, transaction } from './db'
import { vnDay, vnDayStart } from './time'
import type { Change } from './workspace'

const TASK_COLUMNS = 'id, parent_id AS parentId, agent_id AS agentId, title, status, summary, error, created_at AS createdAt, updated_at AS updatedAt, finished_at AS finishedAt'
const APPROVAL_COLUMNS = 'id, task_id AS taskId, agent_id AS agentId, kind AS "group", action, reason, cost, impact, reversible, status, note, created_at AS createdAt, decided_at AS decidedAt, (SELECT COUNT(*) FROM approvals AS other WHERE other.task_id = approvals.task_id AND other.status = \'revised\') AS revisions, (SELECT COUNT(*) FROM file_changes WHERE file_changes.approval_id = approvals.id) AS fileChanges'
const CHANGE_COLUMNS = 'id, approval_id AS approvalId, action, path, before, after'
const LOG_COLUMNS = 'id, at, type, agent_id AS agentId, task_id AS taskId, message'
const CALL_COLUMNS = 'id, at, agent_id AS agentId, task_id AS taskId, provider, model, status, input_tokens AS inputTokens, output_tokens AS outputTokens, cost_usd AS costUsd'

export interface FullTask extends Task {
  detail: string
  declaredGroup: Group | null
  demo: 0 | 1
  result: string | null
  steps: number
  /** Cuộc trao đổi dở dang với model, dạng JSON. */
  session: string | null
  /** Số liệu đã tính, dạng JSON của StoredData. */
  data: string | null
}
/** Bản gửi model được giữ lại để lần sửa và bản hoàn chỉnh dùng đúng số đã duyệt. */
export interface StoredData { prompt: string; view: TaskData }
const FULL_TASK_COLUMNS = `${TASK_COLUMNS}, detail, declared_group AS declaredGroup, demo, result, steps, session, data`

type TaskPatch = Partial<Pick<FullTask, 'status' | 'summary' | 'result' | 'error' | 'finishedAt' | 'steps' | 'session' | 'data'>>
const PATCH_COLUMN: Record<keyof TaskPatch, string> = {
  status: 'status', summary: 'summary', result: 'result', error: 'error', finishedAt: 'finished_at', steps: 'steps', session: 'session', data: 'data',
}

/** Mọi câu lệnh SQL nằm ở đây. Phát 'change' sau mỗi lần ghi để đẩy realtime. */
export class Store extends EventEmitter {
  /** briefingMs: việc PM vừa giao phải chờ bấy lâu mới bắt đầu, để agent kịp vào họp nhận việc. */
  constructor(readonly db: Db, readonly now: () => number = Date.now, private readonly briefingMs = 0) {
    super()
    // Dữ liệu cũ vẫn giữ, chỉ cập nhật tên và mô tả theo bản mới.
    const insert = db.prepare(`
      INSERT INTO agents (id, name, department, role, permission, position) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET name = excluded.name, department = excluded.department, role = excluded.role, permission = excluded.permission, position = excluded.position
    `)
    AGENTS.forEach((agent, index) => insert.run(agent.id, agent.name, agent.name, agent.role, agent.writes ? 'Đọc và tạo file. Ghi đè, xoá phải chờ duyệt' : 'Chỉ đọc', index))
  }

  /** Gộp nhiều lệnh ghi: hoặc xong hết, hoặc không ghi gì. */
  transaction<T>(work: () => T): T {
    return transaction(this.db, work)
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
      (Omit<Agent, 'writes' | 'status' | 'currentTask' | 'currentTaskId' | 'costToday'> & { mood: 'idle' | 'meeting' | 'error' })[]
    const latest = this.db.prepare('SELECT id, title FROM tasks WHERE agent_id = ? AND status = ? ORDER BY updated_at DESC, id DESC LIMIT 1')
    const cost = this.db.prepare("SELECT COALESCE(SUM(cost_usd), 0) AS total FROM costs WHERE day = ? AND agent_id = ? AND status <> 'reserved'")
    const day = vnDay(this.now())
    const briefing = this.briefing()

    return rows.map(({ mood, ...agent }) => {
      const find = (status: TaskStatus) => latest.get(agent.id, status) as { id: number; title: string } | undefined
      const running = find('running')
      const delegating = find('delegating')
      const waiting = find('awaiting')
      const assigned = briefing.find((task) => task.agentId === agent.id)
      const briefed = assigned ?? briefing.find((task) => task.parentId === delegating?.id)
      // Có kết quả chờ duyệt thì ở phòng Tổng giám đốc, chỉ về bàn khi có việc khác để làm.
      const status = running ? 'working' : briefed ? 'meeting' : waiting ? 'waiting' : mood === 'error' ? 'error' : delegating || mood === 'meeting' ? 'meeting' : 'idle'
      const task = status === 'working' ? running : status === 'meeting' ? assigned ?? delegating : status === 'waiting' ? waiting : status === 'error' ? find('failed') : undefined
      return {
        ...agent,
        writes: profileOf(agent.id).writes ?? false,
        status,
        currentTask: task?.title ?? null,
        currentTaskId: task?.id ?? null,
        costToday: (cost.get(day, agent.id) as { total: number }).total,
      }
    })
  }

  // --- Công việc

  createTask(input: { agentId: AgentId; title: string; detail: string; group: Group | null; demo?: boolean; parentId?: number }): number {
    const now = this.now()
    const { lastInsertRowid } = this.db.prepare(`
      INSERT INTO tasks (parent_id, agent_id, title, detail, declared_group, demo, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'queued', ?, ?)
    `).run(input.parentId ?? null, input.agentId, input.title, input.detail, input.group, input.demo ? 1 : 0, now, now)
    this.changed()
    return Number(lastInsertRowid)
  }

  task(id: number) {
    return this.db.prepare(`SELECT ${FULL_TASK_COLUMNS} FROM tasks WHERE id = ?`).get(id) as FullTask | undefined
  }

  taskDetail(id: number): TaskDetail | undefined {
    const task = this.task(id)
    if (!task) return undefined
    const { declaredGroup: _group, demo: _demo, session: _session, data, ...rest } = task
    const parent = task.parentId === null ? undefined : this.task(task.parentId)
    return {
      ...rest,
      parent: parent ? { id: parent.id, title: parent.title } : null,
      children: this.db.prepare(`SELECT ${TASK_COLUMNS} FROM tasks WHERE parent_id = ? ORDER BY id`).all(id) as unknown[] as Task[],
      data: data === null ? null : (JSON.parse(data) as StoredData).view,
      approvals: this.approvalsOf(id),
      fileChanges: this.db.prepare(`SELECT ${CHANGE_COLUMNS} FROM file_changes WHERE task_id = ? AND approval_id IS NOT NULL ORDER BY id`).all(id) as unknown[] as FileChange[],
      createdFiles: (this.db.prepare('SELECT path FROM created_files WHERE task_id = ? ORDER BY rowid').all(id) as { path: string }[]).map((row) => row.path),
    }
  }

  childrenOf(id: number) {
    return this.db.prepare(`SELECT ${FULL_TASK_COLUMNS} FROM tasks WHERE parent_id = ? ORDER BY id`).all(id) as unknown[] as FullTask[]
  }

  tasksWith(status: TaskStatus) {
    return this.db.prepare(`SELECT ${FULL_TASK_COLUMNS} FROM tasks WHERE status = ? ORDER BY id`).all(status) as unknown[] as FullTask[]
  }

  /** Việc PM vừa giao, agent còn đang họp nhận việc nên chưa bắt đầu. */
  private briefing() {
    return this.db.prepare(`
      SELECT id, title, agent_id AS agentId, parent_id AS parentId, created_at AS createdAt FROM tasks
      WHERE status = 'queued' AND parent_id IS NOT NULL AND created_at > ? ORDER BY id
    `).all(this.now() - this.briefingMs) as unknown[] as Pick<Task, 'id' | 'title' | 'agentId' | 'parentId' | 'createdAt'>[]
  }

  /** Còn bao lâu nữa thì cuộc họp giao việc gần nhất tan, ms. null khi không có cuộc họp nào. */
  briefingLeft(): number | null {
    const ends = this.briefing().map((task) => task.createdAt + this.briefingMs - this.now())
    return ends.length ? Math.min(...ends) : null
  }

  /** Việc cũ nhất đang chờ của mỗi agent chưa bận. */
  nextTasks(): FullTask[] {
    return this.db.prepare(`
      SELECT ${FULL_TASK_COLUMNS} FROM tasks WHERE id IN (
        SELECT MIN(id) FROM tasks WHERE status = 'queued' AND (parent_id IS NULL OR created_at <= ?)
        AND agent_id NOT IN (SELECT agent_id FROM tasks WHERE status = 'running') GROUP BY agent_id
      ) ORDER BY id
    `).all(this.now() - this.briefingMs) as unknown[] as FullTask[]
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

  createApproval(input: Pick<Approval, 'taskId' | 'agentId' | 'group' | 'action' | 'reason' | 'cost' | 'impact' | 'reversible'>) {
    const { lastInsertRowid } = this.db.prepare(`
      INSERT INTO approvals (task_id, agent_id, kind, action, reason, cost, impact, reversible, status, created_at)
      VALUES (@taskId, @agentId, @group, @action, @reason, @cost, @impact, @reversible, 'pending', @now)
    `).run({ ...input, now: this.now() })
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

  /** Ghi chú gần nhất Tổng giám đốc để lại cho agent này ở các việc khác, mới nhất trước. */
  notesFor(agentId: AgentId, exceptTaskId: number, limit: number) {
    return this.db.prepare(`
      SELECT approvals.status, approvals.note, tasks.title FROM approvals JOIN tasks ON tasks.id = approvals.task_id
      WHERE approvals.agent_id = ? AND approvals.task_id <> ? AND approvals.status <> 'pending' AND approvals.note <> ''
      ORDER BY approvals.decided_at DESC, approvals.id DESC LIMIT ?
    `).all(agentId, exceptTaskId, limit) as unknown[] as { status: Decision; note: string; title: string }[]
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

  costs(limitUsd: number, enforced: boolean): Costs {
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
      enforced,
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

  snapshot(mode: Snapshot['mode'], limitUsd: number, enforced: boolean, workspace: string | null = null): Snapshot {
    return {
      mode,
      workspace,
      agents: this.agents(),
      tasks: this.db.prepare(`
        SELECT ${TASK_COLUMNS} FROM tasks WHERE status NOT IN ('done', 'rejected')
          OR id IN (SELECT id FROM tasks WHERE status IN ('done', 'rejected') ORDER BY finished_at DESC, id DESC LIMIT 60)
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
      costs: this.costs(limitUsd, enforced),
      doneToday: (this.db.prepare("SELECT COUNT(*) AS total FROM tasks WHERE status = 'done' AND finished_at >= ?").get(vnDayStart(this.now())) as { total: number }).total,
    }
  }
}

const definedOnly = <T extends object>(value: T) => Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined))
