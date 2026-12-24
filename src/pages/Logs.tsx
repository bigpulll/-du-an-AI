import { useEffect, useState } from 'react'
import { type AgentId, LOG_LABEL, type LogEntry, type LogType } from '../../shared/types'
import { api } from '../lib/api'
import { time } from '../lib/format'
import { agentName, Empty, type PageProps, TaskLink, useAction } from './parts'

const PAGE = 50

export function Logs({ data, now }: PageProps) {
  const [agentId, setAgentId] = useState<AgentId | ''>('')
  const [type, setType] = useState<LogType | ''>('')
  const [entries, setEntries] = useState<LogEntry[] | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const more = useAction()
  const newest = data.recentLogs[0]?.id ?? 0
  const filter = { agentId: agentId || undefined, type: type || undefined }

  // Đổi bộ lọc thì tải lại từ đầu.
  useEffect(() => {
    setEntries(null)
    setHasMore(false)
  }, [agentId, type])

  // Có dòng mới thì nối thêm lên đầu, giữ nguyên các trang cũ đã mở.
  useEffect(() => {
    let current = true
    api.logs(filter).then((latest) => {
      if (!current) return
      setError(null)
      setEntries((old) => {
        const last = latest.at(-1)
        const joined = old && last && old.some((entry) => entry.id >= last.id)
        if (!joined) setHasMore(latest.length === PAGE)
        return joined ? [...latest, ...old.filter((entry) => entry.id < last.id)] : latest
      })
    }).catch((cause: Error) => current && setError(cause.message))
    return () => { current = false }
  }, [agentId, type, newest])

  const loadMore = () => more.run(async () => {
    const older = await api.logs({ ...filter, before: entries!.at(-1)!.id })
    setEntries((old) => {
      const last = old?.at(-1)
      return last ? [...old!, ...older.filter((entry) => entry.id < last.id)] : old
    })
    setHasMore(older.length === PAGE)
  })

  return (
    <>
      <h1>Nhật ký</h1>
      <div className="filters">
        <label>Agent
          <select value={agentId} onChange={(event) => setAgentId(event.target.value as AgentId | '')}>
            <option value="">Tất cả</option>
            {data.agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}
          </select>
        </label>
        <label>Loại
          <select value={type} onChange={(event) => setType(event.target.value as LogType | '')}>
            <option value="">Tất cả</option>
            {Object.entries(LOG_LABEL).filter(([id]) => id !== 'system').map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {!entries && !error && <p className="empty" role="status">Đang tải nhật ký…</p>}
      {entries?.length === 0 && <Empty>{agentId || type ? 'Không có dòng nào khớp bộ lọc.' : 'Chưa có gì được ghi.'}</Empty>}
      <ul className="rows log">
        {entries?.map((entry) => (
          <li key={entry.id}>
            <time dateTime={new Date(entry.at).toISOString()}>{time(entry.at, now)}</time>
            <div className="grow">{entry.taskId ? <TaskLink id={entry.taskId}>{entry.message}</TaskLink> : entry.message}<small>{agentName(data, entry.agentId)}, {LOG_LABEL[entry.type].toLowerCase()}</small></div>
          </li>
        ))}
      </ul>
      {hasMore && <button type="button" className="button" disabled={more.busy} onClick={loadMore}>Xem dòng cũ hơn</button>}
      {more.error && <p className="form-error" role="alert">{more.error}</p>}
    </>
  )
}
