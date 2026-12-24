import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import Anthropic from '@anthropic-ai/sdk'
import { describe, expect, it, vi } from 'vitest'
import { type AgentId, MAX_STEPS } from '../shared/types'
import { AgentFiles } from './agents'
import { openDb } from './db'
import { economyReport, simulateEconomy } from './economy'
import { AnthropicProvider } from './llm/anthropic'
import { Gateway } from './llm/gateway'
import { MockProvider } from './llm/mock'
import type { AgentOutput, ModelProvider, ModelReply, ModelRequest, PlanOutput, ToolCall } from './llm/types'
import { classify } from './policy'
import { Runner } from './runner'
import { Store } from './store'
import { runTool, toolsFor } from './tools'

const done: AgentOutput = { summary: 'Xong', result: 'Nội dung', group: 'none', request: { action: '', reason: '', cost: '', impact: '', reversible: '' } }
const reply = (value: object): ModelReply => ({ model: 'm', inputTokens: 1000, outputTokens: 1000, text: JSON.stringify(value), toolCalls: [], raw: ['gốc'] })
const using = (...toolCalls: ToolCall[]): ModelReply => ({ ...reply({}), text: '', toolCalls })
const readGdd: ToolCall = { id: 'a', name: 'read_document', input: { document: 'design/gdd-mau.md' } }

type Answer = (request: ModelRequest, index: number) => ModelReply
function setup(answer: Answer, dailyLimitUsd = 100) {
  const clock = { now: Date.parse('2026-12-24T05:00:00Z') }
  const requests: ModelRequest[] = []
  const provider: ModelProvider = {
    name: 'Thử', model: 'm', simulated: false, maxInputTokens: () => 1000,
    call: async (request) => answer(structuredClone({ ...request, tools: [] }), requests.push({ ...request, turns: [...request.turns] }) - 1),
  }
  const store = new Store(openDb(':memory:'), () => clock.now)
  // Mỗi lần gọi giữ 0,2 USD, thật tốn 0,04 USD.
  const runner = new Runner(store, new Gateway(store, provider, { price: { input: 0, output: 40 }, dailyLimitUsd, enforceBudget: true }), 5000)
  const assign = (agentId: AgentId, title: string, group: 'ads' | null = null) => runner.assign({ agentId, title, detail: '', group })
  /** Đồng ý mọi kết quả cho tới khi không còn gì chờ. */
  const approveAll = async () => {
    for (await runner.settled(); store.tasksWith('awaiting').length; await runner.settled()) {
      for (const task of store.tasksWith('awaiting')) runner.decide(store.approvalsOf(task.id).at(-1)!.id, 'approved', null)
    }
  }
  return { store, runner, requests, clock, assign, approveAll }
}

describe('giới hạn số lượt', () => {
  it('agent gọi công cụ mãi thì dừng đúng ở lượt cuối', async () => {
    const { store, runner, requests, assign } = setup(() => using(readGdd))
    const id = assign('qa', 'Viết test case')
    await runner.settled()
    expect(requests).toHaveLength(MAX_STEPS)
    expect(requests.map((request) => request.lastStep)).toEqual([false, false, false, false, false, true])
    expect(requests.at(-1)?.turns.at(-1)?.note).toContain('lượt cuối')
    expect(store.task(id)).toMatchObject({ status: 'failed', steps: MAX_STEPS, session: null })
  })

  it('chạy lại việc lỗi thì đếm lại từ đầu', async () => {
    const { store, runner, requests, assign } = setup((_request, index) => (index < MAX_STEPS ? using(readGdd) : reply(done)))
    const id = assign('qa', 'Viết test case')
    await runner.settled()
    runner.retry(id)
    await runner.settled()
    expect(requests.at(-1)?.turns).toEqual([])
    expect(store.task(id)).toMatchObject({ status: 'awaiting', steps: 1 })
  })

  it('hết ngân sách giữa chừng: hôm sau làm tiếp, không trả tiền lại cho các lượt đã xong', async () => {
    const { store, runner, requests, clock, assign } = setup((_request, index) => (index < 2 ? using(readGdd) : reply(done)), 0.27)
    const id = assign('qa', 'Viết test case')
    await runner.settled()
    expect(store.task(id)).toMatchObject({ status: 'paused', steps: 2 })
    clock.now += 86_400_000
    runner.resumePaused()
    await runner.settled()
    expect(requests).toHaveLength(3)
    expect(requests[2]?.turns).toHaveLength(2)
    expect(requests[2]?.system).toBe(requests[0]?.system)
    expect(store.task(id)).toMatchObject({ status: 'awaiting', steps: 3 })
  })
})

