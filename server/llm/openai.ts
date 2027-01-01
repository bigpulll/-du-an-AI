import { z } from 'zod'
import type { Effort } from '../config'
import { type ModelProvider, type ModelReply, type ModelRequest, OUTPUTS, ProviderError, type ToolSpec } from './types'

/** Phần API tự thêm quanh nội dung: vai trò, hướng dẫn dùng công cụ và theo khuôn JSON. */
const OVERHEAD_TOKENS = 1500

interface Item {
  type: string
  /** commentary: lời model nói giữa chừng, không phải câu trả lời. */
  phase?: string
  content?: { type: string; text?: string }[]
  call_id?: string
  name?: string
  arguments?: string
}
interface Response {
  model?: string
  status?: string
  incomplete_details?: { reason?: string } | null
  output?: Item[]
  usage?: { input_tokens?: number; output_tokens?: number } | null
}
interface ErrorBody { error?: { type?: string; code?: string | null } }

/** Chế độ strict chỉ nhận một phần của JSON Schema, nên bỏ giới hạn số. Kết quả được kiểm tra lại bằng zod. */
function formatOf(kind: ModelRequest['output']) {
  const { $schema: _, ...schema } = z.toJSONSchema(OUTPUTS[kind], {
    override: ({ jsonSchema }) => {
      delete jsonSchema.minimum
      delete jsonSchema.maximum
    },
  })
  return { type: 'json_schema', name: kind, strict: true, schema }
}

/** Không dùng strict: công cụ file có tham số không bắt buộc. runTool kiểm tra lại mọi tham số. */
const toTool = (tool: ToolSpec) => ({ type: 'function', name: tool.name, description: tool.description, parameters: tool.input, strict: false })

/** JSON hỏng thì giữ nguyên chữ, để runTool báo lỗi cho model tự sửa. */
function argumentsOf(text = ''): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

/** Gọi thẳng REST, không cần thêm thư viện. */
export class OpenAIProvider implements ModelProvider {
  readonly name = 'OpenAI'

  constructor(private readonly apiKey: string, readonly model: string, private readonly effort: Effort, private readonly fetcher: typeof fetch = fetch) {}

  private bodyOf(request: ModelRequest) {
    return {
      model: this.model,
      instructions: request.system,
      input: [
        { role: 'user', content: request.prompt },
        // Gửi lại y nguyên mọi phần của model, kể cả phần suy nghĩ đã mã hoá.
        ...request.turns.flatMap((turn) => [
          ...(turn.raw as Item[]),
          ...turn.results.map((result) => ({ type: 'function_call_output', call_id: result.callId, output: result.text })),
          ...(turn.note ? [{ role: 'user', content: turn.note }] : []),
        ]),
      ],
      ...(request.tools.length && { tools: request.tools.map(toTool), tool_choice: request.lastStep ? 'none' : 'auto' }),
      text: { format: formatOf(request.output) },
      reasoning: { effort: this.effort },
      // Gồm cả token suy nghĩ.
      max_output_tokens: request.maxOutputTokens,
      // Không lưu cuộc trao đổi trên máy chủ OpenAI, nên phải xin lại phần suy nghĩ đã mã hoá.
      store: false,
      include: ['reasoning.encrypted_content'],
      // Hai dòng dưới giữ đúng bảng giá: không theo mức Fast đắt gấp đôi nếu tài khoản bật sẵn,
      // và không ghi bộ nhớ đệm, vì token ghi đệm đắt hơn token vào 25%.
      service_tier: 'default',
      prompt_cache_options: { mode: 'explicit' },
    }
  }

  maxInputTokens(request: ModelRequest) {
    // Mỗi token chiếm ít nhất một byte, nên số byte là chặn trên của số token.
    return Buffer.byteLength(JSON.stringify(this.bodyOf(request))) + OVERHEAD_TOKENS
  }

