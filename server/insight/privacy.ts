export const HIDDEN = { email: '[email đã ẩn]', phone: '[số điện thoại đã ẩn]', payment: '[mã giao dịch đã ẩn]', name: '[tên đã ẩn]' } as const
const LABELS = Object.values(HIDDEN)
export const hasHidden = (text: string) => LABELS.some((label) => text.includes(label))

const EMAIL = /[\p{L}\p{N}._%+-]+(?:@|\s*[([](?:at|a còng)[)\]]\s*)[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/giu
/** Tiền tố hay gặp của MoMo, VNPAY, ZaloPay, Google Play, App Store và mã nội bộ. */
const PAYMENT = /(?<![\p{L}\p{N}])(?:GD|GPA|MOMO|VNP|VNPAY|ZLP|ZALOPAY|TXN|FT)[-._#\s]?\d[\dA-Z._-]{3,}[\dA-Z]/giu
/** Mã lạ nhưng người viết đã nói rõ đó là mã giao dịch. Phải có chữ số, để không ẩn câu chữ thường. */
const NAMED_PAYMENT = /((?:mã|ma)\s+(?:giao dịch|giao dich|gd|đơn hàng|don hang|đơn|don)(?:\s+(?:là|la|số|so))?\s*[:#]?\s*)(?=[\p{L}-]*\d)[\p{L}\p{N}][\p{L}\p{N}.-]{3,}[\p{L}\p{N}]/giu
const DATE = String.raw`(?!(?:0[1-9]|[12]\d|3[01])[-. ](?:0[1-9]|1[0-2])[-. ](?:19|20)\d\d(?!\d))`
/** Số Việt Nam 10 hoặc 11 chữ số, và số quốc tế có dấu cộng. Cho phép dấu cách, chấm, gạch và ngoặc ở giữa. */
const PHONE = new RegExp(String.raw`(?<![\d.,])(?:${DATE}\(?0|84)(?:[\s().-]{0,2}\d){9,10}(?!\d)|\+\d(?:[\s().-]{0,2}\d){7,13}(?!\d)`, 'g')
/** 84.000.000.000 là số tiền, không phải số điện thoại. */
const GROUPED = /^\d{1,3}(?:\.\d{3})+$/

/** Lọc theo khuôn mẫu, dùng cho mọi nội dung gửi tới model. */
export function maskPatterns(text: string): string {
  return text
    .replace(EMAIL, HIDDEN.email)
    .replace(PAYMENT, HIDDEN.payment)
    .replace(NAMED_PAYMENT, `$1${HIDDEN.payment}`)
    .replace(PHONE, (match) => (GROUPED.test(match) ? match : HIDDEN.phone))
}

/** Bỏ dấu và viết thường mà giữ nguyên độ dài, để vị trí tìm được khớp với bản gốc. */
export const fold = (text: string) => Array.from({ length: text.length }, (_, index) => {
  const char = text[index]!
  const plain = (char === 'đ' || char === 'Đ' ? 'd' : char.normalize('NFD').replace(/\p{M}/gu, '')).toLowerCase()
  return plain.length === 1 ? plain : char
}).join('')

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const listOf = (names: string[]) => names.map((name) => escape(fold(name.normalize('NFC')).trim()).replace(/\s+/g, '\\s+')).sort((a, b) => b.length - a.length)

function hideMatches(text: string, pattern: RegExp): string {
  const folded = fold(text)
  let result = ''
  let end = 0
  for (const match of folded.matchAll(pattern)) {
    result += text.slice(end, match.index) + HIDDEN.name
    end = match.index + match[0].length
  }
  return result + text.slice(end)
}

/** "Tôi là Trần Văn A", "tên em là Lan": bắt cả người không có trong danh sách. */
const SELF = /((?:^|[^\p{L}])(?:(?:[Tt]ên|[Tt]en)(?:\s+(?:tôi|toi|em|mình|minh|anh|chị|chi|con))?(?:\s+(?:là|la))?|(?:[Tt]ôi|[Ee]m|[Mm]ình|[Tt]oi|[Mm]inh)(?:\s+(?:là|la|tên|ten)){1,2})\s*:?\s+)(\p{Lu}[\p{L}]*(?:\s+\p{Lu}[\p{L}]*){0,4})/gu

/**
 * Ẩn mọi thông tin cá nhân. names là họ tên đầy đủ đã biết, tìm cả bản không dấu.
 * author là người viết: riêng nội dung của họ thì ẩn cả khi chỉ xưng tên gọi.
 */
export function createMasker(names: string[]) {
  const known = listOf(names.filter((name) => name.trim().includes(' ')))
  const pattern = known.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${known.join('|')})(?![\\p{L}\\p{N}])`, 'gu') : null
  return (raw: string, author?: string): string => {
    let text = maskPatterns(raw.normalize('NFC'))
    if (pattern) text = hideMatches(text, pattern)
    if (author === undefined) return text
    text = text.replace(SELF, `$1${HIDDEN.name}`)
    const own = author.normalize('NFC').trim().split(/\s+/).at(-1)
    // Chỉ khi viết hoa: "hà" hay "sơn" viết thường thường là từ khác.
    return own ? text.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escape(own)}(?![\\p{L}\\p{N}])`, 'gu'), HIDDEN.name) : text
  }
}
export type Masker = ReturnType<typeof createMasker>
