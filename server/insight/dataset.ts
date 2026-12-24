import { constants, copyFileSync, lstatSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { ProviderError } from '../llm/types'
import { createMasker, type Masker, maskPatterns } from './privacy'

const SAMPLES = fileURLToPath(new URL('../sample-data', import.meta.url))
const MAX_BYTES = 5_000_000

const isDay = (day: string) => !Number.isNaN(Date.parse(`${day}T00:00:00Z`)) && new Date(`${day}T00:00:00Z`).toISOString().startsWith(day)
/** Excel bản tiếng Việt lưu lại thành 23/12/2026, nên nhận cả kiểu đó. */
const day = z.string().transform((text) => text.replace(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/, (_, d: string, m: string, y: string) => `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`))
  .refine((text) => /^\d{4}-\d\d-\d\d$/.test(text) && isDay(text), 'phải là ngày dạng 2026-12-23')
const amount = z.string().regex(/^\d+(?:\.\d+)?$/, 'phải là số không âm, không có dấu phân cách').transform(Number)
const maybe = z.union([z.literal('').transform(() => null), amount])
/** Mã được đưa thẳng cho model và giao diện, nên chỉ nhận chữ, số và gạch. */
const code = z.string().regex(/^[\w-]{1,24}$/, 'phải là mã gồm chữ không dấu, số hoặc gạch ngang')
const label = z.string().trim().min(1, 'đang trống').max(80, 'dài quá 80 ký tự').transform((text) => text.replace(/[\s|\p{C}]+/gu, ' '))

const CSV = {
  'nguoi-choi.csv': z.object({ ma: code, ten: z.string() }),
  'giu-chan.csv': z.object({ ngay_cai: day, luot_cai: amount, quay_lai_d1: maybe, quay_lai_d7: maybe }),
  'kinh-te.csv': z.object({ ngay: day, loai: z.enum(['thu', 'chi'], 'phải là thu hoặc chi'), muc: label, vang: amount }),
  'vang-nguoi-choi.csv': z.object({ ngay: day, nguoi_choi: code, so_phien: amount, vang_kiem: amount }),
  'giao-dich.csv': z.object({ ma_giao_dich: z.string().min(1), nguoi_choi: code, ngay: day, so_tien_vnd: amount, trang_thai: z.enum(['thanh_cong', 'hoan_tien'], 'phải là thanh_cong hoặc hoan_tien'), thiet_bi: code }),
  'chien-dich.csv': z.object({ ngay: day, ma: code, ten: label, kenh: label, trang_thai: z.enum(['bat', 'tat'], 'phải là bat hoặc tat'), chi_phi_vnd: amount, luot_cai: amount, doanh_thu_d7_vnd: maybe }),
}
const Ticket = z.object({
  ma: code, nguoi_choi: code, ngay: day, kenh: label, tieu_de: z.string().max(500), noi_dung: z.string().max(5000), trang_thai: z.enum(['moi', 'da_tra_loi']),
})
const positive = z.number().positive()
const count = positive.int()
const Thresholds = z.object({
  giu_chan: z.object({ so_ngay_moi: count, so_ngay_so_sanh: count, giam_phan_tram: positive, luot_cai_toi_thieu: count }),
  gian_lan: z.object({ hoan_tien_toi_thieu: count, tai_khoan_moi_thiet_bi: count.min(2), gap_trung_vi_vang: positive }),
  kinh_te: z.object({ gap_trung_vi: positive, so_ngay_so_sanh: count }),
  ua: z.object({ roas_tat: positive, roas_bat: positive, luot_cai_toi_thieu: count, cpi_tang_phan_tram: positive, so_ngay_roas: count }),
})
type CsvName = keyof typeof CSV
export type Row<K extends CsvName> = z.infer<(typeof CSV)[K]>
export type Ticket = z.infer<typeof Ticket>
export type Thresholds = z.infer<typeof Thresholds>

const broken = (file: string, reason: string) => new ProviderError(`Không dùng được workspace/data/${file}: ${reason}. Sửa file rồi bấm "Chạy lại".`, { maybeBilled: false, retryable: false })
const firstIssue = ({ issues: [issue] }: z.ZodError) => `${issue!.path.join('.')} ${issue!.message}`

/** Đủ cho file do Excel hoặc Google Sheets xuất ra: ô trong ngoặc kép, xuống dòng kiểu Windows, phân cách bằng phẩy hoặc chấm phẩy. */
export function parseCsv(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, '')
  const head = source.split('\n', 1)[0]!
  const comma = head.includes(';') && !head.includes(',') ? ';' : ','
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const endCell = () => { row.push(cell.trim()); cell = '' }
  const endRow = () => { endCell(); if (row.some(Boolean)) rows.push(row); row = [] }
  for (let index = 0; index < source.length; index++) {
    const char = source[index]!
    if (quoted) {
      if (char !== '"') cell += char
      else if (source[index + 1] === '"') { cell += '"'; index++ } else quoted = false
    } else if (char === '"' && !cell.trim()) { cell = ''; quoted = true } else if (char === comma) endCell()
    else if (char === '\n') endRow()
    else cell += char
  }
  if (quoted) throw new Error('có dấu ngoặc kép chưa đóng')
  endRow()
  return rows
}

