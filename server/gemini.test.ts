import { afterEach, describe, expect, it, vi } from 'vitest'
import { AgentFiles } from './agents'
import { readConfig } from './config'
import { openDb } from './db'
import { Gateway } from './llm/gateway'
import { GeminiProvider, quotaReset } from './llm/gemini'
import { type ModelProvider, type ModelReply, type ModelRequest, ProviderError } from './llm/types'
import { Runner } from './runner'
import { Store } from './store'
import { toolsFor } from './tools'

const output = {
  summary: 'Xong', result: 'Nội dung', group: 'none',
  request: { action: 'Báo cáo', reason: 'r', cost: 'c', impact: 'i', reversible: 'v' },
}
const request: ModelRequest = {
  agentId: 'design', taskId: 1, system: 'hệ thống', prompt: 'việc', maxOutputTokens: 6000,
  turns: [], tools: [], lastStep: false, output: 'result',
}

/** Máy chủ Gemini giả: ghi lại từng yêu cầu, trả về nội dung cho trước. */
function fake(respond: () => Response) {
  const sent: { url: string; headers: Headers; body: any }[] = []
  const gemini = new GeminiProvider('khoa-bi-mat', 'gemini-3.5-flash-lite', 'medium', async (url, init) => {
    sent.push({ url: String(url), headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) })
    return respond()
  })
  return { gemini, sent }
}
const answer = (patch: object = {}, candidate: object = {}) => () => Response.json({
  modelVersion: 'gemini-3.5-flash-lite',
  candidates: [{ finishReason: 'STOP', content: { role: 'model', parts: [{ text: 'nghĩ', thought: true }, { text: JSON.stringify(output) }] }, ...candidate }],
  usageMetadata: { promptTokenCount: 700, candidatesTokenCount: 200, thoughtsTokenCount: 100 },
  ...patch,
})

