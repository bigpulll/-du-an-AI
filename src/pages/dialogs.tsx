import { type ReactNode, useEffect, useId, useRef, useState } from 'react'
import { type AgentId, DECISION, FAKE_DATA_AGENTS, type Group, GROUP_LABEL, GROUPS, maxSteps, type Snapshot, type TaskDetail } from '../../shared/types'
import { api } from '../lib/api'
import { time } from '../lib/format'
import { ApprovalFacts } from './Approvals'
import { CreatedFiles, DraftFiles, FileChanges } from './FileChanges'
import { agentName, FakeTag, RetryButton, ReviewForm, TaskBadge, TaskLink, useAction } from './parts'
import { TaskNumbers } from './TaskNumbers'

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog ref={ref} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose() }}>
      <header><h2 id={titleId}>{title}</h2><button type="button" className="button icon" aria-label="Đóng" onClick={onClose}>×</button></header>
      {children}
    </dialog>
  )
}

const KEY_SOURCE: Record<string, { url: string; note: string }> = {
  GEMINI_API_KEY: { url: 'https://aistudio.google.com/apikey', note: 'Gói miễn phí không tốn tiền, nhưng giới hạn số lượt mỗi ngày và Google được dùng nội dung gửi lên. Đừng giao việc có thông tin bí mật.' },
  ANTHROPIC_API_KEY: { url: 'https://platform.claude.com', note: 'Claude tính tiền theo lượng dùng. Web dừng khi chạm hạn mức ngày.' },
  OPENAI_API_KEY: { url: 'https://platform.openai.com/api-keys', note: 'OpenAI tính tiền API theo lượng dùng, tách riêng với gói ChatGPT Plus hay Pro. Web dừng khi chạm hạn mức ngày.' },
}

/** Hiện thay cho hộp Giao việc khi .env chưa có key. Không có ô nhập key: key chỉ nằm trong .env. */
export function KeyDialog({ missingKey, workspace, onClose }: { missingKey: string; workspace: string | null; onClose: () => void }) {
  const source = KEY_SOURCE[missingKey]
  const folder = workspace?.replace(/[\\/]workspace$/, '')
  return (
    <Dialog title="Đặt API key để bắt đầu" onClose={onClose}>
      <div className="task-detail">
        <p>Agent làm việc bằng model thật nên cần API key. Chưa có key thì chưa giao việc được.</p>
        <ol className="steps">
          {source && <li>Lấy key ở <a href={source.url} target="_blank" rel="noreferrer">{source.url.replace('https://', '')}</a>.</li>}
          <li>Mở cửa sổ cmd mới, dán ba dòng này để mở tệp <code>.env</code>:
            <pre>{`cd /d "${folder ?? 'thư mục dự án'}"\nif not exist .env copy .env.example .env\nnotepad .env`}</pre>
          </li>
          <li>Dán key vào ngay sau dòng <code>{missingKey}=</code> (chưa có dòng này thì thêm vào cuối tệp) rồi lưu.</li>
          <li>Ở cửa sổ đang chạy web, bấm Ctrl+C rồi chạy lại <code>npm run dev</code>.</li>
        </ol>
        {source && <p className="hint-text">{source.note}</p>}
        <p className="hint-text">Key chỉ để trong <code>.env</code>. Đừng dán vào việc giao cho agent, tin nhắn hay ảnh chụp.{missingKey === 'GEMINI_API_KEY' && ' Muốn dùng Claude thì đặt AI_PROVIDER=anthropic và điền ANTHROPIC_API_KEY. Muốn dùng ChatGPT thì đặt AI_PROVIDER=openai và điền OPENAI_API_KEY.'}</p>
      </div>
    </Dialog>
  )
}

export function AssignDialog({ data, initial, onClose, onCreated }: { data: Snapshot; initial: AgentId; onClose: () => void; onCreated: (id: number, agentId: AgentId) => void }) {
  const [agentId, setAgentId] = useState<AgentId>(initial)
  const [title, setTitle] = useState('')
  const [detail, setDetail] = useState('')
  const [group, setGroup] = useState<Group | ''>('')
  const { busy, error, run } = useAction()
  const readOnly = data.agents.some((agent) => agent.id === agentId && !agent.writes)
  const writers = data.agents.filter((agent) => agent.writes).map((agent) => agent.name).join(', ')

  return (
    <Dialog title="Giao việc" onClose={onClose}>
      <form onSubmit={(event) => {
        event.preventDefault()
        void run(async () => onCreated((await api.assign({ agentId, title, detail, group: group || null })).id, agentId))
      }}>
        <label>{agentId === 'pm' ? 'Lệnh' : 'Mục tiêu'}<input required minLength={3} maxLength={200} autoFocus value={title} onChange={(event) => setTitle(event.target.value)} /></label>
        <label>Giao cho
          <select value={agentId} onChange={(event) => setAgentId(event.target.value as AgentId)}>
            {data.agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}
          </select>
        </label>
        {agentId === 'pm' && <p className="hint-text">Quản lý lập kế hoạch tối đa {data.orderLimits.tasks} việc cho bạn duyệt một lần, rồi giao việc, kiểm tra và báo cáo. Mỗi lệnh dùng tối đa {data.orderLimits.calls} lượt gọi model và {data.orderLimits.usd.toLocaleString('vi-VN')} USD. Việc nhỏ thì giao thẳng cho một agent sẽ rẻ hơn.</p>}
        {FAKE_DATA_AGENTS.includes(agentId) && <p className="hint-text">Agent này đang dùng dữ liệu giả trong workspace/data.</p>}
        {readOnly && agentId !== 'pm' && <p className="hint-text">Agent này chỉ đọc được file, không tạo được. Muốn lưu kết quả vào file thì giao cho: {writers}.</p>}
        <label>Mô tả, số liệu cần dùng (không bắt buộc)<textarea rows={5} maxLength={4000} value={detail} onChange={(event) => setDetail(event.target.value)} /></label>
        <label>{agentId === 'pm' ? 'Cả lệnh có đụng tới (chọn thì kết quả mọi việc đều chờ bạn duyệt)' : 'Việc này có đụng tới'}
          <select value={group} onChange={(event) => setGroup(event.target.value as Group | '')}>
            <option value="">Để hệ thống tự xác định</option>
            {GROUPS.filter((id) => id !== 'none').map((id) => <option key={id} value={id}>{GROUP_LABEL[id]}</option>)}
          </select>
        </label>
        {data.mode.quotaResetAt && <p className="hint-text">Hôm nay đã hết lượt gọi {data.mode.provider}. Việc này sẽ nằm chờ và tự chạy khoảng {time(data.mode.quotaResetAt)}.</p>}
        <p className="hint-text">{agentId === 'pm' ? 'Kế hoạch sẽ hiện ở trang Lệnh và Chờ duyệt. Chưa duyệt thì chưa việc nào được giao.' : 'Làm xong, kết quả sẽ vào Chờ duyệt để bạn xem.'}</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <footer><button type="button" className="button" onClick={onClose}>Huỷ</button><button type="submit" className="button primary" disabled={busy}>{agentId === 'pm' ? 'Ra lệnh' : 'Giao việc'}</button></footer>
      </form>
    </Dialog>
  )
}

