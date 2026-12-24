import { useState } from 'react'
import type { TaskStatus } from '../../shared/types'
import { time } from '../lib/format'
import { agentName, Empty, type PageProps, TaskBadge, TaskLink } from './parts'

const COLUMNS: { title: string; statuses: TaskStatus[]; empty: string }[] = [
  { title: 'Chờ làm', statuses: ['queued', 'blocked', 'paused'], empty: 'Không có việc nào đang chờ.' },
  { title: 'Đang làm', statuses: ['running', 'delegating', 'checking', 'failed'], empty: 'Không có agent nào đang làm.' },
  { title: 'Chờ duyệt', statuses: ['awaiting'], empty: 'Không có việc nào chờ bạn duyệt.' },
  { title: 'Kết thúc', statuses: ['done', 'rejected', 'stopped'], empty: 'Chưa có việc nào xong.' },
]

export function Tasks({ data, now }: PageProps) {
  const [selected, setSelected] = useState(1)
  const columns = COLUMNS.map((column) => ({ ...column, tasks: data.tasks.filter((task) => column.statuses.includes(task.status)) }))
  return (
    <>
      <h1>Công việc</h1>
      {/* Trên điện thoại chỉ hiện một cột, chọn bằng hàng nút này. */}
      <div className="tabs" role="group" aria-label="Chọn cột">
        {columns.map((column, index) => (
          <button type="button" key={column.title} aria-pressed={index === selected} onClick={() => setSelected(index)}>{column.title} {column.tasks.length}</button>
        ))}
      </div>
      <div className="board">
        {columns.map((column, index) => (
          <section key={column.title} className={index === selected ? 'selected' : undefined}>
            <h2>{column.title} <span>{column.tasks.length}</span></h2>
            {!column.tasks.length && <Empty>{column.empty}</Empty>}
            <ul>
              {column.tasks.map((task) => (
                <li key={task.id}>
                  <TaskLink id={task.id}>{task.title}</TaskLink>
                  <small>{agentName(data, task.agentId)}{task.parentId !== null && ', Quản lý giao'}, {time(task.updatedAt, now)}</small>
                  <TaskBadge status={task.status} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  )
}
