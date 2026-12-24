import { usd } from '../lib/format'
import { AgentBadge, FakeTag, type PageProps, TaskLink } from './parts'

export function Staff({ data }: PageProps) {
  return (
    <>
      <h1>Nhân sự AI</h1>
      <p className="lead">PM chia mục tiêu của bạn cho các agent khác rồi tổng hợp báo cáo. Agent chỉ phân tích, soạn nháp và làm việc với file trong thư mục workspace/. Mọi kết quả đều chờ bạn duyệt.</p>
      {data.workspace && <p className="lead">File của agent nằm trên máy này, ở <code className="path">{data.workspace}</code></p>}
      <ul className="staff">
        {data.agents.map((agent) => (
          <li key={agent.id}>
            <div className="staff-name"><h2>{agent.name}</h2><AgentBadge status={agent.status} /></div>
            <p>{agent.role}</p>
            <FakeTag agentId={agent.id} />
            <dl>
              <div><dt>Công việc</dt><dd>{agent.currentTaskId ? <TaskLink id={agent.currentTaskId}>{agent.currentTask}</TaskLink> : 'Chưa có việc'}</dd></div>
              <div><dt>Quyền</dt><dd>{agent.permission}</dd></div>
              <div><dt>Chi phí hôm nay</dt><dd>{usd(agent.costToday)}</dd></div>
            </dl>
          </li>
        ))}
      </ul>
    </>
  )
}
