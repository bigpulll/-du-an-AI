import Anthropic from '@anthropic-ai/sdk'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AgentId, Snapshot } from '../shared/types'
import { createApp } from './app'
import { readConfig } from './config'
import { openDb } from './db'
import { AnthropicProvider } from './llm/anthropic'
import { Gateway, type GatewayOptions } from './llm/gateway'
import { MockProvider } from './testing/mock'
import { type AgentOutput, type ModelProvider, type ModelReply, type ModelRequest, ProviderError } from './llm/types'
import { classify } from './policy'
import { Runner } from './runner'
import { NEEDS_APPROVAL, READ_ONLY } from './testing/titles'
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
  const gateway = new Gateway(store, provider, { price: { input: 0, output: 40 }, dailyLimitUsd: 1, retryDelays: [0, 0], ...options })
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
    const costs = store.costs(1)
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
    expect(store.costs(0.5).spentUsd).toBeCloseTo(0.4)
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
    expect(store.costs(1).spentUsd).toBeCloseTo(0.2)
    provider.answer = async () => { throw new ProviderError('sai key', { maybeBilled: false, retryable: false }) }
    runner.assign(task())
    await runner.settled()
    expect(store.costs(1).spentUsd).toBeCloseTo(0.2)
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
    expect(store.task(id)?.status).toBe('awaiting')
    expect(store.costs(1).recentCalls.map((call) => call.status)).toEqual(['ok', 'error', 'error'])
  })

  it('câu trả lời hỏng vẫn được ghi chi phí', async () => {
    const { store, runner, provider } = setup()
    provider.answer = async () => reply({ text: '{"summary":' })
    const id = runner.assign(task())
    await runner.settled()
    expect(store.task(id)?.status).toBe('failed')
    expect(store.costs(1).spentUsd).toBeCloseTo(0.04)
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

  it('kết quả thường cũng chờ duyệt, đồng ý thì xong mà không gọi thêm model', async () => {
    const { store, runner, provider } = setup()
    const id = runner.assign(task())
    await runner.settled()
    expect(store.task(id)).toMatchObject({ status: 'awaiting', result: 'Nội dung' })
    expect(store.approvalsOf(id)).toMatchObject([{ group: 'none', action: 'Viết báo cáo tuần' }])
    runner.decide(store.approvalsOf(id)[0]!.id, 'approved', null)
    await runner.settled()
    expect(store.task(id)).toMatchObject({ status: 'done', finishedAt: NOON })
    expect(provider.requests).toHaveLength(1)
  })

  it('yêu cầu sửa: làm lại từ bản cũ theo ghi chú, tối đa 2 lần', async () => {
    const { store, runner, provider } = setup()
    let version = 0
    provider.answer = async () => reply({ text: JSON.stringify(output({ result: `Bản ${++version}` })) })
    const id = runner.assign(task())
    const revise = (note: string) => runner.decide(store.approvalsOf(id).at(-1)!.id, 'revised', note)
    await runner.settled()
    revise('Ngắn lại')
    await runner.settled()
    revise('Thêm số liệu')
    await runner.settled()
    expect(provider.requests[1]?.prompt).toContain('Bản 1')
    expect(provider.requests[2]?.prompt).toMatch(/Bản 2[\s\S]*lần 2:\n1\. Ngắn lại\n2\. Thêm số liệu/)
    expect(() => revise('Lần nữa')).toThrow('đủ 2 lần')
    // Lần bấm bị chặn không được làm mất yêu cầu đang chờ.
    expect(store.task(id)).toMatchObject({ status: 'awaiting', result: 'Bản 3' })
    expect(store.approvalsOf(id).map((approval) => approval.status)).toEqual(['revised', 'revised', 'pending'])
    runner.decide(store.approvalsOf(id).at(-1)!.id, 'approved', null)
    expect(store.task(id)?.status).toBe('done')
    expect(store.reviews().find((row) => row.agentId === 'sales')).toEqual({ agentId: 'sales', approved: 1, revised: 2, rejected: 0 })
    expect(store.reviews()).toHaveLength(11)
  })

  it('sửa việc nhạy cảm thì vẫn phải xin duyệt lại đúng nhóm', async () => {
    const { store, runner } = setup()
    const id = runner.assign(task('Hoàn tiền cho người chơi'))
    await runner.settled()
    runner.decide(store.approvalsOf(id)[0]!.id, 'revised', 'Chỉ 2 người')
    await runner.settled()
    expect(store.approvalsOf(id)).toMatchObject([{ status: 'revised' }, { status: 'pending', group: 'money' }])
  })

  it('lần sửa bị lỗi thì chạy lại vẫn theo ghi chú', async () => {
    const { store, runner, provider } = setup()
    const id = runner.assign(task())
    await runner.settled()
    provider.answer = async () => { throw new ProviderError('mất mạng', { maybeBilled: false, retryable: false }) }
    runner.decide(store.approvalsOf(id)[0]!.id, 'revised', 'Ngắn lại')
    await runner.settled()
    expect(store.task(id)?.status).toBe('failed')
    provider.answer = async () => reply()
    runner.retry(id)
    await runner.settled()
    expect(provider.requests.at(-1)?.prompt).toContain('1. Ngắn lại')
  })

  it('hết ngân sách khi đang sửa: hôm sau tự làm tiếp theo ghi chú', async () => {
    const { store, runner, provider } = setup({ dailyLimitUsd: 0.22 })
    const id = runner.assign(task())
    await runner.settled()
    runner.decide(store.approvalsOf(id)[0]!.id, 'revised', 'Ngắn lại')
    await runner.settled()
    expect(store.task(id)?.status).toBe('paused')
    clock.now += 86_400_000
    runner.resumePaused()
    await runner.settled()
    expect(store.task(id)?.status).toBe('awaiting')
    expect(provider.requests.at(-1)?.prompt).toContain('1. Ngắn lại')
  })

  it('ghi chú được gửi kèm việc sau của đúng agent đó, tối đa 10 ghi chú gần nhất', async () => {
    const { store, runner, provider } = setup()
    for (let index = 1; index <= 11; index++) {
      const id = runner.assign(task(`Báo cáo ${index}`))
      await runner.settled()
      runner.decide(store.approvalsOf(id)[0]!.id, index % 2 ? 'approved' : 'rejected', `Dặn số ${index}.`)
    }
    runner.assign(task('Báo cáo mới'))
    await runner.settled()
    const prompt = provider.requests.at(-1)!.prompt
    expect(prompt).toContain('- Đồng ý, việc "Báo cáo 11": Dặn số 11.\n- Từ chối, việc "Báo cáo 10": Dặn số 10.')
    expect(prompt).toContain('Dặn số 2.')
    expect(prompt).not.toContain('Dặn số 1.')
    runner.assign(task('Báo cáo mới', 'it'))
    await runner.settled()
    expect(provider.requests.at(-1)?.prompt).not.toContain('Dặn số')
  })

  it('đang chờ duyệt thì ở phòng Tổng giám đốc, kể cả khi vừa đi họp hoặc việc khác bị lỗi', async () => {
    const { store, runner } = setup()
    const id = runner.assign(task())
    await runner.settled()
    for (const mood of ['idle', 'meeting', 'error'] as const) {
      store.setMood('sales', mood)
      expect(store.agents().find((agent) => agent.id === 'sales'), mood).toMatchObject({ status: 'waiting', currentTaskId: id })
    }
  })
})

