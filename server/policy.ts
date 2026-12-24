import type { Group } from '../shared/types'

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
const PATTERNS = RULES.map(([group, words]) => [
  group,
  // Ranh giới từ theo Unicode, vì \b của JavaScript không hiểu chữ có dấu.
  new RegExp(`(?<![\\p{L}\\p{N}])(?:${words.map((word) => escape(word.normalize('NFC'))).join('|')})(?![\\p{L}\\p{N}])`, 'iu'),
] as const)

export function classify(text: string): Group {
  const normal = text.normalize('NFC')
  return PATTERNS.find(([, pattern]) => pattern.test(normal))?.[0] ?? 'none'
}
