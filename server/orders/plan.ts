import { type AgentId, type Group, GROUP_LABEL, MAX_OUTPUTS, type Step } from '../../shared/types'
import { AGENTS, profileOf } from '../agents'
import type { PlanOutput } from '../llm/types'
import { classify } from '../policy'

export interface PlannedStep extends Step { agentId: AgentId; title: string; detail: string }

const MAX_CRITERIA = 6
/** Bộ lọc từ khoá hoặc agent nào cũng đủ để một việc phải chờ Tổng giám đốc. declared: nhóm chọn cho cả lệnh. */
export function groupOf(agentId: AgentId, text: string, declared: Group | null): Group {
  if (declared && declared !== 'none') return declared
  return agentId === 'ua' ? 'ads' : classify(text, agentId)
}

/** Agent hay ghi kèm tên thư mục. Tên file trong kế hoạch luôn tính từ thư mục sản phẩm của lệnh. */
export const productPath = (path: string) => path.normalize('NFC').replaceAll('\\', '/').replace(/^(?:\.\/)+/, '').replace(/^workspace\//i, '').replace(/^lenh-[\d-]+\/ban-\d+\//i, '')

const oneLine = (text: string, limit: number) => text.replace(/\s+/g, ' ').trim().slice(0, limit)

/** Chuẩn hoá kế hoạch của model và gắn nhóm phải duyệt. */
export function stepsOf(plan: PlanOutput, declared: Group | null): PlannedStep[] {
  return plan.tasks.map((task, index) => {
    const title = oneLine(task.title, 200)
    const detail = task.detail.trim().slice(0, 4000)
    return {
      no: index + 1, kind: 'work', agentId: task.agentId, title, detail,
      inputs: task.inputs.trim().slice(0, 1000),
      outputs: [...new Set(task.outputs.map((path) => productPath(path.trim())).filter(Boolean))],
      criteria: task.criteria.map((item) => oneLine(item, 400)).filter(Boolean),
      dependsOn: [...new Set(task.dependsOn)].sort((a, b) => a - b),
      group: groupOf(task.agentId, `${title}\n${detail}`, declared),
    }
  })
}

/**
 * Kế hoạch sai luật thì trả lại cho Quản lý, không tự sửa: Tổng giám đốc phải duyệt đúng bản sẽ chạy.
 * checkPath báo lỗi nếu tên file không được phép. namesExisting cho biết việc có nhắc tới file đã có trong workspace/ không.
 */
export function planProblems(steps: PlannedStep[], maxTasks: number, checkPath: (path: string) => void, namesExisting: (text: string) => boolean = () => false): string[] {
  const problems: string[] = []
  if (!steps.length) problems.push('Kế hoạch chưa có việc nào.')
  if (steps.length > maxTasks) problems.push(`Có ${steps.length} việc, tối đa ${maxTasks}.`)
  const owners = new Map<string, number>()
  for (const { no, agentId, title, detail, inputs, outputs, criteria, dependsOn } of steps) {
    const at = `Việc ${no}`
    if (title.length < 3) problems.push(`${at}: thiếu tên việc.`)
    if (!criteria.length || criteria.length > MAX_CRITERIA) problems.push(`${at}: cần 1 đến ${MAX_CRITERIA} tiêu chí hoàn thành.`)
    if (dependsOn.some((before) => before < 1 || before >= no)) problems.push(`${at}: dependsOn chỉ được ghi số của việc đứng trước.`)
    if (outputs.length && !profileOf(agentId).writes) {
      problems.push(`${at}: ${profileOf(agentId).name} chỉ được đọc nên không có file đầu ra. Giao việc tạo file cho ${AGENTS.filter((agent) => agent.writes).map((agent) => agent.name).join(', ')}, hoặc để outputs trống.`)
    }
    // Sửa hay xoá file đã có đi bằng đề xuất chờ duyệt, nên không có file mới.
    if (!outputs.length && profileOf(agentId).writes && !namesExisting(`${title}\n${detail}\n${inputs}`)) {
      problems.push(`${at}: chưa có file sản phẩm. ${profileOf(agentId).name} tạo được file, nên hãy ghi tên file vào outputs, ví dụ .md cho tài liệu. Chỉ để trống khi việc là sửa hoặc xoá file đã có, và phải ghi rõ tên file đó trong mô tả.`)
    }
    if (outputs.length > MAX_OUTPUTS) problems.push(`${at}: có ${outputs.length} file, tối đa ${MAX_OUTPUTS}.`)
    for (const path of outputs) {
      try {
        if (!/\.[\p{L}\p{N}]+$/u.test(path)) throw new Error('Tên file phải có đuôi, ví dụ .html hoặc .md.')
        checkPath(path)
      } catch (error) {
        problems.push(`${at}, file "${path}": ${(error as Error).message}`)
      }
      // Windows không phân biệt chữ hoa và chữ thường.
      const key = path.toLowerCase()
      const owner = owners.get(key)
      if (owner) problems.push(`${at}: file "${path}" đã thuộc việc ${owner}. Mỗi file chỉ do một việc tạo.`)
      else owners.set(key, no)
    }
  }
  return problems
}

/** Bản chữ của kế hoạch, để lưu cùng việc của Quản lý và gửi lại khi phải lập lại. */
export const planText = (summary: string, steps: PlannedStep[]) => [
  summary,
  ...steps.map(({ no, agentId, title, detail, inputs, outputs, criteria, dependsOn, group }) => [
    `${no}. ${profileOf(agentId).name}: ${title}`,
    detail && `Mô tả: ${detail}`,
    inputs && `Đầu vào: ${inputs}`,
    `Làm sau: ${dependsOn.length ? `việc ${dependsOn.join(', ')}` : 'không phải chờ việc nào'}`,
    `File đầu ra: ${outputs.join(', ') || 'không có, kết quả là chữ'}`,
    `Tiêu chí hoàn thành: ${criteria.join('; ')}`,
    group !== 'none' && `Xong thì chờ Tổng giám đốc duyệt: ${GROUP_LABEL[group]}`,
  ].filter(Boolean).join('\n')),
].join('\n\n')