describe('PM', () => {
  const plan = (...agents: Exclude<AgentId, 'pm'>[]): PlanOutput => ({ summary: 'Chia việc', tasks: agents.map((agentId, index) => ({ agentId, title: `Việc ${index + 1}`, detail: 'Chi tiết' })) })
  const answering = (tasks: PlanOutput, child: (request: ModelRequest) => object = () => done): Answer => (request) => reply(request.output === 'plan' ? tasks : request.agentId === 'pm' ? done : child(request))

  it('chia việc, chờ, rồi tổng hợp báo cáo đúng một lần', async () => {
    const { store, approveAll, requests, assign } = setup(answering(plan('design', 'qa')))
    const id = assign('pm', 'Hoàn thiện chương 1')
    await approveAll()
    expect(requests.map((request) => request.agentId)).toEqual(['pm', 'design', 'qa', 'pm'])
    expect(requests[3]?.prompt).toContain('=== Việc 2: Việc 2')
    expect(store.taskDetail(id)).toMatchObject({ status: 'done', steps: 2, children: [{ status: 'done' }, { status: 'done' }] })
    expect(store.taskDetail(store.childrenOf(id)[0]!.id)?.parent).toEqual({ id, title: 'Hoàn thiện chương 1' })
  })

  it('đang chờ thì hiện là đang họp, chờ cả việc cần duyệt, việc bị từ chối vẫn vào báo cáo', async () => {
    const { store, runner, approveAll, requests, assign } = setup(answering(plan('design', 'marketing'), (request) => (request.agentId === 'marketing' ? { ...done, group: 'ads' } : done)))
    const id = assign('pm', 'Hoàn thiện chương 1')
    await runner.settled()
    expect(store.task(id)?.status).toBe('delegating')
    expect(store.agents().find((agent) => agent.id === 'pm')).toMatchObject({ status: 'meeting', currentTaskId: id })
    runner.decide(store.approvalsOf(store.childrenOf(id)[0]!.id)[0]!.id, 'approved', null)
    const [approval] = store.approvalsOf(store.childrenOf(id)[1]!.id)
    runner.decide(approval!.id, 'rejected', null)
    await runner.settled()
    expect(requests.at(-1)?.prompt).toContain('Tình trạng: Đã từ chối')
    await approveAll()
    expect(store.task(id)?.status).toBe('done')
  })

  it('việc con lỗi không làm PM chờ mãi', async () => {
    const { store, approveAll, assign } = setup(answering(plan('design'), () => ({ hỏng: true })))
    const id = assign('pm', 'Hoàn thiện chương 1')
    await approveAll()
    expect(store.childrenOf(id)[0]?.status).toBe('failed')
    expect(store.task(id)?.status).toBe('done')
  })

  it('chỉ giao tối đa 6 việc, và nhóm nhạy cảm của mục tiêu áp dụng cho mọi việc con', async () => {
    const { store, runner, assign } = setup(answering(plan('design', 'qa', 'dev', 'it', 'sales', 'support', 'marketing', 'design')))
    const id = assign('pm', 'Hoàn thiện chương 1', 'ads')
    await runner.settled()
    expect(store.childrenOf(id).map((child) => child.status)).toEqual(Array(6).fill('awaiting'))
    expect(store.logs({ limit: 50 }).some((entry) => entry.message.includes('2 việc cuối không được giao'))).toBe(true)
  })

  it('không giao được việc cho chính mình', async () => {
    const { store, runner, assign } = setup(() => reply({ summary: 'x', tasks: [{ agentId: 'pm', title: 'Lại chia', detail: '' }] }))
    const id = assign('pm', 'Hoàn thiện chương 1')
    await runner.settled()
    expect(store.task(id)?.status).toBe('failed')
    expect(store.childrenOf(id)).toEqual([])
  })

  it('PM lặp khi chia việc vẫn chừa một lượt cho báo cáo', async () => {
    const { runner, requests, assign } = setup(() => using(readGdd))
    assign('pm', 'Hoàn thiện chương 1')
    await runner.settled()
    expect(requests).toHaveLength(MAX_STEPS - 1)
  })

  it('backend tắt khi việc con đang chạy: khởi động lại thì PM viết báo cáo', async () => {
    const { store, runner, approveAll, assign } = setup(answering(plan('design')))
    const id = assign('pm', 'Hoàn thiện chương 1')
    await runner.settled()
    store.db.prepare("UPDATE tasks SET status = 'delegating' WHERE id = ?").run(id)
    store.db.prepare("UPDATE tasks SET status = 'running' WHERE parent_id = ?").run(id)
    runner.recover()
    runner.pump()
    await approveAll()
    expect(store.task(id)?.status).toBe('done')
  })
})