  async call(request: ModelRequest): Promise<ModelReply> {
    const lost = new ProviderError('Mất kết nối tới OpenAI. Kiểm tra mạng rồi thử lại.', { maybeBilled: true, retryable: false })
    let response: globalThis.Response
    try {
      response = await this.fetcher('https://api.openai.com/v1/responses', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${this.apiKey}` },
        body: JSON.stringify(this.bodyOf(request)),
        signal: AbortSignal.timeout(5 * 60_000),
      })
    } catch {
      throw lost
    }
    if (!response.ok) throw toProviderError(response, (await response.json().catch(() => null)) as ErrorBody | null)

    const data = (await response.json().catch(() => null)) as Response | null
    const usage = data?.usage
    if (!data || !usage) throw lost

    const items = data.output ?? []
    const parts = items.flatMap((item) => (item.type === 'message' && item.phase !== 'commentary' ? item.content ?? [] : []))
    const problem = problemOf(data, parts.some((part) => part.type === 'refusal'))
    return {
      model: data.model ?? this.model,
      inputTokens: usage.input_tokens ?? 0,
      outputTokens: usage.output_tokens ?? 0,
      text: parts.map((part) => (part.type === 'output_text' ? part.text ?? '' : '')).join(''),
      // Dừng bất thường thì tham số công cụ có thể bị cắt dở, nên không chạy.
      toolCalls: problem ? [] : items.flatMap((item) => (item.type === 'function_call' ? [{ id: item.call_id!, name: item.name!, input: argumentsOf(item.arguments) }] : [])),
      raw: items,
      problem,
    }
  }
}

const REFUSED = 'OpenAI từ chối việc này theo chính sách nội dung. Hãy viết lại yêu cầu rồi thử lại.'

function problemOf(data: Response, refused: boolean): string | undefined {
  const reason = data.incomplete_details?.reason
  if (refused || reason === 'content_filter') return REFUSED
  if (data.status === 'completed') return undefined
  if (reason === 'max_output_tokens') return 'Câu trả lời dài quá giới hạn nên bị cắt. Hãy chia nhỏ việc hoặc tăng AI_MAX_OUTPUT_TOKENS trong .env.'
  return 'OpenAI không trả lời trọn vẹn. Hãy thử lại.'
}

/** Mã lỗi: https://developers.openai.com/api/docs/guides/error-codes */
function toProviderError({ status, headers }: globalThis.Response, body: ErrorBody | null): ProviderError {
  const no = { maybeBilled: false, retryable: false }
  const { type = '', code } = body?.error ?? {}
  if (status === 401) return new ProviderError('API key không hợp lệ. Kiểm tra OPENAI_API_KEY trong .env rồi khởi động lại backend.', no)
  if (status === 403) return new ProviderError('API key này không có quyền dùng model đã chọn, hoặc OpenAI không hỗ trợ quốc gia này.', no)
  if (status === 404) return new ProviderError('Không tìm thấy model đã chọn. Kiểm tra AI_MODEL trong .env.', no)
  if (code === 'invalid_prompt') return new ProviderError(REFUSED, no)
  if (status === 429) {
    if (/insufficient_quota|credit_balance|spend_limit|usage_limit/.test(`${type} ${code}`)) {
      return new ProviderError('Tài khoản OpenAI API đã hết tiền hoặc chạm giới hạn chi tiêu. Nạp thêm ở platform.openai.com. Gói ChatGPT Plus hay Pro không gồm tiền gọi API.', no)
    }
    const seconds = Number.parseFloat(headers.get('retry-after') ?? '')
    return new ProviderError('Đang gọi OpenAI quá nhanh. Thử lại sau ít phút.', { maybeBilled: false, retryable: true, rateLimited: true, ...(seconds > 0 && { retryAfterMs: seconds * 1000 }) })
  }
  if (status === 503) return new ProviderError('OpenAI đang quá tải. Thử lại sau ít phút.', { maybeBilled: false, retryable: true })
  if (status >= 500) return new ProviderError('OpenAI gặp sự cố. Thử lại sau ít phút.', { maybeBilled: true, retryable: false })
  return new ProviderError(`OpenAI không nhận yêu cầu (mã ${status}).`, no)
}