/** Dữ liệu trong workspace/data/. Chỉ mã tính số liệu đọc ở đây, agent thì không. */
export class Dataset {
  private names: { stamp: string; mask: Masker } | null = null

  constructor(readonly dir: string) {}

  /** Chép file mẫu còn thiếu. File đã có, kể cả đã sửa, thì giữ nguyên. */
  seed(): string[] {
    mkdirSync(this.dir, { recursive: true })
    if (!lstatSync(this.dir).isDirectory()) throw new Error('workspace/data không được là liên kết tới nơi khác.')
    return readdirSync(SAMPLES).filter((name) => {
      try {
        copyFileSync(join(SAMPLES, name), join(this.dir, name), constants.COPYFILE_EXCL)
        return true
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false
        throw error
      }
    })
  }

  csv<K extends CsvName>(name: K): Row<K>[] {
    let rows: string[][]
    try {
      rows = parseCsv(this.text(name))
    } catch (error) {
      throw error instanceof ProviderError ? error : broken(name, (error as Error).message)
    }
    const [head = [], ...body] = rows
    const missing = Object.keys(CSV[name].shape).filter((column) => !head.includes(column))
    if (missing.length) throw broken(name, `thiếu cột ${missing.join(', ')}`)
    if (!body.length) throw broken(name, 'chưa có dòng nào')
    return body.map((cells, index) => {
      const parsed = CSV[name].safeParse(Object.fromEntries(head.map((column, at) => [column, cells[at] ?? ''])))
      // Không đưa giá trị sai vào thông báo, vì có thể là thông tin cá nhân.
      if (!parsed.success) throw broken(name, `dòng ${index + 2}, cột ${firstIssue(parsed.error)}`)
      return parsed.data as Row<K>
    })
  }

  tickets(): Ticket[] {
    const tickets = this.json('ticket.json', z.array(Ticket).min(1, 'chưa có ticket nào'))
    if (new Set(tickets.map(({ ma }) => ma)).size !== tickets.length) throw broken('ticket.json', 'có mã ticket bị trùng')
    return tickets
  }

  thresholds(): Thresholds {
    return this.json('nguong.json', Thresholds)
  }

  /** Bộ ẩn thông tin theo danh sách người chơi hiện tại. */
  masker(): Masker {
    const { mtimeMs, size } = this.stat('nguoi-choi.csv')
    const stamp = `${mtimeMs}/${size}`
    if (this.names?.stamp !== stamp) this.names = { stamp, mask: createMasker(this.csv('nguoi-choi.csv').map(({ ten }) => ten)) }
    return this.names.mask
  }

  /** Dùng cho mọi lần gọi model. File người chơi hỏng thì vẫn lọc được theo khuôn mẫu, để agent khác không bị dừng theo. */
  mask = (text: string): string => {
    let mask: Masker
    try {
      mask = this.masker()
    } catch {
      return maskPatterns(text)
    }
    return mask(text)
  }

  private json<T>(name: string, shape: z.ZodType<T>): T {
    let value: unknown
    try {
      value = JSON.parse(this.text(name).replace(/^\uFEFF/, ''))
    } catch (error) {
      throw error instanceof ProviderError ? error : broken(name, 'không phải JSON hợp lệ')
    }
    const parsed = shape.safeParse(value)
    if (!parsed.success) throw broken(name, firstIssue(parsed.error))
    return parsed.data
  }

  private stat(name: string) {
    // lstat: không đi theo liên kết ra ngoài thư mục này.
    const stat = lstatSync(join(this.dir, name), { throwIfNoEntry: false })
    if (!stat?.isFile()) throw broken(name, 'không có file này. Khởi động lại web để chép lại file mẫu')
    if (stat.size > MAX_BYTES) throw broken(name, `lớn quá ${MAX_BYTES / 1_000_000} MB`)
    return stat
  }

  private text(name: string): string {
    this.stat(name)
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(join(this.dir, name)))
    } catch {
      throw broken(name, 'không đọc được, hoặc không phải văn bản UTF-8')
    }
  }
}
