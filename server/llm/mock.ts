import type { Group } from '../../shared/types'
import { classify } from '../policy'
import type { EconomyInput } from '../economy'
import { type AgentOutput, type ModelProvider, type ModelReply, type ModelRequest, type PlanOutput, ProviderError, type ToolCall } from './types'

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
    return estimateTokens(contentOf(request))
  }

  async call(request: ModelRequest): Promise<ModelReply> {
    const calls = toolCallsFor(request)
    await new Promise((resolve) => setTimeout(resolve, this.delay() / (calls.length ? 3 : 1)))
    // Chỉ việc giả lập tự tạo mới gặp lỗi ngẫu nhiên, việc bạn giao thì không.
    if (request.demo && this.fails()) {
      throw new ProviderError('Lỗi giả lập: không đọc được nguồn dữ liệu.', { maybeBilled: false, retryable: false })
    }
    const text = calls.length ? '' : JSON.stringify(request.output === 'plan' ? planFor(titleOf(request)) : resultFor(request))
    return {
      model: this.model,
      inputTokens: estimateTokens(contentOf(request)),
      outputTokens: estimateTokens(calls.length ? JSON.stringify(calls) : text),
      text,
      toolCalls: calls,
      raw: calls,
    }
  }
}

const contentOf = (request: ModelRequest) => request.system + request.prompt + JSON.stringify(request.turns)
const titleOf = (request: ModelRequest) => /^Việc: (.*)$/m.exec(request.prompt)?.[1] ?? 'việc được giao'

/** Đọc một tài liệu rồi, nếu là việc cân bằng kinh tế, chạy mô phỏng thật với số liệu của GDD mẫu. */
function toolCallsFor({ turns, tools, lastStep, prompt, system }: ModelRequest): ToolCall[] {
  if (lastStep || !tools.length) return []
  const id = `gia-lap-${turns.length + 1}`
  const documents = [...system.matchAll(/^- (\S+\/\S+\.(?:md|txt))$/gm)].map((match) => match[1]!)
  const document = documents.find((name) => name.startsWith('design/')) ?? documents[0]
  const read = { id, name: 'read_document', input: { document } }
  // Tên việc có "thử lặp" thì cứ gọi công cụ mãi, để xem giới hạn số lượt hoạt động.
  if (document && (!turns.length || /thử lặp/i.test(prompt))) return [read]
  if (turns.length <= 1 && tools.some((tool) => tool.name === 'simulate_economy') && /kinh tế|cân bằng/i.test(prompt)) {
    return [{ id, name: 'simulate_economy', input: SAMPLE_ECONOMY }]
  }
  return []
}

const SAMPLE_ECONOMY: EconomyInput = {
  days: 30,
  startingGold: 50,
  players: [
    { name: 'Người chơi ít', sessionsPerDay: 1, goldPerSession: 40 },
    { name: 'Người chơi nhiều', sessionsPerDay: 4, goldPerSession: 60 },
  ],
  items: [
    { name: 'Kéo tốt', price: 300, growthPercent: 0, maxPurchases: 1 },
    { name: 'Mở rộng xưởng', price: 1200, growthPercent: 50, maxPurchases: 3 },
  ],
}

const planFor = (title: string): PlanOutput => ({
  summary: 'Chia mục tiêu thành 5 việc mẫu cho Game Design, QA, Marketing, Lập trình và Art.',
  tasks: [
    { agentId: 'design', title: `Soát GDD và cân bằng kinh tế game cho mục tiêu: ${title}`, detail: 'Việc mẫu của chế độ giả lập. Đọc GDD, tìm chỗ mâu thuẫn và mô phỏng 30 ngày.' },
    { agentId: 'qa', title: `Viết test case từ GDD cho mục tiêu: ${title}`, detail: 'Việc mẫu của chế độ giả lập. Bao gồm cả trường hợp biên.' },
    { agentId: 'marketing', title: `Viết 3 biến thể quảng cáo Việt, Anh, Trung cho mục tiêu: ${title}`, detail: 'Việc mẫu của chế độ giả lập. Chỉ dùng tính năng có trong GDD.' },
    { agentId: 'dev', title: `Viết code mẫu cho mục tiêu: ${title}`, detail: 'Việc mẫu của chế độ giả lập. Chỉ đề xuất, không sửa mã nguồn.' },
    { agentId: 'art', title: `Viết prompt asset 2D cho mục tiêu: ${title}`, detail: 'Việc mẫu của chế độ giả lập. Chưa tạo ảnh.' },
  ],
})

function resultFor(request: ModelRequest): AgentOutput {
  const { agentId, prompt, turns } = request
  const title = titleOf(request)
  const approved = prompt.includes('ĐÃ ĐƯỢC DUYỆT')
  const group = approved ? 'none' : classify(title, agentId)
  const revision = /^TỔNG GIÁM ĐỐC YÊU CẦU SỬA, lần (\d+):\n([\s\S]*?)\n\n/m.exec(prompt)
  const oldNotes = prompt.match(/^- (?:Đồng ý|Yêu cầu sửa|Từ chối), việc "/gm)?.length ?? 0
  const children = [...prompt.matchAll(/^=== Việc \d+: (.*)\nNgười làm: (.*)\nTình trạng: (.*)$/gm)].map(([, name, agent, status]) => `- ${agent}: ${name}. ${status}`)
  // Kết quả mô phỏng kinh tế là số tính thật, phần còn lại là văn mẫu.
  const computed = turns.flatMap((turn) => turn.results).filter((result) => result.text.startsWith('Mô phỏng')).map((result) => result.text)
  return {
    summary: approved
      ? 'Đã hoàn thiện nội dung theo đúng phần được duyệt.'
      : revision ? `Đã làm lại lần ${revision[1]} theo ghi chú của Tổng giám đốc.`
      : group !== 'none' ? 'Đã soạn đề xuất, chờ Tổng giám đốc duyệt.'
      : children.length ? `Đã tổng hợp ${children.length} việc từ các agent.` : 'Đã phân tích và soạn xong bản nháp.',
    result: [
      'Đây là câu trả lời mẫu của chế độ giả lập, không phải kết quả thật.',
      `Việc: ${title}`,
      ...(revision ? [`Đã sửa lần ${revision[1]} theo ghi chú:\n${revision[2]}`] : []),
      ...(oldNotes ? [`Đã tham khảo ${oldNotes} ghi chú cũ của Tổng giám đốc.`] : []),
      ...(children.length ? [`Các việc đã giao:\n${children.join('\n')}`] : []),
      ...computed,
      'Khi dùng model thật, phần này là phân tích, bản nháp hoặc đề xuất do model viết.',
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
}
