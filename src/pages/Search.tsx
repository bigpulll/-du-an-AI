import { useContext, useRef, useState } from 'react'
import type { Snapshot } from '../../shared/types'
import { href } from '../lib/route'
import { AgentBadge, agentName, OpenTask, TaskBadge } from './parts'

/** Tìm được cả khi gõ không dấu. */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase()

export function Search({ data }: { data: Snapshot | null }) {
  const [query, setQuery] = useState('')
  const box = useRef<HTMLDivElement>(null)
  const openTask = useContext(OpenTask)
  const words = plain(query.trim())
  const found = data && words ? {
    agents: data.agents.filter((agent) => plain(agent.name).includes(words)),
    tasks: data.tasks.filter((task) => plain(task.title).includes(words)).slice(0, 6),
    logs: data.recentLogs.filter((entry) => plain(entry.message).includes(words)).slice(0, 4),
  } : null
  const close = () => setQuery('')

  return (
    <div className="search" ref={box}
      onKeyDown={(event) => { if (event.key === 'Escape') close() }}
      onBlur={(event) => { if (!box.current?.contains(event.relatedTarget)) close() }}>
      <input type="search" aria-label="Tìm agent, công việc, nhật ký" placeholder="Tìm agent, công việc, nhật ký" value={query} onChange={(event) => setQuery(event.target.value)} />
      {found && (
        // tabIndex để bấm vào khoảng trống trong bảng không làm bảng tự đóng.
        <div className="found" tabIndex={-1}>
          {!found.agents.length && !found.tasks.length && !found.logs.length && <p>Không tìm thấy trong agent, công việc và nhật ký gần đây.</p>}
          {found.agents.map((agent) => <a key={agent.id} href={href('nhan-su-ai')} onClick={close}>{agent.name}<AgentBadge status={agent.status} /></a>)}
          {found.tasks.map((task) => <button type="button" key={task.id} onClick={() => { close(); openTask(task.id) }}>{task.title}<TaskBadge status={task.status} /></button>)}
          {found.logs.map((entry) => <a key={entry.id} href={href('nhat-ky')} onClick={close}>{entry.message}<small>Nhật ký, {agentName(data!, entry.agentId)}</small></a>)}
        </div>
      )}
    </div>
  )
}
