import Anthropic from '@anthropic-ai/sdk'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AgentId, Snapshot } from '../shared/types'
import { createApp } from './app'
import { readConfig } from './config'
import { openDb } from './db'
import { AnthropicProvider } from './llm/anthropic'
import { Gateway, type GatewayOptions } from './llm/gateway'
import { MockProvider } from './llm/mock'
import { type AgentOutput, type ModelProvider, type ModelReply, type ModelRequest, ProviderError } from './llm/types'
import { classify } from './policy'
import { Runner } from './runner'
import { NEEDS_APPROVAL, READ_ONLY } from './simulator'
import { Store } from './store'
import { vnDay, vnDayStart } from './time'

const output = (patch: Partial<AgentOutput> = {}): AgentOutput => ({
  summary: 'Xong', result: 'Nội dung', group: 'none',
  request: { action: 'Báo cáo', reason: 'r', cost: 'c', impact: 'i', reversible: 'v' }, ...patch,
})
const reply = (patch: Partial<ModelReply> = {}): ModelReply => ({ model: 'm', inputTokens: 1000, outputTokens: 1000, text: JSON.stringify(output()), toolCalls: [], raw: [], ...patch })

class FakeProvider implements ModelProvider {
  readonly name = 'Thử'
  readonly model = 'm'
  readonly simulated = false
  requests: ModelRequest[] = []
  answer: (request: ModelRequest) => Promise<ModelReply> = async () => reply()
  maxInputTokens() { return 1000 }
  call(request: ModelRequest) {
    this.requests.push(request)
    return this.answer(request)
  }
}

const NOON = Date.parse('2026-12-24T05:00:00Z')

function setup(options: Partial<GatewayOptions> = {}, provider: ModelProvider = new FakeProvider(), store = new Store(openDb(':memory:'), () => clock.now)) {
  // 1000 token vào + tối đa 5000 token ra, 40 USD/triệu token ra: giữ 0,2 USD, thật tốn 0,04 USD.
  const gateway = new Gateway(store, provider, { price: { input: 0, output: 40 }, dailyLimitUsd: 1, enforceBudget: true, retryDelays: [0, 0], ...options })
  const runner = new Runner(store, gateway, 5000)
  return { store, gateway, runner, provider: provider as FakeProvider }
}
const clock = { now: NOON }
const task = (title = 'Viết báo cáo tuần', agentId: AgentId = 'sales') => ({ agentId, title, detail: '', group: null })

afterEach(() => {
  clock.now = NOON
  vi.restoreAllMocks()
})

describe('ngày Việt Nam', () => {
  it('đổi ngày lúc 0 giờ, tức 17 giờ UTC', () => {
    expect(vnDay(Date.parse('2026-12-24T16:59:59Z'))).toBe('2026-12-24')
    expect(vnDay(Date.parse('2026-12-24T17:00:00Z'))).toBe('2026-12-25')
    expect(vnDayStart(NOON)).toBe(Date.parse('2026-12-23T17:00:00Z'))
  })
})

describe('nhóm việc phải duyệt', () => {
  it.each([
    ['Hoàn tiền 3 người chơi', 'money'], ['Tăng ngân sách quảng cáo', 'ads'], ['Khoá tài khoản gian lận', 'accounts'],
    ['Phát hành bản 1.4', 'release'], ['doi mat khau quan tri', 'accounts'], ['Hoàn tiền'.normalize('NFD'), 'money'],
    ['Báo tiến độ mùa hè', 'none'], ['Viết báo cáo tuần', 'none'],
  ])('%s: %s', (text, group) => expect(classify(text)).toBe(group))

  it('việc mẫu được phân đúng loại', () => {
    for (const title of Object.values(READ_ONLY).flat()) expect(classify(title), title).toBe('none')
    for (const title of Object.values(NEEDS_APPROVAL)) expect(classify(title), title).not.toBe('none')
  })
})

