import { useContext, useEffect } from 'react'
import { usd } from '../lib/format'
import { AgentBadge, FakeTag, OpenTask } from '../pages/parts'
import type { OfficeAgent } from './agents'
import { DEMO } from './source'

const NOTHING_TO_DO: Partial<Record<OfficeAgent['status'], string>> = {
  idle: 'Đang nghỉ ở khu cà phê, chưa có việc.',
  meeting: 'Đang ở phòng họp.',
}

export function AgentPanel({ agent, onClose }: { agent: OfficeAgent; onClose: () => void }) {
  const openTask = useContext(OpenTask)

  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      // Khi hộp thoại công việc đang mở, phím Esc thuộc về hộp thoại đó.
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) onClose()
    }
    addEventListener('keydown', close)
    return () => removeEventListener('keydown', close)
  }, [onClose])

  return (
    <section className="agent-panel" aria-label={`Chi tiết ${agent.name}`}>
      <header>
        <h2>{agent.name}</h2>
        <button type="button" className="button icon" aria-label="Đóng" onClick={onClose}>×</button>
      </header>
      <AgentBadge status={agent.status} /> <FakeTag agentId={agent.id} />
      <dl>
        <dt>Việc đang làm</dt>
        <dd>{agent.currentTask ?? NOTHING_TO_DO[agent.status] ?? 'Chưa có việc.'}</dd>
        <dt>Vai trò</dt>
        <dd>{agent.role}</dd>
        <dt>Quyền</dt>
        <dd>{agent.permission}</dd>
        <dt>Chi phí hôm nay</dt>
        <dd>{usd(agent.costToday)}</dd>
      </dl>
      {agent.currentTaskId !== null && !DEMO && (
        <button type="button" className={agent.status === 'waiting' ? 'button primary' : 'button'} onClick={() => openTask(agent.currentTaskId!)}>
          {agent.status === 'waiting' ? 'Xem và duyệt' : 'Xem công việc'}
        </button>
      )}
    </section>
  )
}
