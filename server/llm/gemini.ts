import { z } from 'zod'
import type { Effort } from '../config'
import { type ModelProvider, type ModelReply, type ModelRequest, OUTPUTS, ProviderError, type ToolSpec, type Turn } from './types'

/** Phần API tự thêm quanh nội dung: vai trò, hướng dẫn dùng công cụ và theo khuôn JSON. */
const OVERHEAD_TOKENS = 1500
/** Gemini Flash-Lite chỉ có tới HIGH. */
const THINKING: Record<Effort, string> = { low: 'LOW', medium: 'MEDIUM', high: 'HIGH', xhigh: 'HIGH', max: 'HIGH' }

interface FunctionCall { id?: string; name: string; args?: unknown }
interface Part { text?: string; thought?: boolean; functionCall?: FunctionCall }
interface Content { role?: string; parts?: Part[] }
interface Response {
  modelVersion?: string
  candidates?: { content?: Content; finishReason?: string }[]
  usageMetadata?: { promptTokenCount?: number; toolUsePromptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number }
}
interface ErrorBody {
  error?: { status?: string; details?: { reason?: string; retryDelay?: string; violations?: { quotaId?: string }[] }[] }
}

const callsOf = (content: Content | undefined) => (content?.parts ?? []).flatMap((part) => (part.functionCall ? [part.functionCall] : []))

/** Nội dung của model phải gửi lại y nguyên vì có chữ ký suy nghĩ. Kết quả công cụ đi theo đúng thứ tự lời gọi. */
function contentsOf(turn: Turn): unknown[] {
  const calls = callsOf(turn.raw as Content)
  const parts = turn.results.map((result, index) => {
    // Lời nhắc đặt ở cuối kết quả, theo hướng dẫn của Google, thay vì một phần văn bản riêng.
    const text = turn.note && index === turn.results.length - 1 ? `${result.text}\n\n${turn.note}` : result.text
    const { id, name } = calls[index]!
    return { functionResponse: { ...(id && { id }), name, response: result.failed ? { error: text } : { output: text } } }
  })
  return [turn.raw, { role: 'user', parts: parts.length ? parts : [{ text: turn.note ?? '' }] }]
}

const toFunction = (tool: ToolSpec) => ({ name: tool.name, description: tool.description, parametersJsonSchema: tool.input })

/**
 * Gọi thẳng REST, không cần thêm thư viện. Dùng generateContent vì API này không lưu
 * cuộc trao đổi trên máy chủ Google, còn Interactions API thì mặc định có lưu.
 */
export class GeminiProvider implements ModelProvider {
  readonly name = 'Gemini'

  constructor(private readonly apiKey: string, readonly model: string, private readonly effort: Effort, private readonly fetcher: typeof fetch = fetch) {}

  private bodyOf(request: ModelRequest) {
    return {
      systemInstruction: { parts: [{ text: request.system }] },
      contents: [{ role: 'user', parts: [{ text: request.prompt }] }, ...request.turns.flatMap(contentsOf)],
      ...(request.tools.length && {
        tools: [{ functionDeclarations: request.tools.map(toFunction) }],
        toolConfig: { functionCallingConfig: { mode: request.lastStep ? 'NONE' : 'VALIDATED' } },
      }),
      generationConfig: {
        // Gồm cả token suy nghĩ.
        maxOutputTokens: request.maxOutputTokens,
        thinkingConfig: { thinkingLevel: THINKING[this.effort] },
        responseFormat: { text: { mimeType: 'APPLICATION_JSON', schema: z.toJSONSchema(OUTPUTS[request.output]) } },
      },
    }
  }

  maxInputTokens(request: ModelRequest) {
    // Mỗi token chiếm ít nhất một byte, nên số byte là chặn trên của số token.
    return Buffer.byteLength(JSON.stringify(this.bodyOf(request))) + OVERHEAD_TOKENS
  }

  async call(request: ModelRequest): Promise<ModelReply> {
    const lost = new ProviderError('Mất kết nối tới Gemini. Kiểm tra mạng rồi thử lại.', { maybeBilled: true, retryable: false })
    let response: globalThis.Response
    try {
      response = await this.fetcher(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': this.apiKey },
        body: JSON.stringify(this.bodyOf(request)),
        signal: AbortSignal.timeout(5 * 60_000),
      })
    } catch {
      throw lost
    }
    if (!response.ok) throw toProviderError(response.status, (await response.json().catch(() => null)) as ErrorBody | null)

    const data = (await response.json().catch(() => null)) as Response | null
    const usage = data?.usageMetadata
    if (!data || !usage) throw lost

