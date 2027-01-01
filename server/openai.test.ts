import { describe, expect, it } from 'vitest'
import { AgentFiles } from './agents'
import { readConfig } from './config'
import { OpenAIProvider } from './llm/openai'
import { type ModelRequest, OUTPUTS } from './llm/types'
import { toolsFor } from './tools'

const output = {
  summary: 'Xong', result: 'Nội dung', group: 'none',
  request: { action: 'Báo cáo', reason: 'r', cost: 'c', impact: 'i', reversible: 'v' },
}
const request: ModelRequest = {
  agentId: 'design', taskId: 1, system: 'hệ thống', prompt: 'việc', maxOutputTokens: 6000,
  turns: [], tools: [], lastStep: false, output: 'result',
}

/** Máy chủ OpenAI giả: ghi lại từng yêu cầu, trả về nội dung cho trước. */
function fake(respond: () => Response) {
  const sent: { url: string; headers: Headers; body: any }[] = []
  const openai = new OpenAIProvider('khoa-bi-mat', 'gpt-6.1-terra', 'medium', async (url, init) => {
    sent.push({ url: String(url), headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) })
    return respond()
  })
  return { openai, sent }
}
const message = (content: object, patch: object = {}) => ({ type: 'message', role: 'assistant', content: [content], ...patch })
const reasoning = { type: 'reasoning', id: 'rs_1', summary: [], encrypted_content: 'mã hoá' }
const answer = (patch: object = {}) => () => Response.json({
  model: 'gpt-6.1-terra', status: 'completed', incomplete_details: null,
  output: [reasoning, message({ type: 'output_text', text: JSON.stringify(output) })],
  usage: { input_tokens: 700, output_tokens: 300, output_tokens_details: { reasoning_tokens: 100 } },
  ...patch,
})

