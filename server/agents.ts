import { lstatSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { AgentId } from '../shared/types'
import { ProviderError } from './llm/types'

export interface AgentProfile {
  id: AgentId
  name: string
  /** Mô tả ngắn, hiện trong Nhân sự AI và cho Quản lý chọn người giao việc. */
  role: string
  /** Được tạo file mới và đề xuất ghi đè, xoá trong workspace/. Agent nào cũng được đọc. */
  writes?: true
  /** Có thư mục riêng trong agents/ với vai-tro.md và tai-lieu/. */
  files?: {
    /** Các thư mục tài liệu được đọc. */
    reads: AgentId[]
    /** Độ dài tối đa của kết quả, tính bằng từ. */
    words: number
    /** Ngoại lệ cho quy tắc viết tiếng Việt, văn bản thuần. */
    format?: string
  }
}

export const AGENTS: AgentProfile[] = [
  { id: 'dev', name: 'Lập trình', writes: true, role: 'Viết code mẫu, gợi ý tối ưu shader, phân tích lỗi, đề xuất tính năng. Chưa chạy được code', files: { reads: ['dev', 'design'], words: 1200, format: 'Riêng code viết theo ngôn ngữ lập trình, giữ thụt dòng, đặt giữa hai dòng "--- code" và "--- hết code".' } },
  { id: 'marketing', name: 'Marketing', writes: true, role: 'Viết biến thể quảng cáo Việt, Anh, Trung theo GDD, soạn nội dung sự kiện', files: { reads: ['marketing', 'design'], words: 1200, format: 'Riêng các bản quảng cáo viết bằng đúng ngôn ngữ của bản đó.' } },
  { id: 'sales', name: 'Kinh doanh', role: 'Phân tích doanh thu, giá bán và cơ hội hợp tác', files: { reads: ['sales', 'design'], words: 900 } },
  { id: 'support', name: 'Support', role: 'Soạn câu trả lời ticket theo tài liệu game, phân loại mức độ, chuyển lỗi nghiêm trọng và hoàn tiền cho người thật, tóm tắt phản hồi', files: { reads: ['support', 'design'], words: 1500 } },
  { id: 'it', name: 'IT', role: 'Đọc nhật ký hệ thống, tìm nguyên nhân sự cố, đề xuất cách xử lý', files: { reads: ['it'], words: 900 } },
  { id: 'pm', name: 'Quản lý', role: 'Nhận lệnh, lập kế hoạch cho bạn duyệt, giao việc theo thứ tự, kiểm tra kết quả, báo cáo', files: { reads: ['pm', 'design'], words: 700 } },
  { id: 'design', name: 'Game Design', writes: true, role: 'Viết hội thoại NPC và nhiệm vụ phụ, soát GDD, mô phỏng kinh tế game', files: { reads: ['design'], words: 1200 } },
  { id: 'qa', name: 'QA', writes: true, role: 'Viết test case từ GDD và báo cáo bug, chưa chạy game', files: { reads: ['qa', 'design'], words: 1200 } },
  { id: 'art', name: 'Art', writes: true, role: 'Viết mô tả phong cách và prompt tạo asset 2D, texture nháp. Chưa tạo ảnh', files: { reads: ['art', 'design'], words: 1200, format: 'Riêng prompt tạo ảnh viết bằng tiếng Anh.' } },
  { id: 'liveops', name: 'Live Ops', role: 'Theo dõi retention, dấu hiệu gian lận, bất thường kinh tế game, gợi ý cấu hình sự kiện', files: { reads: ['liveops', 'design'], words: 900 } },
  { id: 'ua', name: 'UA', role: 'Phân tích ROAS, CPI của chiến dịch quảng cáo. Chỉ đề xuất bật, tắt', files: { reads: ['ua'], words: 700 } },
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

  /** Thế nào là đủ tốt. Agent tự rà theo bản này và Quản lý chấm theo bản này. */
  criteria(id: AgentId): string {
    return this.read(join(this.dir, id, 'tieu-chi.md'), `agents/${id}/tieu-chi.md`)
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
