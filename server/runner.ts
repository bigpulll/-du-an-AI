import { type AgentId, type Approval, type Group, GROUP_LABEL } from '../shared/types'
import { BudgetError, type Gateway } from './llm/gateway'
import { AgentOutput, ProviderError } from './llm/types'
import { classify } from './policy'
import type { FullTask, Store } from './store'
import { vnDay } from './time'

/** Lỗi do thao tác không hợp lệ, hiện thẳng cho người dùng. */
export class ActionError extends Error {
  constructor(message: string, readonly status: 404 | 409) {
    super(message)
  }
}

const SYSTEM_RULES = `Bạn chỉ có quyền đọc. Bạn không có công cụ nào để thực hiện hành động: chỉ phân tích, soạn nháp và đề xuất.
Tổng giám đốc là người quyết định cuối cùng.

Bốn nhóm việc luôn phải chờ duyệt, ghi vào trường group:
- money: thanh toán, hoàn tiền, đổi giá, mua dịch vụ, tăng hạn mức
- ads: bật, tắt, đổi ngân sách hoặc nội dung chiến dịch quảng cáo
- accounts: tạo, khoá, xoá, đổi quyền, đổi mật khẩu tài khoản
- release: đưa bản game lên cửa hàng, cập nhật máy chủ thật, đăng thông báo công khai
Không chắc thuộc nhóm nào thì ghi unsure. Chỉ ghi none khi việc thuần đọc, phân tích hoặc soạn nháp.

Trường request mô tả việc cần duyệt: làm gì, vì sao, tốn bao nhiêu, ảnh hưởng tới ai, có hoàn tác được không.
Không bịa số liệu. Thiếu dữ liệu thì nói rõ đang thiếu gì. Không nói là đã thực hiện việc gì ngoài phân tích và soạn thảo.
Viết tiếng Việt, văn bản thuần không dùng ký hiệu Markdown, ngắn gọn, nói kết quả trước, tối đa khoảng 600 từ.`

export class Runner {
  private readonly active = new Set<Promise<void>>()
  private stopped = false

  constructor(private readonly store: Store, private readonly gateway: Gateway, private readonly maxOutputTokens: number) {}

  /** Gọi một lần khi khởi động, trước khi nhận việc mới. */
  recover() {
    const { store } = this
    store.settleInterruptedCalls()
    for (const task of store.tasksWith('running')) {
      store.moveTask(task.id, ['running'], { status: 'failed', error: 'Backend tắt khi việc đang chạy. Bấm "Chạy lại" để làm tiếp.', finishedAt: null })
      store.log('error', `Việc bị ngắt khi backend tắt: ${task.title}`, task.agentId, task.id)
    }
  }

  assign(input: { agentId: AgentId; title: string; detail: string; group: Group | null; demo?: boolean }): number {
    const id = this.store.transaction(() => {
      const taskId = this.store.createTask(input)
      this.store.log('task', input.demo ? `Nhận việc giả lập: ${input.title}` : `Tổng giám đốc giao việc: ${input.title}`, input.agentId, taskId)
      return taskId
    })
    this.pump()
    return id
  }

  retry(taskId: number) {
    const task = this.store.task(taskId)
    if (!task) throw new ActionError('Không tìm thấy công việc này.', 404)
    if (!this.store.moveTask(taskId, ['failed', 'paused'], { status: 'queued', error: null })) {
      throw new ActionError('Chỉ chạy lại được việc đang lỗi hoặc đang tạm dừng.', 409)
    }
    this.store.setMood(task.agentId, 'idle')
    this.store.log('task', `Chạy lại: ${task.title}`, task.agentId, taskId)
    this.pump()
  }

  decide(approvalId: number, decision: 'approved' | 'rejected', note: string | null) {
    const { store } = this
    const approval = store.approval(approvalId)
    if (!approval) throw new ActionError('Không tìm thấy yêu cầu này.', 404)
    store.transaction(() => {
      if (!store.decideApproval(approvalId, decision, note)) throw new ActionError('Yêu cầu này đã được xử lý trước đó.', 409)
      store.moveTask(approval.taskId, ['awaiting'], decision === 'approved' ? { status: 'queued' } : { status: 'rejected', finishedAt: store.now() })
      const verb = decision === 'approved' ? 'duyệt' : 'từ chối'
      store.log('approval', `Tổng giám đốc ${verb}: ${approval.action}${note ? `. Ghi chú: ${note}` : ''}`, approval.agentId, approval.taskId)
    })
    this.pump()
  }

  /** Sang ngày mới thì các việc dừng vì hết ngân sách được xếp hàng lại. */
  resumePaused() {
    const today = vnDay(this.store.now())
    const resumed = this.store.tasksWith('paused').filter((task) => vnDay(task.updatedAt) < today)
    for (const task of resumed) this.store.moveTask(task.id, ['paused'], { status: 'queued', error: null })
    if (resumed.length) {
      this.store.log('budget', `Ngân sách ngày mới đã mở, chạy tiếp ${resumed.length} việc`)
      this.pump()
    }
  }