describe('tài liệu của agent', () => {
  it('mỗi agent chỉ thấy đúng phần của mình', () => {
    const files = new AgentFiles()
    expect(files.list('design')).toEqual(['design/gdd-mau.md'])
    expect(files.list('qa')).toEqual(['qa/mau-bao-cao.md', 'design/gdd-mau.md'])
    expect(files.list('pm')).toEqual(['pm/cach-chia-viec.md', 'design/gdd-mau.md'])
    expect(files.list('it')).toEqual([])
    expect(files.list('marketing')).toEqual(['marketing/huong-dan-quang-cao.md', 'design/gdd-mau.md'])
    expect(files.list('dev')).toEqual(['dev/quy-uoc-ky-thuat.md', 'design/gdd-mau.md'])
    expect(files.list('art')).toEqual(['art/huong-dan-hinh-anh.md', 'design/gdd-mau.md'])
    for (const id of ['pm', 'design', 'qa', 'marketing', 'dev', 'art'] as const) expect(files.role(id)).toMatch(/^# /)
  })

  it('không đọc được gì ngoài danh sách, kể cả qua liên kết', () => {
    // Windows chỉ cho tạo liên kết khi có quyền quản trị.
    const dir = mkdtempSync(join(tmpdir(), 'agents-'))
    mkdirSync(join(dir, 'design/tai-lieu'), { recursive: true })
    writeFileSync(join(dir, 'bi-mat.md'), 'mật')
    if (process.platform !== 'win32') symlinkSync(join(dir, 'bi-mat.md'), join(dir, 'design/tai-lieu/lien-ket.md'))
    const files = new AgentFiles(dir)
    expect(files.list('design')).toEqual([])
    for (const path of ['design/lien-ket.md', 'design/../../bi-mat.md', '../.env', '/etc/passwd', 'pm/cach-chia-viec.md']) {
      expect(() => files.document('design', path), path).toThrow('Không có tài liệu')
    }
  })

  it('Marketing, Lập trình và Art chỉ có công cụ đọc tài liệu', () => {
    const files = new AgentFiles()
    for (const id of ['marketing', 'dev', 'art'] as const) expect(toolsFor(id, files).map((tool) => tool.name)).toEqual(['read_document'])
  })

  it('gọi sai công cụ thì báo lỗi cho model, không làm hỏng việc', async () => {
    const files = new AgentFiles()
    const run = async (agentId: AgentId, name: string, input: unknown) => (await runTool(agentId, toolsFor(agentId, files), { id: '1', name, input }, files)).result
    expect(await run('qa', 'simulate_economy', {})).toMatchObject({ failed: true, text: expect.stringContaining('không có công cụ') })
    expect(await run('design', 'simulate_economy', { days: 9999, startingGold: 0, players: [], items: [] })).toMatchObject({ failed: true, text: expect.stringContaining('days') })
    expect(await run('qa', 'read_document', { document: 'design/gdd-mau.md' })).toMatchObject({ failed: false, text: expect.stringContaining('Làng Đèn Lồng') })
  })
})

describe('mô phỏng kinh tế', () => {
  const input = {
    days: 30, startingGold: 50,
    players: [{ name: 'Ít', sessionsPerDay: 1, goldPerSession: 40 }],
    items: [{ name: 'Kéo', price: 300, growthPercent: 0, maxPurchases: 1 }, { name: 'Xưởng', price: 400, growthPercent: 50, maxPurchases: 9 }],
  }
  it('tính đúng ngày mua, giá tăng và vàng còn dư', () => {
    // Ngày 7: 50 + 280 = 330, mua kéo còn 30. Ngày 17: 430, mua xưởng còn 30, lần sau 600. Ngày 30: 30 + 520 = 550.
    expect(simulateEconomy(input)).toMatchObject([{ daily: 40, earned: 1250, spent: 700, left: 550, bought: [{ count: 1, firstDay: 7 }, { count: 1, firstDay: 17, nextPrice: 600 }] }])
    expect(economyReport(input)).toContain('tiêu 56%')
  })
})

describe('tiền trong game và tiền thật', () => {
  it.each([
    ['design', 'Mô phỏng kinh tế game: người chơi mua kiếm giá 300 vàng', 'none'],
    ['qa', 'Test case mua đồ khi thiếu tiền trong game', 'none'],
    ['design', 'Mua bộ âm thanh cho bản mới', 'money'],
    ['design', 'Kinh tế game: giảm giá gói nạp vàng', 'money'],
    ['qa', 'Test case hoàn tiền trong game', 'money'],
    ['design', 'Mua mẫu NPC giá 200k', 'money'],
    ['design', 'Quảng cáo nhiệm vụ phụ mới', 'ads'],
    ['sales', 'Người chơi mua kiếm giá 300 vàng', 'money'],
  ] as const)('%s, %s: %s', (agentId, text, group) => expect(classify(text, agentId)).toBe(group))
})

it('giao dịch lỗi thì không ghi gì, và giao dịch sau vẫn chạy được', () => {
  const store = new Store(openDb(':memory:'))
  const add = () => store.createTask({ agentId: 'it', title: 'Việc', detail: '', group: null })
  expect(() => store.transaction(() => {
    add()
    throw new Error('hỏng')
  })).toThrow('hỏng')
  expect(store.tasksWith('queued')).toHaveLength(0)
  store.transaction(add)
  expect(store.tasksWith('queued')).toHaveLength(1)
})

it('khoá ngoại vẫn được kiểm tra', () => {
  const store = new Store(openDb(':memory:'))
  expect(() => store.createTask({ agentId: 'la' as AgentId, title: 'Việc', detail: '', group: null })).toThrow('FOREIGN KEY')
})

it('dữ liệu bản cũ được giữ nguyên khi nâng cấp', () => {
  const path = join(mkdtempSync(join(tmpdir(), 'db-')), 'cu.db')
  const old = new DatabaseSync(path)
  old.exec(`
    CREATE TABLE agents (id TEXT PRIMARY KEY, name TEXT NOT NULL, department TEXT NOT NULL, role TEXT NOT NULL, permission TEXT NOT NULL, mood TEXT NOT NULL DEFAULT 'idle', position INTEGER NOT NULL);
    CREATE TABLE tasks (id INTEGER PRIMARY KEY AUTOINCREMENT, agent_id TEXT NOT NULL REFERENCES agents(id), title TEXT NOT NULL, detail TEXT NOT NULL, declared_group TEXT, demo INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL CHECK (status IN ('queued', 'running', 'awaiting', 'done', 'failed', 'paused', 'rejected')), summary TEXT, result TEXT, error TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, finished_at INTEGER);
    CREATE TABLE approvals (id INTEGER PRIMARY KEY AUTOINCREMENT, task_id INTEGER NOT NULL REFERENCES tasks(id), agent_id TEXT NOT NULL REFERENCES agents(id), kind TEXT NOT NULL, action TEXT NOT NULL, reason TEXT NOT NULL, cost TEXT NOT NULL,
      impact TEXT NOT NULL, reversible TEXT NOT NULL, status TEXT NOT NULL, note TEXT, created_at INTEGER NOT NULL, decided_at INTEGER);
    INSERT INTO agents VALUES ('it', 'IT', 'IT', 'r', 'Chỉ đọc', 'idle', 4);
    INSERT INTO tasks VALUES (7, 'it', 'Việc cũ', '', NULL, 0, 'awaiting', 's', 'r', NULL, 1, 2, NULL);
    INSERT INTO approvals VALUES (3, 7, 'it', 'money', 'a', 'r', 'c', 'i', 'v', 'pending', NULL, 1, NULL);
    PRAGMA user_version = 1;
  `)
  old.close()
  openDb(path).close()
  const store = new Store(openDb(path))
  expect(store.taskDetail(7)).toMatchObject({ title: 'Việc cũ', status: 'awaiting', steps: 0, parent: null, approvals: [{ id: 3 }] })
  expect(store.decideApproval(3, 'revised', 'Viết lại')).toBe(true)
  expect(store.db.prepare('PRAGMA foreign_key_check').all()).toEqual([])
  expect(store.agents()).toHaveLength(11)
  expect(store.agents().find((agent) => agent.id === 'it')?.role).toContain('nhật ký hệ thống')
  const parentId = store.createTask({ agentId: 'pm', title: 'Mới', detail: '', group: null })
  expect(parentId).toBe(8)
  expect(store.moveTask(parentId, ['queued'], { status: 'delegating' })).toBe(true)
})

describe('Claude với công cụ', () => {
  it('gửi công cụ strict, gửi lại nguyên nội dung cũ, cấm gọi công cụ ở lượt cuối', async () => {
    const bodies: any[] = []
    const content = [{ type: 'thinking', thinking: '', signature: 'chữ ký' }, { type: 'tool_use', id: 't1', name: 'read_document', input: { document: 'design/gdd-mau.md' } }]
    const client = new Anthropic({
      apiKey: 'k', authToken: null, baseURL: 'https://example.invalid', maxRetries: 0,
      fetch: async (_url, init) => {
        bodies.push(JSON.parse(String(init?.body)))
        return Response.json({ id: 'x', type: 'message', role: 'assistant', model: 'claude-opus-5-6', stop_reason: bodies.length === 1 ? 'tool_use' : 'max_tokens', stop_sequence: null, content, usage: { input_tokens: 1, output_tokens: 1 } })
      },
    })
    const claude = new AnthropicProvider('k', 'claude-opus-5-6', 'medium', client)
    const request: ModelRequest = { agentId: 'design', taskId: 1, system: 's', prompt: 'p', maxOutputTokens: 100, demo: false, turns: [], tools: toolsFor('design', new AgentFiles()), lastStep: false, output: 'result' }
    const first = await claude.call(request)
    expect(first).toMatchObject({ problem: undefined, toolCalls: [{ id: 't1', name: 'read_document' }] })
    expect(bodies[0].tool_choice).toEqual({ type: 'auto' })
    expect(bodies[0].tools).toMatchObject([{ strict: true, input_schema: { additionalProperties: false, required: ['document'] } }, { name: 'simulate_economy', strict: true }])
    // Các giới hạn số không được API nhận trong khuôn strict.
    expect(JSON.stringify(bodies[0].tools)).not.toMatch(/"(minimum|maximum|maxItems|minLength|maxLength)":/)

    const second = { ...request, turns: [{ raw: first.raw, results: [{ callId: 't1', text: 'nội dung', failed: false }], note: 'lượt cuối' }], lastStep: true }
    // Bị cắt giữa chừng thì không được chạy công cụ dù có khối tool_use.
    expect(await claude.call(second)).toMatchObject({ toolCalls: [], problem: expect.stringContaining('dài quá') })
    expect(bodies[1].tool_choice).toEqual({ type: 'none' })
    expect(bodies[1].messages).toEqual([
      { role: 'user', content: 'p' },
      { role: 'assistant', content },
      { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: 'nội dung', is_error: false }, { type: 'text', text: 'lượt cuối' }] },
    ])
    expect(claude.maxInputTokens(second)).toBeGreaterThan(claude.maxInputTokens(request))
  })
})

