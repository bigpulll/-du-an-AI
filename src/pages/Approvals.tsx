import { useId, useState } from 'react'
import type { Approval } from '../../shared/types'
import { time } from '../lib/format'
import { agentName, approvalMeta, DecideButtons, Empty, type PageProps, TaskLink } from './parts'

export function ApprovalFacts({ approval }: { approval: Approval }) {
  return (
    <dl className="facts">
      <div><dt>Vì sao</dt><dd>{approval.reason}</dd></div>
      <div><dt>Chi phí</dt><dd>{approval.cost}</dd></div>
      <div><dt>Ảnh hưởng</dt><dd>{approval.impact}</dd></div>
      <div><dt>Hoàn tác</dt><dd>{approval.reversible}</dd></div>
    </dl>
  )
}

function Request({ approval, data, now }: PageProps & { approval: Approval }) {
  const [note, setNote] = useState('')
  const noteId = useId()
  return (
    <li className="request">
      <h2><TaskLink id={approval.taskId}>{approval.action}</TaskLink></h2>
      <small>{approvalMeta(data, approval, now)}</small>
      <ApprovalFacts approval={approval} />
      <label htmlFor={noteId}>Ghi chú cho agent (không bắt buộc)</label>
      <input id={noteId} value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} />
      <DecideButtons approval={approval} note={note} />
    </li>
  )
}

export function Approvals({ data, now }: PageProps) {
  const pending = data.approvals.filter((approval) => approval.status === 'pending')
  const decided = data.approvals.filter((approval) => approval.status !== 'pending').sort((a, b) => (b.decidedAt ?? 0) - (a.decidedAt ?? 0))
  return (
    <>
      <h1>Chờ duyệt</h1>
      <p className="lead">Bấm "Duyệt" sẽ ghi lại quyết định và cho agent soạn bản hoàn chỉnh. Web chưa nối với cửa hàng, quảng cáo hay thanh toán, nên không có gì tự chạy ra ngoài.</p>
      {!pending.length && <Empty>Không có yêu cầu nào đang chờ bạn.</Empty>}
      <ul className="requests">{pending.map((approval) => <Request key={approval.id} approval={approval} data={data} now={now} />)}</ul>
      {decided.length > 0 && (
        <section>
          <h2>Đã xử lý</h2>
          <ul className="rows">
            {decided.map((approval) => (
              <li key={approval.id}>
                <div className="grow">
                  <TaskLink id={approval.taskId}>{approval.action}</TaskLink>
                  <small>{agentName(data, approval.agentId)}, {time(approval.decidedAt ?? approval.createdAt, now)}{approval.note && `, ghi chú: ${approval.note}`}</small>
                </div>
                <span className="decision">{approval.status === 'approved' ? '✓ Đã duyệt' : '✕ Đã từ chối'}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