it('khởi động lại: việc dở dang thành lỗi, tiền đã giữ vẫn bị tính, chạy lại được', async () => {
  const { store, runner, provider } = setup()
  provider.answer = () => new Promise(() => {})
  const id = runner.assign(task())
  const next = setup({}, new FakeProvider(), store)
  next.runner.recover()
  expect(store.task(id)?.status).toBe('failed')
  expect(store.costs(1).spentUsd).toBeCloseTo(0.2)
  next.runner.retry(id)
  await next.runner.settled()
  expect(store.task(id)?.status).toBe('awaiting')
})

it('tiền chỉ đang được giữ trước thì chờ lần gọi khác xong rồi gọi tiếp, không tạm dừng việc', async () => {
  // Mỗi lần giữ 0,2 và thật tốn 0,04: hạn mức 0,3 chỉ cho gọi từng việc một, nhưng đủ tiền cho cả ba.
  const { store, runner, provider } = setup({ dailyLimitUsd: 0.3 })
  let most = 0
  provider.answer = async () => {
    const { spent, reserved } = store.spentOn(vnDay(NOON))
    most = Math.max(most, spent + reserved)
    await new Promise((resolve) => setTimeout(resolve, 5))
    return reply()
  }
  const ids = (['sales', 'it', 'dev'] as const).map((agentId) => runner.assign(task('Viết báo cáo tuần', agentId)))
  await runner.settled()
  expect(ids.map((id) => store.task(id)?.status)).toEqual(['awaiting', 'awaiting', 'awaiting'])
  expect(most).toBeLessThanOrEqual(0.3)
  expect(store.costs(1).spentUsd).toBeCloseTo(0.12)
})