describe('hạn mức mỗi ngày', () => {
  it('ghi token và chi phí thật của từng lần gọi', async () => {
    const { store, runner } = setup()
    runner.assign(task())
    await runner.settled()
    const costs = store.costs(1, true)
    expect(costs.recentCalls).toMatchObject([{ status: 'ok', inputTokens: 1000, outputTokens: 1000, costUsd: 0.04, agentId: 'sales' }])
    expect(costs.spentUsd).toBeCloseTo(0.04)
    expect(costs.reservedUsd).toBe(0)
  })

  it('không bao giờ vượt, kể cả khi năm agent gọi cùng lúc', async () => {
    const { store, runner, provider } = setup({ dailyLimitUsd: 0.5 })
    // Mọi lần gọi đều tốn đúng mức tối đa.
    provider.answer = async () => reply({ outputTokens: 5000 })
    for (const id of ['dev', 'marketing', 'sales', 'support', 'it'] as const) runner.assign(task('Viết báo cáo tuần', id))
    await runner.settled()
    expect(provider.requests).toHaveLength(2)
    expect(store.costs(0.5, true).spentUsd).toBeCloseTo(0.4)
    expect(store.tasksWith('paused')).toHaveLength(3)
  })

  it('sang ngày mới tự chạy tiếp việc đã dừng, trong ngày thì không', async () => {
    const { store, runner } = setup({ dailyLimitUsd: 0.1 })
    const id = runner.assign(task())
    await runner.settled()
    expect(store.task(id)?.status).toBe('paused')
    runner.resumePaused()
    expect(store.task(id)?.status).toBe('paused')
    clock.now += 86_400_000
    runner.resumePaused()
    expect(store.task(id)?.status).toBe('running')
    await runner.settled()
  })

  it('tính mức tối đa khi không rõ đã bị tính tiền chưa, tính 0 khi chắc chắn chưa', async () => {
    const { store, runner, provider } = setup()
    provider.answer = async () => { throw new ProviderError('mất mạng', { maybeBilled: true, retryable: false }) }
    runner.assign(task())
    await runner.settled()
    expect(store.costs(1, true).spentUsd).toBeCloseTo(0.2)
    provider.answer = async () => { throw new ProviderError('sai key', { maybeBilled: false, retryable: false }) }
    runner.assign(task())
    await runner.settled()
    expect(store.costs(1, true).spentUsd).toBeCloseTo(0.2)
    expect(store.agents().find((agent) => agent.id === 'sales')?.status).toBe('error')
  })

  it('thử lại khi quá tải, mỗi lần ghi một dòng', async () => {
    const { store, runner, provider } = setup()
    provider.answer = async () => {
      if (provider.requests.length < 3) throw new ProviderError('quá tải', { maybeBilled: false, retryable: true })
      return reply()
    }
    const id = runner.assign(task())
    await runner.settled()
    expect(store.task(id)?.status).toBe('done')
    expect(store.costs(1, true).recentCalls.map((call) => call.status)).toEqual(['ok', 'error', 'error'])
  })

  it('câu trả lời hỏng vẫn được ghi chi phí', async () => {
    const { store, runner, provider } = setup()
    provider.answer = async () => reply({ text: '{"summary":' })
    const id = runner.assign(task())
    await runner.settled()
    expect(store.task(id)?.status).toBe('failed')
    expect(store.costs(1, true).spentUsd).toBeCloseTo(0.04)
  })
})

