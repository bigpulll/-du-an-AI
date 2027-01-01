import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import Anthropic from '@anthropic-ai/sdk'
import { describe, expect, it } from 'vitest'
import { AGENT_IDS, type AgentId, MAX_STEPS, STRONG_AGENTS, STRONG_STEPS } from '../shared/types'
import { AgentFiles, AGENTS } from './agents'
import { openDb } from './db'
import { economyReport, simulateEconomy } from './economy'
import { AnthropicProvider } from './llm/anthropic'
import { Gateway } from './llm/gateway'
import { type AgentOutput, type ModelProvider, type ModelReply, type ModelRequest, ProviderError, type ToolCall } from './llm/types'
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
    name: 'Thử', model: 'm', maxInputTokens: () => 1000,
    call: async (request) => answer(structuredClone({ ...request, tools: [] }), requests.push({ ...request, turns: [...request.turns] }) - 1),
  }
  const store = new Store(openDb(':memory:'), () => clock.now)
  // Mỗi lần gọi giữ 0,2 USD, thật tốn 0,04 USD.
  const runner = new Runner(store, new Gateway(store, provider, { price: { input: 0, output: 40 }, dailyLimitUsd }), 5000)
  const assign = (agentId: AgentId, title: string) => runner.assign({ agentId, title, detail: '', group: null })
  return { store, runner, requests, clock, assign }
}

describe('giới hạn số lượt', () => {
  it('agent gọi công cụ mãi thì dừng đúng ở lượt cuối', async () => {
    const { store, runner, requests, assign } = setup(() => using(readGdd))
    const id = assign('liveops', 'Đọc số liệu')
    await runner.settled()
    expect(requests).toHaveLength(MAX_STEPS)
    expect(requests.map((request) => request.lastStep)).toEqual([false, false, false, false, false, true])
    expect(requests.at(-1)?.turns.at(-1)?.note).toContain('lượt cuối')
    expect(store.task(id)).toMatchObject({ status: 'failed', steps: MAX_STEPS, session: null })
  })

  it('chạy lại việc lỗi thì đếm lại từ đầu', async () => {
    const { store, runner, requests, assign } = setup((_request, index) => (index < MAX_STEPS ? using(readGdd) : reply(done)))
    const id = assign('liveops', 'Đọc số liệu')
    await runner.settled()
    runner.retry(id)
    await runner.settled()
    expect(requests.at(-1)?.turns).toEqual([])
    expect(store.task(id)).toMatchObject({ status: 'awaiting', steps: 1 })
  })

  it('hết ngân sách giữa chừng: hôm sau làm tiếp, không trả tiền lại cho các lượt đã xong', async () => {
    const { store, runner, requests, clock, assign } = setup((_request, index) => (index < 2 ? using(readGdd) : reply(done)), 0.27)
    const id = assign('liveops', 'Đọc số liệu')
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

describe('nhóm tạo file', () => {
  const draft = { ...done, result: 'Bản đầu' }

  it('đúng là Quản lý và các agent ghi được file, ai cũng có vai trò và tiêu chí', () => {
    expect([...STRONG_AGENTS].sort()).toEqual(['pm', ...AGENTS.filter((agent) => agent.writes).map(({ id }) => id)].sort())
    const files = new AgentFiles()
    for (const id of AGENT_IDS) {
      expect(files.role(id)).toMatch(/^# /)
      expect(files.criteria(id)).toContain('Tiêu chí chất lượng')
    }
  })

  it('tự rà đúng một lần rồi nộp bản đã sửa, nhóm chỉ đọc thì nộp luôn', async () => {
    const strong = setup((_request, index) => reply(index ? done : draft))
    const id = strong.assign('design', 'Viết bài')
    await strong.runner.settled()
    expect(strong.requests).toHaveLength(2)
    expect(strong.requests[0]?.system).toContain('Tiêu chí chất lượng của Game Design')
    expect(strong.requests[1]?.turns).toMatchObject([{ results: [], note: expect.stringContaining('tự rà') }])
    expect(strong.store.task(id)).toMatchObject({ status: 'awaiting', result: 'Nội dung' })
    const basic = setup(() => reply(done))
    basic.assign('it', 'Đọc nhật ký')
    await basic.runner.settled()
    expect(basic.requests).toHaveLength(1)
  })

  it('rà không xong thì vẫn nộp bản đã có', async () => {
    const broken: Answer[] = [
      () => ({ ...reply(done), problem: 'bị cắt' }), () => ({ ...reply(done), text: 'hỏng' }), () => using(readGdd),
      () => { throw new ProviderError('mất mạng', { maybeBilled: true, retryable: false }) },
    ]
    for (const answer of broken) {
      const { store, runner, requests, assign } = setup((request, index) => (index ? answer(request, index) : reply(draft)))
      const id = assign('design', 'Viết bài')
      await runner.settled()
      expect(store.task(id)).toMatchObject({ status: 'awaiting', result: 'Bản đầu' })
      expect(requests.length).toBeLessThanOrEqual(STRONG_STEPS)
    }
  })

  it('dùng model, giá và độ dài riêng', async () => {
    const used: [string, number][] = []
    const provider = (model: string): ModelProvider => ({
      name: 'Thử', model, maxInputTokens: () => 1000,
      call: async (request) => {
        used.push([model, request.maxOutputTokens])
        return { ...reply(done), model }
      },
    })
    const store = new Store(openDb(':memory:'))
    const runner = new Runner(store, new Gateway(store, provider('re'), { price: { input: 0, output: 1 }, dailyLimitUsd: 100, strong: { provider: provider('manh'), price: { input: 0, output: 10 }, maxOutputTokens: 9000 } }), 5000)
    runner.assign({ agentId: 'it', title: 'Đọc nhật ký', detail: '', group: null })
    await runner.settled()
    runner.assign({ agentId: 'art', title: 'Tả hình', detail: '', group: null })
    await runner.settled()
    expect(used).toEqual([['re', 5000], ['manh', 9000], ['manh', 9000]])
    const cost = (id: AgentId) => store.agents().find((agent) => agent.id === id)?.costToday
    expect(cost('it')).toBeCloseTo(0.001)
    expect(cost('art')).toBeCloseTo(0.02)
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
    const request: ModelRequest = { agentId: 'design', taskId: 1, system: 's', prompt: 'p', maxOutputTokens: 100, turns: [], tools: toolsFor('design', new AgentFiles()), lastStep: false, output: 'result' }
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