describe('cấu hình', () => {
  it('chọn Claude thì dùng model và giá của Claude', () => {
    expect(readConfig({ AI_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'k' })).toMatchObject({ provider: 'anthropic', apiKey: 'k', model: 'claude-haiku-5-5', price: { input: 0.1, output: 0.5 }, strong: { model: 'claude-sonnet-5-6', price: { input: 2, output: 10 }, maxOutputTokens: 16_000 }, dailyLimitUsd: 1 })
  })
  it('hai mức model đặt riêng được, và nhóm tạo file không bao giờ kém AI_MODEL', () => {
    const claude = (env: object) => readConfig({ AI_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'k', ...env })
    expect(claude({ AI_MODEL: 'claude-opus-5-6' })).toMatchObject({ model: 'claude-opus-5-6', strong: { model: 'claude-opus-5-6' } })
    expect(claude({ AI_MODEL_STRONG: 'claude-haiku-5-5' })).toMatchObject({ strong: { model: 'claude-haiku-5-5', price: { output: 0.5 } } })
    expect(() => claude({ AI_MODEL_STRONG: 'gpt-6.2-sol' })).toThrow('để trống AI_MODEL_STRONG')
    expect(() => claude({ AI_MODEL_STRONG: 'la' })).toThrow('AI_PRICE_STRONG_INPUT')
  })
  it('từ chối model chưa có giá và hạn mức sai', () => {
    expect(() => readConfig({ AI_MODEL: 'la' })).toThrow('Chưa có giá')
    expect(() => readConfig({ DAILY_LIMIT_USD: 'abc' })).toThrow('DAILY_LIMIT_USD')
  })
})

describe('Claude', () => {
  const request: ModelRequest = { agentId: 'it', taskId: 1, system: 'hệ thống', prompt: 'việc', maxOutputTokens: 6000, turns: [], tools: [], lastStep: false, output: 'result' }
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
    const parts = setup({ dailyLimitUsd: 100 }, new MockProvider())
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

  it('yêu cầu sửa phải có ghi chú', async () => {
    const { app, runner, store } = api()
    const id = runner.assign(task())
    await runner.settled()
    const revise = (payload?: object) => app.inject({ method: 'POST', url: `/api/approvals/${store.approvalsOf(id)[0]!.id}/revise`, headers: local, payload })
    for (const payload of [undefined, {}, { note: '  ' }]) {
      const response = await revise(payload)
      expect(response.statusCode).toBe(400)
      expect(response.json()).toEqual({ error: 'Hãy ghi rõ cần sửa gì.' })
    }
    expect((await revise({ note: 'Ngắn lại' })).statusCode).toBe(200)
    await runner.settled()
    expect(store.task(id)?.result).toContain('Đã sửa lần 1 theo ghi chú:\n1. Ngắn lại')
    await app.close()
  })

  it('chưa có key: báo rõ, không nhận việc, không gọi model, vẫn từ chối và đồng ý kết quả thường được', async () => {
    const { store, runner } = setup()
    const ids = [runner.assign(task()), runner.assign(task('Viết báo cáo tháng', 'it')), runner.assign(task('Hoàn tiền 3 người chơi', 'support'))]
    await runner.settled()
    const without = setup({ missingKey: 'GEMINI_API_KEY' }, new FakeProvider(), store)
    const { app } = createApp(without)
    const post = (url: string, payload: object = {}) => app.inject({ method: 'POST', url, headers: local, payload })
    expect((await app.inject({ url: '/api/state', headers: local })).json<Snapshot>().mode).toMatchObject({ missingKey: 'GEMINI_API_KEY', quotaResetAt: null })
    const [plain, other, money] = ids.map((id) => store.approvalsOf(id)[0]!.id)
    for (const [url, payload] of [['/api/tasks', { agentId: 'it', title: 'Đọc nhật ký' }], [`/api/approvals/${plain}/revise`, { note: 'Ngắn lại' }], [`/api/approvals/${money}/approve`, {}]] as const) {
      const refused = await post(url, payload)
      expect(refused.statusCode, url).toBe(409)
      expect(refused.json().error).toContain('GEMINI_API_KEY')
    }
    expect((await post(`/api/approvals/${plain}/approve`)).statusCode).toBe(200)
    expect((await post(`/api/approvals/${other}/reject`)).statusCode).toBe(200)
    expect(ids.map((id) => store.task(id)?.status)).toEqual(['done', 'rejected', 'awaiting'])
    expect(without.provider.requests).toEqual([])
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
