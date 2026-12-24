import type { AgentId } from '../shared/types'
import type { Runner } from './runner'
import type { Store } from './store'

export const READ_ONLY: Record<AgentId, string[]> = {
  dev: ['Tìm nguyên nhân game thoát ở màn 12', 'Viết code mẫu cho điểm sức mỗi ngày', 'Gợi ý tối ưu shader quầng sáng đèn lồng', 'So sánh thời gian tải giữa hai bản thử'],
  marketing: ['Soạn 5 ý tưởng cho sự kiện Tết', 'Tổng hợp bình luận về sự kiện vừa rồi', 'Phân tích giờ người chơi vào game nhiều nhất'],
  sales: ['Viết báo cáo doanh thu tuần', 'So sánh gói nạp với ba game cùng loại', 'Phân tích tỉ lệ người chơi quay lại'],
  support: ['Soạn câu trả lời cho các ticket đang mở', 'Tổng hợp câu hỏi thường gặp', 'Phân loại góp ý của người chơi'],
  liveops: ['Kiểm tra retention và bất thường kinh tế game', 'Gợi ý cấu hình sự kiện hội đèn'],
  ua: ['Phân tích ROAS và CPI 7 ngày gần nhất'],
  pm: ['Lên kế hoạch hoàn thiện GDD chương 1', 'Chuẩn bị bản chơi thử nội bộ'],
  design: ['Kiểm tra tính nhất quán của GDD mẫu', 'Mô phỏng cân bằng kinh tế game 30 ngày', 'Viết nhiệm vụ phụ cho Chú Bảy'],
  qa: ['Viết test case cho mục Nhiệm vụ phụ', 'Viết test case cho mục Đền cổ'],
  art: ['Viết mô tả phong cách cho Làng Đèn Lồng', 'Viết prompt icon tre, giấy và kéo tốt', 'Viết prompt texture sàn gỗ xưởng đèn'],
  it: ['Đọc nhật ký máy chủ thử nghiệm', 'Kiểm tra dung lượng ổ đĩa', 'Phân tích thời gian phản hồi trong ngày'],
}

/** PM không có việc mẫu cần duyệt: các việc PM chia ra tự xin duyệt. */
export const NEEDS_APPROVAL: Record<Exclude<AgentId, 'pm'>, string> = {
  dev: 'Đưa bản cập nhật 1.4 lên cửa hàng',
  marketing: 'Viết 3 biến thể quảng cáo Việt, Anh, Trung cho Làng Đèn Lồng',
  sales: 'Giảm giá gói nạp cuối tuần 20%',
  support: 'Hoàn tiền 3 người chơi bị trừ tiền hai lần',
  liveops: 'Đăng thông báo mở sự kiện hội đèn',
  ua: 'Đề xuất bật, tắt chiến dịch tuần này',
  design: 'Đăng thông báo về cốt truyện chương 2',
  qa: 'Tạo 5 tài khoản thử nghiệm',
  art: 'Mua bộ cọ vẽ và font chữ có bản quyền',
  it: 'Đổi mật khẩu tài khoản quản trị máy chủ',
}

/** Đủ chừng này việc chờ duyệt thì không tự tạo thêm, để hàng chờ không bị ngập. */
const MAX_PENDING = 4
const pick = <T>(items: T[]) => items[Math.floor(Math.random() * items.length)]!

/** Vài việc ban đầu để lần mở đầu tiên không trống. */
export function seedDemo(store: Store, runner: Runner) {
  if (store.snapshot({ simulated: true, provider: '', model: '' }, 0, false).tasks.length) return
  for (const agentId of ['marketing', 'dev'] as const) {
    runner.assign({ agentId, title: NEEDS_APPROVAL[agentId], detail: '', group: null, demo: true })
  }
  for (const agentId of ['sales', 'design'] as const) {
    runner.assign({ agentId, title: READ_ONLY[agentId][0]!, detail: '', group: null, demo: true })
  }
}

/** Mỗi 8 đến 15 giây cho một agent rảnh nhận việc, họp hoặc nghỉ. Chỉ chạy khi có người đang xem. */
export function startSimulator(store: Store, runner: Runner, watching: () => boolean): () => void {
  let timer: NodeJS.Timeout
  const next = () => {
    timer = setTimeout(() => {
      if (watching()) step(store, runner)
      next()
    }, 8000 + Math.random() * 7000)
  }
  next()
  return () => clearTimeout(timer)
}

export function step(store: Store, runner: Runner) {
  // Agent đang chờ duyệt và PM đang chờ các agent khác thì không nhận thêm việc mẫu.
  const free = store.agents().filter((agent) => agent.status !== 'working' && agent.status !== 'waiting' && !(agent.id === 'pm' && agent.status === 'meeting' && agent.currentTaskId !== null))
  if (!free.length) return
  const agent = pick(free)
  // Việc mẫu bị lỗi thì tự chạy lại, để việc lỗi không dồn mãi.
  if (agent.status === 'error' && agent.currentTaskId !== null && store.task(agent.currentTaskId)?.demo) {
    runner.retry(agent.currentTaskId)
    return
  }
  const roll = Math.random()
  if (roll < 0.2 && agent.status !== 'meeting') {
    store.setMood(agent.id, 'meeting')
    store.log('task', 'Vào phòng họp', agent.id)
  } else if (roll < 0.35 && agent.status !== 'idle') {
    store.setMood(agent.id, 'idle')
  } else if ((['awaiting', 'running', 'queued'] as const).reduce((total, status) => total + store.tasksWith(status).length, 0) < MAX_PENDING) {
    // Việc đang làm cũng sẽ vào hàng chờ, nên tính luôn.
    const askApproval = Math.random() < 0.3
    const title = askApproval && agent.id !== 'pm' ? NEEDS_APPROVAL[agent.id] : pick(READ_ONLY[agent.id])
    runner.assign({ agentId: agent.id, title, detail: '', group: null, demo: true })
  }
}