describe('Gemini', () => {
  it('gửi đúng yêu cầu, key nằm ở header chứ không ở địa chỉ', async () => {
    const { gemini, sent } = fake(answer())
    await gemini.call(request)
    expect(sent[0]!.url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent')
    expect(sent[0]!.headers.get('x-goog-api-key')).toBe('khoa-bi-mat')
    expect(sent[0]!.body).toMatchObject({
      systemInstruction: { parts: [{ text: 'hệ thống' }] },
      contents: [{ role: 'user', parts: [{ text: 'việc' }] }],
      generationConfig: {
        maxOutputTokens: 6000,
        thinkingConfig: { thinkingLevel: 'MEDIUM' },
        responseFormat: { text: { mimeType: 'APPLICATION_JSON', schema: { type: 'object' } } },
      },
    })
    expect(sent[0]!.body).not.toHaveProperty('tools')
  })

  it('tính token suy nghĩ vào token ra và bỏ phần suy nghĩ khỏi câu trả lời', async () => {
    const result = await fake(answer()).gemini.call(request)
    expect(result).toMatchObject({ model: 'gemini-3.5-flash-lite', inputTokens: 700, outputTokens: 300, toolCalls: [], problem: undefined })
    expect(JSON.parse(result.text)).toEqual(output)
  })

  it('gọi công cụ rồi gửi lại nguyên nội dung cũ kèm chữ ký, cấm gọi công cụ ở lượt cuối', async () => {
    const content = {
      role: 'model',
      parts: [
        { functionCall: { id: 'a', name: 'read_document', args: { document: 'design/gdd-mau.md' } }, thoughtSignature: 'chữ ký' },
        { functionCall: { name: 'simulate_economy', args: {} } },
      ],
    }
    const { gemini, sent } = fake(answer({}, { content }))
    const withTools = { ...request, tools: toolsFor('design', new AgentFiles()) }
    const first = await gemini.call(withTools)
    expect(first.problem).toBeUndefined()
    expect(first.toolCalls).toMatchObject([{ id: 'a', name: 'read_document', input: { document: 'design/gdd-mau.md' } }, { name: 'simulate_economy', input: {} }])
    expect(sent[0]!.body.tools[0].functionDeclarations).toMatchObject([{ name: 'read_document', parametersJsonSchema: { type: 'object', required: ['document'] } }, { name: 'simulate_economy' }])
    expect(sent[0]!.body.toolConfig).toEqual({ functionCallingConfig: { mode: 'VALIDATED' } })

    const second: ModelRequest = {
      ...withTools, lastStep: true,
      turns: [{
        raw: first.raw, note: 'lượt cuối',
        results: [{ callId: first.toolCalls[0]!.id, text: 'nội dung', failed: false }, { callId: first.toolCalls[1]!.id, text: 'sai tham số', failed: true }],
      }],
    }
    await gemini.call(second)
    expect(sent[1]!.body.toolConfig).toEqual({ functionCallingConfig: { mode: 'NONE' } })
    expect(sent[1]!.body.contents).toEqual([
      { role: 'user', parts: [{ text: 'việc' }] },
      content,
      {
        role: 'user',
        parts: [
          { functionResponse: { id: 'a', name: 'read_document', response: { output: 'nội dung' } } },
          // Google dặn đặt lời nhắc vào cuối kết quả công cụ, không tách thành phần riêng.
          { functionResponse: { name: 'simulate_economy', response: { error: 'sai tham số\n\nlượt cuối' } } },
        ],
      },
    ])
    expect(gemini.maxInputTokens(second)).toBeGreaterThan(gemini.maxInputTokens(withTools))
  })

  it('mức giữ trước không thấp hơn số byte gửi đi', async () => {
    const { gemini, sent } = fake(answer())
    await gemini.call(request)
    expect(gemini.maxInputTokens(request)).toBeGreaterThan(Buffer.byteLength(JSON.stringify(sent[0]!.body)))
  })

  it('bị cắt, bị chặn hoặc gọi công cụ hỏng thì báo lý do, vẫn có số token, không chạy công cụ', async () => {
    const content = { role: 'model', parts: [{ functionCall: { name: 'read_document', args: {} } }] }
    for (const [finishReason, reason] of [['MAX_TOKENS', 'AI_MAX_OUTPUT_TOKENS'], ['SAFETY', 'từ chối'], ['MALFORMED_FUNCTION_CALL', 'đúng khuôn']] as const) {
      const result = await fake(answer({}, { finishReason, content })).gemini.call(request)
      expect(result).toMatchObject({ problem: expect.stringContaining(reason), toolCalls: [], outputTokens: 300 })
    }
    const blocked = await fake(answer({ candidates: undefined, promptFeedback: { blockReason: 'SAFETY' }, usageMetadata: { promptTokenCount: 700 } })).gemini.call(request)
    expect(blocked).toMatchObject({ problem: expect.stringContaining('từ chối'), inputTokens: 700, outputTokens: 0 })
  })

  const failing = (status: number, error: object = {}) => fake(() => Response.json({ error: { code: status, message: 'chi tiết thô', ...error } }, { status })).gemini.call(request)

  it('phân loại lỗi, không để lộ nội dung thô', async () => {
    await expect(failing(400, { details: [{ reason: 'API_KEY_INVALID' }] })).rejects.toMatchObject({ message: expect.stringContaining('GEMINI_API_KEY'), options: { maybeBilled: false, retryable: false } })
    await expect(failing(403)).rejects.toMatchObject({ message: expect.stringContaining('GEMINI_API_KEY') })
    await expect(failing(404)).rejects.toMatchObject({ message: expect.stringContaining('AI_MODEL') })
    await expect(failing(400, { status: 'FAILED_PRECONDITION' })).rejects.toMatchObject({ message: expect.stringContaining('gói miễn phí') })
    await expect(failing(400)).rejects.toMatchObject({ message: expect.not.stringContaining('chi tiết thô') })
    await expect(failing(503)).rejects.toMatchObject({ options: { maybeBilled: false, retryable: true } })
    await expect(failing(504)).rejects.toMatchObject({ options: { maybeBilled: true } })
    await expect(fake(() => { throw new TypeError('mạng') }).gemini.call(request)).rejects.toMatchObject({ options: { maybeBilled: true, retryable: false } })
  })

  it('gọi quá nhanh thì chờ đúng thời gian Google báo, hết lượt trong ngày thì không thử lại', async () => {
    await expect(failing(429, { details: [{ retryDelay: '17.5s' }] })).rejects.toMatchObject({ options: { retryable: true, retryAfterMs: 17_500 } })
    await expect(failing(429)).rejects.toMatchObject({ options: { retryable: true } })
    await expect(failing(429, { details: [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }, { retryDelay: '17s' }] }))
      .rejects.toMatchObject({ message: expect.stringContaining('hôm nay'), options: { retryable: false, quotaResetAt: expect.any(Number) } })
  })

  it('trả lời không đọc được số token thì tính mức tối đa', async () => {
    await expect(fake(answer({ usageMetadata: undefined })).gemini.call(request)).rejects.toMatchObject({ options: { maybeBilled: true } })
    await expect(fake(() => new Response('<html>')).gemini.call(request)).rejects.toMatchObject({ options: { maybeBilled: true } })
  })
})

