import { useEffect, useMemo, useState } from 'react'
import type { AgentStatus } from '../../shared/types'
import { type Live, useLive } from '../lib/live'
import { inOffice, type OfficeAgent } from './agents'

/** Bản xem thử tĩnh không có backend: chạy với VITE_DEMO=1 để dùng dữ liệu mẫu ngay trong trình duyệt. */
export const DEMO = import.meta.env.VITE_DEMO === '1'

type DemoAgent = Pick<OfficeAgent, 'id' | 'name' | 'role'> & { tasks: string[]; approval: string }

const DEMO_AGENTS: DemoAgent[] = DEMO ? [
  { id: 'dev', name: 'Lập trình', role: 'Viết code mẫu, gợi ý tối ưu shader', tasks: ['Tìm nguyên nhân game thoát ở màn 12', 'Gợi ý tối ưu shader đèn lồng'], approval: 'Đưa bản cập nhật 1.4 lên cửa hàng' },
  { id: 'marketing', name: 'Marketing', role: 'Viết biến thể quảng cáo Việt, Anh, Trung', tasks: ['Soạn 5 ý tưởng cho sự kiện Tết', 'Tổng hợp bình luận về sự kiện'], approval: 'Tăng ngân sách quảng cáo lên 5.000.000 đ' },
  { id: 'sales', name: 'Kinh doanh', role: 'Phân tích doanh thu và giá bán', tasks: ['Viết báo cáo doanh thu tuần', 'So sánh gói nạp với game cùng loại'], approval: 'Giảm giá gói nạp cuối tuần 20%' },
  { id: 'support', name: 'Support', role: 'Soạn câu trả lời ticket, chuyển lỗi nghiêm trọng cho người thật', tasks: ['Soạn câu trả lời cho ticket đang mở', 'Phân loại góp ý của người chơi'], approval: 'Hoàn tiền 3 người chơi bị trừ hai lần' },
  { id: 'it', name: 'IT', role: 'Đọc nhật ký hệ thống, tìm nguyên nhân sự cố', tasks: ['Đọc nhật ký máy chủ thử nghiệm', 'Kiểm tra dung lượng ổ đĩa'], approval: 'Đổi mật khẩu tài khoản quản trị' },
  { id: 'pm', name: 'PM', role: 'Chia mục tiêu thành việc nhỏ, tổng hợp báo cáo', tasks: ['Chia mục tiêu tháng thành việc nhỏ', 'Tổng hợp báo cáo tuần'], approval: 'Dời ngày phát hành bản 1.5' },
  { id: 'design', name: 'Game Design', role: 'Viết hội thoại, nhiệm vụ, kiểm tra GDD', tasks: ['Viết hội thoại cho thợ rèn', 'Mô phỏng kinh tế 30 ngày'], approval: 'Đổi giá vật phẩm trong cửa hàng' },
  { id: 'qa', name: 'QA', role: 'Sinh test case, viết báo cáo bug', tasks: ['Sinh test case từ GDD', 'Viết báo cáo bug màn 12'], approval: 'Khoá 2 tài khoản thử nghiệm' },
  { id: 'art', name: 'Art', role: 'Viết mô tả phong cách, prompt asset nháp', tasks: ['Viết prompt icon vật phẩm', 'Viết mô tả phong cách làng'], approval: 'Mua font chữ có bản quyền' },
  { id: 'liveops', name: 'Live Ops', role: 'Theo dõi retention, gian lận, kinh tế game', tasks: ['Kiểm tra retention tuần này', 'Gợi ý cấu hình sự kiện hội đèn'], approval: 'Đăng thông báo mở sự kiện' },
  { id: 'ua', name: 'UA', role: 'Phân tích ROAS, CPI, đề xuất bật, tắt chiến dịch', tasks: ['Phân tích ROAS và CPI 7 ngày'], approval: 'Đề xuất tắt một chiến dịch' },
] : []

const START: AgentStatus[] = ['working', 'waiting', 'idle', 'meeting', 'error', 'meeting', 'working', 'idle', 'working', 'working', 'idle']
const STATUSES: AgentStatus[] = ['working', 'working', 'idle', 'meeting', 'waiting', 'error']
const pick = <T>(items: T[]) => items[Math.floor(Math.random() * items.length)]

function demoState({ tasks, approval, ...agent }: DemoAgent, status: AgentStatus): OfficeAgent {
  const task = status === 'waiting' ? approval : status === 'working' || status === 'error' ? pick(tasks) : null
  return { ...agent, permission: 'Chỉ đọc', status, currentTask: task, currentTaskId: null, costToday: 0, pendingTasks: [] }
}

/** Mỗi 8 đến 15 giây đổi trạng thái của một agent. */
function useDemo(): { agents: OfficeAgent[]; link: Live['link'] } {
  const [agents, setAgents] = useState(() => DEMO_AGENTS.map((agent, i) => demoState(agent, START[i])))
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const next = () => {
      timer = setTimeout(() => {
        const changed = Math.floor(Math.random() * DEMO_AGENTS.length)
        setAgents((now) => now.map((agent, i) => (i === changed
          ? demoState(DEMO_AGENTS[i], pick(STATUSES.filter((status) => status !== agent.status)))
          : agent)))
        next()
      }, 8000 + Math.random() * 7000)
    }
    next()
    return () => clearTimeout(timer)
  }, [])
  return { agents, link: 'live' }
}

function useBackend() {
  const { data, link } = useLive()
  const agents = useMemo(() => inOffice(data?.agents ?? [], data?.approvals ?? []), [data])
  return { agents, link }
}

export const useOffice = DEMO ? useDemo : useBackend
