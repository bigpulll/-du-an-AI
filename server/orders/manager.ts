import { type AgentId, type Approval, type Decision, GROUP_LABEL, MAX_FIX_ROUNDS, MAX_QUESTIONS, MAX_RETURNS, TASK_STATUS, type TaskStatus } from '../../shared/types'
import { type AgentFiles, profileOf } from '../agents'
import { hasHidden } from '../insight/privacy'
import { BudgetError, type Gateway, HaltedError, OrderLimitError } from '../llm/gateway'
import { type AgentOutput, type OutputKind, parseOutput, ProviderError, type ToolCall, type Turn } from '../llm/types'
import type { FileTools } from '../mcp/client'
import { READ_TOOLS, WRITE_TOOLS } from '../mcp/names'
import type { FullTask, Store, StoredOrder, StoredStep } from '../store'
import type { Outcome } from '../tools'
import { type NewFile, WorkspaceError } from '../workspace'
import { groupOf, planProblems, planText, productPath, stepsOf } from './plan'
import { CHECK_RULES, checkPrompt, planContext, planRules, QA_RULES, qaPrompt, REPORT_RULES, reportPrompt, workPrompt } from './prompts'

/** Số ghi chú cũ gửi kèm mỗi việc. Nhiều hơn thì mỗi lượt gọi đều tốn thêm token. */
export const NOTES_KEPT = 10
/** Số lần Quản lý được viết lại một kế hoạch sai luật trước khi báo lỗi. */
const PLAN_REPAIRS = 2
const SETTLED: TaskStatus[] = ['done', 'failed', 'rejected', 'stopped']
/** Chưa có kết cục, tính cả việc đang chờ Tổng giám đốc. */
const OPEN: TaskStatus[] = ['blocked', 'queued', 'running', 'checking', 'awaiting', 'paused']

export const stepOf = (task: FullTask) => (task.spec === null ? null : JSON.parse(task.spec) as StoredStep)
const usd = (value: number) => `${value.toFixed(value < 0.1 ? 4 : 2).replace('.', ',')} USD`

/**
 * Điều hành lệnh: kế hoạch, thứ tự, kiểm tra, vòng QA, báo cáo. Quyền nằm ở đây chứ không ở lời dặn model:
 * Quản lý chỉ nhận được file mới có tên trong kế hoạch đã duyệt. Nhóm nhạy cảm, ghi đè và xoá luôn thành thẻ chờ Tổng giám đốc.
 */
export class Manager {
  constructor(private readonly store: Store, private readonly gateway: Gateway, private readonly maxOutputTokens: number, private readonly files: AgentFiles, private readonly fileTools: FileTools | null) {}

  // --- Kế hoạch

  orderOf(root: FullTask): StoredOrder {
    return this.store.orderOf(root.id) ?? this.store.createOrder(root.id)
  }

  planRules(order: StoredOrder) {
    return planRules(this.gateway.orderLimits.tasks, order.answers === null)
  }

  planContext(order: StoredOrder) {
    return planContext(order)
  }

