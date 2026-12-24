import type { DataTable } from '../../shared/types'
import type { Dataset, Row, Thresholds } from './dataset'
import { addDays, median, num, percent, sum } from './numbers'

export interface Report { asOf: string; tables: DataTable[]; findings: string[] }

const latest = (days: string[]) => days.reduce((a, b) => (a > b ? a : b))

type Cohort = Row<'giu-chan.csv'>
/** So nhóm cài gần nhất đã đủ ngày với các nhóm ngay trước đó. Gộp theo lượt cài, không lấy trung bình của các tỉ lệ. */
export function retention(rows: Cohort[], column: 'quay_lai_d1' | 'quay_lai_d7', limits: Thresholds['giu_chan']) {
  const mature = rows.filter((row) => row[column] !== null).sort((a, b) => a.ngay_cai.localeCompare(b.ngay_cai))
  const recent = mature.slice(-limits.so_ngay_moi)
  const before = mature.slice(0, -limits.so_ngay_moi).slice(-limits.so_ngay_so_sanh)
  const pool = (part: Cohort[]) => {
    const installs = sum(part.map((row) => row.luot_cai))
    return { installs, rate: installs ? sum(part.map((row) => row[column]!)) / installs : 0, from: part[0]?.ngay_cai, to: part.at(-1)?.ngay_cai }
  }
  const now = pool(recent)
  const past = pool(before)
  const change = past.rate ? now.rate / past.rate - 1 : 0
  const enough = Math.min(now.installs, past.installs) >= limits.luot_cai_toi_thieu
  // Kiểm định hai tỉ lệ: mức giảm phải lớn hơn dao động ngẫu nhiên, không chỉ vượt ngưỡng.
  const shared = (now.rate * now.installs + past.rate * past.installs) / (now.installs + past.installs || 1)
  const noise = Math.sqrt(shared * (1 - shared) * (1 / (now.installs || 1) + 1 / (past.installs || 1)))
  const dropped = enough && change <= -limits.giam_phan_tram / 100 && past.rate - now.rate > 2 * noise
  return { now, past, change, enough, dropped }
}

type Payment = Row<'giao-dich.csv'>
export interface Suspect { player: string; reason: string }
/** Dấu hiệu để người thật kiểm tra, không phải kết luận gian lận. */
export function suspects(payments: Payment[], gold: Row<'vang-nguoi-choi.csv'>[], limits: Thresholds['gian_lan']): Suspect[] {
  const found: Suspect[] = []
  const group = <T>(rows: T[], key: (row: T) => string) => {
    const groups = new Map<string, T[]>()
    for (const row of rows) groups.set(key(row), [...(groups.get(key(row)) ?? []), row])
    return groups
  }
  for (const rows of group(payments, (row) => row.ma_giao_dich).values()) {
    const players = [...new Set(rows.map((row) => row.nguoi_choi))]
    if (players.length > 1) for (const player of players) found.push({ player, reason: `Một mã giao dịch được dùng cho ${players.length} tài khoản` })
  }
  for (const [player, rows] of group(payments.filter((row) => row.trang_thai === 'hoan_tien'), (row) => row.nguoi_choi)) {
    if (rows.length >= limits.hoan_tien_toi_thieu) found.push({ player, reason: `${rows.length} lần hoàn tiền` })
  }
  for (const rows of group(payments, (row) => row.thiet_bi).values()) {
    const players = [...new Set(rows.map((row) => row.nguoi_choi))]
    if (players.length >= limits.tai_khoan_moi_thiet_bi) for (const player of players) found.push({ player, reason: `Nạp chung một thiết bị với ${players.length - 1} tài khoản khác` })
  }
  const played = gold.filter((row) => row.so_phien > 0)
  const typical = new Map([...group(played, (row) => row.ngay)].map(([day, rows]) => [day, median(rows.map((row) => row.vang_kiem / row.so_phien))]))
  for (const [player, rows] of group(played, (row) => row.nguoi_choi)) {
    const odd = rows.map((row) => ({ day: row.ngay, times: row.vang_kiem / row.so_phien / (typical.get(row.ngay) || Infinity) })).filter(({ times }) => times >= limits.gap_trung_vi_vang)
    if (odd.length) found.push({ player, reason: `Vàng mỗi phiên cao gấp ${num(Math.max(...odd.map(({ times }) => times)), 1)} lần mức giữa, trong ${odd.length} ngày` })
  }
  return found
}