describe('giờ Google tính lại lượt trong ngày', () => {
  it('0 giờ Thái Bình Dương: 15 giờ Việt Nam mùa đông, 14 giờ mùa hè', () => {
    expect(quotaReset(Date.parse('2026-12-24T05:00:00Z'), Number.NaN)).toBe(Date.parse('2026-12-24T08:00:00Z'))
    expect(quotaReset(Date.parse('2026-12-24T08:00:00Z'), 17)).toBe(Date.parse('2026-12-25T08:00:00Z'))
    expect(quotaReset(Date.parse('2026-07-01T12:00:00Z'), Number.NaN)).toBe(Date.parse('2026-07-02T07:00:00Z'))
  })
  it('Google dặn chờ lâu thì theo đúng lời dặn', () => {
    expect(quotaReset(1000, 9663)).toBe(1000 + 9_663_000)
  })
})

describe('chọn nhà cung cấp trong .env', () => {
  it('mặc định là Gemini, kể cả khi .env cũ còn ghi mock hoặc auto', () => {
    for (const AI_PROVIDER of [undefined, '', 'auto', 'mock', 'gemini']) {
      expect(readConfig({ AI_PROVIDER, MOCK_ACTIVITY: 'true', ANTHROPIC_API_KEY: 'a', GEMINI_API_KEY: ' g ' }))
        .toMatchObject({ provider: 'gemini', apiKey: 'g', model: 'gemini-3.5-flash-lite', price: { input: 0.3, output: 2.5 }, dailyLimitUsd: 1 })
    }
  })
  it('thiếu key thì vẫn mở được web và biết thiếu key nào', () => {
    expect(readConfig({ ANTHROPIC_API_KEY: 'a' })).toMatchObject({ provider: 'gemini', apiKey: null, keyName: 'GEMINI_API_KEY' })
    expect(readConfig({ AI_PROVIDER: 'anthropic', GEMINI_API_KEY: 'g', ANTHROPIC_API_KEY: ' ' })).toMatchObject({ provider: 'anthropic', apiKey: null, keyName: 'ANTHROPIC_API_KEY' })
  })
  it('báo rõ khi sai tên hoặc model của bên khác', () => {
    expect(() => readConfig({ AI_PROVIDER: 'chatgpt' })).toThrow('gemini, anthropic hoặc openai')
    expect(() => readConfig({ AI_PROVIDER: 'gemini', GEMINI_API_KEY: 'g', AI_MODEL: 'claude-opus-5-6' })).toThrow('để trống AI_MODEL')
    expect(() => readConfig({ AI_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'a', AI_MODEL: 'gemini-3.5-flash-lite' })).toThrow('để trống AI_MODEL')
  })
})

