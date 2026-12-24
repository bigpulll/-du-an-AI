import { lstatSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { AgentId } from '../shared/types'
import { ProviderError } from './llm/types'

export interface AgentProfile {
  id: AgentId
  name: string
  /** Mô tả ngắn, hiện trong Nhân sự AI và cho PM chọn người giao việc. */
  role: string
  /** Có thư mục riêng trong agents/ với vai-tro.md và tai-lieu/. */
  files?: {
    /** Các thư mục tài liệu được đọc. */
    reads: AgentId[]
    /** Độ dài tối đa của kết quả, tính bằng từ. */
    words: number
  }
}

export const AGENTS: AgentProfile[] = [
  { id: 'dev', name: 'Phát triển game', role: 'Phân tích lỗi, soạn đề xuất tính năng và ghi chú cập nhật game' },
  { id: 'marketing', name: 'Marketing', role: 'Soạn nội dung quảng bá, phân tích chiến dịch và đề xuất ngân sách' },
  { id: 'sales', name: 'Kinh doanh', role: 'Phân tích doanh thu, giá bán và cơ hội hợp tác' },
  { id: 'support', name: 'CSKH', role: 'Tổng hợp góp ý, soạn câu trả lời cho người chơi' },
  { id: 'it', name: 'IT', role: 'Đọc nhật ký hệ thống, tìm nguyên nhân sự cố, đề xuất cách xử lý' },
  { id: 'pm', name: 'PM', role: 'Chia mục tiêu thành việc nhỏ, giao đúng agent, tổng hợp báo cáo', files: { reads: ['pm', 'design'], words: 700 } },
  { id: 'design', name: 'Game Design', role: 'Viết hội thoại NPC và nhiệm vụ phụ, soát GDD, mô phỏng kinh tế game', files: { reads: ['design'], words: 1200 } },
  { id: 'qa', name: 'QA', role: 'Viết test case từ GDD và báo cáo bug, chưa chạy game', files: { reads: ['qa', 'design'], words: 1200 } },
]

export const profileOf = (id: AgentId) => AGENTS.find((agent) => agent.id === id)!

const AGENTS_DIR = fileURLToPath(new URL('../agents', import.meta.url))
const MAX_BYTES = 60_000

/** Tệp vai trò và tài liệu. Đọc lại mỗi lần dùng, nên sửa tệp là có hiệu lực từ việc sau. */
export class AgentFiles {
  constructor(private readonly dir = AGENTS_DIR) {}

  role(id: AgentId): string {
    return this.read(join(this.dir, id, 'vai-tro.md'), `agents/${id}/vai-tro.md`)
  }

  /** Mã tài liệu có dạng design/gdd-mau.md. */
  list(id: AgentId): string[] {
    return (profileOf(id).files?.reads ?? []).flatMap((owner) => {
      const folder = join(this.dir, owner, 'tai-lieu')
      let names: string[]
      try {
        names = readdirSync(folder).sort()
      } catch {
        return []
      }
      // lstat: bỏ qua liên kết tượng trưng, để tài liệu không trỏ ra ngoài thư mục này.
      return names.filter((name) => /\.(md|txt)$/i.test(name) && lstatSync(join(folder, name)).isFile()).map((name) => `${owner}/${name}`)
    })
  }

  /** Chỉ mở được đúng tên có trong danh sách, nên model không đọc được tệp nào khác trên máy. */
  document(id: AgentId, document: string): string {
    if (!this.list(id).includes(document)) throw new Error(`Không có tài liệu "${document}" trong phần bạn được đọc.`)
    const [owner, name] = document.split('/') as [string, string]
    return this.read(join(this.dir, owner, 'tai-lieu', name), document)
  }

  private read(path: string, label: string): string {
    let text: string
    try {
      text = readFileSync(path, 'utf8').trim()
    } catch {
      throw new ProviderError(`Không đọc được ${label}.`, { maybeBilled: false, retryable: false })
    }
    if (Buffer.byteLength(text) > MAX_BYTES) {
      throw new ProviderError(`${label} dài quá ${MAX_BYTES / 1000} KB. Hãy tách thành nhiều tệp nhỏ hơn.`, { maybeBilled: false, retryable: false })
    }
    return text
  }
}
