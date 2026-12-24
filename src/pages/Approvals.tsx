import { useEffect, useState } from 'react'
import { type Approval, DECISION, type Decision, type Handoff, type ReviewStats, type TaskDetail } from '../../shared/types'
import { api } from '../lib/api'
import { count, time } from '../lib/format'
import { CreatedFiles, DraftFiles, FileChanges } from './FileChanges'
import { agentName, approvalMeta, Empty, FakeTag, type PageProps, ReviewForm, TaskLink, useAction } from './parts'
import { Questions, Steps } from './Orders'
import { TaskNumbers } from './TaskNumbers'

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

/** Dài hơn mức này thì thu gọn, để hàng chờ còn lướt được. */
const isLong = (text: string) => text.length > 700 || text.split('\n').length > 12

function Result({ taskId, approvalId, workspace }: { taskId: number; approvalId: number; workspace: string | null }) {
  const [task, setTask] = useState<TaskDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    let current = true
    setError(null)
    api.task(taskId).then((next) => current && setTask(next)).catch((cause: Error) => current && setError(cause.message))
    return () => { current = false }
  }, [taskId, attempt])

  if (error) return <div><p className="form-error" role="alert">{error}</p><button type="button" className="button" onClick={() => setAttempt(attempt + 1)}>Tải lại</button></div>
  if (!task) return <p className="empty" role="status">Đang tải kết quả…</p>
  const text = task.result ?? 'Agent không để lại nội dung nào.'
  const long = isLong(text)
  return (
    <div>
      <p className={long && !open ? 'pre draft closed' : 'pre draft'}>{text}</p>
      {long && <button type="button" className="link more" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Thu gọn' : 'Xem toàn bộ kết quả'}</button>}
      <TaskNumbers data={task.data} />
      <DraftFiles files={task.draftFiles} />
      <CreatedFiles files={task.createdFiles} workspace={workspace} />
      <FileChanges changes={task.fileChanges.filter((change) => change.approvalId === approvalId)} />
    </div>
  )
}

function Request({ approval, data, now }: PageProps & { approval: Approval }) {
  const plan = approval.purpose === 'plan' ? data.orders.find((order) => order.taskId === approval.taskId) : undefined
  return (
    <li className="request">
      <h2><TaskLink id={approval.taskId}>{approval.action}</TaskLink></h2>
      <small>{approvalMeta(data, approval, now)} <FakeTag agentId={approval.agentId} /></small>
      {(approval.group !== 'none' || plan) && <ApprovalFacts approval={approval} />}
      {approval.purpose === 'stuck' && <p className="form-error">Chưa đạt: {approval.reason}</p>}
      {plan ? <Steps order={plan} data={data} /> : <Result taskId={approval.taskId} approvalId={approval.id} workspace={data.workspace} />}
      <ReviewForm approval={approval} />
    </li>
  )
}

function HandoffItem({ handoff, now }: { handoff: Handoff; now: number }) {
  const { busy, error, run } = useAction()
  return (
    <li>
      <div className="grow">
        <h3>{handoff.ticketId}: {handoff.title}</h3>
        <small>{handoff.reason}, <TaskLink id={handoff.taskId}>chuyển lúc {time(handoff.createdAt, now)}</TaskLink></small>
        <p className="pre">{handoff.body}</p>
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
      <button type="button" className="button" disabled={busy} aria-label={`Đã xử lý ${handoff.ticketId}`} onClick={() => void run(() => api.handled(handoff.id))}>Đã xử lý</button>
    </li>
  )
}

function Handoffs({ data, now }: PageProps) {
  if (!data.handoffs.length) return null
  return (
    <details className="handoffs">
      <summary><b>Cần người xử lý: {data.handoffs.length} ticket</b> <FakeTag agentId="support" /></summary>
      <p className="hint-text">Ticket có lỗi nghiêm trọng, liên quan hoàn tiền hoặc có dấu hiệu ra lệnh cho AI. Support không tự giải quyết. Tra mã ticket trong workspace/data/ticket.json để xem thông tin đã ẩn. "Đã xử lý" chỉ đánh dấu trên web này.</p>
      <ul className="rows">{data.handoffs.map((handoff) => <HandoffItem key={handoff.id} handoff={handoff} now={now} />)}</ul>
    </details>
  )
}

