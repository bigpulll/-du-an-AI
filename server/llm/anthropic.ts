import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { transformJSONSchema } from '@anthropic-ai/sdk/lib/transform-json-schema'
import type { Effort } from '../config'
import { type ModelProvider, type ModelReply, type ModelRequest, OUTPUTS, ProviderError, type ToolSpec } from './types'

const FORMATS = {
  result: zodOutputFormat(OUTPUTS.result), plan: zodOutputFormat(OUTPUTS.plan), check: zodOutputFormat(OUTPUTS.check),
  qa: zodOutputFormat(OUTPUTS.qa), report: zodOutputFormat(OUTPUTS.report),
}
/** Phần API tự thêm quanh nội dung: vai trò, hướng dẫn dùng công cụ và theo khuôn JSON. */
const OVERHEAD_TOKENS = 1500

/** strict giữ tham số đúng khuôn. Các giới hạn như min, max không có trong khuôn, runner kiểm tra lại. */
const toTool = (tool: ToolSpec): Anthropic.Tool => ({
  name: tool.name,
  description: tool.description,
  strict: true,
  input_schema: transformJSONSchema(tool.input) as Anthropic.Tool.InputSchema,
})

const messagesOf = (request: ModelRequest): Anthropic.MessageParam[] => [
  { role: 'user', content: request.prompt },
  ...request.turns.flatMap((turn): Anthropic.MessageParam[] => [
    { role: 'assistant', content: turn.raw as Anthropic.ContentBlockParam[] },
    {
      role: 'user',
      content: [
        ...turn.results.map((result) => ({ type: 'tool_result' as const, tool_use_id: result.callId, content: result.text, is_error: result.failed })),
        ...(turn.note ? [{ type: 'text' as const, text: turn.note }] : []),
      ],
    },
  ]),
]

export class AnthropicProvider implements ModelProvider {
  readonly name = 'Claude'
  private readonly client: Anthropic

  constructor(apiKey: string, readonly model: string, private readonly effort: Effort, client?: Anthropic) {
    // maxRetries 0: gateway thử lại, để lần nào cũng được giữ tiền và ghi sổ.
    this.client = client ?? new Anthropic({
      apiKey,
      // Không để SDK lấy thêm thông tin đăng nhập hay địa chỉ từ biến môi trường của máy.
      authToken: null,
      baseURL: 'https://api.anthropic.com',
      maxRetries: 0,
      timeout: 5 * 60_000,
    })
  }

  maxInputTokens(request: ModelRequest) {
    // Mỗi token chiếm ít nhất một byte, nên số byte là chặn trên của số token.
    const content = [request.system, messagesOf(request), request.tools.map(toTool), FORMATS[request.output]]
    return Buffer.byteLength(JSON.stringify(content)) + OVERHEAD_TOKENS
  }

  async call(request: ModelRequest): Promise<ModelReply> {
    let message: Anthropic.Message
    try {
      message = await this.client.messages.create({
        model: this.model,
        max_tokens: request.maxOutputTokens,
        system: request.system,
        messages: messagesOf(request),
        ...(request.tools.length && {
          tools: request.tools.map(toTool),
          tool_choice: { type: request.lastStep ? 'none' as const : 'auto' as const },
        }),
        output_config: { effort: this.effort, format: FORMATS[request.output] },
      })
    } catch (error) {
      throw toProviderError(error)
    }

    const { usage } = message
    return {
      model: message.model,
      inputTokens: usage.input_tokens + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0),
      outputTokens: usage.output_tokens,
      text: message.content.map((block) => (block.type === 'text' ? block.text : '')).join(''),
      // Chỉ chạy công cụ khi model dừng đúng để gọi công cụ. Dừng vì lý do khác thì tham số có thể bị cắt dở.
      toolCalls: message.stop_reason === 'tool_use'
        ? message.content.flatMap((block) => (block.type === 'tool_use' ? [{ id: block.id, name: block.name, input: block.input }] : []))
        : [],
      raw: message.content,
      problem: problemOf(message.stop_reason),
    }
  }
}

function problemOf(stop: string | null): string | undefined {
  if (stop === 'end_turn' || stop === 'tool_use') return undefined
  if (stop === 'refusal') return 'Claude từ chối việc này vì lý do an toàn. Hãy viết lại yêu cầu rồi thử lại.'
  if (stop === 'max_tokens') return 'Câu trả lời dài quá giới hạn nên bị cắt. Hãy chia nhỏ việc hoặc tăng AI_MAX_OUTPUT_TOKENS trong .env.'
  return 'Claude không trả lời đúng khuôn. Hãy thử lại.'
}

function toProviderError(error: unknown): ProviderError {
  const no = { maybeBilled: false, retryable: false }
  if (error instanceof Anthropic.AuthenticationError) return new ProviderError('API key không hợp lệ. Kiểm tra ANTHROPIC_API_KEY trong .env rồi khởi động lại backend.', no)
  if (error instanceof Anthropic.PermissionDeniedError) return new ProviderError('API key này không có quyền dùng model đã chọn.', no)
  if (error instanceof Anthropic.NotFoundError) return new ProviderError('Không tìm thấy model đã chọn. Kiểm tra AI_MODEL trong .env.', no)
  if (error instanceof Anthropic.RateLimitError) return new ProviderError('Đang gọi Claude quá nhanh. Thử lại sau ít phút.', { maybeBilled: false, retryable: true, rateLimited: true })
  // APIConnectionError là lớp con của APIError nên phải xét trước.
  if (error instanceof Anthropic.APIConnectionError) return new ProviderError('Mất kết nối tới Claude. Kiểm tra mạng rồi thử lại.', { maybeBilled: true, retryable: false })
  if (error instanceof Anthropic.APIError) {
    if ((error.status ?? 0) >= 500) return new ProviderError('Claude đang quá tải hoặc gặp sự cố. Thử lại sau ít phút.', { maybeBilled: false, retryable: true })
    return new ProviderError(`Claude không nhận yêu cầu (mã ${error.status ?? 'không rõ'}).`, no)
  }
  return new ProviderError('Lỗi không rõ khi gọi Claude.', { maybeBilled: true, retryable: false })
}
