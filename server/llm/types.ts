import { z } from 'zod'
import { type AgentId, GROUPS } from '../../shared/types'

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

export interface ModelRequest {
  agentId: AgentId
  taskId: number
  system: string
  prompt: string
  maxOutputTokens: number
  /** Việc do chế độ giả lập tự tạo. */
  demo: boolean
}

export interface ModelReply {
  model: string
  inputTokens: number
  outputTokens: number
  /** Văn bản JSON theo AgentOutput. Được kiểm tra sau khi đã ghi chi phí. */
  text: string
  /** Lý do không dùng được câu trả lời, dù lần gọi vẫn bị tính tiền. */
  problem?: string
}

/** Muốn thêm nhà cung cấp: viết một lớp theo giao diện này rồi thêm vào createProvider. */
export interface ModelProvider {
  readonly name: string
  readonly model: string
  readonly simulated: boolean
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
    },
  ) {
    super(message)
  }
}