describe('phê duyệt', () => {
  it('chặn việc nhạy cảm dù model nói không cần duyệt', async () => {
    const { store, runner } = setup()
    const id = runner.assign(task('Hoàn tiền cho người chơi'))
    await runner.settled()
    expect(store.task(id)?.status).toBe('awaiting')
    expect(store.approvalsOf(id)).toMatchObject([{ group: 'money', status: 'pending' }])
  })

  it('chặn khi model không chắc, và khi người giao đã chọn nhóm', async () => {
    const { store, runner, provider } = setup()
    const declared = runner.assign({ ...task(), group: 'release' })
    await runner.settled()
    expect(store.approvalsOf(declared)[0]?.group).toBe('release')
    provider.answer = async () => reply({ text: JSON.stringify(output({ group: 'unsure' })) })
    const unsure = runner.assign(task())
    await runner.settled()
    expect(store.approvalsOf(unsure)[0]?.group).toBe('unsure')
  })

  it('duyệt rồi mới làm tiếp, duyệt lần hai bị từ chối', async () => {
    const { store, runner, provider } = setup()
    const id = runner.assign(task('Hoàn tiền cho người chơi'))
    await runner.settled()
    expect(provider.requests).toHaveLength(1)
    const approval = store.approvalsOf(id)[0]!
    runner.decide(approval.id, 'approved', 'Tối đa 3 người')
    await runner.settled()
    expect(store.task(id)?.status).toBe('done')
    expect(provider.requests[1]?.prompt).toContain('Tối đa 3 người')
    expect(() => runner.decide(approval.id, 'rejected', null)).toThrow('đã được xử lý')
    expect(store.logs({ type: 'approval', limit: 10 })).toHaveLength(2)
  })

  it('đổi nội dung sau khi duyệt thì phải xin duyệt lại', async () => {
    const { store, runner, provider } = setup()
    provider.answer = async () => reply({ text: JSON.stringify(output({ group: 'money' })) })
    const id = runner.assign(task())
    await runner.settled()
    runner.decide(store.approvalsOf(id)[0]!.id, 'approved', null)
    await runner.settled()
    expect(store.task(id)?.status).toBe('awaiting')
    expect(store.approvalsOf(id).map((approval) => approval.status)).toEqual(['approved', 'pending'])
  })

  it('từ chối thì không gọi model nữa', async () => {
    const { store, runner, provider } = setup()
    const id = runner.assign(task('Hoàn tiền cho người chơi'))
    await runner.settled()
    runner.decide(store.approvalsOf(id)[0]!.id, 'rejected', null)
    await runner.settled()
    expect(store.task(id)?.status).toBe('rejected')
    expect(provider.requests).toHaveLength(1)
  })
})

it('khởi động lại: việc dở dang thành lỗi, tiền đã giữ vẫn bị tính, chạy lại được', async () => {
  const { store, runner, provider } = setup()
  provider.answer = () => new Promise(() => {})
  const id = runner.assign(task())
  const next = setup({}, new FakeProvider(), store)
  next.runner.recover()
  expect(store.task(id)?.status).toBe('failed')
  expect(store.costs(1, true).spentUsd).toBeCloseTo(0.2)
  next.runner.retry(id)
  await next.runner.settled()
  expect(store.task(id)?.status).toBe('done')
})

describe('cấu hình', () => {
  it('không có key thì giả lập và không áp hạn mức', () => {
    expect(readConfig({})).toMatchObject({ provider: 'mock', enforceBudget: false, dailyLimitUsd: 1 })
  })
  it('chọn Claude thì luôn áp hạn mức', () => {
    expect(readConfig({ AI_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'k', MOCK_ENFORCE_LIMIT: 'false' })).toMatchObject({ provider: 'anthropic', model: 'claude-opus-5-6', price: { input: 4, output: 20 }, enforceBudget: true })
  })
  it('từ chối model chưa có giá và hạn mức sai', () => {
    expect(() => readConfig({ AI_MODEL: 'la' })).toThrow('Chưa có giá')
    expect(() => readConfig({ DAILY_LIMIT_USD: 'abc' })).toThrow('DAILY_LIMIT_USD')
  })
})