  /** Nhận câu trả lời của model: câu hỏi thì chuyển cho Tổng giám đốc, kế hoạch thì kiểm tra luật rồi xin duyệt. */
  async receivePlan(root: FullTask, order: StoredOrder, session: { system: string; prompt: string; turns: Turn[] }, first: string) {
    const { store } = this
    let text = first
    for (let repair = 0; ; repair++) {
      let problems: string[]
      try {
        const plan = parseOutput('plan', text)
        const questions = plan.questions.map((question) => question.trim().slice(0, 500)).filter(Boolean).slice(0, MAX_QUESTIONS)
        if (questions.length && order.answers === null) return this.ask(root, order, questions)
        const steps = stepsOf(plan, root.declaredGroup)
        problems = planProblems(steps, this.gateway.orderLimits.tasks, (path) => {
          if (!this.fileTools) throw new Error('Công cụ file chưa được bật.')
          this.fileTools.checkNew(`lenh-0/ban-1/${path}`)
        }, (text) => this.fileTools?.mentions(text) ?? false)
        if (!problems.length) {
          const summary = plan.summary.trim()
          return store.transaction(() => {
            if (!store.moveTask(root.id, ['running'], { status: 'awaiting', session: null, summary, result: planText(summary, steps) })) throw new HaltedError()
            store.patchOrder(order.id, { plan: steps })
            const limits = this.gateway.orderLimits
            const waiting = steps.filter((step) => step.group !== 'none').length
            store.createApproval({
              taskId: root.id, agentId: 'pm', purpose: 'plan', group: 'none',
              action: `Kế hoạch: ${root.title}`,
              reason: summary,
              cost: `Tối đa ${limits.calls} lượt gọi model và ${usd(limits.usd)} cho cả lệnh`,
              impact: `${steps.length} việc.${waiting ? ` ${waiting} việc vẫn phải chờ bạn duyệt kết quả.` : ''}`,
              reversible: 'Dừng được bất cứ lúc nào. File đã tạo được giữ lại',
            })
            store.log('approval', `Quản lý trình kế hoạch ${steps.length} việc: ${root.title}`, 'pm', root.id)
          })
        }
      } catch (error) {
        if (!(error instanceof ProviderError)) throw error
        problems = [error.message]
      }
      if (repair >= PLAN_REPAIRS) throw new ProviderError(`Quản lý chưa lập được kế hoạch hợp lệ: ${problems[0]} Hãy viết lệnh rõ hơn hoặc chia nhỏ rồi chạy lại.`, { maybeBilled: true, retryable: false })
      store.log('task', `Kế hoạch chưa hợp lệ, Quản lý viết lại: ${problems.slice(0, 3).join(' ')}`, 'pm', root.id)
      text = await this.once(root, 'pm', 'plan', session.system, `${session.prompt}\n\nKế hoạch bạn vừa gửi:\n${text}\n\nBackend không nhận vì:\n${problems.map((problem) => `- ${problem}`).join('\n')}\nHãy gửi lại trọn kế hoạch đã sửa.`)
    }
  }

  private ask(root: FullTask, order: StoredOrder, questions: string[]) {
    const { store } = this
    store.transaction(() => {
      if (!store.moveTask(root.id, ['running'], { status: 'awaiting', session: null })) throw new HaltedError()
      store.patchOrder(order.id, { questions })
      store.log('task', `Quản lý hỏi lại ${questions.length} câu trước khi lập kế hoạch`, 'pm', root.id)
    })
  }

  /** Trả về false nếu lệnh không còn chờ câu trả lời. */
  answer(order: StoredOrder, answers: string[]): boolean {
    const { store } = this
    if (order.answers !== null || !order.questions.length) return false
    return store.transaction(() => {
      if (!store.moveTask(order.taskId, ['awaiting'], { status: 'queued', steps: 0 })) return false
      store.patchOrder(order.id, { answers: order.questions.map((question, index) => `- ${question}\n  Trả lời: ${answers[index]?.trim() || 'Không trả lời, Quản lý tự chọn.'}`).join('\n') })
      store.log('task', 'Tổng giám đốc đã trả lời câu hỏi của Quản lý', 'pm', order.taskId)
      return true
    })
  }

  /** Kế hoạch được đồng ý: tạo đúng các việc trong đó, không hơn. */
  private start(root: FullTask, order: StoredOrder) {
    const { store } = this
    store.moveTask(root.id, ['awaiting'], { status: 'delegating' })
    store.patchOrder(order.id, { phase: 'work', folder: this.freeFolder(order.id) })
    for (const { agentId, title, detail, ...step } of order.plan ?? []) {
      store.createTask({ agentId, title, detail, group: step.group === 'none' ? null : step.group, parentId: root.id, step, status: 'blocked' })
    }
    this.advance(root.id)
  }

  /** Dữ liệu từng bị xoá mà workspace/ còn thì số lệnh dùng lại từ đầu: tránh thư mục cũ. */
  private freeFolder(id: number): string {
    for (let index = 1; ; index++) {
      const folder = `lenh-${id}${index > 1 ? `-${index}` : ''}`
      if (!this.fileTools?.exists(folder)) return folder
    }
  }

  // --- Giao việc