type Flow = Row<'kinh-te.csv'>
/** Ngày mà một nguồn thu hoặc chi vượt xa mức giữa của các ngày trước đó. */
export function spikes(rows: Flow[], limits: Thresholds['kinh_te'], recentDays = 7) {
  const totals = new Map<string, Flow>()
  for (const row of rows) {
    const key = [row.loai, row.muc, row.ngay].join('|')
    totals.set(key, { ...row, vang: (totals.get(key)?.vang ?? 0) + row.vang })
  }
  const daily = [...totals.values()]
  const from = addDays(latest(rows.map((row) => row.ngay)), 1 - recentDays)
  return daily.filter((row) => row.ngay >= from).flatMap((row) => {
    const past = daily.filter((other) => other.loai === row.loai && other.muc === row.muc && other.ngay < row.ngay && other.ngay >= addDays(row.ngay, -limits.so_ngay_so_sanh))
    const usual = median(past.map((other) => other.vang))
    return past.length >= 3 && usual > 0 && row.vang / usual >= limits.gap_trung_vi ? [{ ...row, usual, times: row.vang / usual }] : []
  }).sort((a, b) => a.ngay.localeCompare(b.ngay))
}

export function liveopsReport(data: Dataset): Report {
  const limits = data.thresholds()
  const cohorts = data.csv('giu-chan.csv')
  const flows = data.csv('kinh-te.csv')
  const findings: string[] = []

  const kept = ([['D1', 'quay_lai_d1'], ['D7', 'quay_lai_d7']] as const).map(([name, column]) => ({ name, ...retention(cohorts, column, limits.giu_chan) }))
  for (const { name, now, past, change, dropped, enough } of kept) {
    if (dropped) findings.push(`Retention ${name} tụt: ${percent(now.rate)} ở các nhóm cài ${now.from} đến ${now.to}, trước đó ${percent(past.rate)}, giảm ${num(-change * 100, 1)}% so với trước.`)
    else findings.push(enough ? `Retention ${name} chưa có dấu hiệu tụt.` : `Retention ${name} chưa đủ dữ liệu để kết luận.`)
  }

  const odd = spikes(flows, limits.kinh_te)
  for (const { ngay, loai, muc, vang, usual, times } of odd) findings.push(`Kinh tế game ngày ${ngay}: vàng ${loai === 'thu' ? 'phát ra' : 'thu về'} ở mục "${muc}" là ${num(vang)}, gấp ${num(times, 1)} lần mức giữa ${num(usual)}.`)
  if (!odd.length) findings.push('Kinh tế game: 7 ngày gần nhất không có mục nào vượt ngưỡng bất thường.')

  const flagged = suspects(data.csv('giao-dich.csv'), data.csv('vang-nguoi-choi.csv'), limits.gian_lan)
  const players = [...new Set(flagged.map(({ player }) => player))].sort()
  findings.push(players.length ? `Gian lận: ${players.length} tài khoản có dấu hiệu cần người kiểm tra. Đây chưa phải kết luận.` : 'Gian lận: không có tài khoản nào vượt ngưỡng.')

  const asOf = latest(flows.map((row) => row.ngay))
  const week = (end: string) => {
    const rows = flows.filter((row) => row.ngay <= end && row.ngay > addDays(end, -7))
    const total = (kind: Flow['loai']) => sum(rows.filter((row) => row.loai === kind).map((row) => row.vang))
    return [num(total('thu')), num(total('chi')), num(total('thu') - total('chi'))]
  }
  return {
    asOf,
    findings,
    tables: [
      {
        title: 'Retention',
        columns: ['Mốc', 'Gần đây', 'Trước đó', 'Thay đổi', 'Lượt cài gần đây'],
        rows: kept.map(({ name, now, past, change }) => [name, percent(now.rate), percent(past.rate), `${change > 0 ? '+' : ''}${num(change * 100, 1)}%`, num(now.installs)]),
      },
      {
        title: 'Vàng trong game',
        columns: ['Kỳ', 'Phát ra', 'Thu về', 'Còn dư thêm'],
        rows: [['7 ngày gần nhất', ...week(asOf)], ['7 ngày trước đó', ...week(addDays(asOf, -7))]],
      },
      ...(players.length ? [{
        title: 'Tài khoản cần kiểm tra',
        columns: ['Mã người chơi', 'Dấu hiệu'],
        rows: players.map((player) => [player, flagged.filter((item) => item.player === player).map(({ reason }) => reason).join('; ')]),
      }] : []),
    ],
  }
}
