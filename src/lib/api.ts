import type { AgentId, Group, LogEntry, LogType, TaskDetail } from '../../shared/types'

async function request<T>(path: string, body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(path, body === undefined ? undefined : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  } catch {
    throw new Error('Không nối được với backend. Kiểm tra backend còn chạy không rồi thử lại.')
  }
  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null
  if (!response.ok || !data) throw new Error(data?.error ?? 'Backend không phản hồi. Kiểm tra backend còn chạy không rồi thử lại.')
  return data
}

export const api = {
  assign: (task: { agentId: AgentId; title: string; detail: string; group: Group | null }) => request<{ id: number }>('/api/tasks', task),
  retry: (taskId: number) => request(`/api/tasks/${taskId}/retry`, {}),
  decide: (approvalId: number, decision: 'approve' | 'revise' | 'reject', note = '') => request(`/api/approvals/${approvalId}/${decision}`, { note }),
  answer: (orderId: number, answers: string[]) => request(`/api/orders/${orderId}/answer`, { answers }),
  stop: (orderId: number) => request(`/api/orders/${orderId}/stop`, {}),
  handled: (handoffId: number) => request(`/api/handoffs/${handoffId}/done`, {}),
  task: (id: number) => request<TaskDetail>(`/api/tasks/${id}`),
  logs: (filter: { agentId?: AgentId; type?: LogType; before?: number }) => {
    const query = new URLSearchParams(Object.entries(filter).flatMap(([key, value]) => (value ? [[key, String(value)]] : [])))
    return request<LogEntry[]>(`/api/logs?${query}`)
  },
}
