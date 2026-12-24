import type { Group } from '../../shared/types'
import { classify } from '../policy'
import { type AgentOutput, type ModelProvider, type ModelReply, type ModelRequest, ProviderError } from './types'

const estimateTokens = (text: string) => Math.ceil(text.length / 3)

const COST: Partial<Record<Group, string>> = {
  money: 'Theo số tiền ghi trong yêu cầu',
  ads: 'Theo ngân sách ghi trong yêu cầu',
}

/** Trả lời mẫu, không gọi mạng. Số token là ước lượng theo độ dài văn bản. */
export class MockProvider implements ModelProvider {
  readonly name = 'Giả lập'
  readonly model = 'gia-lap'
  readonly simulated = true

  constructor(
    private readonly delay: () => number = () => 8000 + Math.random() * 7000,
    private readonly fails: () => boolean = () => Math.random() < 0.1,
  ) {}

  maxInputTokens(request: ModelRequest) {
    return estimateTokens(request.system + request.prompt)
  }

  async call(request: ModelRequest): Promise<ModelReply> {
    await new Promise((resolve) => setTimeout(resolve, this.delay()))
    // Chỉ việc giả lập tự tạo mới gặp lỗi ngẫu nhiên, việc bạn giao thì không.
    if (request.demo && this.fails()) {
      throw new ProviderError('Lỗi giả lập: không đọc được nguồn dữ liệu.', { maybeBilled: false, retryable: false })
    }
    const title = /^Việc: (.*)$/m.exec(request.prompt)?.[1] ?? 'việc được giao'
    const approved = request.prompt.includes('ĐÃ ĐƯỢC DUYỆT')
    const group = approved ? 'none' : classify(title)
    const output: AgentOutput = {
      summary: approved ? 'Đã hoàn thiện nội dung theo đúng phần được duyệt.' : group === 'none' ? 'Đã phân tích và soạn xong bản nháp.' : 'Đã soạn đề xuất, chờ Tổng giám đốc duyệt.',
      result: [
        'Đây là câu trả lời mẫu của chế độ giả lập, không phải kết quả thật.',
        `Việc: ${title}`,
        'Khi có API key, phần này là phân tích, bản nháp hoặc đề xuất do Claude viết.',
      ].join('\n\n'),
      group,
      request: {
        action: title,
        reason: 'Lý do mẫu của chế độ giả lập',
        cost: COST[group] ?? 'Không tốn tiền',
        impact: 'Ảnh hưởng mẫu của chế độ giả lập',
        reversible: group === 'release' || group === 'money' ? 'Khó hoàn tác' : 'Hoàn tác được',
      },
    }
    const text = JSON.stringify(output)
    return { model: this.model, inputTokens: estimateTokens(request.system + request.prompt), outputTokens: estimateTokens(text), text }
  }
}
