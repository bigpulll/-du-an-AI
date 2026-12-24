import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export type Db = DatabaseSync

/** Hoặc ghi xong hết, hoặc không ghi gì. work phải chạy đồng bộ, và không được lồng nhau. */
export function transaction<T>(db: Db, work: () => T): T {
  // IMMEDIATE: giữ quyền ghi ngay từ đầu, nên số liệu đọc để quyết định không bị đổi giữa chừng.
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = work()
    db.exec('COMMIT')
    return result
  } catch (error) {
    try {
      db.exec('ROLLBACK')
    } catch {
      // SQLite có thể đã tự huỷ giao dịch, ví dụ khi đầy ổ đĩa. Lỗi gốc mới là lỗi cần báo.
    }
    throw error
  }
}

const tasksTable = (name: string) => `CREATE TABLE IF NOT EXISTS ${name} (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  agent_id TEXT NOT NULL REFERENCES agents(id),
  parent_id INTEGER REFERENCES tasks(id),
  title TEXT NOT NULL,
  detail TEXT NOT NULL,
  declared_group TEXT,
  -- Không còn dùng, giữ lại để khỏi phải dựng lại bảng.
  demo INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('queued', 'running', 'delegating', 'awaiting', 'done', 'failed', 'paused', 'rejected')),
  summary TEXT,
  result TEXT,
  error TEXT,
  steps INTEGER NOT NULL DEFAULT 0,
  -- Cuộc trao đổi dở dang với model, dạng JSON, để việc tạm dừng vì hết ngân sách chạy tiếp được.
  session TEXT,
  -- Số liệu đã tính cho việc này, dạng JSON.
  data TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  finished_at INTEGER
);`

const approvalsTable = (name: string) => `CREATE TABLE IF NOT EXISTS ${name} (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL REFERENCES tasks(id),
  agent_id TEXT NOT NULL REFERENCES agents(id),
  kind TEXT NOT NULL,
  action TEXT NOT NULL,
  reason TEXT NOT NULL,
  cost TEXT NOT NULL,
  impact TEXT NOT NULL,
  reversible TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'revised', 'rejected')),
  note TEXT,
  created_at INTEGER NOT NULL,
  decided_at INTEGER
);`

const SCHEMA = `
CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  department TEXT NOT NULL,
  role TEXT NOT NULL,
  permission TEXT NOT NULL,
  mood TEXT NOT NULL DEFAULT 'idle' CHECK (mood IN ('idle', 'meeting', 'error')),
  position INTEGER NOT NULL
);
${tasksTable('tasks')}
CREATE INDEX IF NOT EXISTS tasks_by_status ON tasks(status, agent_id);
${approvalsTable('approvals')}
CREATE INDEX IF NOT EXISTS approvals_by_task ON approvals(task_id);
CREATE UNIQUE INDEX IF NOT EXISTS one_pending_approval ON approvals(task_id) WHERE status = 'pending';
CREATE TABLE IF NOT EXISTS logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  type TEXT NOT NULL,
  agent_id TEXT,
  task_id INTEGER,
  message TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS costs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  day TEXT NOT NULL,
  agent_id TEXT NOT NULL REFERENCES agents(id),
  task_id INTEGER NOT NULL REFERENCES tasks(id),
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('reserved', 'ok', 'error', 'unknown')),
  input_tokens INTEGER NOT NULL,
  output_tokens INTEGER NOT NULL,
  cost_usd REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS costs_by_day ON costs(day);
CREATE INDEX IF NOT EXISTS tasks_by_parent ON tasks(parent_id);
-- approval_id trống khi agent còn đang làm. Bản nháp bị xoá nếu việc lỗi hoặc làm lại từ đầu.
CREATE TABLE IF NOT EXISTS file_changes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL REFERENCES tasks(id),
  approval_id INTEGER REFERENCES approvals(id),
  action TEXT NOT NULL CHECK (action IN ('overwrite', 'delete')),
  path TEXT NOT NULL,
  before TEXT NOT NULL,
  after TEXT
);
CREATE TABLE IF NOT EXISTS created_files (
  task_id INTEGER NOT NULL REFERENCES tasks(id),
  path TEXT NOT NULL,
  PRIMARY KEY (task_id, path)
);
CREATE INDEX IF NOT EXISTS file_changes_by_task ON file_changes(task_id, approval_id);
-- Mỗi ticket chỉ được chuyển cho người thật một lần. handled_at trống khi còn chờ.
CREATE TABLE IF NOT EXISTS handoffs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id TEXT NOT NULL UNIQUE,
  task_id INTEGER NOT NULL REFERENCES tasks(id),
  reason TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  handled_at INTEGER
);
-- Ngày dữ liệu đã có bản tóm tắt phản hồi.
CREATE TABLE IF NOT EXISTS digests (day TEXT PRIMARY KEY, task_id INTEGER NOT NULL REFERENCES tasks(id));
PRAGMA user_version = 4;
`

export function openDb(path: string): Db {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  // Đợi tối đa 5 giây nếu bản backend cũ chưa tắt hẳn.
  db.exec('PRAGMA busy_timeout = 5000')
  db.exec('PRAGMA journal_mode = WAL')
  // Đổi bảng phải làm khi chưa bật khoá ngoại, theo hướng dẫn của SQLite.
  db.exec('PRAGMA foreign_keys = OFF')
  const { user_version: version } = db.prepare('PRAGMA user_version').get() as { user_version: number }
  if (version === 1) transaction(db, () => migrateTasks(db))
  if (version === 1 || version === 2) transaction(db, () => migrateApprovals(db))
  // Bản 1 vừa được dựng lại bảng nên đã có cột này.
  if (version === 2 || version === 3) transaction(db, () => db.exec('ALTER TABLE tasks ADD COLUMN data TEXT; PRAGMA user_version = 4;'))
  db.exec(SCHEMA)
  db.exec('PRAGMA foreign_keys = ON')
  return db
}

/** Bản 1 chưa có việc con, đếm bước và trạng thái "delegating". SQLite không sửa được CHECK nên phải dựng lại bảng. */
function migrateTasks(db: Db) {
  const kept = 'id, agent_id, title, detail, declared_group, demo, status, summary, result, error, created_at, updated_at, finished_at'
  db.exec(`
    ${tasksTable('tasks_new')}
    INSERT INTO tasks_new (${kept}) SELECT ${kept} FROM tasks;
    DROP TABLE tasks;
    ALTER TABLE tasks_new RENAME TO tasks;
    PRAGMA user_version = 2;
  `)
}

/** Bản 2 chưa có quyết định "revised" (yêu cầu sửa). */
function migrateApprovals(db: Db) {
  const kept = 'id, task_id, agent_id, kind, action, reason, cost, impact, reversible, status, note, created_at, decided_at'
  db.exec(`
    ${approvalsTable('approvals_new')}
    INSERT INTO approvals_new (${kept}) SELECT ${kept} FROM approvals;
    DROP TABLE approvals;
    ALTER TABLE approvals_new RENAME TO approvals;
    PRAGMA user_version = 3;
  `)
}
