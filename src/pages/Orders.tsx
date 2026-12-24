import { type ReactNode, useContext, useEffect, useState } from 'react'
import { type Approval, GROUP_LABEL, MAX_RETURNS, type Order, type OrderStep, type Snapshot, TASK_STATUS } from '../../shared/types'
import { api } from '../lib/api'
import { count, time, usd } from '../lib/format'
import { CreatedFiles } from './FileChanges'
import { agentName, Empty, FakeTag, NewTask, type PageProps, RetryButton, ReviewForm, Status, TaskBadge, TaskLink, useAction } from './parts'

const ENDED: Order['status'][] = ['done', 'rejected', 'stopped']

/** Trạng thái chung của việc chưa nói rõ lệnh đang chờ điều gì. */
function orderStatus({ status, phase, questions }: Order) {
  if (questions.length) return { ...TASK_STATUS.awaiting, label: 'Chờ bạn trả lời' }
  if (status === 'awaiting') return { ...TASK_STATUS.awaiting, label: 'Chờ bạn duyệt kế hoạch' }
  if (status === 'running') return { ...TASK_STATUS.running, label: phase === 'report' ? 'Đang viết báo cáo' : 'Đang lập kế hoạch' }
  return TASK_STATUS[status]
}

export function Questions({ order }: { order: Order }) {
  const { busy, error, run } = useAction()
  const [answers, setAnswers] = useState<string[]>(() => order.questions.map(() => ''))
  return (
    <form className="review" onSubmit={(event) => { event.preventDefault(); void run(() => api.answer(order.id, answers)) }}>
      <p>Quản lý cần biết thêm trước khi lập kế hoạch. Câu nào bỏ trống thì Quản lý tự chọn.</p>
      {order.questions.map((question, index) => (
        <label key={question}>{question}
          <textarea rows={2} maxLength={1000} value={answers[index]} onChange={(event) => setAnswers(answers.map((answer, at) => (at === index ? event.target.value : answer)))} />
        </label>
      ))}
      <div className="decide"><button type="submit" className="button primary" disabled={busy}>Gửi trả lời</button></div>
      {error && <p className="form-error" role="alert">{error}</p>}
    </form>
  )
}

