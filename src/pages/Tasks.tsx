import { PROFILES } from '../data/seed'
import { useCompany } from '../data/store'
import type { TaskState } from '../data/types'

const COLUMNS: { state: TaskState; label: string; empty: string }[] = [
  { state: 'cho', label: 'Chờ làm', empty: 'Không còn việc chờ.' },
  { state: 'dang-lam', label: 'Đang làm', empty: 'Chưa có agent nào nhận việc.' },
  { state: 'xong', label: 'Hoàn thành', empty: 'Việc làm xong sẽ hiện ở đây.' },
]

export function Tasks() {
  const { tasks, agents } = useCompany()
  return (
    <section className="page">
      <h1>Công việc</h1>
      <div className="board">
        {COLUMNS.map(({ state, label, empty }) => {
          const items = tasks.filter((t) => t.state === state)
          return (
            <section key={state} className="column" data-state={state}>
              <h2>
                {label} <span className="count">{items.length}</span>
              </h2>
              {items.length === 0 && <p className="empty">{empty}</p>}
              <ul>
                {items.map((task) => {
                  const { name, department, color } = PROFILES[task.agentId]
                  const status = agents.find((a) => a.id === task.agentId)!.status
                  return (
                    <li key={task.id}>
                      <span className="task-title">{task.title}</span>
                      <span className="owner">
                        <i style={{ background: color }} />
                        {name}, {department}
                      </span>
                      {state === 'dang-lam' && status === 'loi' && <span className="note error">Đang bị lỗi</span>}
                      {state === 'dang-lam' && status === 'hop' && <span className="note">Tạm dừng để họp</span>}
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })}
      </div>
    </section>
  )
}