  /** Mỗi agent làm một việc một lúc, các agent khác nhau chạy song song. */
  pump() {
    if (this.stopped) return
    for (const task of this.store.nextTasks()) {
      if (!this.store.moveTask(task.id, ['queued'], { status: 'running', error: null })) continue
      this.store.setMood(task.agentId, 'idle')
      const work = this.run(task).finally(() => {
        this.active.delete(work)
        this.pump()
      })
      this.active.add(work)
    }
  }

  stop() {
    this.stopped = true
  }

  /** Chờ mọi việc đang chạy xong, kể cả việc được xếp hàng tiếp theo. */
  async settled() {
    while (this.active.size) await Promise.all(this.active)
  }

  private async run(task: FullTask) {
    const { store } = this
    try {
      const approvals = store.approvalsOf(task.id)
      const approved = approvals.at(-1)?.status === 'approved' ? approvals.at(-1) : undefined
      const { name, role } = store.agentInfo(task.agentId)
      const reply = await this.gateway.call({
        agentId: task.agentId,
        taskId: task.id,
        demo: task.demo === 1,
        maxOutputTokens: this.maxOutputTokens,
        system: `Bạn là agent phòng ${name} của một công ty game. Nhiệm vụ: ${role}.\n\n${SYSTEM_RULES}`,
        prompt: promptFor(task, approved),
      })
      if (reply.problem) throw new ProviderError(reply.problem, { maybeBilled: true, retryable: false })
      this.finish(task, parse(reply.text), approved)
    } catch (error) {
      this.fail(task, error)
    }
  }

  private finish(task: FullTask, output: AgentOutput, approved: Approval | undefined) {
    const { store } = this
    const group = approved ? output.group : gate(task, output)
    store.transaction(() => {
      const content = { summary: output.summary, result: output.result }
      if (group === 'none') {
        store.moveTask(task.id, ['running'], { ...content, status: 'done', finishedAt: store.now() })
        store.log('task', `Hoàn thành: ${task.title}`, task.agentId, task.id)
        return
      }
      store.moveTask(task.id, ['running'], { ...content, status: 'awaiting' })
      const { action, reason, cost, impact, reversible } = output.request
      const or = (text: string, fallback: string) => text.trim() || fallback
      store.createApproval({
        taskId: task.id,
        agentId: task.agentId,
        group,
        action: or(action, task.title),
        reason: or(reason, 'Agent chưa nêu lý do'),
        cost: or(cost, 'Agent chưa nêu chi phí'),
        impact: or(impact, 'Agent chưa nêu ảnh hưởng'),
        reversible: or(reversible, 'Agent chưa nêu'),
      })
      store.log('approval', `Xin duyệt (${GROUP_LABEL[group]}): ${or(action, task.title)}`, task.agentId, task.id)
    })
  }

  private fail(task: FullTask, error: unknown) {
    const { store } = this
    if (error instanceof BudgetError) {
      store.moveTask(task.id, ['running'], { status: 'paused', error: error.message })
      store.log('budget', `Tạm dừng vì hết ngân sách hôm nay: ${task.title}`, task.agentId, task.id)
      return
    }
    // Lỗi lạ chỉ in ở máy chủ, không đưa nội dung thô ra giao diện hay nhật ký.
    if (!(error instanceof ProviderError)) console.error(`Việc ${task.id} lỗi:`, error)
    const message = error instanceof ProviderError ? error.message : 'Lỗi không rõ trong backend. Xem cửa sổ chạy backend để biết chi tiết.'
    store.transaction(() => {
      store.moveTask(task.id, ['running'], { status: 'failed', error: message })
      store.setMood(task.agentId, 'error')
      store.log('error', `${task.title}: ${message}`, task.agentId, task.id)
    })
  }
}

/** Phải duyệt nếu model, người giao hoặc bộ từ khoá coi là nhạy cảm. Không bên nào gỡ được cờ của bên khác. */
function gate(task: FullTask, output: AgentOutput): Group {
  if (task.declaredGroup && task.declaredGroup !== 'none') return task.declaredGroup
  if (output.group !== 'none') return output.group
  return classify([task.title, task.detail, output.request.action].join('\n'))
}

function promptFor(task: FullTask, approved: Approval | undefined) {
  const parts = [`Việc: ${task.title}`]
  if (task.detail) parts.push(`Mô tả:\n${task.detail}`)
  if (approved) {
    parts.push(
      `Đề xuất trước của bạn:\n${task.result ?? ''}`,
      `Phần ĐÃ ĐƯỢC DUYỆT: ${approved.action}\nChi phí đã duyệt: ${approved.cost}${approved.note ? `\nGhi chú của Tổng giám đốc: ${approved.note}` : ''}`,
      'Hãy viết bản hoàn chỉnh, đúng phần đã duyệt, để người phụ trách tự thực hiện. Ghi group là none. Nếu cần đổi nội dung, đổi số tiền hoặc thêm hành động mới thì ghi đúng nhóm để xin duyệt lại.',
    )
  }
  return parts.join('\n\n')
}

function parse(text: string): AgentOutput {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    value = null
  }
  const parsed = AgentOutput.safeParse(value)
  if (!parsed.success) throw new ProviderError('Model trả lời không đúng khuôn. Hãy thử lại.', { maybeBilled: true, retryable: false })
  return parsed.data
}