  /** Gọi sau mỗi lần một việc có kết cục: giao việc đã đủ đầu vào, rồi chuyển sang QA hoặc báo cáo khi hết việc. */
  advance(rootId: number) {
    const { store } = this
    const root = store.task(rootId)
    if (root?.status !== 'delegating') return
    const order = store.orderOf(rootId)!
    for (let changed = true; changed;) {
      changed = false
      const children = store.childrenOf(rootId)
      const byNo = new Map(children.map((task) => [stepOf(task)!.no, task]))
      for (const task of children) {
        if (task.status !== 'blocked') continue
        const before = stepOf(task)!.dependsOn.map((no) => byNo.get(no)!)
        const dead = before.find(({ status }) => status !== 'done' && SETTLED.includes(status))
        if (dead) {
          store.moveTask(task.id, ['blocked'], { status: 'stopped', error: `Không làm vì việc ${stepOf(dead)!.no} không có kết quả dùng được.`, finishedAt: store.now() })
          store.log('task', `Bỏ qua "${task.title}": việc trước không có kết quả dùng được`, task.agentId, task.id)
          changed = true
        } else if (before.every(({ status }) => status === 'done')) {
          this.hand(task)
        }
      }
    }
    const children = store.childrenOf(rootId)
    if (children.some(({ status }) => OPEN.includes(status))) return
    if (!order.limited && this.nextRound(root, order, children)) return
    store.patchOrder(order.id, { phase: 'report' })
    store.moveTask(rootId, ['delegating'], { status: 'queued', steps: 0, session: null })
  }

  private hand(task: FullTask) {
    this.store.moveTask(task.id, ['blocked'], { status: 'queued', handedAt: this.store.now() })
    this.store.log('task', `Quản lý giao việc: ${task.title}`, task.agentId, task.id)
  }

  /** Có sản phẩm thì QA rà, QA thấy lỗi thì Lập trình sửa rồi QA rà lại. Trả về false khi không còn gì phải làm. */
  private nextRound(root: FullTask, order: StoredOrder, children: FullTask[]): boolean {
    const files = this.store.orderFiles(order)
    if (!files.length) return false
    const last = children.at(-1)!
    const lastStep = stepOf(last)!
    const fixes = children.filter((task) => stepOf(task)!.kind === 'fix').length
    const base = { no: children.length + 1, dependsOn: [], group: 'none' as const }
    if (lastStep.kind === 'work' || (lastStep.kind === 'fix' && last.status === 'done')) {
      this.add(root, 'qa', `Rà sản phẩm cuối${fixes ? ` sau khi sửa lần ${fixes}` : ''}`, '', {
        ...base, kind: 'qa', inputs: `Các file trong ${order.folder}/ban-${order.version}`, outputs: [], criteria: ['Mọi file khớp với lệnh, với tiêu chí từng việc và khớp với nhau'],
      })
      return true
    }
    const issues = lastStep.kind === 'qa' && last.status === 'done' ? lastStep.issues ?? [] : []
    if (!issues.length || fixes >= MAX_FIX_ROUNDS) return false
    this.add(root, 'dev', `Sửa ${issues.length} lỗi QA tìm ra, lần ${fixes + 1}`, issues.map(({ file, problem, fix }, index) => `${index + 1}. ${file}: ${problem}\nCách sửa đề nghị: ${fix}`).join('\n'), {
      ...base, kind: 'fix', inputs: `Danh sách lỗi của QA và các file trong ${order.folder}/ban-${order.version}`, outputs: files, criteria: ['Sửa hết các lỗi trong mô tả', 'Không làm hỏng hay bỏ bớt phần đang đúng'],
    })
    return true
  }

  private add(root: FullTask, agentId: AgentId, title: string, detail: string, step: StoredStep) {
    const { store } = this
    // Nhóm lệnh đã khai báo vẫn áp dụng cho bản sửa. Việc rà chỉ đọc nên không cần.
    const group = step.kind === 'fix' ? root.declaredGroup : null
    const id = store.createTask({ agentId, title, detail, group, parentId: root.id, step: { ...step, group: group ?? 'none' }, status: 'blocked' })
    this.hand(store.task(id)!)
  }

  // --- Agent làm việc trong lệnh

  system(step: StoredStep): string {
    return step.kind === 'qa' ? QA_RULES : 'Riêng trong lệnh này, file bạn tạo là bản nháp, chưa có hiệu lực ngay: Quản lý chấm đạt thì backend mới lưu vào workspace/. Dùng đúng tên file được giao, không thêm tên thư mục nào phía trước. Đọc file của việc trước thì dùng nội dung gửi kèm trong yêu cầu.'
  }