const DECISIONS = Object.keys(DECISION) as Decision[]

function Rates({ data }: Pick<PageProps, 'data'>) {
  const all = data.reviews.reduce((sum, row) => ({ approved: sum.approved + row.approved, revised: sum.revised + row.revised, rejected: sum.rejected + row.rejected }), { approved: 0, revised: 0, rejected: 0 })
  const cells = (row: Omit<ReviewStats, 'agentId'>) => {
    const total = row.approved + row.revised + row.rejected
    return (
      <>
        {DECISIONS.map((decision) => <td key={decision}>{total ? <>{Math.round((row[decision] / total) * 100)}% <small>({count(row[decision])})</small></> : '–'}</td>)}
        <td>{count(total)}</td>
      </>
    )
  }
  return (
    <section>
      <h2>Tỷ lệ theo agent</h2>
      <p className="hint-text">Mỗi quyết định của bạn tính một lượt. Việc sửa một lần rồi được đồng ý là một lượt sửa và một lượt đồng ý.</p>
      <div className="table">
        <table>
          <thead><tr><th scope="col">Agent</th>{DECISIONS.map((decision) => <th scope="col" key={decision}>{DECISION[decision].label}</th>)}<th scope="col">Số lượt</th></tr></thead>
          <tbody>
            {data.reviews.map((row) => <tr key={row.agentId}><td>{agentName(data, row.agentId)}</td>{cells(row)}</tr>)}
            <tr className="total"><td>Tất cả</td>{cells(all)}</tr>
          </tbody>
        </table>
      </div>
    </section>
  )
}

export function Approvals({ data, now }: PageProps) {
  const pending = data.approvals.filter((approval) => approval.status === 'pending')
  const decided = data.approvals.filter((approval) => approval.status !== 'pending' && approval.status !== 'withdrawn').sort((a, b) => (b.decidedAt ?? 0) - (a.decidedAt ?? 0))
  const asking = data.orders.filter((order) => order.questions.length)
  return (
    <>
      <h1>Chờ duyệt</h1>
      <p className="lead">Ở đây có kế hoạch của Quản lý, việc Quản lý không được tự duyệt, và mọi kết quả của việc bạn giao thẳng. Việc giao thẳng về tiền, quảng cáo, tài khoản hoặc phát hành được đồng ý thì agent soạn tiếp bản hoàn chỉnh. Kết quả có kèm thay đổi file thì file chỉ bị ghi đè hoặc xoá sau khi bạn đồng ý. Web chưa nối với dịch vụ nào bên ngoài.</p>
      <Handoffs data={data} now={now} />
      {!pending.length && !asking.length && <Empty>Không có gì đang chờ bạn.</Empty>}
      <ul className="requests">
        {asking.map((order) => <li key={`q${order.id}`} className="request"><h2>Lệnh #{order.id}: {order.title}</h2><Questions order={order} /></li>)}
        {pending.map((approval) => <Request key={approval.id} approval={approval} data={data} now={now} />)}
      </ul>
      <Rates data={data} />
      {decided.length > 0 && (
        <section>
          <h2>Đã xử lý</h2>
          <ul className="rows">
            {decided.map((approval) => {
              const { icon, label } = DECISION[approval.status as Decision]
              return (
                <li key={approval.id}>
                  <div className="grow">
                    <TaskLink id={approval.taskId}>{approval.action}</TaskLink>
                    <small>{agentName(data, approval.agentId)}, {time(approval.decidedAt ?? approval.createdAt, now)}{approval.note && `, ghi chú: ${approval.note}`}</small>
                  </div>
                  <span className="decision"><span aria-hidden="true">{icon}</span> {label}</span>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </>
  )
}
