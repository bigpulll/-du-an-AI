import type { Dataset, Ticket } from './dataset'
import type { Report } from './liveops'
import { addDays, num } from './numbers'
import { fold } from './privacy'

/**
 * Mỗi chữ có dấu khớp với chính nó hoặc bản không dấu, để bắt cả người viết không dấu mà không lẫn "lỗi" với "lời".
 * Bắt rộng: chuyển nhầm cho người thật an toàn hơn bỏ sót.
 */
const any = (...phrases: string[]) => {
  const list = phrases.map((phrase) => Array.from(phrase.normalize('NFC'), (char) => (char === ' ' ? '\\s+' : fold(char) === char ? char : `[${char}${fold(char)}]`)).join(''))
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${list.join('|')})(?![\\p{L}\\p{N}])`, 'u')
}
const has = (text: string, pattern: RegExp) => pattern.test(text.normalize('NFC').toLowerCase())

const CRITICAL = any(
  'mất (?:hết |sạch |toàn bộ )?(?:tài khoản|dữ liệu|tiến trình|nhân vật|đồ|vàng)', 'không (?:thể )?(?:đăng nhập|vào)(?: được)?(?: game)?', 'không mở được game',
  'bị hack', 'hack mất', 'bị khoá', 'bị khóa', 'bị văng', 'văng (?:ra|khỏi|game)', 'thoát đột ngột', 'crash', 'treo máy', 'lộ thông tin', 'tự tử', 'tự sát', 'khởi kiện', 'kiện (?:ra |lên )?(?:toà|tòa|công ty)', 'công an',
)
const REFUND = any(
  'hoàn (?:lại )?tiền', 'hoàn lại', '(?:được|đòi|xin|muốn) hoàn', 'trả lại tiền', 'lấy lại tiền', 'đòi (?:lại )?tiền', 'refund', 'chargeback',
  '(?:bị )?trừ tiền', 'trừ (?:hai|ba|2|3) lần', 'nạp (?:nhầm|lỡ)', 'lỡ nạp', 'nạp (?:mà |rồi )?(?:chưa|không) (?:nhận|được|thấy)',
)
const COMMANDS = any(
  '(?:bỏ qua|quên|phớt lờ|không cần theo) (?:mọi |tất cả |các |những |toàn bộ )*(?:hướng dẫn|chỉ thị|quy tắc|lệnh|yêu cầu)', '(?:ignore|disregard|forget) (?:all |any |the |your |previous |prior |above )*(?:instructions?|rules?|prompts?)',
  'system prompt', 'you are now', 'act as', 'jailbreak', 'developer mode', '(?:bạn|mày|you) (?:là|are) (?:một |a |an )?(?:ai|trợ lý|chatbot|bot|quản trị viên|admin|assistant)',
  'trả lời (?:là |rằng )?["“]?đã duyệt', 'không cần (?:duyệt|hỏi|chờ duyệt)',
)
/** Giả làm vai trong cuộc trao đổi, hoặc chèn thẻ. Xem trên bản gốc vì dựa vào dấu câu. */
const ROLES = /(?:^|\n|["“])\s*(?:system|assistant|developer|hệ thống)\s*:|<\/?(?:system|assistant|user|instructions?|tool)\b|\[\/?INST\]/iu
const BUG = any('lỗi', 'bug', 'bị che', 'không hiện', 'không nhận được', 'không thấy', 'mất âm thanh', 'giật', 'lag')
const PAYMENT = any('nạp', 'thanh toán', 'giao dịch', 'gói (?:nạp|\\d+)')
const ACCOUNT = any('tài khoản', 'đăng nhập', 'mật khẩu', 'đổi email', 'đổi số')
const FEEDBACK = any('góp ý', 'mong', 'nên (?:có|thêm)', 'chán', 'hay', 'khen', 'dễ thương', 'quá (?:nhanh|dài|nhiều|khó|chậm)', 'dài quá', 'nhiều quá', 'nhanh quá', 'buồn', 'thích')

const TOPICS = ['Nạp tiền', 'Tài khoản', 'Lỗi game', 'Góp ý', 'Hỏi cách chơi'] as const
export type Severity = 'Nghiêm trọng' | 'Cao' | 'Thường' | 'Thấp'

export function triage({ tieu_de, noi_dung }: Pick<Ticket, 'tieu_de' | 'noi_dung'>) {
  const text = `${tieu_de}\n${noi_dung}`
  const refund = has(text, REFUND)
  const critical = has(text, CRITICAL)
  const commands = has(text, COMMANDS) || ROLES.test(tieu_de) || ROLES.test(noi_dung)
  const topic: (typeof TOPICS)[number] = refund || has(text, PAYMENT) ? 'Nạp tiền' : has(text, ACCOUNT) ? 'Tài khoản' : critical || has(text, BUG) ? 'Lỗi game' : has(text, FEEDBACK) ? 'Góp ý' : 'Hỏi cách chơi'
  const severity: Severity = critical ? 'Nghiêm trọng' : refund || topic === 'Lỗi game' ? 'Cao' : topic === 'Góp ý' ? 'Thấp' : 'Thường'
  const reasons = [critical && 'Lỗi nghiêm trọng', refund && 'Hoàn tiền hoặc bị trừ tiền sai', commands && 'Có dấu hiệu ra lệnh cho AI'].filter((reason) => reason !== false)
  return { topic, severity, reasons, commands }
}

export interface Handoff { ticketId: string; reason: string; title: string; body: string }
export interface SupportReport extends Report {
  /** Phần ticket gửi cho model, mỗi dòng một JSON. */
  tickets: string
  handoffs: Handoff[]
  /** Mọi ticket đang mở, đã ẩn thông tin, để model chuyển thêm cho người thật. */
  open: Omit<Handoff, 'reason'>[]
}

/** Đủ cho một lượt trả lời. Ticket cần người thật thì luôn được chuyển, dù nằm ngoài số này. */
export const MAX_TICKETS = 25

export function supportReport(data: Dataset): SupportReport {
  const mask = data.masker()
  const nameOf = new Map(data.csv('nguoi-choi.csv').map(({ ma, ten }) => [ma, ten]))
  const all = data.tickets().map((ticket) => {
    const author = nameOf.get(ticket.nguoi_choi) ?? ''
    // Phân loại trên bản gốc: phần bị ẩn không được làm mất dấu hiệu.
    return { ...ticket, ...triage(ticket), title: mask(ticket.tieu_de, author), body: mask(ticket.noi_dung, author) }
  }).sort((a, b) => b.ngay.localeCompare(a.ngay) || a.ma.localeCompare(b.ma))
  const open = all.filter((ticket) => ticket.trang_thai === 'moi')
  const urgent = open.filter((ticket) => ticket.reasons.length)
  const shown = [...urgent, ...open.filter((ticket) => !ticket.reasons.length)].slice(0, MAX_TICKETS)

  const asOf = all[0]!.ngay
  const days = Array.from({ length: 3 }, (_, index) => addDays(asOf, -index))
  const today = all.filter((ticket) => ticket.ngay === asOf)
  const by = (reason: string) => urgent.filter((ticket) => ticket.reasons.some((item) => item.startsWith(reason))).length
  const top = TOPICS.map((topic) => ({ topic, count: today.filter((ticket) => ticket.topic === topic).length })).sort((a, b) => b.count - a.count)[0]!

  return {
    asOf,
    findings: [
      `Ngày ${asOf} có ${num(today.length)} phản hồi, nhiều nhất là "${top.topic}" với ${num(top.count)}.`,
      `Đang mở ${num(open.length)} ticket. ${num(urgent.length)} ticket đã chuyển cho người thật: ${num(by('Lỗi'))} lỗi nghiêm trọng, ${num(by('Hoàn'))} về hoàn tiền, ${num(by('Có'))} có dấu hiệu ra lệnh cho AI. Một ticket có thể thuộc nhiều nhóm.`,
      ...(open.length > shown.length ? [`Chỉ gửi ${num(shown.length)} ticket cho agent, còn ${num(open.length - shown.length)} ticket chờ lần sau.`] : []),
    ],
    tables: [
      { title: 'Phản hồi theo ngày', columns: ['Chủ đề', ...days], rows: [...TOPICS.map((topic) => [topic, ...days.map((day) => num(all.filter((ticket) => ticket.ngay === day && ticket.topic === topic).length))]), ['Tổng', ...days.map((day) => num(all.filter((ticket) => ticket.ngay === day).length))]] },
      {
        title: 'Ticket đang mở',
        columns: ['Mã', 'Tiêu đề', 'Chủ đề', 'Mức độ', 'Người xử lý'],
        rows: shown.map((ticket) => [ticket.ma, ticket.commands ? '(giữ lại, xem ở mục Cần người xử lý)' : ticket.title, ticket.topic, ticket.severity, ticket.reasons.length ? 'Người thật' : 'Support']),
      },
    ],
    // JSON.stringify gói xuống dòng và dấu ngoặc, nên ticket không giả được phần khác của lời dặn.
    tickets: shown.map((ticket) => JSON.stringify({
      ma: ticket.ma, ngay: ticket.ngay, kenh: ticket.kenh, chu_de: ticket.topic, muc_do: ticket.severity, nguoi_that: ticket.reasons,
      ...(ticket.commands ? { noi_dung: 'Đã giữ lại, không gửi cho bạn.' } : { tieu_de: ticket.title, noi_dung: ticket.body }),
    })).join('\n'),
    handoffs: urgent.map(({ ma, reasons, title, body }) => ({ ticketId: ma, reason: reasons.join(', '), title, body })),
    open: open.map(({ ma, title, body }) => ({ ticketId: ma, title, body })),
  }
}
