import { z } from 'zod'
import type { AgentId, LogType } from '../shared/types'
import { type AgentFiles, profileOf } from './agents'
import { EconomyInput, economyReport } from './economy'
import type { ToolCall, ToolResult, ToolSpec } from './llm/types'
import type { FileTools } from './mcp/client'
import { hasHidden } from './insight/privacy'
import { READ_TOOLS, WRITE_TOOLS } from './mcp/names'
import { type Change, splitPath } from './workspace'

const ReadDocument = z.object({ document: z.string().describe('Mã tài liệu, đúng như trong danh sách, ví dụ design/gdd-mau.md') })

const READ_DOCUMENT: ToolSpec = {
  name: 'read_document',
  description: 'Đọc toàn bộ một tài liệu trong danh sách tài liệu bạn được đọc. Cần nhiều tài liệu thì gọi nhiều lần trong cùng một lượt.',
  input: z.toJSONSchema(ReadDocument),
}
const SIMULATE_ECONOMY: ToolSpec = {
  name: 'simulate_economy',
  description: 'Mô phỏng vàng của từng nhóm người chơi theo ngày. Trả về vàng kiếm được, đã tiêu, còn dư và ngày mua được từng món. Muốn so nhiều phương án thì gọi nhiều lần trong cùng một lượt.',
  input: z.toJSONSchema(EconomyInput),
}

const HandOff = z.object({
  ticket: z.string().max(24).describe('Mã ticket, ví dụ T-0012'),
  reason: z.string().trim().min(1).max(200).describe('Vì sao cần người thật, một câu ngắn'),
})
const HAND_OFF: ToolSpec = {
  name: 'hand_off_ticket',
  description: 'Chuyển thêm một ticket cho người thật khi bạn thấy nó nghiêm trọng hoặc liên quan tới tiền mà mã chưa bắt được. Không bỏ hay hạ mức được ticket đã chuyển. Có nhiều ticket thì gọi nhiều lần trong cùng một lượt.',
  input: z.toJSONSchema(HandOff),
}

const READERS = new Set<string>(Object.values(READ_TOOLS))
const WRITERS = new Set<string>(Object.values(WRITE_TOOLS))

/**
 * fileTools là công cụ lấy từ MCP server file. Chỉ nhận đúng tên đã biết: công cụ lạ,
 * hoặc công cụ ghi với agent không có quyền, thì không bao giờ tới tay model.
 */
export function toolsFor(agentId: AgentId, files: AgentFiles, fileTools: ToolSpec[] = []): ToolSpec[] {
  const tools: ToolSpec[] = []
  if (files.list(agentId).length) tools.push(READ_DOCUMENT)
  if (agentId === 'design') tools.push(SIMULATE_ECONOMY)
  if (agentId === 'support') tools.push(HAND_OFF)
  const { writes } = profileOf(agentId)
  return [...tools, ...fileTools.filter(({ name }) => READERS.has(name) || (writes && WRITERS.has(name)))]
}

export interface Outcome {
  result: ToolResult
  log: string
  logType: LogType
  /** Đề xuất ghi đè hoặc xoá, để đưa vào Chờ duyệt. */
  change?: Change
  /** File mới vừa tạo. */
  created?: string
}

const FILE_LOG: Record<string, string> = {
  [READ_TOOLS.list]: 'Liệt kê file', [READ_TOOLS.read]: 'Đọc file', [WRITE_TOOLS.create]: 'Tạo file mới',
  [WRITE_TOOLS.overwrite]: 'Đề xuất ghi đè file', [WRITE_TOOLS.remove]: 'Đề xuất xoá file',
}

/** Lỗi được trả lại cho model để nó tự sửa. log là dòng ghi vào Nhật ký. */
export async function runTool(agentId: AgentId, tools: ToolSpec[], call: ToolCall, files: AgentFiles, fileTools: FileTools | null = null, handOff?: (ticket: string, reason: string) => string): Promise<Outcome> {
  const answer = (text: string, log: string, failed = false, logType: LogType = 'task') => ({ result: { callId: call.id, text, failed }, log, logType })
  try {
    if (!tools.some((tool) => tool.name === call.name)) throw new Error('Bạn không có công cụ này.')
    if (call.name === READ_DOCUMENT.name) {
      const { document } = ReadDocument.parse(call.input)
      return answer(files.document(agentId, document), `Đọc tài liệu ${document}`)
    }
    if (call.name === SIMULATE_ECONOMY.name) {
      const input = EconomyInput.parse(call.input)
      return answer(economyReport(input), `Mô phỏng kinh tế ${input.days} ngày cho ${input.players.length} nhóm người chơi`)
    }
    if (call.name === HAND_OFF.name) {
      if (!handOff) throw new Error('Chưa có dữ liệu ticket.')
      const { ticket, reason } = HandOff.parse(call.input)
      return answer(handOff(ticket, reason), `Đề nghị chuyển ticket ${ticket} cho người thật`)
    }
    if (!fileTools) throw new Error('Công cụ file chưa được bật.')
    const { text, failed, change } = await fileTools.call(call.name, call.input)
    const { path, folder } = (call.input ?? {}) as { path?: unknown; folder?: unknown }
    const target = change?.path ?? String(path ?? folder ?? '').replace(/\p{C}/gu, '?').slice(0, 200)
    const action = FILE_LOG[call.name]!
    // Agent chỉ thấy bản đã ẩn. Ghi lại bản đó là xoá mất thông tin thật trong file.
    if (change?.after && hasHidden(change.after) && !hasHidden(change.before)) {
      return answer(`Lỗi: File "${target}" có thông tin cá nhân đã được ẩn khi gửi cho bạn, nên không ghi đè được. Hãy ghi phần cần đổi vào kết quả để người thật tự sửa.`, `Không thực hiện được: ${action.toLowerCase()} "${target}". File có thông tin cá nhân đã ẩn`, true, 'file')
    }
    // Lời khuyên cho model ở sau câu đầu không cần vào Nhật ký.
    if (failed) return answer(`Lỗi: ${text}`, `Không thực hiện được: ${action.toLowerCase()} "${target}". ${text.split('. Chỉ dùng')[0]}`, true, 'file')
    return { ...answer(text, `${action}${target && ` workspace/${target}`}`, false, 'file'), ...(change && { change }), ...(call.name === WRITE_TOOLS.create && { created: splitPath(target).join('/') }) }
  } catch (error) {
    const reason = error instanceof z.ZodError
      ? error.issues.slice(0, 5).map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ')
      : (error as Error).message
    return answer(`Lỗi: ${reason}`, `Công cụ báo lỗi: ${reason}`, true)
  }
}