  prompt(task: FullTask, step: StoredStep): string {
    const { store } = this
    const root = store.task(task.parentId!)!
    const order = store.orderOf(root.id)!
    const siblings = store.childrenOf(root.id).map((item) => ({ task: item, step: stepOf(item)! }))
    if (step.kind === 'qa') {
      const done = siblings.filter((item) => item.step.kind === 'work' && item.task.status === 'done')
      return qaPrompt(root, order, task, done, this.product(order), `${order.folder}/ban-${order.version}`)
    }
    const product = step.kind === 'fix' || step.dependsOn.length ? this.product(order) : []
    // Gộp lý do của Quản lý và ghi chú của Tổng giám đốc theo thời gian.
    const feedback = [
      ...store.checksOf(task.id).filter((check) => !check.passed).map(({ at, reason }) => ({ at, reason: `Quản lý: ${reason}` })),
      ...store.approvalsOf(task.id).filter((review) => review.status === 'revised').map(({ id, decidedAt, note }) => {
        const dropped = store.changesOf(id).map(({ path }) => path)
        return { at: decidedAt ?? 0, reason: `Tổng giám đốc: ${note}${dropped.length ? ` (Đề xuất ghi đè, xoá ${dropped.join(', ')} đã bị bỏ, còn cần thì đề xuất lại.)` : ''}` }
      }),
    ].sort((a, b) => a.at - b.at).map(({ reason }) => reason)
    return workPrompt({
      root, order, task, step, feedback,
      before: siblings.filter((item) => step.dependsOn.includes(item.step.no)).map((item) => ({ ...item, files: product.filter(({ path }) => item.step.outputs.includes(path)) })),
      drafts: store.draftFiles(task.id),
      proposed: store.pendingChanges(task.id).map(({ action, path }) => `${action === 'delete' ? 'xoá' : 'ghi đè'} ${path}`),
      product: step.kind === 'fix' ? product : [],
      notes: store.notesFor(task.agentId, task.id, NOTES_KEPT),
    })
  }

  private product(order: StoredOrder): NewFile[] {
    return this.store.orderFiles(order).flatMap((path) => {
      try {
        return [{ path, content: this.fileTools!.read(`${order.folder}/ban-${order.version}/${path}`) }]
      } catch (error) {
        // Tổng giám đốc có thể đã tự xoá hoặc đổi file trong lúc chờ.
        if (error instanceof WorkspaceError) return []
        throw error
      }
    })
  }

  /**
   * Chặn công cụ ghi của việc trong lệnh. File mới chỉ thành bản nháp, và chỉ khi có tên trong kế hoạch đã duyệt.
   * Trả về null thì công cụ chạy như thường.
   */
  intercept(task: FullTask, step: StoredStep, call: ToolCall): Outcome | null {
    if (call.name === READ_TOOLS.list || call.name === READ_TOOLS.read) return null
    const { path: raw, content } = (call.input ?? {}) as { path?: unknown; content?: unknown }
    const path = productPath(String(raw ?? '')).replace(/\p{C}/gu, '?').slice(0, 200)
    const answer = (text: string, log: string, failed: boolean): Outcome => ({ result: { callId: call.id, text, failed }, log, logType: 'file' })
    const deny = (reason: string) => answer(`Lỗi: ${reason}`, `Không thực hiện được: file "${path}". ${reason}`, true)
    if (call.name === WRITE_TOOLS.overwrite || call.name === WRITE_TOOLS.remove) {
      const own = /^(?:\.?[\\/])*(?:workspace[\\/])?lenh-/i.test(String(raw ?? '')) || step.outputs.includes(path)
      return own ? deny('File của lệnh không ghi đè hay xoá được. Hãy dùng công cụ tạo file với tên trong danh sách được giao.') : null
    }
    if (call.name !== WRITE_TOOLS.create) return null
    if (!profileOf(task.agentId).writes) return deny('Bạn không có quyền tạo file.')
    const name = step.outputs.find((output) => output.toLowerCase() === path.toLowerCase())
    if (!name) return deny(`File này không có trong kế hoạch đã duyệt. ${step.outputs.length ? `Chỉ được tạo: ${step.outputs.join(', ')}.` : 'Việc này không có file đầu ra.'}`)
    if (typeof content !== 'string' || !content.trim()) return deny('Thiếu nội dung file.')
    try {
      this.fileTools!.checkNew(`lenh-0/ban-1/${name}`, content)
    } catch (error) {
      if (error instanceof WorkspaceError) return deny(error.message)
      throw error
    }
    // Agent chỉ thấy bản đã ẩn. Tạo lại từ bản đó là làm mất nội dung thật.
    const order = this.store.orderOf(task.parentId!)!
    const base = this.store.draftFiles(task.id).find((file) => file.path === name) ?? this.product(order).find((file) => file.path === name)
    if (base && hasHidden(content) && !hasHidden(base.content)) return deny('Nội dung có thông tin đã được ẩn khi gửi cho bạn, nên không thay bản cũ được. Hãy giữ nguyên file đó và nói rõ ở kết quả.')
    this.store.draftFile(task.id, { path: name, content })
    return answer(`Đã lưu bản nháp ${name} (${Buffer.byteLength(content)} byte).`, `Soạn file nháp ${name}`, false)
  }

