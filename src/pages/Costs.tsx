import type { CallStatus } from '../../shared/types'
import { count, time, usd } from '../lib/format'
import { agentName, BudgetMeter, Empty, type PageProps, TaskLink } from './parts'

const CALL: Record<CallStatus, string> = {
  reserved: 'Đang gọi, giữ trước',
  ok: 'Xong',
  error: 'Lỗi, không tính tiền',
  unknown: 'Mất kết nối, tính mức tối đa',
}

export function Costs({ data, now }: PageProps) {
  const { costs, mode } = data
  const peak = Math.max(...costs.week.map((day) => day.costUsd))
  const left = Math.max(0, costs.limitUsd - costs.spentUsd - costs.reservedUsd)
  return (
    <>
      <h1>Chi phí</h1>
      {mode.simulated && <p className="lead">Đang ở chế độ giả lập: số token là ước lượng, tiền tính theo giá model trong .env và không ai thu tiền thật.</p>}
      {mode.provider === 'Gemini' && <p className="lead">Tiền ở đây tính theo giá gói trả phí của Gemini. Nếu key thuộc gói miễn phí thì Google không thu khoản này.</p>}
      <section className="budget">
        <h2>Hôm nay</h2>
        <p className="amount">{usd(costs.spentUsd)}</p>
        {costs.enforced ? (
          <>
            <BudgetMeter costs={costs} simulated={mode.simulated} />
            <p>Còn {usd(left)} trong hạn mức {usd(costs.limitUsd)}.{costs.reservedUsd > 0 && ` Đang giữ trước ${usd(costs.reservedUsd)} cho các lần gọi chưa xong.`} Lần gọi nào có thể vượt hạn mức sẽ không được gọi. Hạn mức tính lại lúc 0 giờ.</p>
          </>
        ) : (
          <p>Tiền giả lập không tính vào hạn mức {usd(costs.limitUsd)}/ngày. Khi dùng model thật, hạn mức luôn được áp dụng.</p>
        )}
      </section>
      <section>
        <h2>7 ngày qua</h2>
        <ol className="week">
          {costs.week.map((day) => (
            <li key={day.day}>
              <span>{day.day.slice(8)}/{day.day.slice(5, 7)}</span>
              <i><b style={{ width: `${peak ? (day.costUsd / peak) * 100 : 0}%` }} /></i>
              <span>{usd(day.costUsd)}</span>
            </li>
          ))}
        </ol>
      </section>
      <section>
        <h2>Theo agent, hôm nay</h2>
        <div className="table"><table>
          <thead><tr><th>Agent</th><th>Lần gọi</th><th>Token vào</th><th>Token ra</th><th>Chi phí</th></tr></thead>
          <tbody>{costs.byAgent.map((row) => (
            <tr key={row.agentId}><td>{agentName(data, row.agentId)}</td><td>{count(row.calls)}</td><td>{count(row.inputTokens)}</td><td>{count(row.outputTokens)}</td><td>{usd(row.costUsd)}</td></tr>
          ))}</tbody>
        </table></div>
      </section>
      <section>
        <h2>Các lần gọi gần nhất</h2>
        {!costs.recentCalls.length ? <Empty>Chưa gọi model lần nào.</Empty> : (
          <div className="table"><table className="calls">
            <thead><tr><th>Lúc</th><th>Công việc</th><th>Model</th><th>Token vào</th><th>Token ra</th><th>Chi phí</th><th>Kết quả</th></tr></thead>
            <tbody>{costs.recentCalls.map((call) => (
              <tr key={call.id}>
                <td>{time(call.at, now)}</td>
                <td><TaskLink id={call.taskId}>{agentName(data, call.agentId)} #{call.taskId}</TaskLink></td>
                <td>{call.model}</td><td>{count(call.inputTokens)}</td><td>{count(call.outputTokens)}</td><td>{usd(call.costUsd)}</td><td>{CALL[call.status]}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>
    </>
  )
}