export function TaskDialog({ id, data, now, onClose }: { id: number; data: Snapshot; now: number; onClose: () => void }) {
  const [task, setTask] = useState<TaskDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Việc đổi trạng thái thì tải lại nội dung.
  const pending = task?.approvals.find((approval) => approval.status === 'pending')
  const version = data.tasks.find((item) => item.id === id)?.updatedAt

  useEffect(() => {
    let current = true
    api.task(id).then((next) => {
      if (!current) return
      setTask(next)
      setError(null)
    }).catch((cause: Error) => current && setError(cause.message))
    return () => { current = false }
  }, [id, version])

  return (
    <Dialog title={task?.title ?? 'Công việc'} onClose={onClose}>
      {error && <p className="form-error" role="alert">{error}</p>}
      {!task && !error && <p role="status">Đang tải…</p>}
      {task && (
        <div className="task-detail">
          <p><TaskBadge status={task.status} />, {agentName(data, task.agentId)}, {task.parent ? 'Quản lý giao' : 'giao'} lúc {time(task.createdAt, now)}{task.steps > 0 && `, đã dùng ${task.steps}/${maxSteps(task.agentId)} lượt`} <FakeTag agentId={task.agentId} /></p>
          {task.parent && <p>Thuộc lệnh: <TaskLink id={task.parent.id}>{task.parent.title}</TaskLink></p>}
          {task.error && <p className="form-error">{task.error}</p>}
          {(task.status === 'failed' || task.status === 'paused') && <div><RetryButton taskId={task.id} /></div>}
          {task.detail && <section><h3>Mô tả</h3><p className="pre">{task.detail}</p></section>}
          {task.step && task.step.criteria.length > 0 && <section><h3>Tiêu chí hoàn thành</h3><ul className="criteria">{task.step.criteria.map((item) => <li key={item}>{item}</li>)}</ul></section>}
          {task.checks.length > 0 && (
            <section>
              <h3>Quản lý kiểm tra</h3>
              <ul className="rows">{task.checks.map((check) => <li key={check.id}><div className="grow">{check.passed ? '✓ Đạt' : '↺ Chưa đạt'}: {check.reason}<small>{time(check.at, now)}</small></div></li>)}</ul>
            </section>
          )}
          {task.approvals.map((approval) => (
            <section key={approval.id}>
              <h3>{approval.status === 'pending' ? 'Đang chờ duyệt' : approval.status === 'withdrawn' ? 'Đã rút vì lệnh dừng' : DECISION[approval.status].label}: {approval.action}</h3>
              {approval.group !== 'none' && <ApprovalFacts approval={approval} />}
              {approval.note && <p>Ghi chú của bạn: {approval.note}</p>}
              <FileChanges changes={task.fileChanges.filter((change) => change.approvalId === approval.id)} status={approval.status} />
            </section>
          ))}
          {task.children.length > 0 && (
            <section>
              <h3>Việc đã giao</h3>
              <ul className="rows">
                {task.children.map((child) => {
                  // Trạng thái lấy từ dữ liệu realtime nếu có, vì việc con đổi mà việc này không đổi.
                  const latest = data.tasks.find((item) => item.id === child.id) ?? child
                  return (
                    <li key={child.id}>
                      <div className="grow"><TaskLink id={child.id}>{child.title}</TaskLink><small>{agentName(data, child.agentId)}</small></div>
                      <TaskBadge status={latest.status} />
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
          {task.result && <section><h3>{task.status === 'done' ? (task.agentId === 'pm' ? 'Báo cáo' : 'Kết quả') : task.agentId === 'pm' ? 'Kế hoạch' : 'Bản nháp'}</h3><p className="pre">{task.result}</p></section>}
          {task.data && <section><h3>Số liệu</h3><TaskNumbers data={task.data} /></section>}
          <DraftFiles files={task.draftFiles} />
          <CreatedFiles files={task.createdFiles} workspace={data.workspace} />
          {/* Đặt cuối để đọc xong kết quả rồi mới quyết định. */}
          {pending && <section><h3>Quyết định của bạn</h3><ReviewForm key={pending.id} approval={pending} /></section>}
        </div>
      )}
    </Dialog>
  )
}
