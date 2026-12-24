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
  status TEXT NOT NULL CHECK (status IN ('queued', 'running', 'delegating', 'awaiting', 'done', 'failed', 'paused', 'rejected', 'blocked', 'checking', 'stopped')),
  summary TEXT,
  result TEXT,
  error TEXT,
  steps INTEGER NOT NULL DEFAULT 0,
  -- Cuộc trao đổi dở dang với model, dạng JSON, để việc tạm dừng vì hết ngân sách chạy tiếp được.
  session TEXT,
  -- Số liệu đã tính cho việc này, dạng JSON.
  data TEXT,
  -- Phần của việc này trong kế hoạch của lệnh, dạng JSON.
  spec TEXT,
  -- Số lần Quản lý đã trả lại kể từ quyết định gần nhất của Tổng giám đốc.
  returns INTEGER NOT NULL DEFAULT 0,
  -- Lúc Quản lý giao, để Văn phòng 3D hiện Quản lý đi giao việc.
  handed_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  finished_at INTEGER
);`

const approvalsTable = (name: string) => `CREATE TABLE IF NOT EXISTS ${name} (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL REFERENCES tasks(id),
  agent_id TEXT NOT NULL REFERENCES agents(id),
  kind TEXT NOT NULL,
  purpose TEXT NOT NULL DEFAULT 'result' CHECK (purpose IN ('result', 'plan', 'stuck')),
  action TEXT NOT NULL,
  reason TEXT NOT NULL,
  cost TEXT NOT NULL,
  impact TEXT NOT NULL,
  reversible TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'revised', 'rejected', 'withdrawn')),
  note TEXT,
  created_at INTEGER NOT NULL,
  decided_at INTEGER
);`

const VERSION = 5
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
-- Lệnh do Quản lý điều hành. task_id là việc của Quản lý, các việc con trỏ về nó qua parent_id.
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL UNIQUE REFERENCES tasks(id),
  phase TEXT NOT NULL DEFAULT 'plan' CHECK (phase IN ('plan', 'work', 'report')),
  questions TEXT NOT NULL DEFAULT '[]',
  -- Trống khi chưa trả lời. Đã trả lời thì không được hỏi thêm.
  answers TEXT,
  plan TEXT,
  folder TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  -- Lý do lệnh phải kết thúc sớm vì chạm giới hạn.
  limited TEXT
);
CREATE TABLE IF NOT EXISTS checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL REFERENCES tasks(id),
  at INTEGER NOT NULL,
  passed INTEGER NOT NULL,
  reason TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS checks_by_task ON checks(task_id);
-- File mới của việc trong lệnh, chờ Quản lý chấm đạt mới được ghi vào workspace/.
CREATE TABLE IF NOT EXISTS draft_files (
  task_id INTEGER NOT NULL REFERENCES tasks(id),
  path TEXT NOT NULL,
  content TEXT NOT NULL,
  PRIMARY KEY (task_id, path)
);
PRAGMA user_version = ${VERSION};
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
  if (version > 0 && version < VERSION) {
    transaction(db, () => {
      rebuild(db, 'tasks', tasksTable)
      rebuild(db, 'approvals', approvalsTable)
    })
  }
  db.exec(SCHEMA)
  db.exec('PRAGMA foreign_keys = ON')
  return db
}

/** SQLite không sửa được CHECK nên phải dựng lại bảng, giữ mọi cột mà bản cũ có. */
function rebuild(db: Db, name: string, create: (name: string) => string) {
  const next = `${name}_new`
  db.exec(create(next))
  const columns = (table: string) => (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((column) => column.name)
  const old = columns(name)
  const kept = columns(next).filter((column) => old.includes(column)).join(', ')
  db.exec(`INSERT INTO ${next} (${kept}) SELECT ${kept} FROM ${name}; DROP TABLE ${name}; ALTER TABLE ${next} RENAME TO ${name};`)
}