function StepItem({ step, data }: { step: OrderStep; data: Snapshot }) {
  const facts: [string, ReactNode][] = [
    ['Mô tả', step.detail && <span className="pre">{step.detail}</span>],
    ['Đầu vào', step.inputs],
    ['Làm sau', step.dependsOn.length > 0 && `Việc ${step.dependsOn.join(', ')}`],
    ['Tiêu chí', step.criteria.length > 0 && <ul>{step.criteria.map((item) => <li key={item}>{item}</li>)}</ul>],
    ['Vấn đề', step.problem],
  ]
  return (
    <li>
      <div className="step-line">
        <span className="step-no" aria-hidden="true">{step.no}</span>
        <div className="grow">
          {step.taskId === null ? <span>{step.title}</span> : <TaskLink id={step.taskId}>{step.title}</TaskLink>}
          <small>
            {agentName(data, step.agentId)}
            {step.kind !== 'fix' && step.outputs.length > 0 && `, file ${step.outputs.join(', ')}`}
            {step.status === 'blocked' && step.dependsOn.length > 0 && `, chờ việc ${step.dependsOn.join(', ')}`}
            {step.returns > 0 && `, bị trả lại ${step.returns}/${MAX_RETURNS} lần`} <FakeTag agentId={step.agentId} />
          </small>
          {step.group !== 'none' && !ENDED.includes(step.status) && <small className="needs-you">Xong thì chờ bạn duyệt: {GROUP_LABEL[step.group]}</small>}
        </div>
        {step.taskId !== null && <TaskBadge status={step.status} />}
      </div>
      <details open={step.taskId === null}>
        <summary>Đầu vào và tiêu chí</summary>
        <dl className="facts">{facts.map(([name, value]) => value && <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
      </details>
    </li>
  )
}

export const Steps = ({ order, data }: { order: Order; data: Snapshot }) => (
  <ol className="steps-list">{order.steps.map((step) => <StepItem key={step.no} step={step} data={data} />)}</ol>
)

function StopButton({ order }: { order: Order }) {
  const { busy, error, run } = useAction()
  const [asking, setAsking] = useState(false)
  return (
    <div className="stop">
      {asking ? (
        <>
          <p>Dừng hẳn lệnh này? File đã tạo được giữ lại, nhưng lệnh không chạy tiếp được.</p>
          <div className="decide">
            <button type="button" className="button" disabled={busy} onClick={() => setAsking(false)}>Không dừng</button>
            <button type="button" className="button danger" autoFocus disabled={busy} onClick={() => void run(() => api.stop(order.id))}>Dừng hẳn</button>
          </div>
        </>
      ) : <button type="button" className="button danger" onClick={() => setAsking(true)}>Dừng</button>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  )
}

/** Báo cáo không có trong dữ liệu realtime vì dài, nên tải khi cần. */
function Report({ taskId }: { taskId: number }) {
  const [text, setText] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let current = true
    setError(null)
    api.task(taskId).then((task) => current && setText(task.result ?? 'Lệnh này không có báo cáo.')).catch((cause: Error) => current && setError(cause.message))
    return () => { current = false }
  }, [taskId, attempt])
  if (error) return <div><p className="form-error" role="alert">{error}</p><button type="button" className="button" onClick={() => setAttempt(attempt + 1)}>Tải lại</button></div>
  if (text === null) return <p className="empty" role="status">Đang tải báo cáo…</p>
  return <p className="pre draft">{text}</p>
}

function OrderBody({ order, data, now }: PageProps & { order: Order }) {
  const done = order.steps.filter((step) => step.status === 'done').length
  const plan = data.approvals.find((approval): approval is Approval => approval.taskId === order.taskId && approval.purpose === 'plan' && approval.status === 'pending')
  const failed = data.tasks.find((task) => task.id === order.taskId && (task.status === 'failed' || task.status === 'paused'))
  const { calls, usd: limit } = data.orderLimits
  const share = Math.min(1, Math.max(order.calls / calls, order.costUsd / limit))
  return (
    <>
      <p className="order-numbers">
        {order.steps.length > 0 && !plan && <span>Xong {done}/{order.steps.length} việc</span>}
        <span>{count(order.calls)}/{count(calls)} lượt gọi</span>
        <span>{usd(order.costUsd)} / {usd(limit)}</span>
        <span>Ra lệnh lúc {time(order.createdAt, now)}</span>
      </p>
      <div className={share >= 0.8 ? 'meter high' : 'meter'} role="img" aria-label={`Đã dùng ${Math.round(share * 100)}% giới hạn của lệnh`}><i style={{ width: `${share * 100}%` }} /></div>
      {failed?.error && <p className="form-error">{failed.error}</p>}
      {failed && <div><RetryButton taskId={order.taskId} /></div>}
      {order.questions.length > 0 && <Questions key={order.id} order={order} />}
      {order.status === 'done' && <Report taskId={order.taskId} />}
      {order.steps.length > 0 && <Steps order={order} data={data} />}
      {plan && <ReviewForm key={plan.id} approval={plan} />}
      {order.folder && order.status !== 'done' && <CreatedFiles files={order.files.map((file) => `${order.folder}/${file}`)} workspace={data.workspace} />}
    </>
  )
}

export function Orders({ data, now }: PageProps) {
  const command = useContext(NewTask)
  const active = data.orders.filter((order) => !ENDED.includes(order.status))
  const ended = data.orders.filter((order) => ENDED.includes(order.status))
  return (
    <>
      <h1>Lệnh</h1>
      <p className="lead">Bạn ra một lệnh và duyệt kế hoạch một lần. Quản lý giao việc, kiểm tra kết quả rồi báo cáo. Ghi đè, xoá file và việc về tiền, quảng cáo, tài khoản, phát hành vẫn chờ bạn.</p>
      <button type="button" className="button primary" onClick={() => command('pm')}>Ra lệnh mới</button>
      {!data.orders.length && <Empty>Chưa có lệnh nào. Ví dụ: "Làm trang web đố vui về phim hoạt hình, 10 câu, chơi trên điện thoại".</Empty>}
      <ul className="orders">
        {active.map((order) => (
          <li key={order.id} className="order">
            <header>
              <div className="grow"><h2>Lệnh #{order.id}: {order.title}</h2><Status of={orderStatus(order)} /></div>
              <StopButton order={order} />
            </header>
            <OrderBody order={order} data={data} now={now} />
          </li>
        ))}
      </ul>
      {ended.length > 0 && (
        <section>
          <h2>Đã kết thúc</h2>
          <ul className="orders">
            {ended.map((order) => <EndedOrder key={order.id} order={order} data={data} now={now} />)}
          </ul>
        </section>
      )}
    </>
  )
}

/** Chỉ dựng phần bên trong khi mở, để không tải báo cáo của mọi lệnh cũ. */
function EndedOrder({ order, data, now }: PageProps & { order: Order }) {
  const [open, setOpen] = useState(false)
  return (
    <li className="order">
      <details onToggle={(event) => { if (event.target === event.currentTarget) setOpen(event.currentTarget.open) }}>
        <summary><b>Lệnh #{order.id}: {order.title}</b> <Status of={orderStatus(order)} /></summary>
        {open && <div className="order-body"><OrderBody order={order} data={data} now={now} /></div>}
      </details>
    </li>
  )
}