  /** Agent nộp kết quả. extra là số liệu đã đối chiếu, nếu có. */
  submit(task: FullTask, step: StoredStep, text: string, output: AgentOutput | null, extra: { data?: string }) {
    const { store } = this
    if (step.kind === 'qa' || !output) return this.submitQa(task, step, text)
    const { action, reason, cost, impact, reversible } = output.request
    const declared = task.declaredGroup && task.declaredGroup !== 'none' ? task.declaredGroup : output.group === 'none' ? null : output.group
    const group = groupOf(task.agentId, [task.title, task.detail, action].join('\n'), declared)
    const or = (value: string, fallback: string) => value.trim() || fallback
    const submitted = {
      group, action: group === 'none' ? task.title : or(action, task.title), reason: or(reason, 'Agent chưa nêu lý do'), cost: or(cost, 'Agent chưa nêu chi phí'),
      impact: or(impact, 'Agent chưa nêu ảnh hưởng'), reversible: or(reversible, 'Agent chưa nêu'),
    }
    const moved = store.moveTask(task.id, ['running'], { ...extra, status: 'checking', session: null, summary: output.summary, result: output.result, spec: JSON.stringify({ ...step, submitted }) })
    if (!moved) throw new HaltedError()
    // Thiếu file thì trả lại luôn, không tốn lượt gọi để chấm.
    const drafted = store.draftFiles(task.id).map(({ path }) => path)
    const missing = step.outputs.filter((path) => !drafted.includes(path))
    if (step.kind === 'fix' ? !drafted.length && !store.hasDrafts(task.id) : missing.length) {
      this.handBack(store.task(task.id)!, step.kind === 'fix' ? 'Chưa tạo lại file nào để sửa lỗi.' : `Chưa tạo đủ file đầu ra, còn thiếu: ${missing.join(', ')}.`)
    }
  }

  private submitQa(task: FullTask, step: StoredStep, text: string) {
    const { store } = this
    const { summary, result, issues } = parseOutput('qa', text)
    store.transaction(() => {
      const found = issues.slice(0, 20)
      const report = [result, found.length ? `Lỗi cần sửa:\n${found.map(({ file, problem }, index) => `${index + 1}. ${file}: ${problem}`).join('\n')}` : 'Không thấy lỗi nào khi đọc file.'].join('\n\n')
      if (!store.moveTask(task.id, ['running'], { status: 'done', session: null, summary, result: report, spec: JSON.stringify({ ...step, issues: found }), finishedAt: store.now() })) throw new HaltedError()
      store.log('task', found.length ? `QA tìm ra ${found.length} lỗi trong sản phẩm` : 'QA rà xong, không thấy lỗi khi đọc file', 'qa', task.id)
      this.advance(task.parentId!)
    })
  }

  // --- Quản lý kiểm tra

  async check(task: FullTask) {
    const { store } = this
    const step = stepOf(task)!
    const root = store.task(task.parentId!)!
    const system = `${this.files.role('pm')}\n\n${CHECK_RULES}`
    const prompt = checkPrompt(root, task, step, store.draftFiles(task.id), store.pendingChanges(task.id), this.files.criteria(task.agentId))
    const text = await this.once(task, 'pm', 'check', system, prompt)
    const { passed, reason } = parseOutput('check', text)
    const why = reason.trim().slice(0, 1500) || (passed ? 'Đạt mọi tiêu chí.' : 'Quản lý không nêu lý do.')
    if (store.task(task.id)?.status !== 'checking') throw new HaltedError()
    if (!passed) return this.handBack(task, why)
    store.transaction(() => {
      store.addCheck(task.id, true, why)
      store.log('approval', `Quản lý chấm đạt: ${task.title}`, task.agentId, task.id)
      const { submitted } = step
      if (submitted!.group === 'none' && !store.hasDrafts(task.id)) return this.complete(task, false)
      // Quản lý không có quyền với bốn nhóm nhạy cảm, ghi đè và xoá.
      store.moveTask(task.id, ['checking'], { status: 'awaiting', error: null })
      store.createApproval({ ...submitted!, taskId: task.id, agentId: task.agentId })
      store.log('approval', `Xin duyệt (${submitted!.group === 'none' ? 'thay đổi file' : GROUP_LABEL[submitted!.group]}): ${submitted!.action}`, task.agentId, task.id)
    })
  }

