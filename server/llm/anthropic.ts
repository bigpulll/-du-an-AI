import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import type { Effort } from '../config'
import { AgentOutput, type ModelProvider, type ModelReply, type ModelRequest, ProviderError } from './types'

const FORMAT = zodOutputFormat(AgentOutput)
const FORMAT_BYTES = Buffer.byteLength(JSON.stringify(FORMAT))
/** Phần API tự thêm quanh nội dung: vai trò, hướng dẫn theo khuôn JSON. */
const OVERHEAD_TOKENS = 1000

export class AnthropicProvider implements ModelProvider {
  readonly name = 'Claude'
  readonly simulated = false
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
    return Buffer.byteLength(request.system) + Buffer.byteLength(request.prompt) + FORMAT_BYTES + OVERHEAD_TOKENS
  }

  async call(request: ModelRequest): Promise<ModelReply> {
    let message: Anthropic.Message
    try {
      message = await this.client.messages.create({
        model: this.model,
        max_tokens: request.maxOutputTokens,
        system: request.system,
        messages: [{ role: 'user', content: request.prompt }],
        output_config: { effort: this.effort, format: FORMAT },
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
      problem: problemOf(message.stop_reason),
    }
  }
}

function problemOf(stop: string | null): string | undefined {
  if (stop === 'end_turn') return undefined
  if (stop === 'refusal') return 'Claude từ chối việc này vì lý do an toàn. Hãy viết lại yêu cầu rồi thử lại.'
  if (stop === 'max_tokens') return 'Câu trả lời dài quá giới hạn nên bị cắt. Hãy chia nhỏ việc hoặc tăng AI_MAX_OUTPUT_TOKENS trong .env.'
  return 'Claude không trả lời đúng khuôn. Hãy thử lại.'
}

function toProviderError(error: unknown): ProviderError {
  const no = { maybeBilled: false, retryable: false }
  if (error instanceof Anthropic.AuthenticationError) return new ProviderError('API key không hợp lệ. Kiểm tra ANTHROPIC_API_KEY trong .env rồi khởi động lại backend.', no)
  if (error instanceof Anthropic.PermissionDeniedError) return new ProviderError('API key này không có quyền dùng model đã chọn.', no)
  if (error instanceof Anthropic.NotFoundError) return new ProviderError('Không tìm thấy model đã chọn. Kiểm tra AI_MODEL trong .env.', no)
  if (error instanceof Anthropic.RateLimitError) return new ProviderError('Đang gọi Claude quá nhanh. Thử lại sau ít phút.', { maybeBilled: false, retryable: true })
  // APIConnectionError là lớp con của APIError nên phải xét trước.
  if (error instanceof Anthropic.APIConnectionError) return new ProviderError('Mất kết nối tới Claude. Kiểm tra mạng rồi thử lại.', { maybeBilled: true, retryable: false })
  if (error instanceof Anthropic.APIError) {
    if ((error.status ?? 0) >= 500) return new ProviderError('Claude đang quá tải hoặc gặp sự cố. Thử lại sau ít phút.', { maybeBilled: false, retryable: true })
    return new ProviderError(`Claude không nhận yêu cầu (mã ${error.status ?? 'không rõ'}).`, no)
  }
  return new ProviderError('Lỗi không rõ khi gọi Claude.', { maybeBilled: true, retryable: false })
}
