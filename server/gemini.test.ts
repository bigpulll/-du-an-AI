import { afterEach, describe, expect, it, vi } from 'vitest'
import { AgentFiles } from './agents'
import { readConfig } from './config'
import { openDb } from './db'
import { Gateway } from './llm/gateway'
import { GeminiProvider } from './llm/gemini'
import { type ModelProvider, type ModelReply, type ModelRequest, ProviderError } from './llm/types'
import { Runner } from './runner'
import { Store } from './store'
import { toolsFor } from './tools'

const output = {
  summary: 'Xong', result: 'Nội dung', group: 'none',
  request: { action: 'Báo cáo', reason: 'r', cost: 'c', impact: 'i', reversible: 'v' },
}
const request: ModelRequest = {
  agentId: 'design', taskId: 1, system: 'hệ thống', prompt: 'việc', maxOutputTokens: 6000, demo: false,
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
      .rejects.toMatchObject({ message: expect.stringContaining('hôm nay'), options: { retryable: false } })
  })

  it('trả lời không đọc được số token thì tính mức tối đa', async () => {
    await expect(fake(answer({ usageMetadata: undefined })).gemini.call(request)).rejects.toMatchObject({ options: { maybeBilled: true } })
    await expect(fake(() => new Response('<html>')).gemini.call(request)).rejects.toMatchObject({ options: { maybeBilled: true } })
  })
})

describe('chọn nhà cung cấp trong .env', () => {
  it('mặc định là giả lập, kể cả khi đã có key', () => {
    for (const AI_PROVIDER of [undefined, '', 'auto', 'mock']) {
      expect(readConfig({ AI_PROVIDER, ANTHROPIC_API_KEY: 'a', GEMINI_API_KEY: 'g' })).toMatchObject({ provider: 'mock', apiKey: null, enforceBudget: false, unusedKeys: ['anthropic', 'gemini'] })
    }
    expect(readConfig({}).unusedKeys).toEqual([])
  })
  it('gemini: đúng key, model có gói miễn phí, luôn áp hạn mức', () => {
    expect(readConfig({ AI_PROVIDER: 'gemini', ANTHROPIC_API_KEY: 'a', GEMINI_API_KEY: ' g ' }))
      .toMatchObject({ provider: 'gemini', apiKey: 'g', model: 'gemini-3.5-flash-lite', price: { input: 0.3, output: 2.5 }, enforceBudget: true, demoActivity: false, unusedKeys: [] })
  })
  it('báo rõ khi thiếu key, sai tên hoặc model của bên khác', () => {
    expect(() => readConfig({ AI_PROVIDER: 'gemini', ANTHROPIC_API_KEY: 'a' })).toThrow('GEMINI_API_KEY')
    expect(() => readConfig({ AI_PROVIDER: 'openai' })).toThrow('mock, anthropic hoặc gemini')
    expect(() => readConfig({ AI_PROVIDER: 'gemini', GEMINI_API_KEY: 'g', AI_MODEL: 'claude-opus-5-6' })).toThrow('để trống AI_MODEL')
    expect(() => readConfig({ AI_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'a', AI_MODEL: 'gemini-3.5-flash-lite' })).toThrow('để trống AI_MODEL')
  })
})

describe('gateway và runner', () => {
  afterEach(() => void vi.useRealTimers())
  const reply = (patch: Partial<ModelReply> = {}): ModelReply => ({ model: 'm', inputTokens: 1, outputTokens: 1, text: JSON.stringify(output), toolCalls: [], raw: [], ...patch })
  const provider = (name: string, call: ModelProvider['call']): ModelProvider => ({ name, model: 'm', simulated: false, maxInputTokens: () => 1000, call })
  const options = { price: { input: 0, output: 40 }, dailyLimitUsd: 1, enforceBudget: true }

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
    const id = before.assign({ agentId: 'design', title: 'Soát GDD', detail: '', group: null })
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
})
