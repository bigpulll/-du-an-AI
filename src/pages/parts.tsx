import { createContext, type ReactNode, useContext, useState } from 'react'
import { type AgentId, type Approval, AGENT_STATUS, type AgentStatus, GROUP_LABEL, type Snapshot, TASK_STATUS, type TaskStatus } from '../../shared/types'
import { api } from '../lib/api'
import { elapsed } from '../lib/format'

export interface PageProps { data: Snapshot; now: number }

export const OpenTask = createContext<(id: number) => void>(() => {})

export function Status({ of }: { of: { label: string; color: string; icon: string } }) {
  return <span className="status" style={{ color: of.color }}><span aria-hidden="true">{of.icon}</span> {of.label}</span>
}
export const AgentBadge = ({ status }: { status: AgentStatus }) => <Status of={AGENT_STATUS[status]} />
export const TaskBadge = ({ status }: { status: TaskStatus }) => <Status of={TASK_STATUS[status]} />

export const agentName = (data: Snapshot, id: AgentId | null) => data.agents.find((agent) => agent.id === id)?.name ?? 'Hệ thống'

export const Empty = ({ children }: { children: ReactNode }) => <p className="empty">{children}</p>

export function TaskLink({ id, children }: { id: number; children: ReactNode }) {
  const open = useContext(OpenTask)
  return <button type="button" className="link" onClick={() => open(id)}>{children}</button>
}

/** Khoá nút trong lúc gửi và giữ lại lỗi để hiện cạnh nút. */
export function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = async (work: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true)
    setError(null)
    try {
      await work()
      return true
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không thực hiện được. Hãy thử lại.')
      return false
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, run }
}

export function RetryButton({ taskId }: { taskId: number }) {
  const { busy, error, run } = useAction()
  return (
    <>
      <button type="button" className="button" disabled={busy} onClick={() => run(() => api.retry(taskId))}>Chạy lại</button>
      {error && <p className="form-error" role="alert">{error}</p>}
    </>
  )
}

export function DecideButtons({ approval, note }: { approval: Approval; note?: string }) {
  const { busy, error, run } = useAction()
  const decide = (decision: 'approve' | 'reject') => run(() => api.decide(approval.id, decision, note))
  return (
    <div className="decide">
      <button type="button" className="button" disabled={busy} aria-label={`Từ chối: ${approval.action}`} onClick={() => decide('reject')}>Từ chối</button>
      <button type="button" className="button approve" disabled={busy} aria-label={`Duyệt: ${approval.action}`} onClick={() => decide('approve')}>Duyệt</button>
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  )
}

export const approvalMeta = (data: Snapshot, approval: Approval, now: number) =>
  `${agentName(data, approval.agentId)}, ${GROUP_LABEL[approval.group].toLowerCase()}, chờ ${elapsed(approval.createdAt, now)}`

export function BudgetMeter({ costs, simulated }: { costs: Snapshot['costs']; simulated: boolean }) {
  const share = Math.min(1, costs.spentUsd / costs.limitUsd)
  const held = Math.min(1 - share, costs.reservedUsd / costs.limitUsd)
  return (
    <div className={share >= 0.8 ? 'meter high' : 'meter'} role="img" aria-label={`Đã dùng ${Math.round(share * 100)}% hạn mức${simulated ? ', tiền giả lập' : ''}`}>
      <i style={{ width: `${share * 100}%` }} />
      <i className="held" style={{ width: `${held * 100}%` }} />
    </div>
  )
}
