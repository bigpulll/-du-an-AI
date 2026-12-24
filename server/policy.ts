import type { AgentId, Group } from '../shared/types'

/**
 * Lớp chặn thứ hai, độc lập với model. Cố ý bắt rộng: việc chỉ nhắc tới tiền hay
 * quảng cáo cũng phải chờ duyệt, vì bỏ sót nguy hiểm hơn hỏi thừa.
 */
const RULES: [Exclude<Group, 'none' | 'unsure'>, string[]][] = [
  ['release', ['phát hành', 'cửa hàng ứng dụng', 'lên cửa hàng', 'app store', 'google play', 'máy chủ thật', 'cập nhật máy chủ', 'đăng thông báo', 'đăng bài', 'phat hanh', 'len cua hang', 'may chu that', 'dang thong bao']],
  ['ads', ['quảng cáo', 'chiến dịch', 'quang cao', 'chien dich', 'facebook ads', 'google ads']],
  ['accounts', ['tài khoản', 'mật khẩu', 'phân quyền', 'cấp quyền', 'đổi quyền', 'khoá người chơi', 'khóa người chơi', 'tai khoan', 'mat khau', 'cap quyen']],
  ['money', ['tiền', 'thanh toán', 'giá bán', 'đổi giá', 'giảm giá', 'tăng giá', 'ngân sách', 'hạn mức', 'mua', 'chuyển khoản', 'chi trả', 'hoan tien', 'thanh toan', 'ngan sach', 'han muc', 'giam gia', 'doi gia', 'usd', 'vnd']],
]

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** Ranh giới từ theo Unicode, vì \b của JavaScript không hiểu chữ có dấu. */
function words(list: string[]) {
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${list.map((word) => escape(word.normalize('NFC'))).join('|')})(?![\\p{L}\\p{N}])`, 'iu')
}
const PATTERNS = RULES.map(([group, list]) => [group, words(list)] as const)

/**
 * Tổng giám đốc đã đồng ý: riêng Game Design và QA, từ về tiền không tính khi đang nói về tiền trong game.
 * Có dấu hiệu tiền thật thì vẫn chặn. Ba nhóm còn lại không đổi.
 */
const GAME_MONEY_AGENTS: AgentId[] = ['design', 'qa']
const GAME_CONTEXT = words(['trong game', 'kinh tế game', 'gdd', 'npc', 'nhiệm vụ phụ', 'người chơi mới', 'vàng', 'xu', 'test case'])
const REAL_MONEY = words([
  'tiền thật', 'hoàn tiền', 'nạp tiền', 'nạp', 'gói nạp', 'thanh toán', 'chuyển khoản', 'chi trả', 'chi phí', 'ngân sách', 'hạn mức', 'doanh thu',
  'dịch vụ', 'bản quyền', 'thuê', 'usd', 'vnd', 'vnđ', 'đồng', 'hoan tien', 'thanh toan', 'ngan sach', 'han muc',
])
const CURRENCY = /[$€₫]|\d\s*(?:đ|k|tr|triệu|nghìn)(?![\p{L}\p{N}])/iu

/** Bỏ trống agentId thì dùng bộ lọc rộng nhất. */
export function classify(text: string, agentId?: AgentId): Group {
  const normal = text.normalize('NFC')
  const group = PATTERNS.find(([, pattern]) => pattern.test(normal))?.[0] ?? 'none'
  if (group !== 'money' || !agentId || !GAME_MONEY_AGENTS.includes(agentId)) return group
  const inGame = GAME_CONTEXT.test(normal) && !REAL_MONEY.test(normal) && !CURRENCY.test(normal)
  return inGame ? 'none' : 'money'
}