  /** Trả lại kèm lý do. Đã đủ số lần thì báo Tổng giám đốc. */
  handBack(task: FullTask, reason: string) {
    const { store } = this
    if (!['running', 'checking'].includes(store.task(task.id)!.status)) return
    store.transaction(() => {
      store.addCheck(task.id, false, reason)
      if (task.returns >= MAX_RETURNS) return this.stuck(task, reason)
      const moved = store.moveTask(task.id, ['running', 'checking'], { status: 'queued', steps: 0, session: null, error: null, returns: task.returns + 1, handedAt: store.now() })
      if (moved) store.log('approval', `Quản lý trả lại lần ${task.returns + 1}: ${task.title}. ${reason}`, task.agentId, task.id)
    })
  }

  private stuck(task: FullTask, reason: string) {
    const { store } = this
    const { submitted } = stepOf(task)!
    if (!store.moveTask(task.id, ['running', 'checking'], { status: 'awaiting', session: null, error: null })) return
    store.createApproval({
      taskId: task.id, agentId: task.agentId, purpose: 'stuck', group: submitted?.group ?? task.declaredGroup ?? 'none',
      action: submitted && submitted.group !== 'none' ? submitted.action : task.title, reason,
      cost: submitted?.cost ?? 'Không rõ', impact: submitted?.impact ?? 'Các việc phía sau đang chờ việc này', reversible: submitted?.reversible ?? 'Không rõ',
    })
    store.log('approval', `Quản lý báo việc chưa đạt sau ${task.returns} lần trả lại: ${task.title}. ${reason}`, task.agentId, task.id)
  }

  /** Lỗi khi agent đang làm. Lỗi hết tiền và hết lượt trong ngày do Runner xử lý. */
  failed(task: FullTask, step: StoredStep, message: string) {
    const { store } = this
    if (step.kind !== 'qa' || task.returns < MAX_RETURNS) return this.handBack(task, message)
    store.transaction(() => {
      store.moveTask(task.id, ['running'], { status: 'failed', session: null, error: `QA chưa rà được sản phẩm: ${message}`, finishedAt: store.now() })
      store.log('error', `${task.title}: ${message}`, task.agentId, task.id)
      this.advance(task.parentId!)
    })
  }

  /** Không chấm được thì không coi là đạt. */
  checkFailed(task: FullTask, message: string) {
    const reason = `Quản lý chưa chấm được việc này: ${message}`
    this.store.transaction(() => {
      this.store.addCheck(task.id, false, reason)
      this.stuck(task, reason)
    })
  }

  /** Ghi file vào workspace/ và đóng việc. approval: thẻ Tổng giám đốc vừa đồng ý, gồm cả phần ghi đè, xoá. */
  private complete(task: FullTask, approval: Approval | false) {
    const { store } = this
    const step = stepOf(task)!
    const order = store.orderOf(task.parentId!)!
    const drafts = store.draftFiles(task.id)
    const changes = approval ? store.changesOf(approval.id) : []
    let files = drafts
    let next = order
    // Bản sửa nằm ở thư mục mới, gồm cả các file không đổi, để bản cũ còn nguyên.
    if (step.kind === 'fix' && drafts.length) {
      next = { ...order, version: order.version + 1 }
      files = [...this.product(order).filter(({ path }) => !drafts.some((draft) => draft.path === path)), ...drafts]
    }
    store.transaction(() => {
      store.moveTask(task.id, ['checking', 'awaiting'], { status: 'done', error: null, finishedAt: store.now() })
      store.log('task', `Hoàn thành: ${task.title}`, task.agentId, task.id)
      if (next !== order) store.patchOrder(order.id, { version: next.version })
      const created = files.map(({ path, content }) => ({ path: `${next.folder}/ban-${next.version}/${path}`, content }))
      for (const { path } of created) store.recordCreated(task.id, path)
      if (created.length) store.log('file', `Đã tạo ${created.length} file trong workspace/${next.folder}/ban-${next.version}: ${drafts.map(({ path }) => path).join(', ')}`, task.agentId, task.id)
      for (const { action, path } of changes) store.log('file', `${action === 'delete' ? 'Đã xoá' : 'Đã ghi đè'} file workspace/${path} sau khi được duyệt`, task.agentId, task.id)
      store.dropDraftFiles(task.id)
      this.advance(task.parentId!)
      // Để cuối cùng: không ghi được file thì mọi thứ ở trên cũng không được ghi.
      if (created.length || changes.length) {
        if (!this.fileTools) throw new WorkspaceError('Công cụ file chưa được bật.')
        this.fileTools.apply(changes, created)
      }
    })
  }