    const candidate = data.candidates?.[0]
    const problem = problemOf(candidate?.finishReason)
    return {
      model: data.modelVersion ?? this.model,
      inputTokens: (usage.promptTokenCount ?? 0) + (usage.toolUsePromptTokenCount ?? 0),
      outputTokens: (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0),
      text: (candidate?.content?.parts ?? []).map((part) => (part.thought ? '' : part.text ?? '')).join(''),
      // Dừng bất thường thì tham số công cụ có thể bị cắt dở, nên không chạy.
      toolCalls: problem ? [] : callsOf(candidate?.content).map(({ id, name, args }, index) => ({ id: id ?? `goi-${index + 1}`, name, input: args ?? {} })),
      raw: candidate?.content ?? null,
      problem,
    }
  }
}

function problemOf(finish: string | undefined): string | undefined {
  if (finish === 'STOP') return undefined
  if (finish === 'MAX_TOKENS') return 'Câu trả lời dài quá giới hạn nên bị cắt. Hãy chia nhỏ việc hoặc tăng AI_MAX_OUTPUT_TOKENS trong .env.'
  // Không có câu trả lời nào nghĩa là Google chặn ngay từ yêu cầu.
  if (!finish || ['SAFETY', 'RECITATION', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII'].includes(finish)) {
    return 'Gemini từ chối việc này theo chính sách nội dung. Hãy viết lại yêu cầu rồi thử lại.'
  }
  return 'Gemini không trả lời đúng khuôn. Hãy thử lại.'
}

const pacific = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' })

/**
 * Google tính lại lượt trong ngày lúc 0 giờ giờ Thái Bình Dương (https://ai.google.dev/gemini-api/docs/rate-limits).
 * Google thường dặn đúng khoảng chờ này, nhưng có khi chỉ dặn vài giây dù đã hết lượt cả ngày: khi đó tự tính.
 */
export function quotaReset(now: number, delaySeconds: number): number {
  if (delaySeconds > 300) return now + Math.min(delaySeconds, 90_000) * 1000
  const part = Object.fromEntries(pacific.formatToParts(now).map(({ type, value }) => [type, Number(value)]))
  // Hai ngày đổi giờ mỗi năm lệch một tiếng. Gọi sớm thì Google báo hết lượt lần nữa và lại đợi tiếp.
  return now + (86_400 - (part.hour! * 3600 + part.minute! * 60 + part.second!)) * 1000
}

function toProviderError(status: number, body: ErrorBody | null): ProviderError {
  const no = { maybeBilled: false, retryable: false }
  const details = body?.error?.details ?? []
  if (status === 401 || status === 403 || details.some((detail) => detail.reason === 'API_KEY_INVALID')) {
    return new ProviderError('API key không hợp lệ hoặc không có quyền. Kiểm tra GEMINI_API_KEY trong .env rồi khởi động lại backend.', no)
  }
  if (status === 404) return new ProviderError('Không tìm thấy model đã chọn. Kiểm tra AI_MODEL trong .env.', no)
  if (status === 402) return new ProviderError('Tài khoản Google AI đã hết tiền trả trước. Kiểm tra trong Google AI Studio.', no)
  if (body?.error?.status === 'FAILED_PRECONDITION') return new ProviderError('Google không cho dùng gói miễn phí ở quốc gia này. Cần bật thanh toán trong Google AI Studio.', no)
  if (status === 429) {
    const daily = details.some((detail) => detail.violations?.some((violation) => violation.quotaId?.includes('PerDay')))
    const seconds = Number.parseFloat(details.find((detail) => detail.retryDelay)?.retryDelay ?? '')
    if (daily) return new ProviderError('Đã hết lượt gọi Gemini hôm nay. Việc này tự chạy tiếp khi Google tính lại lượt.', { ...no, quotaResetAt: quotaReset(Date.now(), seconds) })
    return new ProviderError('Đang gọi Gemini quá nhanh hoặc đã hết lượt. Thử lại sau ít phút.', { maybeBilled: false, retryable: true, rateLimited: true, ...(seconds > 0 && { retryAfterMs: seconds * 1000 }) })
  }
  if (status === 503) return new ProviderError('Gemini đang quá tải. Thử lại sau ít phút.', { maybeBilled: false, retryable: true })
  if (status >= 500) return new ProviderError('Gemini gặp sự cố. Thử lại sau ít phút.', { maybeBilled: true, retryable: false })
  return new ProviderError(`Gemini không nhận yêu cầu (mã ${status}).`, no)
}