describe('OpenAI', () => {
  it('gửi đúng yêu cầu, không lưu trên máy chủ, không dùng kiểu tính tiền đắt hơn bảng giá', async () => {
    const { openai, sent } = fake(answer())
    await openai.call(request)
    expect(sent[0]!.url).toBe('https://api.openai.com/v1/responses')
    expect(sent[0]!.headers.get('authorization')).toBe('Bearer khoa-bi-mat')
    expect(sent[0]!.body).toMatchObject({
      model: 'gpt-6.1-terra', instructions: 'hệ thống', input: [{ role: 'user', content: 'việc' }],
      max_output_tokens: 6000, reasoning: { effort: 'medium' }, store: false,
      service_tier: 'default', prompt_cache_options: { mode: 'explicit' },
      text: { format: { type: 'json_schema', name: 'result', strict: true, schema: { type: 'object' } } },
    })
    expect(sent[0]!.body).not.toHaveProperty('tools')
  })

  it('mọi khuôn kết quả hợp với chế độ strict: đủ required, không có trường lạ hay giới hạn số', async () => {
    const check = (node: any) => {
      if (!node || typeof node !== 'object') return
      if (node.type === 'object') {
        expect(node.additionalProperties).toBe(false)
        expect([...node.required].sort()).toEqual(Object.keys(node.properties).sort())
      }
      expect(node).not.toHaveProperty('minimum')
      expect(node).not.toHaveProperty('maximum')
      Object.values(node).forEach(check)
    }
    for (const kind of Object.keys(OUTPUTS) as (keyof typeof OUTPUTS)[]) {
      const { openai, sent } = fake(answer())
      await openai.call({ ...request, output: kind })
      expect(sent[0]!.body.text.format.name).toBe(kind)
      check(sent[0]!.body.text.format.schema)
    }
  })

  it('đọc câu trả lời và số token, bỏ lời nói giữa chừng của model', async () => {
    const parts = [reasoning, message({ type: 'output_text', text: 'Để tôi xem' }, { phase: 'commentary' }), message({ type: 'output_text', text: JSON.stringify(output) }, { phase: 'final_answer' })]
    const result = await fake(answer({ output: parts })).openai.call(request)
    expect(result).toMatchObject({ model: 'gpt-6.1-terra', inputTokens: 700, outputTokens: 300, toolCalls: [], problem: undefined })
    expect(JSON.parse(result.text)).toEqual(output)
  })

  it('gọi công cụ rồi gửi lại nguyên nội dung cũ, cấm gọi công cụ ở lượt cuối', async () => {
    const items = [
      reasoning,
      { type: 'function_call', id: 'fc_1', call_id: 'a', name: 'read_document', arguments: '{"document":"design/gdd-mau.md"}' },
      { type: 'function_call', id: 'fc_2', call_id: 'b', name: 'simulate_economy', arguments: '{hỏng' },
    ]
    const { openai, sent } = fake(answer({ output: items }))
    const withTools = { ...request, tools: toolsFor('design', new AgentFiles()) }
    const first = await openai.call(withTools)
    // Tham số hỏng vẫn tới bước kiểm tra của runTool để model được báo lỗi và tự sửa.
    expect(first.toolCalls).toEqual([{ id: 'a', name: 'read_document', input: { document: 'design/gdd-mau.md' } }, { id: 'b', name: 'simulate_economy', input: '{hỏng' }])
    expect(sent[0]!.body.tools).toMatchObject([{ type: 'function', name: 'read_document', parameters: { required: ['document'] } }, { type: 'function', name: 'simulate_economy' }])
    expect(sent[0]!.body.tool_choice).toBe('auto')

    const second: ModelRequest = {
      ...withTools, lastStep: true,
      turns: [{ raw: first.raw, note: 'lượt cuối', results: [{ callId: 'a', text: 'nội dung', failed: false }, { callId: 'b', text: 'Lỗi: sai', failed: true }] }],
    }
    await openai.call(second)
    expect(sent[1]!.body.tool_choice).toBe('none')
    expect(sent[1]!.body.input).toEqual([
      { role: 'user', content: 'việc' },
      ...items,
      { type: 'function_call_output', call_id: 'a', output: 'nội dung' },
      { type: 'function_call_output', call_id: 'b', output: 'Lỗi: sai' },
      { role: 'user', content: 'lượt cuối' },
    ])
    expect(openai.maxInputTokens(second)).toBeGreaterThan(Buffer.byteLength(JSON.stringify(sent[1]!.body)))
  })

  it('bị cắt hoặc bị từ chối thì báo lý do, vẫn có số token, không chạy công cụ', async () => {
    const call = { type: 'function_call', call_id: 'a', name: 'read_document', arguments: '{}' }
    const cases = [
      [{ status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' }, output: [call] }, 'AI_MAX_OUTPUT_TOKENS'],
      [{ status: 'incomplete', incomplete_details: { reason: 'content_filter' }, output: [call] }, 'từ chối'],
      [{ output: [message({ type: 'refusal', refusal: 'No' })] }, 'từ chối'],
      [{ status: 'failed', output: [call] }, 'Hãy thử lại'],
    ] as const
    for (const [patch, reason] of cases) {
      expect(await fake(answer(patch)).openai.call(request)).toMatchObject({ problem: expect.stringContaining(reason), toolCalls: [], outputTokens: 300 })
    }
  })

  const failing = (status: number, error: object = {}, headers: Record<string, string> = {}) =>
    fake(() => Response.json({ error: { message: 'chi tiết thô', ...error } }, { status, headers })).openai.call(request)

  it('phân loại lỗi, không để lộ nội dung thô', async () => {
    await expect(failing(401)).rejects.toMatchObject({ message: expect.stringContaining('OPENAI_API_KEY'), options: { maybeBilled: false, retryable: false } })
    await expect(failing(403)).rejects.toMatchObject({ message: expect.stringContaining('quyền') })
    await expect(failing(404)).rejects.toMatchObject({ message: expect.stringContaining('AI_MODEL') })
    await expect(failing(400, { code: 'invalid_prompt' })).rejects.toMatchObject({ message: expect.stringContaining('từ chối') })
    await expect(failing(400)).rejects.toMatchObject({ message: expect.not.stringContaining('chi tiết thô') })
    await expect(failing(503)).rejects.toMatchObject({ options: { maybeBilled: false, retryable: true } })
    await expect(failing(500)).rejects.toMatchObject({ options: { maybeBilled: true, retryable: false } })
    await expect(fake(() => { throw new TypeError('mạng') }).openai.call(request)).rejects.toMatchObject({ options: { maybeBilled: true, retryable: false } })
  })

  it('gọi quá nhanh thì chờ theo lời dặn, hết tiền thì báo rõ và không thử lại', async () => {
    await expect(failing(429, { code: 'rate_limit_exceeded' }, { 'retry-after': '17' })).rejects.toMatchObject({ options: { retryable: true, rateLimited: true, retryAfterMs: 17_000 } })
    await expect(failing(429)).rejects.toMatchObject({ options: { retryable: true } })
    for (const error of [{ type: 'insufficient_quota' }, { code: 'credit_balance_exhausted' }, { code: 'project_spend_limit_exceeded' }, { code: 'organization_usage_limit_exceeded' }]) {
      await expect(failing(429, error)).rejects.toMatchObject({ message: expect.stringContaining('hết tiền'), options: { maybeBilled: false, retryable: false } })
    }
  })

  it('trả lời không đọc được số token thì tính mức tối đa', async () => {
    await expect(fake(answer({ usage: null })).openai.call(request)).rejects.toMatchObject({ options: { maybeBilled: true } })
    await expect(fake(() => new Response('<html>')).openai.call(request)).rejects.toMatchObject({ options: { maybeBilled: true } })
  })
})

describe('chọn OpenAI trong .env', () => {
  it('dùng model và giá của OpenAI', () => {
    expect(readConfig({ AI_PROVIDER: 'openai', OPENAI_API_KEY: ' k ', GEMINI_API_KEY: 'g' }))
      .toMatchObject({ provider: 'openai', apiKey: 'k', keyName: 'OPENAI_API_KEY', model: 'gpt-6-luna', price: { input: 0.1, output: 0.5 }, strong: { model: 'gpt-6.2-sol', price: { input: 2, output: 10 }, maxOutputTokens: 16_000 } })
  })
  it('thiếu key thì báo đúng tên key', () => {
    expect(readConfig({ AI_PROVIDER: 'openai', GEMINI_API_KEY: 'g' })).toMatchObject({ apiKey: null, keyName: 'OPENAI_API_KEY' })
  })
  it('model của bên khác thì báo rõ', () => {
    expect(() => readConfig({ AI_PROVIDER: 'openai', AI_MODEL: 'claude-opus-5-6' })).toThrow('để trống AI_MODEL')
  })
})
