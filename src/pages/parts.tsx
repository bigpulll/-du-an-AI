import { createContext, type ReactNode, useContext, useId, useRef, useState } from 'react'
import { type AgentId, type Approval, AGENT_STATUS, type AgentStatus, FAKE_DATA_AGENTS, FAKE_DATA_LABEL, DECISION, GROUP_LABEL, MAX_REVISIONS, type Snapshot, TASK_STATUS, type TaskStatus } from '../../shared/types'
import { api } from '../lib/api'
import { elapsed } from '../lib/format'

export interface PageProps { data: Snapshot; now: number }

export const OpenTask = createContext<(id: number) => void>(() => {})

/** Mở hộp Giao việc với agent chọn sẵn. */
export const NewTask = createContext<(agentId: AgentId) => void>(() => {})

export function Status({ of }: { of: { label: string; color: string; icon: string } }) {
  return <span className="status" style={{ color: of.color }}><span aria-hidden="true">{of.icon}</span> {of.label}</span>
}
export const AgentBadge = ({ status }: { status: AgentStatus }) => <Status of={AGENT_STATUS[status]} />
export const TaskBadge = ({ status }: { status: TaskStatus }) => <Status of={TASK_STATUS[status]} />

export const agentName = (data: Snapshot, id: AgentId | null) => data.agents.find((agent) => agent.id === id)?.name ?? 'Hệ thống'

/** Hiện ở mọi chỗ có số liệu hoặc kết quả dựa trên dữ liệu mẫu. */
export const FakeTag = ({ agentId }: { agentId: AgentId }) => (FAKE_DATA_AGENTS.includes(agentId) ? <span className="fake">{FAKE_DATA_LABEL}</span> : null)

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

/** Ba nút giống nhau ở mọi thẻ, nên phải nói rõ mỗi nút dẫn tới đâu. */
const EFFECT: Partial<Record<Approval['purpose'], string>> = {
  plan: 'Đồng ý thì Quản lý bắt đầu giao việc và không hỏi lại từng việc, trừ các việc có ghi chờ bạn duyệt. Từ chối thì lệnh kết thúc.',
  stuck: 'Quản lý đã trả lại đủ số lần mà việc này vẫn chưa đạt. Đồng ý: nhận kết quả hiện có. Yêu cầu sửa: cho làm lại theo ghi chú của bạn. Từ chối: bỏ việc này, các việc phụ thuộc cũng dừng.',
}

/** Ô ghi chú và ba quyết định. Chỗ nào cho duyệt cũng dùng chung phần này. */
export function ReviewForm({ approval }: { approval: Approval }) {
  const { busy, error, run } = useAction()
  const [note, setNote] = useState('')
  const [missing, setMissing] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null)
  const id = useId()
  const left = MAX_REVISIONS - approval.revisions
  const decide = (decision: 'approve' | 'revise' | 'reject') => {
    const empty = decision === 'revise' && !note.trim()
    setMissing(empty)
    if (empty) input.current?.focus()
    else void run(() => api.decide(approval.id, decision, note))
  }
  return (
    <div className="review">
      {EFFECT[approval.purpose] && <p className="hint-text">{EFFECT[approval.purpose]}</p>}
      <label htmlFor={id}>{left > 0 ? 'Ghi chú cho agent, bắt buộc khi yêu cầu sửa' : 'Ghi chú cho agent (không bắt buộc)'}</label>
      <textarea ref={input} id={id} rows={2} value={note} maxLength={500} aria-invalid={missing} aria-describedby={missing ? `${id}-error` : undefined}
        onChange={(event) => { setNote(event.target.value); setMissing(false) }} />
      {missing && <p id={`${id}-error`} className="form-error" role="alert">Hãy ghi rõ cần sửa gì để agent làm lại.</p>}
      {approval.fileChanges > 0 && <p className="hint-text">Đồng ý thì {approval.fileChanges} thay đổi file ở trên được áp dụng ngay. Yêu cầu sửa hoặc từ chối thì file cũ giữ nguyên.</p>}
      <div className="decide">
        <button type="button" className="button" disabled={busy} aria-label={`Từ chối: ${approval.action}`} onClick={() => decide('reject')}>{DECISION.rejected.label}</button>
        {left > 0 && <button type="button" className="button" disabled={busy} aria-label={`Yêu cầu sửa: ${approval.action}`} onClick={() => decide('revise')}>{DECISION.revised.label}</button>}
        <button type="button" className="button approve" disabled={busy} aria-label={`Đồng ý: ${approval.action}`} onClick={() => decide('approve')}>{DECISION.approved.label}</button>
      </div>
      <small>{left > 0 ? `Còn ${left} lần yêu cầu sửa.` : `Đã sửa đủ ${MAX_REVISIONS} lần, chỉ còn đồng ý hoặc từ chối.`}</small>
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  )
}

export const approvalMeta = (data: Snapshot, approval: Approval, now: number) =>
  `${agentName(data, approval.agentId)}, ${approval.purpose === 'stuck' ? 'chưa đạt, ' : ''}${approval.group === 'none' ? '' : `nhóm ${GROUP_LABEL[approval.group].toLowerCase()}, `}${approval.revisions ? `bản sửa lần ${approval.revisions}, ` : ''}chờ ${elapsed(approval.createdAt, now)}`

export function BudgetMeter({ costs }: { costs: Snapshot['costs'] }) {
  const share = Math.min(1, costs.spentUsd / costs.limitUsd)
  const held = Math.min(1 - share, costs.reservedUsd / costs.limitUsd)
  return (
    <div className={share >= 0.8 ? 'meter high' : 'meter'} role="img" aria-label={`Đã dùng ${Math.round(share * 100)}% hạn mức`}>
      <i style={{ width: `${share * 100}%` }} />
      <i className="held" style={{ width: `${held * 100}%` }} />
    </div>
  )
}