  // --- Quyết định của Tổng giám đốc

  /** Gọi bên trong giao dịch của Runner.decide, sau khi quyết định đã được ghi. */
  decided(task: FullTask, approval: Approval, decision: Decision) {
    const { store } = this
    if (task.parentId === null) {
      const order = this.orderOf(task)
      if (decision === 'approved') this.start(task, order)
      else if (decision === 'revised') store.moveTask(task.id, ['awaiting'], { status: 'queued', steps: 0, session: null })
      else store.moveTask(task.id, ['awaiting'], { status: 'rejected', finishedAt: store.now() })
      return
    }
    if (decision === 'approved') return this.complete(task, approval)
    if (decision === 'revised') {
      store.moveTask(task.id, ['awaiting'], { status: 'queued', steps: 0, session: null, returns: 0, handedAt: store.now() })
      return
    }
    store.moveTask(task.id, ['awaiting'], { status: 'rejected', finishedAt: store.now() })
    store.dropDraftFiles(task.id)
    this.advance(task.parentId)
  }

  /** Dừng hẳn một lệnh. Lần gọi model đang dở vẫn bị tính tiền nhưng kết quả bị bỏ. */
  stop(order: StoredOrder): boolean {
    const { store } = this
    return store.transaction(() => {
      if (!store.moveTask(order.taskId, [...OPEN, 'delegating', 'failed'], { status: 'stopped', session: null, error: null, finishedAt: store.now() })) return false
      for (const task of store.childrenOf(order.taskId)) this.halt(task, null)
      store.withdrawApprovals(order.taskId)
      const { calls, spent } = store.orderUsage(order.taskId)
      store.log('task', `Tổng giám đốc dừng lệnh #${order.id}. Đã dùng ${calls} lượt, ${usd(spent)}. File đã tạo được giữ lại`, 'pm', order.taskId)
      return true
    })
  }

  private halt(task: FullTask, error: string | null, from = OPEN) {
    if (!this.store.moveTask(task.id, from, { status: 'stopped', session: null, error, finishedAt: this.store.now() })) return
    this.store.dropDrafts(task.id)
    this.store.dropDraftFiles(task.id)
  }

  /** Chạm giới hạn: không giao thêm việc, rồi báo cáo phần đã có. Việc đang chờ Tổng giám đốc vẫn duyệt được. */
  limit(task: FullTask, message: string) {
    const { store } = this
    store.transaction(() => {
      const order = store.orderOf(task.parentId!)!
      if (!order.limited) store.log('budget', `Lệnh #${order.id} chạm giới hạn nên kết thúc sớm. ${message}`, 'pm', order.taskId)
      store.patchOrder(order.id, { limited: message })
      this.halt(task, message)
      for (const other of store.childrenOf(order.taskId)) this.halt(other, message, ['blocked', 'queued', 'paused'])
      this.advance(order.taskId)
    })
  }

  // --- Báo cáo