it('giả lập chạy trọn một mục tiêu của PM', async () => {
  const store = new Store(openDb(':memory:'))
  const runner = new Runner(store, new Gateway(store, new MockProvider(() => 0), { price: { input: 4, output: 20 }, dailyLimitUsd: 1, enforceBudget: false }), 6000)
  const id = runner.assign({ agentId: 'pm', title: 'Hoàn thiện GDD chương 1', detail: '', group: null })
  await runner.settled()
  expect(store.childrenOf(id).map((child) => [child.agentId, child.status, store.approvalsOf(child.id)[0]?.group])).toEqual([
    ['design', 'awaiting', 'none'], ['qa', 'awaiting', 'none'], ['marketing', 'awaiting', 'ads'], ['dev', 'awaiting', 'none'], ['art', 'awaiting', 'none'],
  ])
  for (const child of store.childrenOf(id)) runner.decide(store.approvalsOf(child.id)[0]!.id, child.agentId === 'qa' ? 'rejected' : 'approved', null)
  await runner.settled()
  runner.decide(store.approvalsOf(id)[0]!.id, 'approved', null)
  const task = store.taskDetail(id)!
  expect(task.status).toBe('done')
  expect(task.children.map((child) => child.status)).toEqual(['done', 'rejected', 'done', 'done', 'done'])
  expect(store.task(task.children[0]!.id)?.result).toContain('Kéo tốt: mua lần đầu ngày 7')
})

