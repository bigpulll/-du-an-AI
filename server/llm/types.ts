import { z } from 'zod'
import { AGENT_IDS, type AgentId, GROUPS, MAX_CHILDREN } from '../../shared/types'

/** Kết quả mà mọi nhà cung cấp phải trả về cho một lượt làm việc của agent. */
export const AgentOutput = z.object({
  summary: z.string().describe('Một câu tóm tắt kết quả'),
  result: z.string().describe('Nội dung đầy đủ: phân tích, bản nháp hoặc đề xuất'),
  group: z.enum(GROUPS).describe('Nhóm của hành động đang đề xuất. none chỉ khi việc này thuần đọc, phân tích hoặc soạn nháp'),
  request: z.object({
    action: z.string().describe('Việc cần duyệt'),
    reason: z.string().describe('Vì sao cần làm'),
    cost: z.string().describe('Tốn bao nhiêu, ghi "Không tốn tiền" nếu không tốn'),
    impact: z.string().describe('Ảnh hưởng tới ai'),
    reversible: z.string().describe('Có hoàn tác được không'),
  }),
})
export type AgentOutput = z.infer<typeof AgentOutput>

/** PM trả về khi chia mục tiêu. PM không giao việc cho chính mình, nên không thể chia mãi. */
export const PlanOutput = z.object({
  summary: z.string().describe('Một câu nói mục tiêu được chia thế nào'),
  tasks: z.array(z.object({
    agentId: z.enum(AGENT_IDS).exclude(['pm']).describe('Agent nhận việc'),
    title: z.string().describe('Tên việc, một câu ngắn, dưới 150 ký tự'),
    detail: z.string().describe('Bối cảnh, việc cần làm và kết quả mong đợi. Phải tự đủ thông tin'),
  })).describe(`Từ 1 đến ${MAX_CHILDREN} việc`),
})
export type PlanOutput = z.infer<typeof PlanOutput>

export const OUTPUTS = { result: AgentOutput, plan: PlanOutput }
export type OutputKind = keyof typeof OUTPUTS

/** Mô tả công cụ gửi cho model, giống nhau với mọi nhà cung cấp. */
export interface ToolSpec {
  name: string
  description: string
  /** Khuôn tham số dạng JSON Schema. */
  input: Record<string, unknown>
}

export interface ToolCall { id: string; name: string; input: unknown }
export interface ToolResult { callId: string; text: string; failed: boolean }

/** Một lượt đã qua: model gọi công cụ, backend trả kết quả. */
export interface Turn {
  /** Nội dung gốc của nhà cung cấp, phải gửi lại y nguyên. */
  raw: unknown
  results: ToolResult[]
  /** Lời nhắc của backend đi kèm kết quả. */
  note: string | null
}

export interface ModelRequest {
  agentId: AgentId
  taskId: number
  system: string
  prompt: string
  /** Các lượt trước của cùng việc, chỉ được nối thêm. */
  turns: Turn[]
  tools: ToolSpec[]
  /** Lượt cuối: không được gọi công cụ nữa, phải trả kết quả. */
  lastStep: boolean
  output: OutputKind
  maxOutputTokens: number
}

export interface ModelReply {
  model: string
  inputTokens: number
  outputTokens: number
  /** Văn bản JSON theo khuôn trong OUTPUTS. Được kiểm tra sau khi đã ghi chi phí. Trống khi model gọi công cụ. */
  text: string
  toolCalls: ToolCall[]
  raw: unknown
  /** Lý do không dùng được câu trả lời, dù lần gọi vẫn bị tính tiền. */
  problem?: string
}

/** Muốn thêm nhà cung cấp: viết một lớp theo giao diện này rồi thêm vào createProvider. */
export interface ModelProvider {
  readonly name: string
  readonly model: string
  /** Số token vào tối đa có thể bị tính. Phải là chặn trên, không phải ước lượng. */
  maxInputTokens(request: ModelRequest): number
  /** Gọi đúng một lần, không tự thử lại: mỗi lần thử phải được giữ tiền riêng. */
  call(request: ModelRequest): Promise<ModelReply>
}

export class ProviderError extends Error {
  constructor(
    message: string,
    readonly options: {
      /** Có thể đã bị tính tiền, ví dụ mất kết nối khi đang chờ trả lời. */
      maybeBilled: boolean
      retryable: boolean
      /** Nhà cung cấp dặn chờ bao lâu rồi mới gọi lại, mili giây. */
      retryAfterMs?: number
      /** Gọi quá nhanh: đợi là được, nên thử lại nhiều lần hơn lỗi thường. */
      rateLimited?: boolean
      /** Đã hết lượt gọi trong ngày. Thời điểm nhà cung cấp tính lại, epoch ms. */
      quotaResetAt?: number
    },
  ) {
    super(message)
  }
}