describe('Claude', () => {
  const request: ModelRequest = { agentId: 'it', taskId: 1, system: 'hệ thống', prompt: 'việc', maxOutputTokens: 6000, demo: false, turns: [], tools: [], lastStep: false, output: 'result' }
  const provider = (respond: () => Response) => {
    const bodies: Record<string, unknown>[] = []
    const client = new Anthropic({
      apiKey: 'k', authToken: null, baseURL: 'https://example.invalid', maxRetries: 0,
      fetch: async (_url, init) => {
        bodies.push(JSON.parse(String(init?.body)))
        return respond()
      },
    })
    return { claude: new AnthropicProvider('k', 'claude-opus-5-6', 'medium', client), bodies }
  }
  const message = (patch: object) => () => Response.json({
    id: 'x', type: 'message', role: 'assistant', model: 'claude-opus-5-6', stop_reason: 'end_turn', stop_sequence: null,
    content: [{ type: 'thinking', thinking: '', signature: 's' }, { type: 'text', text: JSON.stringify(output()) }],
    usage: { input_tokens: 700, output_tokens: 300 }, ...patch,
  })

  it('gửi đúng yêu cầu và đọc đúng token', async () => {
    const { claude, bodies } = provider(message({}))
    const result = await claude.call(request)
    expect(result).toMatchObject({ inputTokens: 700, outputTokens: 300, problem: undefined })
    expect(JSON.parse(result.text)).toEqual(output())
    expect(bodies[0]).toMatchObject({ model: 'claude-opus-5-6', max_tokens: 6000, output_config: { effort: 'medium', format: { type: 'json_schema' } } })
    expect(claude.maxInputTokens(request)).toBeGreaterThan(1000)
  })
  it('từ chối hoặc bị cắt vẫn trả về số token để ghi chi phí', async () => {
    for (const stop_reason of ['refusal', 'max_tokens', 'schema_enforcement_failed']) {
      const result = await provider(message({ stop_reason })).claude.call(request)
      expect(result.problem).toBeTruthy()
      expect(result.outputTokens).toBe(300)
    }
  })
  it('phân loại lỗi', async () => {
    const failing = (status: number) => provider(() => Response.json({ type: 'error', error: { type: 'x', message: 'chi tiết thô' } }, { status })).claude.call(request)
    await expect(failing(401)).rejects.toMatchObject({ message: expect.stringContaining('API key'), options: { retryable: false, maybeBilled: false } })
    await expect(failing(429)).rejects.toMatchObject({ options: { retryable: true } })
    await expect(failing(529)).rejects.toMatchObject({ options: { retryable: true } })
    await expect(provider(() => { throw new TypeError('mạng') }).claude.call(request)).rejects.toMatchObject({ options: { maybeBilled: true } })
  })
})

describe('API', () => {
  const local = { host: 'localhost:8787' }
  const api = () => {
    const parts = setup({ enforceBudget: false }, new MockProvider(() => 0))
    return { ...parts, ...createApp(parts) }
  }

  it('giao việc, xin duyệt, duyệt, xong', async () => {
    const { app, runner } = api()
    const created = await app.inject({ method: 'POST', url: '/api/tasks', headers: local, payload: { agentId: 'support', title: 'Hoàn tiền\n 3 người chơi' } })
    expect(created.statusCode).toBe(201)
    await runner.settled()
    let state = (await app.inject({ url: '/api/state', headers: local })).json<Snapshot>()
    expect(state.agents.find((agent) => agent.id === 'support')).toMatchObject({ status: 'waiting', currentTask: 'Hoàn tiền 3 người chơi' })
    const approved = await app.inject({ method: 'POST', url: `/api/approvals/${state.approvals[0]!.id}/approve`, headers: local })
    expect(approved.statusCode).toBe(200)
    await runner.settled()
    state = (await app.inject({ url: '/api/state', headers: local })).json<Snapshot>()
    expect(state.tasks[0]?.status).toBe('done')
    expect(state.doneToday).toBe(1)
    await app.close()
  })

  it('chặn trang web khác và tên miền lạ', async () => {
    const { app } = api()
    const from = (headers: Record<string, string>) => app.inject({ method: 'POST', url: '/api/approvals/1/approve', headers })
    expect((await from({ ...local, origin: 'https://ke-xau.example' })).statusCode).toBe(403)
    expect((await from({ host: 'ke-xau.example' })).statusCode).toBe(403)
    expect((await from({ ...local, origin: 'null' })).statusCode).toBe(403)
    expect((await from({ ...local, origin: 'http://localhost:5173' })).statusCode).toBe(404)
    await app.close()
  })

  it('báo lỗi nhập liệu bằng tiếng Việt', async () => {
    const { app } = api()
    const response = await app.inject({ method: 'POST', url: '/api/tasks', headers: local, payload: { agentId: 'it', title: ' ' } })
    expect(response.statusCode).toBe(400)
    expect(response.json()).toEqual({ error: 'Mục tiêu cần ít nhất 3 ký tự.' })
    await app.close()
  })
})
