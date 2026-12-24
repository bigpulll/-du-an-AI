import type { Dataset, Row, Thresholds } from './dataset'
import type { Report } from './liveops'
import { addDays, num, percent, sum, vnd } from './numbers'

type Spend = Row<'chien-dich.csv'>
export type Advice = 'Đề xuất tắt' | 'Đề xuất bật' | 'Giữ nguyên' | 'Chưa đủ dữ liệu'

/**
 * ROAS D7 chỉ tính trên các ngày đã có doanh thu 7 ngày: tính cả ngày mới thì ROAS luôn thấp giả tạo.
 * CPI so 7 ngày gần nhất có chạy với 7 ngày có chạy trước đó.
 */
export function campaigns(rows: Spend[], limits: Thresholds['ua']) {
  return [...new Set(rows.map((row) => row.ma))].sort().map((id) => {
    const days = rows.filter((row) => row.ma === id).sort((a, b) => a.ngay.localeCompare(b.ngay))
    const running = days.filter((row) => row.chi_phi_vnd > 0)
    const mature = running.filter((row) => row.doanh_thu_d7_vnd !== null).slice(-limits.so_ngay_roas)
    const spent = sum(mature.map((row) => row.chi_phi_vnd))
    const installs = sum(mature.map((row) => row.luot_cai))
    const roas = spent ? sum(mature.map((row) => row.doanh_thu_d7_vnd!)) / spent : null
    const cpiOf = (part: Spend[]) => {
      const total = sum(part.map((row) => row.luot_cai))
      return total ? sum(part.map((row) => row.chi_phi_vnd)) / total : null
    }
    const cpi = cpiOf(running.slice(-7))
    const cpiBefore = cpiOf(running.slice(0, -7).slice(-7))
    const cpiChange = cpi !== null && cpiBefore ? cpi / cpiBefore - 1 : null
    const { ten: name, kenh: channel, trang_thai: status } = days.at(-1)!
    const enough = roas !== null && installs >= limits.luot_cai_toi_thieu
    const advice: Advice = !enough ? 'Chưa đủ dữ liệu'
      : status === 'bat' && roas < limits.roas_tat ? 'Đề xuất tắt'
      : status === 'tat' && roas >= limits.roas_bat ? 'Đề xuất bật' : 'Giữ nguyên'
    return { id, name, channel, on: status === 'bat', roas, cpi, cpiChange, installs, advice, cpiAlert: status === 'bat' && (cpiChange ?? 0) >= limits.cpi_tang_phan_tram / 100 }
  })
}

export function uaReport(data: Dataset): Report {
  const limits = data.thresholds().ua
  const rows = data.csv('chien-dich.csv')
  const asOf = rows.reduce((last, row) => (row.ngay > last ? row.ngay : last), '')
  const list = campaigns(rows, limits)
  const findings = list.flatMap(({ id, name, advice, roas, cpi, cpiChange, cpiAlert, installs }) => [
    `${id} "${name}": ${advice.toLowerCase()}. ${advice === 'Chưa đủ dữ liệu' ? `Mới có ${num(installs)} lượt cài đủ 7 ngày, cần ít nhất ${num(limits.luot_cai_toi_thieu)}.` : `ROAS D7 ${percent(roas!)}, CPI ${vnd(cpi!)}.`}`,
    ...(cpiAlert ? [`${id} "${name}": CPI tăng ${num(cpiChange! * 100, 1)}% so với 7 ngày trước đó, cần xem lại.`] : []),
  ])
  findings.push(`Ngưỡng đang dùng: tắt khi ROAS D7 dưới ${percent(limits.roas_tat)}, bật lại khi từ ${percent(limits.roas_bat)}.`)
  const week = rows.filter((row) => row.ngay > addDays(asOf, -7))
  return {
    asOf,
    findings,
    tables: [
      {
        title: 'Chiến dịch',
        columns: ['Mã', 'Tên', 'Kênh', 'Đang', 'ROAS D7', 'CPI', 'CPI thay đổi', 'Đề xuất'],
        rows: list.map((item) => [
          item.id, item.name, item.channel, item.on ? 'Bật' : 'Tắt', item.roas === null ? '–' : percent(item.roas), item.cpi === null ? '–' : vnd(item.cpi),
          item.cpiChange === null ? '–' : `${item.cpiChange > 0 ? '+' : ''}${num(item.cpiChange * 100, 1)}%`, item.advice,
        ]),
      },
      { title: 'Tổng 7 ngày gần nhất', columns: ['Chi phí', 'Lượt cài'], rows: [[vnd(sum(week.map((row) => row.chi_phi_vnd))), num(sum(week.map((row) => row.luot_cai)))]] },
    ],
  }
}