  async report(task: FullTask, order: StoredOrder) {
    const { store } = this
    const children = store.childrenOf(task.id)
    const files = store.orderFiles(order)
    const unfinished = this.unfinished(order, children)
    let words: { done: string; howToRun: string; missing: string } | null = null
    let problem = ''
    try {
      const text = await this.once(task, 'pm', 'report', `${this.files.role('pm')}\n\n${REPORT_RULES}`, reportPrompt(task, order, children, files, unfinished), true)
      words = parseOutput('report', text)
    } catch (error) {
      if (error instanceof HaltedError) throw error
      // Báo cáo vẫn phải tới tay Tổng giám đốc, dù model không viết được phần chữ.
      if (!(error instanceof ProviderError || error instanceof BudgetError || error instanceof OrderLimitError)) throw error
      problem = error.message
    }
    const { calls, spent } = store.orderUsage(task.id)
    const folder = this.fileTools && order.folder ? `${this.fileTools.dir}/${order.folder}/ban-${order.version}`.replaceAll('/', this.fileTools.dir.includes('\\') ? '\\' : '/') : ''
    // Phần dở dang do code ghi. Model bảo "Không có" thì không được đứng cạnh danh sách đó.
    const said = words?.missing.trim() ?? ''
    const extra = unfinished.length && /^không( có| còn)?( gì)?[.!]?$/i.test(said) ? '' : said
    const items = (lines: string[]) => lines.map((line) => `- ${line}`).join('\n')
    const report = [
      `ĐÃ LÀM GÌ\n${words?.done.trim() || `Quản lý chưa viết được phần này: ${problem}`}\n${items(children.map((child) => `${profileOf(child.agentId).name}: ${child.title}. ${TASK_STATUS[child.status].label}`))}`,
      `FILE Ở ĐÂU\n${files.length ? `${folder}\n${items(files)}` : 'Lệnh này không tạo file nào. Kết quả là chữ: bấm vào tên từng việc đã giao để đọc trọn vẹn.'}`,
      `CÁCH CHẠY (chưa được chạy thử)\n${words?.howToRun.trim() || 'Chưa có hướng dẫn.'}`,
      `PHẦN CÒN THIẾU\n${[unfinished.length ? items(unfinished) : '', extra].filter(Boolean).join('\n') || 'Không có việc nào dở dang.'}`,
      `CHI PHÍ\n${calls} lượt gọi model, ${usd(spent)} tính theo giá trả phí.`,
    ].join('\n\n')
    store.transaction(() => {
      if (!store.moveTask(task.id, ['running'], { status: 'done', session: null, error: null, summary: words?.done.trim().split('\n')[0]!.slice(0, 300) ?? 'Lệnh đã kết thúc.', result: report, finishedAt: store.now() })) throw new HaltedError()
      store.log('task', `Quản lý báo cáo xong lệnh #${order.id}: ${task.title}`, 'pm', task.id)
    })
  }

  /** Tính bằng mã, để báo cáo không bỏ sót việc dở dang. */
  private unfinished(order: StoredOrder, children: FullTask[]): string[] {
    const lines = children.filter((child) => child.status !== 'done').map((child) => `${child.title}: ${TASK_STATUS[child.status].label.toLowerCase()}${child.error ? `. ${child.error}` : ''}`)
    if (order.limited) lines.push(`Lệnh kết thúc sớm. ${order.limited}`)
    for (const child of children) {
      if (child.status === 'done' && this.store.approvalsOf(child.id).some((item) => item.purpose === 'stuck' && item.status === 'approved')) lines.push(`${child.title}: bạn đã nhận dù chưa đạt tiêu chí của Quản lý`)
    }
    const reviews = children.filter((child) => stepOf(child)!.kind === 'qa')
    const last = reviews.findLast((child) => child.status === 'done')
    // Lỗi đã sửa mà chưa được rà lại thì vẫn phải nêu.
    if (last) {
      const after = children.slice(children.indexOf(last) + 1).some((child) => child.status === 'done')
      for (const { file, problem } of stepOf(last)!.issues ?? []) lines.push(`${after ? 'Đã sửa nhưng QA chưa rà lại' : 'Lỗi QA còn lại'}, ${file}: ${problem}`)
    } else if (this.store.orderFiles(order).length && !reviews.length) {
      lines.push('QA chưa rà sản phẩm cuối')
    }
    return lines
  }

  /** Một lượt gọi model không có công cụ, tính vào giới hạn của lệnh. */
  private async once(task: FullTask, agentId: AgentId, output: OutputKind, system: string, prompt: string, final = false): Promise<string> {
    const reply = await this.gateway.call({
      agentId, taskId: task.id, order: { taskId: task.parentId ?? task.id, final }, 
      // Chấm và báo cáo thì ngắn. Chỉ kế hoạch mới cần viết dài.
      maxOutputTokens: output === 'plan' ? this.gateway.outputLimit(agentId, this.maxOutputTokens) : this.maxOutputTokens,
      output, system, prompt, turns: [], tools: [], lastStep: true,
    })
    if (reply.problem) throw new ProviderError(reply.problem, { maybeBilled: true, retryable: false })
    return reply.text
  }
}
