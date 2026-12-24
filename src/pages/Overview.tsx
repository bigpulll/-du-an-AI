import { useContext } from 'react'
import { count, time, usd } from '../lib/format'
import { href } from '../lib/route'
import { agentName, approvalMeta, Empty, FakeTag, OpenTask, type PageProps, RetryButton, Status, TaskLink } from './parts'
import { TASK_STATUS } from '../../shared/types'

export function Overview({ data, now }: PageProps) {
  const open = useContext(OpenTask)
  const working = data.agents.filter((agent) => agent.status === 'working').length
  const pending = data.approvals.filter((approval) => approval.status === 'pending')
  const stuck = data.tasks.filter((task) => task.status === 'failed' || task.status === 'paused')
  const asking = data.orders.filter((order) => order.questions.length)
  // Các lần gọi model đã có trong trang Chi phí.
  const activity = data.recentLogs.filter((entry) => entry.type !== 'call').slice(0, 8)

  return (
    <>
      <h1>Tổng quan</h1>
      <dl className="figures">
        <div><dt>Agent đang làm</dt><dd>{working} / {data.agents.length}</dd></div>
        <div><dt>Chờ bạn</dt><dd>{count(pending.length + asking.length)}</dd></div>
        <div><dt>Việc xong hôm nay</dt><dd>{count(data.doneToday)}</dd></div>
        <div><dt>Chi phí hôm nay</dt><dd>{usd(data.costs.spentUsd)}</dd></div>
      </dl>
      <div className="split">
        <section>
          <h2>Cần bạn xử lý</h2>
          {!pending.length && !asking.length && !stuck.length && !data.handoffs.length && <Empty>Không có việc nào đang chờ bạn.</Empty>}
          <ul className="rows">
            {data.handoffs.length > 0 && (
              <li>
                <div className="grow">{data.handoffs.length} ticket cần người thật xử lý <FakeTag agentId="support" /><small>Lỗi nghiêm trọng, hoàn tiền hoặc có dấu hiệu ra lệnh cho AI</small></div>
                <div className="decide"><a className="button as-link" href={href('cho-duyet')}>Xem ticket</a></div>
              </li>
            )}
            {asking.map((order) => (
              <li key={`q${order.id}`}>
                <div className="grow">{order.title}<small>Quản lý hỏi {order.questions.length} câu trước khi lập kế hoạch</small></div>
                <div className="decide"><a className="button as-link" href={href('lenh')}>Trả lời</a></div>
              </li>
            ))}
            {pending.map((approval) => (
              <li key={`a${approval.id}`}>
                <div className="grow"><TaskLink id={approval.taskId}>{approval.action}</TaskLink><small>{approvalMeta(data, approval, now)}</small></div>
                <div className="decide"><button type="button" className="button" aria-label={`Xem và duyệt: ${approval.action}`} onClick={() => open(approval.taskId)}>Xem và duyệt</button></div>
              </li>
            ))}
            {stuck.map((task) => (
              <li key={`t${task.id}`}>
                <div className="grow">
                  <TaskLink id={task.id}>{task.title}</TaskLink>
                  <small><Status of={TASK_STATUS[task.status]} />, {agentName(data, task.agentId)}, {time(task.updatedAt, now)}</small>
                </div>
                <div className="decide"><RetryButton taskId={task.id} /></div>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2>Hoạt động gần đây</h2>
          {!activity.length && <Empty>Chưa có hoạt động nào. Bấm "Giao việc" để bắt đầu.</Empty>}
          <ul className="rows">
            {activity.map((entry) => (
              <li key={entry.id}><div className="grow">{entry.message}<small>{agentName(data, entry.agentId)}, {time(entry.at, now)}</small></div></li>
            ))}
          </ul>
          {activity.length > 0 && <a className="more" href={href('nhat-ky')}>Xem nhật ký</a>}
        </section>
      </div>
    </>
  )
}
