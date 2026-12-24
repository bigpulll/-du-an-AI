import { useContext, useEffect } from 'react'
import { usd } from '../lib/format'
import { AgentBadge, FakeTag, OpenTask } from '../pages/parts'
import type { OfficeAgent } from './agents'
import { DEMO } from './source'

const NOTHING_TO_DO: Partial<Record<OfficeAgent['status'], string>> = {
  idle: 'Đang nghỉ ở khu cà phê, chưa có việc.',
  meeting: 'Đang ở phòng họp.',
}

const TASK_LABEL: Partial<Record<OfficeAgent['status'], string>> = { waiting: 'Việc chờ duyệt', error: 'Việc bị lỗi', meeting: 'Đang họp về' }

export function AgentPanel({ agent, onClose }: { agent: OfficeAgent; onClose: () => void }) {
  const openTask = useContext(OpenTask)
  // Đang chờ duyệt thì mở đúng việc ghi trong bảng, còn lại mở kết quả chờ lâu nhất.
  const review = agent.status === 'waiting' ? agent.currentTaskId ?? undefined : agent.pendingTasks[0]

  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      // Khi hộp thoại công việc đang mở, phím Esc thuộc về hộp thoại đó.
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) onClose()
    }
    addEventListener('keydown', close)
    return () => removeEventListener('keydown', close)
  }, [onClose])

  return (
    <section className="agent-panel" data-keep-clear aria-label={`Chi tiết ${agent.name}`}>
      <header>
        <h2>{agent.name}</h2>
        <button type="button" className="button icon" aria-label="Đóng" onClick={onClose}>×</button>
      </header>
      <AgentBadge status={agent.status} /> <FakeTag agentId={agent.id} />
      <dl>
        <dt>{TASK_LABEL[agent.status] ?? 'Việc đang làm'}</dt>
        <dd>{agent.currentTask ?? NOTHING_TO_DO[agent.status] ?? 'Chưa có việc.'}</dd>
        {agent.pendingTasks.length > 0 && (
          <>
            <dt>Chờ bạn duyệt</dt>
            <dd>{agent.pendingTasks.length} kết quả</dd>
          </>
        )}
        <dt>Vai trò</dt>
        <dd>{agent.role}</dd>
        <dt>Quyền</dt>
        <dd>{agent.permission}</dd>
        <dt>Chi phí hôm nay</dt>
        <dd>{usd(agent.costToday)}</dd>
      </dl>
      {!DEMO && (
        <div className="panel-actions">
          {review !== undefined && <button type="button" className="button primary" onClick={() => openTask(review)}>Xem và duyệt</button>}
          {agent.currentTaskId !== null && agent.status !== 'waiting' && (
            <button type="button" className="button" onClick={() => openTask(agent.currentTaskId!)}>Xem việc đang làm</button>
          )}
        </div>
      )}
    </section>
  )
}
