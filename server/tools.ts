import { z } from 'zod'
import type { AgentId } from '../shared/types'
import type { AgentFiles } from './agents'
import { EconomyInput, economyReport } from './economy'
import type { ToolCall, ToolResult, ToolSpec } from './llm/types'

const ReadDocument = z.object({ document: z.string().describe('Mã tài liệu, đúng như trong danh sách, ví dụ design/gdd-mau.md') })

const READ_DOCUMENT: ToolSpec = {
  name: 'read_document',
  description: 'Đọc toàn bộ một tài liệu trong danh sách tài liệu bạn được đọc. Cần nhiều tài liệu thì gọi nhiều lần trong cùng một lượt.',
  input: ReadDocument,
}
const SIMULATE_ECONOMY: ToolSpec = {
  name: 'simulate_economy',
  description: 'Mô phỏng vàng của từng nhóm người chơi theo ngày. Trả về vàng kiếm được, đã tiêu, còn dư và ngày mua được từng món. Muốn so nhiều phương án thì gọi nhiều lần trong cùng một lượt.',
  input: EconomyInput,
}

/** Mọi công cụ đều chỉ đọc hoặc chỉ tính. Thêm công cụ ghi dữ liệu thì phải đi qua phê duyệt. */
export function toolsFor(agentId: AgentId, files: AgentFiles): ToolSpec[] {
  const tools: ToolSpec[] = []
  if (files.list(agentId).length) tools.push(READ_DOCUMENT)
  if (agentId === 'design') tools.push(SIMULATE_ECONOMY)
  return tools
}

/** Lỗi được trả lại cho model để nó tự sửa. log là dòng ghi vào Nhật ký. */
export function runTool(agentId: AgentId, tools: ToolSpec[], call: ToolCall, files: AgentFiles): { result: ToolResult; log: string } {
  const answer = (text: string, log: string, failed = false) => ({ result: { callId: call.id, text, failed }, log })
  try {
    if (!tools.some((tool) => tool.name === call.name)) throw new Error('Bạn không có công cụ này.')
    if (call.name === READ_DOCUMENT.name) {
      const { document } = ReadDocument.parse(call.input)
      return answer(files.document(agentId, document), `Đọc tài liệu ${document}`)
    }
    const input = EconomyInput.parse(call.input)
    return answer(economyReport(input), `Mô phỏng kinh tế ${input.days} ngày cho ${input.players.length} nhóm người chơi`)
  } catch (error) {
    const reason = error instanceof z.ZodError
      ? error.issues.slice(0, 5).map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ')
      : (error as Error).message
    return answer(`Lỗi: ${reason}`, `Công cụ báo lỗi: ${reason}`, true)
  }
}