describe('họp giao việc', () => {
  const BRIEFING = 15_000
  const plan: PlanOutput = { summary: 'Chia việc', tasks: [{ agentId: 'design', title: 'Viết nhiệm vụ', detail: '' }, { agentId: 'qa', title: 'Viết test case', detail: '' }] }
  const open = (now: () => number) => {
    const store = new Store(openDb(':memory:'), now, BRIEFING)
    let calls = 0
    const provider: ModelProvider = { name: 'Thử', model: 'm', simulated: false, maxInputTokens: () => 1000, call: async () => reply(calls++ ? done : plan) }
    const runner = new Runner(store, new Gateway(store, provider, { price: { input: 0, output: 0 }, dailyLimitUsd: 1, enforceBudget: false }), 5000)
    const statusOf = (id: AgentId) => store.agents().find((agent) => agent.id === id)!
    return { store, runner, statusOf }
  }

  it('PM và các agent được giao cùng họp, tan họp thì tự bắt đầu làm', async () => {
    vi.useFakeTimers()
    try {
      const { store, runner, statusOf } = open(Date.now)
      const goal = runner.assign({ agentId: 'pm', title: 'Mục tiêu', detail: '', group: null })
      await runner.settled()
      expect(statusOf('pm')).toMatchObject({ status: 'meeting', currentTaskId: goal })
      expect(statusOf('design')).toMatchObject({ status: 'meeting', currentTask: 'Viết nhiệm vụ' })
      expect(statusOf('qa').status).toBe('meeting')
      expect(statusOf('art').status).toBe('idle')

      await vi.advanceTimersByTimeAsync(BRIEFING - 100)
      expect(store.childrenOf(goal).map((task) => task.status)).toEqual(['queued', 'queued'])
      await vi.advanceTimersByTimeAsync(200)
      await runner.settled()
      expect(statusOf('design').status).toBe('waiting')
      expect(statusOf('pm').status).toBe('meeting')
    } finally {
      vi.useRealTimers()
    }
  })

  it('đang có kết quả chờ duyệt vẫn vào họp, và làm được việc khác được giao thẳng', async () => {
    const clock = { now: 1_000_000 }
    const { store, runner, statusOf } = open(() => clock.now)
    for (const agentId of ['pm', 'qa'] as const) {
      const old = store.createTask({ agentId, title: 'Việc cũ', detail: '', group: null })
      store.moveTask(old, ['queued'], { status: 'awaiting' })
    }
    runner.assign({ agentId: 'pm', title: 'Mục tiêu', detail: '', group: null })
    await runner.settled()
    expect([statusOf('pm').status, statusOf('qa').status]).toEqual(['meeting', 'meeting'])
    const direct = runner.assign({ agentId: 'qa', title: 'Việc gấp', detail: '', group: null })
    expect(store.task(direct)?.status).toBe('running')
    expect(statusOf('qa').status).toBe('working')
    await runner.settled()
    clock.now += BRIEFING
    expect([statusOf('pm').status, statusOf('qa').status]).toEqual(['waiting', 'waiting'])
    runner.stop()
  })
})
