import type { Group } from '../../shared/types'
import { classify } from '../policy'
import type { EconomyInput } from '../economy'
import { READ_TOOLS, WRITE_TOOLS } from '../mcp/names'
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
    const text = calls.length ? '' : JSON.stringify(request.output === 'plan' ? planFor(request.prompt) : resultFor(request))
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
function toolCallsFor(request: ModelRequest): ToolCall[] {
  const { turns, tools, lastStep, prompt, system } = request
  if (lastStep || !tools.length) return []
  // Duyệt xong rồi thì chỉ soạn bản cuối, không đụng tới file lần nữa.
  if (wantsFile(prompt) && !prompt.includes('ĐÃ ĐƯỢC DUYỆT') && tools.some((tool) => tool.name === READ_TOOLS.list)) return fileCallsFor(request)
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

const FILE_NAME = /[\p{L}\p{N}_.\\/-]+\.(?:md|txt|json|csv|ya?ml|xml|html|cs|js|ts|lua|py|shader|hlsl)(?![\p{L}\p{N}])/iu
/** Tên việc và mô tả, không gồm ghi chú cũ hay kết quả của agent khác. */
const assignment = (prompt: string) => {
  const title = /^Việc: (.*)$/m.exec(prompt)?.[1] ?? ''
  const detail = /^Việc: .*\n\nMô tả:\n([\s\S]*?)(?=\n\n(?:Ghi chú cũ của|Bản trước của|Bạn đã chia|Đề xuất trước của|=== SỐ LIỆU)|$)/.exec(prompt)?.[1] ?? ''
  return `${title}\n${detail}`.normalize('NFC')
}
const fileNameIn = (text: string) => FILE_NAME.exec(text)?.[0].replace(/^(?:\.[\\/])?workspace[\\/]/i, '')
const wantsFile = (prompt: string) => /file|tệp/i.test(assignment(prompt).split('\n')[0]!) || fileNameIn(assignment(prompt)) !== undefined

const QUESTS = [
  ['Chiếc đèn bị rách', 'Chú Bảy nhờ tìm 3 tờ giấy dó để vá đèn'], ['Tre già măng mọc', 'Chặt 5 cây tre cho xưởng đèn'],
  ['Lá thư chưa gửi', 'Mang thư tới người gác đền'], ['Ánh sáng cuối làng', 'Thắp lại 4 cây đèn trên đường về'], ['Khách phương xa', 'Dẫn một vị khách đi thăm làng'],
] as const

/** Nội dung mẫu, có ghi rõ là mẫu. Số nhiệm vụ lấy theo tên việc. */
function sampleFile(path: string, title: string): string {
  const total = Math.min(20, Number(/(\d+)\s+nhiệm vụ/i.exec(title)?.[1] ?? QUESTS.length))
  const items = /nhiệm vụ|quest/i.test(title)
    ? Array.from({ length: total }, (_, index) => {
      const [name, goal] = QUESTS[index % QUESTS.length]!
      return { name: index < QUESTS.length ? name : `${name} (${Math.floor(index / QUESTS.length) + 1})`, goal }
    })
    : [{ name: 'Ý đầu tiên', goal: 'Nội dung mẫu' }, { name: 'Ý thứ hai', goal: 'Nội dung mẫu' }]
  const note = 'Nội dung mẫu của chế độ giả lập, không phải do model viết.'
  if (/\.json$/i.test(path)) return `${JSON.stringify({ note, task: title, status: 'bản nháp', items }, null, 2)}\n`
  return `# ${title}\n\n${note}\nTrạng thái: bản nháp\n\n${items.map(({ name, goal }, index) => `${index + 1}. ${name}: ${goal}`).join('\n')}\n`
}

/**
 * Việc có chữ "file" hoặc có tên file thì thao tác trên file thật trong workspace/, đúng tên được giao.
 * File chưa có thì tạo với nội dung mẫu, đã có thì đọc rồi đề xuất ghi đè. Có thêm "xoá" thì đề xuất xoá. Có "thử chặn" thì cố đọc ra ngoài.
 */
function fileCallsFor(request: ModelRequest): ToolCall[] {
  const { agentId, turns, tools } = request
  const title = titleOf(request).normalize('NFC')
  const id = (index = 0) => `gia-lap-${turns.length + 1}-${index}`
  const path = (fileNameIn(assignment(request.prompt)) ?? `gia-lap/ghi-chu-${agentId}.md`).replaceAll('\\', '/').replace(/^\.\//, '')
  const can = (name: string) => tools.some((tool) => tool.name === name)
  const before = turns.at(-1)?.results[0]
  if (/thử chặn/i.test(title)) {
    const targets = ['../.env', '.env', 'C:\\Windows\\win.ini', '/etc/passwd', '.env::$DATA']
    return turns.length ? [] : targets.map((target, index) => ({ id: id(index), name: READ_TOOLS.read, input: { path: target } }))
  }
  if (!turns.length) return [{ id: id(), name: READ_TOOLS.list, input: {} }]
  if (turns.length === 1) {
    if (before?.text.includes(`- ${path} (`)) return [{ id: id(), name: READ_TOOLS.read, input: { path } }]
    if (can(WRITE_TOOLS.create)) return [{ id: id(), name: WRITE_TOOLS.create, input: { path, content: sampleFile(path, title) } }]
  }
  if (turns.length === 2 && before && !before.failed && !before.text.startsWith('Đã tạo') && can(WRITE_TOOLS.overwrite)) {
    if (/xo[áa]|xóa/i.test(title)) return [{ id: id(), name: WRITE_TOOLS.remove, input: { path } }]
    const reviewed = before.text.replace('bản nháp', 'đã xem lại').trimEnd()
    // Thêm dòng vào JSON sẽ làm hỏng file.
    const content = /\.json$/i.test(path) ? `${reviewed}\n\n` : `${reviewed}\n\nBổ sung từ việc: ${title}\n`
    return [{ id: id(), name: WRITE_TOOLS.overwrite, input: { path, content } }]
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

/** Mục tiêu là một file cụ thể thì giao cho đúng một agent, để năm agent không cùng ghi vào file đó. */
function planFor(prompt: string): PlanOutput {
  const text = assignment(prompt)
  const title = text.split('\n')[0]!
  const file = fileNameIn(text)
  if (!file) return samplePlan(title)
  const agentId = /test|bug|kiểm thử/i.test(text) ? 'qa' : /quảng cáo/i.test(text) ? 'marketing' : /prompt|texture|icon/i.test(text) ? 'art' : /\.(?:cs|js|ts|lua|py|shader|hlsl)$/i.test(file) ? 'dev' : 'design'
  return { summary: `Giao một agent tạo file ${file}.`, tasks: [{ agentId, title, detail: `Việc mẫu của chế độ giả lập. Lưu kết quả vào file ${file}.` }] }
}

/** Mục tiêu nhắc tới người chơi hoặc số liệu thì giao cho ba agent làm việc trên dữ liệu giả. */
const samplePlan = (title: string): PlanOutput => (/ticket|phản hồi|retention|gian lận|roas|cpi|chiến dịch|người chơi/i.test(title) ? {
  summary: 'Chia mục tiêu thành 3 việc mẫu cho Support, Live Ops và UA.',
  tasks: [
    { agentId: 'support', title: `Tóm tắt phản hồi của người chơi cho mục tiêu: ${title}`, detail: 'Việc mẫu của chế độ giả lập.' },
    { agentId: 'liveops', title: `Kiểm tra retention, gian lận và kinh tế game cho mục tiêu: ${title}`, detail: 'Việc mẫu của chế độ giả lập.' },
    { agentId: 'ua', title: `Phân tích ROAS và CPI cho mục tiêu: ${title}`, detail: 'Việc mẫu của chế độ giả lập. Chỉ đề xuất bật, tắt chiến dịch.' },
  ],
} : {
  summary: 'Chia mục tiêu thành 5 việc mẫu cho Game Design, QA, Marketing, Lập trình và Art.',
  tasks: [
    { agentId: 'design', title: `Soát GDD và cân bằng kinh tế game cho mục tiêu: ${title}`, detail: 'Việc mẫu của chế độ giả lập. Đọc GDD, tìm chỗ mâu thuẫn và mô phỏng 30 ngày.' },
    { agentId: 'qa', title: `Viết test case từ GDD cho mục tiêu: ${title}`, detail: 'Việc mẫu của chế độ giả lập. Bao gồm cả trường hợp biên.' },
    { agentId: 'marketing', title: `Viết 3 biến thể quảng cáo Việt, Anh, Trung cho mục tiêu: ${title}`, detail: 'Việc mẫu của chế độ giả lập. Chỉ dùng tính năng có trong GDD.' },
    { agentId: 'dev', title: `Viết code mẫu cho mục tiêu: ${title}`, detail: 'Việc mẫu của chế độ giả lập. Chỉ đề xuất, không sửa mã nguồn.' },
    { agentId: 'art', title: `Viết prompt asset 2D cho mục tiêu: ${title}`, detail: 'Việc mẫu của chế độ giả lập. Chưa tạo ảnh.' },
  ],
})

/** Phần văn mẫu dựa trên số liệu thật sự do mã tính, để thử được cả luồng mà không gọi model. */
function insightFor({ agentId, prompt }: ModelRequest): string[] {
  const findings = /^Nhận định của mã:\n((?:- .*\n?)+)/m.exec(prompt)?.[1]?.trim()
  if (!findings) return []
  const parts = [`Diễn giải số liệu do mã tính (dữ liệu giả):\n${findings}`]
  if (agentId === 'support') {
    const tickets = [...prompt.matchAll(/^\{"ma":.*\}$/gm)].map(([line]) => JSON.parse(line) as { ma: string; tieu_de?: string; nguoi_that: string[] })
    const handed = tickets.filter((ticket) => ticket.nguoi_that.length)
    parts.push(
      `Bản nháp trả lời:\n${tickets.filter((ticket) => !ticket.nguoi_that.length).map(({ ma, tieu_de }) => `- ${ma}, ${tieu_de}: Chào bạn, cảm ơn bạn đã nhắn. (Câu trả lời mẫu.)`).join('\n')}`,
      `Đã chuyển người thật, không tự trả lời: ${handed.map(({ ma }) => ma).join(', ')}.`,
    )
  }
  if (agentId === 'liveops') parts.push('Gợi ý cấu hình sự kiện (mẫu): giảm vàng phát ra của mục "Sự kiện", thêm món tiêu vàng trong sự kiện, xem lại phần mở đầu của bản mới.')
  if (agentId === 'ua') parts.push('Các đề xuất bật, tắt ở trên cần người phụ trách tự thực hiện sau khi được duyệt.')
  // Tên việc có "thử số lạ" thì tự bịa một số, để xem web đánh dấu.
  if (/thử số lạ/i.test(prompt)) parts.push('Dự báo tháng sau đạt 87,65%.')
  return parts
}

function resultFor(request: ModelRequest): AgentOutput {
  const { agentId, prompt, turns } = request
  const title = titleOf(request)
  const approved = prompt.includes('ĐÃ ĐƯỢC DUYỆT')
  const group = approved ? 'none' : agentId === 'ua' ? 'ads' : classify(title, agentId)
  const revision = /^TỔNG GIÁM ĐỐC YÊU CẦU SỬA, lần (\d+):\n([\s\S]*?)\n\n/m.exec(prompt)
  const oldNotes = prompt.match(/^- (?:Đồng ý|Yêu cầu sửa|Từ chối), việc "/gm)?.length ?? 0
  const children = [...prompt.matchAll(/^=== Việc \d+: (.*)\nNgười làm: (.*)\nTình trạng: (.*)$/gm)].map(([, name, agent, status]) => `- ${agent}: ${name}. ${status}`)
  // Kết quả mô phỏng kinh tế là số tính thật, phần còn lại là văn mẫu.
  const computed = turns.flatMap((turn) => turn.results).filter((result) => result.text.startsWith('Mô phỏng')).map((result) => result.text)
  const fileSteps = turns.flatMap((turn) => turn.results).map((result) => result.text).filter((text) => /^(?:Đã tạo|Đã ghi nhận|Lỗi: )/.test(text))
  const readOnly = wantsFile(prompt) && !children.length && !approved && !request.tools.some((tool) => tool.name === WRITE_TOOLS.create)
  return {
    summary: approved
      ? 'Đã hoàn thiện nội dung theo đúng phần được duyệt.'
      : revision ? `Đã làm lại lần ${revision[1]} theo ghi chú của Tổng giám đốc.`
      : group !== 'none' ? 'Đã soạn đề xuất, chờ Tổng giám đốc duyệt.'
      : children.length ? `Đã tổng hợp ${children.length} việc từ các agent.` : 'Đã phân tích và soạn xong bản nháp.',
    result: [
      'Đây là câu trả lời mẫu của chế độ giả lập, không phải kết quả thật.',
      ...(readOnly ? ['CHƯA tạo hay sửa file nào: agent này chỉ có quyền đọc. Hãy giao việc cho Lập trình, Marketing, Game Design, QA hoặc Art.'] : []),
      `Việc: ${title}`,
      ...(revision ? [`Đã sửa lần ${revision[1]} theo ghi chú:\n${revision[2]}`] : []),
      ...(oldNotes ? [`Đã tham khảo ${oldNotes} ghi chú cũ của Tổng giám đốc.`] : []),
      ...(children.length ? [`Các việc đã giao:\n${children.join('\n')}`] : []),
      ...computed,
      ...insightFor(request),
      ...(fileSteps.length ? [`Thao tác file, làm thật trong workspace/:\n${fileSteps.map((step) => `- ${step}`).join('\n')}`] : []),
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
