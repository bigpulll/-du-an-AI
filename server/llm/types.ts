import { z } from 'zod'
import { AGENT_IDS, type AgentId, GROUPS, MAX_OUTPUTS, MAX_QUESTIONS } from '../../shared/types'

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

/** Quản lý trả về khi lập kế hoạch. Không giao được việc cho chính mình, nên không thể chia mãi. */
export const PlanOutput = z.object({
  summary: z.string().describe('Một câu nói lệnh được chia thế nào'),
  questions: z.array(z.string()).describe(`Tối đa ${MAX_QUESTIONS} câu hỏi cho Tổng giám đốc, chỉ khi thiếu thông tin mà đoán sai thì phải làm lại cả lệnh. Có câu hỏi thì tasks để trống. Đủ thông tin thì để trống`),
  tasks: z.array(z.object({
    agentId: z.enum(AGENT_IDS).exclude(['pm']).describe('Agent phụ trách'),
    title: z.string().describe('Tên việc, một câu ngắn, dưới 150 ký tự'),
    detail: z.string().describe('Bối cảnh và việc cần làm. Phải tự đủ thông tin'),
    inputs: z.string().describe('Đầu vào: thông tin, tài liệu hoặc file của việc nào'),
    dependsOn: z.array(z.number().int()).describe('Số thứ tự các việc phải xong trước, tính từ 1. Chỉ được là việc đứng trước trong danh sách. Để trống nếu làm được ngay'),
    outputs: z.array(z.string()).describe(`Tên các file phải tạo, ví dụ index.html hoặc docs/luat-choi.md. Tối đa ${MAX_OUTPUTS}. Agent tạo được file thì phải có. Chỉ để trống khi agent chỉ đọc, hoặc việc là sửa hay xoá file đã có`),
    criteria: z.array(z.string()).describe('1 đến 6 tiêu chí hoàn thành, kiểm tra được bằng cách đọc kết quả'),
  })).describe('Các việc theo thứ tự làm'),
})
export type PlanOutput = z.infer<typeof PlanOutput>

/** Quản lý chấm một việc theo tiêu chí. */
export const CheckOutput = z.object({
  reason: z.string().describe('Chưa đạt: tiêu chí nào chưa đạt và phải sửa gì. Đạt: một câu ngắn'),
  passed: z.boolean().describe('true chỉ khi mọi tiêu chí đều đạt'),
})

/** QA rà sản phẩm cuối. */
export const QaOutput = z.object({
  summary: z.string().describe('Một câu kết luận'),
  result: z.string().describe('Đã đối chiếu những gì, phần nào không kiểm được vì không chạy sản phẩm'),
  issues: z.array(z.object({
    file: z.string().describe('File có lỗi, đúng tên trong danh sách'),
    problem: z.string().describe('Lỗi gì, ở đâu, trái với tiêu chí hay yêu cầu nào'),
    fix: z.string().describe('Cách sửa đề nghị'),
  })).describe('Chỉ ghi lỗi làm sản phẩm sai yêu cầu hoặc không chạy được. Góp ý thì ghi ở result. Không có lỗi thì để trống'),
})
export type QaOutput = z.infer<typeof QaOutput>

/** Phần chữ của báo cáo. File, chi phí và việc chưa xong do backend tự ghi. */
export const ReportOutput = z.object({
  done: z.string().describe('Đã làm được gì so với lệnh, câu đầu nói đạt tới đâu'),
  howToRun: z.string().describe('Các bước mở hoặc chạy sản phẩm. Không có gì để chạy thì nói cách dùng các file'),
  missing: z.string().describe('Phần còn thiếu hoặc chưa chắc so với lệnh. Không có thì ghi Không có'),
})

export const OUTPUTS = { result: AgentOutput, plan: PlanOutput, check: CheckOutput, qa: QaOutput, report: ReportOutput }
export type OutputKind = keyof typeof OUTPUTS

export function parseOutput<K extends OutputKind>(kind: K, text: string): z.infer<(typeof OUTPUTS)[K]> {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    value = null
  }
  const parsed = OUTPUTS[kind].safeParse(value)
  if (!parsed.success) throw new ProviderError('Model trả lời không đúng khuôn. Hãy thử lại.', { maybeBilled: true, retryable: false })
  return parsed.data as z.infer<(typeof OUTPUTS)[K]>
}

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
  /** Lệnh mà lần gọi này thuộc về, để giữ giới hạn của lệnh. final: báo cáo cuối, được dùng phần chừa lại. */
  order?: { taskId: number; final?: boolean }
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
