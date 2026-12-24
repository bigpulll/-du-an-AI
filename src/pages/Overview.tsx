import { Figure } from '../components/Figure'
import { StatusTag } from '../components/StatusTag'
import { useCompany } from '../data/store'
import type { Agent, Status } from '../data/types'

const SUMMARY: [Status, string][] = [
  ['dang-lam', 'đang làm'],
  ['hop', 'đang họp'],
  ['ranh', 'đang rảnh'],
  ['loi', 'gặp lỗi'],
]

function summarize(agents: Agent[]) {
  const parts = SUMMARY.map(([status, text]) => ({ text, count: agents.filter((a) => a.status === status).length }))
    .filter((p) => p.count > 0)
    .map((p) => `${p.count} ${p.text}`)
  return `${agents.length} agent: ${parts.join(', ')}.`
}

export function Overview() {
  const { agents } = useCompany()
  return (
    <section className="page">
      <h1>Tổng quan</h1>
      <p className="lead">{summarize(agents)}</p>
      <table className="agents">
        <thead>
          <tr>
            <th scope="col">Agent</th>
            <th scope="col">Phòng ban</th>
            <th scope="col">Trạng thái</th>
            <th scope="col">Việc đang làm</th>
          </tr>
        </thead>
        <tbody>
          {agents.map((agent) => (
            <tr key={agent.id} data-status={agent.status}>
              <th scope="row">
                <Figure agent={agent} />
                {agent.name}
              </th>
              <td className="department">{agent.department}</td>
              <td className="state">
                <StatusTag status={agent.status} />
              </td>
              <td className="activity">{agent.activity}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
