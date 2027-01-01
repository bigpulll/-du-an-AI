import { STRONG_AGENTS } from '../../shared/types'
import { usd } from '../lib/format'
import { AgentBadge, FakeTag, type PageProps, TaskLink } from './parts'

export function Staff({ data }: PageProps) {
  return (
    <>
      <h1>Nhân sự AI</h1>
      <p className="lead">Quản lý nhận lệnh, lập kế hoạch cho bạn duyệt rồi giao việc và kiểm tra kết quả thay bạn. Agent chỉ phân tích, soạn nháp và làm việc với file trong thư mục workspace/. Việc bạn giao thẳng cho agent thì kết quả chờ bạn duyệt.</p>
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
              <div><dt>Model</dt><dd>{STRONG_AGENTS.includes(agent.id) ? data.mode.strongModel : data.mode.model}</dd></div>
              <div><dt>Chi phí hôm nay</dt><dd>{usd(agent.costToday)}</dd></div>
            </dl>
          </li>
        ))}
      </ul>
    </>
  )
}
