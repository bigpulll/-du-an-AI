import { existsSync } from 'node:fs'
import fastifyStatic from '@fastify/static'
import Fastify from 'fastify'
import { z } from 'zod'
import { AGENT_IDS, GROUPS, LOG_LABEL, type LogType, MAX_QUESTIONS, type Snapshot } from '../shared/types'
import type { Gateway } from './llm/gateway'
import { ActionError, type Runner } from './runner'
import type { Store } from './store'

const LOG_TYPES = Object.keys(LOG_LABEL) as [LogType, ...LogType[]]

const NewTask = z.object({
  agentId: z.enum(AGENT_IDS, 'Hãy chọn phòng ban.'),
  title: z.string().trim().min(3, 'Mục tiêu cần ít nhất 3 ký tự.').max(200, 'Mục tiêu dài tối đa 200 ký tự.').transform((text) => text.replace(/\s+/g, ' ')),
  detail: z.string().trim().max(4000, 'Mô tả dài tối đa 4.000 ký tự.').default(''),
  /** null: để agent và backend tự xác định. */
  group: z.enum(GROUPS).exclude(['none']).nullable().default(null),
})
const Id = z.object({ id: z.coerce.number().int().positive() })
const Note = z.object({ note: z.string().trim().max(500, 'Ghi chú dài tối đa 500 ký tự.').default('') }).default({ note: '' })
const RevisionNote = z.object({ note: z.string('Hãy ghi rõ cần sửa gì.').trim().min(1, 'Hãy ghi rõ cần sửa gì.').max(500, 'Ghi chú dài tối đa 500 ký tự.') }, 'Hãy ghi rõ cần sửa gì.')
const Answers = z.object({ answers: z.array(z.string().max(1000, 'Mỗi câu trả lời dài tối đa 1.000 ký tự.')).max(MAX_QUESTIONS) }, 'Thiếu câu trả lời.')
const LogQuery = z.object({
  agentId: z.enum(AGENT_IDS).optional(),
  type: z.enum(LOG_TYPES).optional(),
  before: z.coerce.number().int().positive().optional(),
})
export const LOG_PAGE = 50

const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]'])
function isLocal(url: string) {
  try {
    return LOCAL.has(new URL(url).hostname)
  } catch {
    return false
  }
}

export function createApp(deps: { store: Store; runner: Runner; gateway: Gateway; webRoot?: string }) {
  const { store, runner, gateway } = deps
  const { provider, options } = gateway
  const app = Fastify({ bodyLimit: 64 * 1024, forceCloseConnections: true })
  const viewers = new Set<(data: string) => void>()

  const snapshot = (): Snapshot =>
    store.snapshot({ provider: provider.name, model: provider.model, strongModel: gateway.modelOf('pm'), missingKey: options.missingKey ?? null, quotaResetAt: runner.quotaResetAt }, options.dailyLimitUsd, runner.workspaceDir, gateway.orderLimits)

  // Gộp các thay đổi sát nhau thành một lần gửi.
  let pending: NodeJS.Timeout | undefined
  const onChange = () => {
    pending ??= setTimeout(() => {
      pending = undefined
      if (!viewers.size) return
      const data = `data: ${JSON.stringify(snapshot())}\n\n`
      for (const send of viewers) send(data)
    }, 80)
  }
  store.on('change', onChange)
  app.addHook('onClose', async () => {
    store.off('change', onChange)
    clearTimeout(pending)
  })

  // Chưa có đăng nhập, nên trang web lạ mở trên cùng trình duyệt không được đọc hay bấm duyệt thay bạn.
  app.addHook('onRequest', async (request, reply) => {
    const { host, origin } = request.headers
    if (!isLocal(`http://${host}`) || (origin !== undefined && !isLocal(origin))) {
      return reply.code(403).send({ error: 'Backend chỉ nhận yêu cầu từ máy này.' })
    }
  })

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof z.ZodError) return reply.code(400).send({ error: error.issues[0]?.message ?? 'Dữ liệu không hợp lệ.' })
    if (error instanceof ActionError) return reply.code(error.status).send({ error: error.message })
    const status = (error as { statusCode?: number }).statusCode ?? 500
    if (status < 500) return reply.code(status).send({ error: 'Yêu cầu không hợp lệ.' })
    console.error(error)
    return reply.code(500).send({ error: 'Backend gặp lỗi. Xem cửa sổ chạy backend để biết chi tiết.' })
  })

  app.get('/api/state', async () => snapshot())

  app.get('/api/events', (request, reply) => {
    reply.hijack()
    const { raw } = reply
    raw.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' })
    const send = (data: string) => void raw.write(data)
    // Mỗi lần nối lại đều nhận đủ dữ liệu mới nhất, nên không mất thay đổi nào.
    send(`retry: 2000\ndata: ${JSON.stringify(snapshot())}\n\n`)
    viewers.add(send)
    const heartbeat = setInterval(() => send('event: ping\ndata: 1\n\n'), 5_000)
    request.raw.on('close', () => {
      clearInterval(heartbeat)
      viewers.delete(send)
    })
  })

  app.get('/api/logs', async (request) => store.logs({ ...LogQuery.parse(request.query), limit: LOG_PAGE }))

  app.get('/api/tasks/:id', async (request) => {
    const task = store.taskDetail(Id.parse(request.params).id)
    if (!task) throw new ActionError('Không tìm thấy công việc này.', 404)
    return task
  })

  app.post('/api/tasks', async (request, reply) => reply.code(201).send({ id: runner.assign(NewTask.parse(request.body)) }))

  app.post('/api/tasks/:id/retry', async (request) => {
    runner.retry(Id.parse(request.params).id)
    return { ok: true }
  })

  for (const [path, decision] of [['approve', 'approved'], ['revise', 'revised'], ['reject', 'rejected']] as const) {
    app.post(`/api/approvals/:id/${path}`, async (request) => {
      const { note } = (decision === 'revised' ? RevisionNote : Note).parse(request.body ?? undefined)
      runner.decide(Id.parse(request.params).id, decision, note || null)
      return { ok: true }
    })
  }

  app.post('/api/orders/:id/answer', async (request) => {
    runner.answerOrder(Id.parse(request.params).id, Answers.parse(request.body).answers)
    return { ok: true }
  })

  app.post('/api/orders/:id/stop', async (request) => {
    runner.stopOrder(Id.parse(request.params).id)
    return { ok: true }
  })

  app.post('/api/handoffs/:id/done', async (request) => {
    runner.closeHandoff(Id.parse(request.params).id)
    return { ok: true }
  })

  if (deps.webRoot && existsSync(deps.webRoot)) app.register(fastifyStatic, { root: deps.webRoot })

  return { app }
}