describe('gateway và runner', () => {
  afterEach(() => void vi.useRealTimers())
  const reply = (patch: Partial<ModelReply> = {}): ModelReply => ({ model: 'm', inputTokens: 1, outputTokens: 1, text: JSON.stringify(output), toolCalls: [], raw: [], ...patch })
  const provider = (name: string, call: ModelProvider['call']): ModelProvider => ({ name, model: 'm', maxInputTokens: () => 1000, call })
  const options = { price: { input: 0, output: 40 }, dailyLimitUsd: 1 }

  it('chờ theo thời gian nhà cung cấp báo khi nó dài hơn mức mặc định', async () => {
    vi.useFakeTimers()
    let calls = 0
    const limited = provider('Thử', async () => {
      if (++calls === 1) throw new ProviderError('quá nhanh', { maybeBilled: false, retryable: true, retryAfterMs: 30_000 })
      return reply()
    })
    const store = new Store(openDb(':memory:'))
    const taskId = store.createTask({ agentId: 'design', title: 't', detail: '', group: null })
    const done = new Gateway(store, limited, options).call({ ...request, taskId })
    await vi.advanceTimersByTimeAsync(29_000)
    expect(calls).toBe(1)
    await vi.advanceTimersByTimeAsync(2_000)
    await done
    expect(calls).toBe(2)
  })

  it('đổi nhà cung cấp giữa chừng thì việc dở làm lại từ đầu, không gửi nội dung của bên cũ', async () => {
    const now = { value: Date.parse('2026-12-24T05:00:00Z') }
    const store = new Store(openDb(':memory:'), () => now.value)
    // Hạn mức chỉ đủ một lần gọi, nên việc dừng sau lượt đầu.
    const old = provider('Claude', async () => reply({ outputTokens: 5000, toolCalls: [{ id: 't', name: 'read_document', input: { document: 'design/gdd-mau.md' } }], raw: 'nội dung Claude' }))
    const before = new Runner(store, new Gateway(store, old, { ...options, dailyLimitUsd: 0.3 }), 5000)
    const id = before.assign({ agentId: 'support', title: 'Soát GDD', detail: '', group: null })
    await before.settled()
    expect(store.task(id)).toMatchObject({ status: 'paused', steps: 1 })

    const seen: ModelRequest[] = []
    const after = new Runner(store, new Gateway(store, provider('Gemini', async (sent) => {
      seen.push({ ...sent, turns: [...sent.turns] })
      return reply()
    }), options), 5000)
    after.retry(id)
    await after.settled()
    expect(seen.map((sent) => sent.turns)).toEqual([[]])
    expect(store.task(id)).toMatchObject({ status: 'awaiting', steps: 1 })
  })

  it('gọi quá nhanh thì đợi nhiều lần hơn lỗi thường', async () => {
    vi.useFakeTimers()
    let calls = 0
    const limited = provider('Thử', async () => {
      if (++calls <= 4) throw new ProviderError('quá nhanh', { maybeBilled: false, retryable: true, rateLimited: true })
      return reply()
    })
    const store = new Store(openDb(':memory:'))
    const taskId = store.createTask({ agentId: 'design', title: 't', detail: '', group: null })
    const done = new Gateway(store, limited, options).call({ ...request, taskId })
    await vi.advanceTimersByTimeAsync(70_000)
    await done
    expect(calls).toBe(5)
  })

  it('hết lượt trong ngày: việc nằm chờ, không gọi thêm, tới giờ thì làm tiếp chỗ dở', async () => {
    const now = { value: Date.parse('2026-12-24T05:00:00Z') }
    const store = new Store(openDb(':memory:'), () => now.value)
    const resetAt = Date.parse('2026-12-24T08:00:00Z')
    const turns: number[] = []
    const gemini = provider('Gemini', async (sent) => {
      turns.push(sent.turns.length)
      if (turns.length === 1) return reply({ toolCalls: [{ id: 't', name: 'read_document', input: { document: 'design/gdd-mau.md' } }] })
      if (now.value < resetAt) throw new ProviderError('Đã hết lượt gọi Gemini hôm nay.', { maybeBilled: false, retryable: false, quotaResetAt: resetAt })
      return reply()
    })
    const runner = new Runner(store, new Gateway(store, gemini, options), 5000)
    const id = runner.assign({ agentId: 'support', title: 'Soát GDD', detail: '', group: null })
    await runner.settled()
    expect(store.task(id)).toMatchObject({ status: 'queued', steps: 1, error: expect.stringContaining('hết lượt') })
    expect(store.agents().find((agent) => agent.id === 'support')?.status).toBe('idle')
    expect(runner.quotaResetAt).toBe(resetAt)
    const other = runner.assign({ agentId: 'qa', title: 'Viết test case', detail: '', group: null })
    await runner.settled()
    expect(turns).toEqual([0, 1])
    expect(store.task(other)?.status).toBe('queued')

    now.value = resetAt
    expect(runner.quotaResetAt).toBeNull()
    runner.pump()
    await runner.settled()
    expect(turns.slice(0, 3)).toEqual([0, 1, 1])
    expect(store.task(id)).toMatchObject({ status: 'awaiting', steps: 2, error: null })
    expect(store.task(other)?.status).toBe('awaiting')
  })
})

it('lời nhắc không kèm kết quả công cụ vẫn được gửi cho Gemini', async () => {
  let body: any
  const gemini = new GeminiProvider('k', 'gemini-3.5-flash-lite', 'medium', async (_url, init) => {
    body = JSON.parse(String(init?.body))
    return Response.json({})
  })
  const raw = { role: 'model', parts: [{ text: 'bản đầu' }] }
  await gemini.call({ ...request, turns: [{ raw, results: [], note: 'tự rà' }] }).catch(() => {})
  expect(body.contents.slice(1)).toEqual([raw, { role: 'user', parts: [{ text: 'tự rà' }] }])
})
