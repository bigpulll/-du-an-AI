export const num = (value: number, digits = 0) => value.toLocaleString('vi-VN', { maximumFractionDigits: digits })
export const percent = (value: number) => `${num(value * 100, 1)}%`
export const vnd = (value: number) => `${num(value)} đ`

export const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
export function median(values: number[]): number {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const middle = sorted.length >> 1
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}

/** Cộng ngày trên chuỗi YYYY-MM-DD. */
export const addDays = (day: string, count: number) => new Date(Date.parse(`${day}T00:00:00Z`) + count * 86_400_000).toISOString().slice(0, 10)

interface Found { text: string; value: number; step: number }
const UNIT: Record<string, number> = { nghìn: 1e3, ngàn: 1e3, k: 1e3, triệu: 1e6, tr: 1e6, tỷ: 1e9, tỉ: 1e9 }
const TOKEN = /(?<![\p{L}\d])(\d+(?:[.,]\d+)*)(\s*%)?(?:\s*(nghìn|ngàn|k|triệu|tr|tỷ|tỉ)(?![\p{L}]))?/giu

/** Đọc số theo cả kiểu Việt (1.234,5) lẫn kiểu Anh (1,234.5). Ngày như 23.12.2026 thì tách ra từng phần. */
function readings(token: string): { value: number; digits: number }[] {
  const found: { value: number; digits: number }[] = []
  for (const [group, point] of [['.', ','], [',', '.']] as const) {
    const shape = new RegExp(`^(?:\\d{1,3}(?:\\${group}\\d{3})+|\\d+)(?:\\${point}(\\d+))?$`)
    const match = shape.exec(token)
    if (match) found.push({ value: Number(token.replaceAll(group, '').replace(point, '.')), digits: match[1]?.length ?? 0 })
  }
  return found.length ? found : token.split(/[.,]/).map((part) => ({ value: Number(part), digits: 0 }))
}

function numbersIn(text: string): Found[][] {
  return [...text.normalize('NFC').matchAll(TOKEN)].map(([, token, share, unit]) => {
    const scale = unit ? UNIT[unit.toLowerCase()]! : 1
    return readings(token!).map(({ value, digits }) => ({
      text: `${token}${share ? '%' : ''}${unit ? ` ${unit}` : ''}`, value: value * scale, step: scale * 10 ** -digits,
    }))
  })
}

/**
 * Các số model viết ra mà không có trong nguồn. Làm tròn đúng thì vẫn tính là khớp.
 * Bỏ qua số nguyên tới 10 không kèm phần trăm: thường là số thứ tự hoặc số đếm.
 */
export function unmatchedNumbers(written: string, sources: string[]): string[] {
  const known = numbersIn(sources.join('\n')).flat().map(({ value }) => value)
  const missing = numbersIn(written).filter((options) => !options.some(({ text, value, step }) =>
    (step === 1 && value <= 10 && !text.endsWith('%')) || known.some((source) => Math.abs(source - value) <= step / 2 + 1e-9)))
  return [...new Set(missing.map(([first]) => first!.text))]
}
