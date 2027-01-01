import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { type AgentId, MAX_FIX_ROUNDS, MAX_RETURNS, type OrderLimits, type Snapshot } from '../../shared/types'
import { AgentFiles } from '../agents'
import { createApp } from '../app'
import { openDb } from '../db'
import { Gateway } from '../llm/gateway'
import { type ModelProvider, type ModelReply, type ModelRequest, type PlanOutput, ProviderError, type ToolCall } from '../llm/types'
import { FileTools } from '../mcp/client'
import { ActionError, Runner } from '../runner'
import { Store } from '../store'
import { MockProvider } from '../testing/mock'
import { planProblems, stepsOf } from './plan'

const NOON = Date.parse('2026-12-24T05:00:00Z')
const opened: FileTools[] = []
afterAll(() => Promise.all(opened.map((tools) => tools.close())))

type Planned = PlanOutput['tasks'][number]
const job = (agentId: Planned['agentId'], title: string, more: Partial<Planned> = {}): Planned => ({ agentId, title, detail: '', inputs: '', dependsOn: [], outputs: [], criteria: ['Đúng yêu cầu'], ...more })
const plan = (...tasks: Planned[]): PlanOutput => ({ summary: 'Chia việc', questions: [], tasks })
const result = (patch: object = {}) => ({ summary: 'Xong', result: 'Nội dung', group: 'none', request: { action: '', reason: '', cost: '', impact: '', reversible: '' }, ...patch })
const create = (path: string, content = `nội dung ${path}`): ToolCall => ({ id: path, name: 'workspace_create_file', input: { path, content } })

type Answer = object | ToolCall[]
type Script = Partial<Record<ModelRequest['output'], (request: ModelRequest) => Answer | Promise<Answer>>>

/** Mặc định: agent tạo đủ file được giao rồi nộp, Quản lý chấm đạt, QA không thấy lỗi. */
const DEFAULTS: Required<Script> = {
  plan: () => plan(job('it', 'Đọc nhật ký')),
  result: ({ prompt, turns }) => {
    const names = /^(?:File đầu ra|Chỉ được sửa các file)[^\n]*\n((?:- .*\n?)+)/m.exec(prompt)?.[1]?.trim().split('\n').map((line) => line.slice(2)) ?? []
    return names.length && !turns.length ? names.map((name) => create(name)) : result()
  },
  check: () => ({ passed: true, reason: 'Đạt' }),
  qa: () => ({ summary: 'Ổn', result: 'Đã đọc', issues: [] }),
  report: () => ({ done: 'Đã xong', howToRun: 'Mở index.html', missing: 'Không có' }),
}

function setup(script: Script = {}, orderLimits?: OrderLimits, provider?: ModelProvider) {
  const dir = join(mkdtempSync(join(tmpdir(), 'lenh-')), 'workspace')
  mkdirSync(dir)
  const clock = { now: NOON }
  const requests: ModelRequest[] = []
  const store = new Store(openDb(':memory:'), () => clock.now)
  const answers = { ...DEFAULTS, ...script }
  const scripted: ModelProvider = {
    name: 'Thử', model: 'm', maxInputTokens: () => 1000,
    call: async (request): Promise<ModelReply> => {
      requests.push({ ...request, turns: [...request.turns] })
      const answer = await answers[request.output](request)
      const calls = Array.isArray(answer) ? answer as ToolCall[] : []
      return { model: 'm', inputTokens: 1000, outputTokens: 1000, text: calls.length ? '' : JSON.stringify(answer), toolCalls: calls, raw: [] }
    },
  }
  const fileTools = new FileTools(dir)
  opened.push(fileTools)
  // Mỗi lần gọi giữ 0,2 USD, thật tốn 0,04 USD.
  const gateway = new Gateway(store, provider ?? scripted, { price: { input: 0, output: 40 }, dailyLimitUsd: 100, retryDelays: [], orderLimits: orderLimits ?? { tasks: 6, calls: 80, usd: 50 } })
  const runner = new Runner(store, gateway, 5000, new AgentFiles(), fileTools)
  const pending = () => store.snapshot({ provider: '', model: '', strongModel: '', missingKey: null, quotaResetAt: null }, 1, dir, gateway.orderLimits).approvals.filter(({ status }) => status === 'pending')
  const order = () => store.orderOf(root)!
  const steps = () => store.childrenOf(root).map(({ agentId, status }) => [agentId, status])
  let root = 0
  /** Ra lệnh và chờ tới khi có kế hoạch, câu hỏi hoặc lỗi. */
  const command = async (title = 'Làm game đố vui', group: 'ads' | null = null) => {
    root = runner.assign({ agentId: 'pm', title, detail: '', group })
    await runner.settled()
    return root
  }
  const approve = async () => {
    runner.decide(pending()[0]!.id, 'approved', null)
    await runner.settled()
  }
  const read = (path: string) => readFileSync(join(dir, path), 'utf8')
  return { dir, clock, requests, store, gateway, runner, pending, order, steps, command, approve, read, of: (output: string) => requests.filter((request) => request.output === output) }
}

describe('kế hoạch', () => {
  it('chỉ trình kế hoạch, chưa giao việc nào cho tới khi được đồng ý', async () => {
    const { store, command, pending, approve, requests } = setup({ plan: () => plan(job('design', 'Viết luật', { outputs: ['luat.md'] }), job('marketing', 'Viết quảng cáo', { outputs: ['quang-cao.md'] })) })
    const id = await command()
    expect(pending()).toMatchObject([{ purpose: 'plan', group: 'none', impact: expect.stringContaining('1 việc vẫn phải chờ') }])
    expect(store.childrenOf(id)).toEqual([])
    expect(requests).toHaveLength(1)
    expect(store.taskDetail(id)?.result).toContain('File đầu ra: luat.md')
    await approve()
    expect(store.childrenOf(id).length).toBeGreaterThan(0)
  })

  it('hỏi lại đúng một lần, trả lời xong thì lập kế hoạch theo câu trả lời', async () => {
    const { store, runner, command, order, pending, of } = setup({ plan: ({ prompt }) => (prompt.includes('Trả lời: Điện thoại') ? plan(job('it', 'Đọc nhật ký')) : { summary: '', questions: ['Chơi trên máy nào?', 'Mấy câu?'], tasks: [] }) })
    const id = await command()
    expect(store.task(id)?.status).toBe('awaiting')
    expect(order().questions).toEqual(['Chơi trên máy nào?', 'Mấy câu?'])
    expect(pending()).toEqual([])
    runner.answerOrder(order().id, ['Điện thoại', ''])
    await runner.settled()
    expect(of('plan')[1]?.prompt).toContain('Không trả lời, Quản lý tự chọn')
    expect(of('plan')[1]?.system).toContain('Không được hỏi thêm')
    expect(pending()).toMatchObject([{ purpose: 'plan' }])
    expect(() => runner.answerOrder(order().id, ['x'])).toThrow(ActionError)
  })

  it('yêu cầu sửa thì lập lại theo ghi chú, từ chối thì dừng', async () => {
    const { store, runner, command, pending, of } = setup()
    const id = await command()
    runner.decide(pending()[0]!.id, 'revised', 'Bớt một việc')
    await runner.settled()
    expect(of('plan')[1]?.prompt).toContain('Bớt một việc')
    runner.decide(pending()[0]!.id, 'rejected', null)
    expect(store.task(id)?.status).toBe('rejected')
    expect(store.childrenOf(id)).toEqual([])
  })

  it('sai luật thì trả lại cho Quản lý viết lại, sai mãi thì báo lỗi', async () => {
    const wrong = plan(job('sales', 'Viết file', { outputs: ['a.md'] }))
    const fixed = setup({ plan: ({ prompt }) => (prompt.includes('Backend không nhận') ? plan(job('design', 'Viết file', { outputs: ['a.md'] })) : wrong) })
    await fixed.command()
    expect(fixed.of('plan')[1]?.prompt).toContain('Kinh doanh chỉ được đọc')
    expect(fixed.pending()).toHaveLength(1)
    const never = setup({ plan: () => wrong })
    const id = await never.command()
    expect(never.of('plan')).toHaveLength(3)
    expect(never.store.task(id)).toMatchObject({ status: 'failed', error: expect.stringContaining('chưa lập được kế hoạch') })
  })

  it.each([
    ['quá số việc', Array.from({ length: 7 }, () => job('it', 'Đọc nhật ký')), 'tối đa 6'],
    ['phụ thuộc vòng', [job('it', 'Đọc nhật ký', { dependsOn: [2] }), job('it', 'Đọc tiếp', { dependsOn: [1] })], 'đứng trước'],
    ['tự phụ thuộc', [job('it', 'Đọc nhật ký', { dependsOn: [1] })], 'đứng trước'],
    ['hai việc cùng một file', [job('dev', 'Viết code', { outputs: ['Game.js'] }), job('qa', 'Viết test', { outputs: ['game.js'] })], 'đã thuộc việc 1'],
    ['thiếu tiêu chí', [job('it', 'Đọc nhật ký', { criteria: [' '] })], 'tiêu chí'],
    ['quá nhiều file', [job('dev', 'Viết code', { outputs: ['1.js', '2.js', '3.js', '4.js', '5.js'] })], 'tối đa 4'],
    ['đường dẫn bị chặn', [job('dev', 'Viết code', { outputs: ['../.env'] })], 'bị chặn'],
    ['file chạy được', [job('dev', 'Viết code', { outputs: ['chay.bat'] })], 'có thể chạy'],
    ['không có đuôi', [job('dev', 'Viết code', { outputs: ['README'] })], 'đuôi'],
  ])('không nhận kế hoạch %s', (_name, tasks, reason) => {
    const tools = new FileTools(mkdtempSync(join(tmpdir(), 'ke-hoach-')))
    expect(planProblems(stepsOf(plan(...tasks), null), 6, (path) => tools.checkNew(`lenh-0/ban-1/${path}`)).join(' ')).toContain(reason)
  })

  it('agent tạo được file thì việc phải có file sản phẩm, trừ việc sửa hay xoá file đã có', () => {
    const problems = (...tasks: Planned[]) => planProblems(stepsOf(plan(...tasks), null), 6, () => {}, (text) => text.includes('nhap/luat.md')).join(' ')
    expect(problems(job('design', 'Tổng hợp lịch sử Việt Nam'))).toContain('chưa có file sản phẩm')
    expect(problems(job('design', 'Tổng hợp lịch sử Việt Nam', { detail: 'Theo khung trong gdd-mau.md' }))).toContain('chưa có file sản phẩm')
    expect(problems(job('design', 'Tổng hợp lịch sử Việt Nam', { outputs: ['lich-su.md'] }))).toBe('')
    expect(problems(job('design', 'Sửa luật', { detail: 'Sửa file workspace/nhap/luat.md.' }))).toBe('')
    expect(problems(job('support', 'Tóm tắt phản hồi'))).toBe('')
  })

  it('kế hoạch thiếu file sản phẩm thì Quản lý phải viết lại, rồi báo cáo có file', async () => {
    const { store, command, approve, of, read } = setup({ plan: ({ prompt }) => plan(job('design', 'Tổng hợp lịch sử', { outputs: prompt.includes('chưa có file sản phẩm') ? ['lich-su.md'] : [] })) })
    const id = await command('tìm hiểu về lịch sử vn')
    expect(of('plan')).toHaveLength(2)
    await approve()
    expect(read('lenh-1/ban-1/lich-su.md')).toBe('nội dung lich-su.md')
    expect(store.task(id)?.result).toMatch(/FILE Ở ĐÂU\n.*ban-1\n- lich-su\.md/)
  })

  it('kết quả dài được gửi đủ cho báo cáo và việc sau', async () => {
    const long = `${'Một đoạn lịch sử. '.repeat(500)}HẾT BÀI`
    const { command, approve, of } = setup({
      plan: () => plan(job('support', 'Tóm tắt phản hồi'), job('it', 'Đọc tiếp', { dependsOn: [1] })),
      result: ({ agentId }) => result(agentId === 'support' ? { result: long } : {}),
    })
    await command()
    await approve()
    for (const request of [of('report')[0]!, of('result').find(({ agentId }) => agentId === 'it')!]) {
      expect(request.prompt).toContain('HẾT BÀI')
    }
  })

  it('nhóm nhạy cảm do code gắn, và nhóm chọn cho cả lệnh áp dụng cho mọi việc', () => {
    const tasks = plan(job('marketing', 'Viết quảng cáo'), job('ua', 'Đọc số liệu'), job('it', 'Đọc nhật ký'))
    expect(stepsOf(tasks, null).map(({ group }) => group)).toEqual(['ads', 'ads', 'none'])
    expect(stepsOf(tasks, 'money').map(({ group }) => group)).toEqual(['money', 'money', 'money'])
  })
})

describe('giao việc theo thứ tự', () => {
  it('việc độc lập chạy song song, việc sau chờ và nhận file của việc trước', async () => {
    const waiting: (() => void)[] = []
    const { store, runner, command, pending, steps, of, read } = setup({
      plan: () => plan(job('design', 'Viết luật', { outputs: ['luat.md'] }), job('art', 'Tả hình', { outputs: ['hinh.md'] }), job('dev', 'Viết code', { dependsOn: [1, 2], outputs: ['game.js'] })),
      result: async (request) => {
        if (request.agentId !== 'dev' && !request.turns.length) await new Promise<void>((resolve) => waiting.push(resolve))
        return DEFAULTS.result(request)
      },
    })
    const id = await command()
    runner.decide(pending()[0]!.id, 'approved', null)
    await expect.poll(() => waiting.length).toBe(2)
    expect(steps()).toEqual([['design', 'running'], ['art', 'running'], ['dev', 'blocked']])
    for (const go of waiting) go()
    await runner.settled()
    const dev = of('result').find((request) => request.agentId === 'dev')!
    expect(dev.prompt).toContain('--- file luat.md\nnội dung luat.md')
    expect(dev.prompt).toContain('Việc 2 đã xong: Tả hình')
    expect(read('lenh-1/ban-1/game.js')).toBe('nội dung game.js')
    expect(store.task(id)?.status).toBe('done')
  })

  it('việc bị bỏ thì việc phụ thuộc cũng dừng, việc khác vẫn chạy, và báo cáo nêu rõ', async () => {
    const { store, runner, command, approve, pending, steps } = setup({
      plan: () => plan(job('sales', 'Viết quảng cáo'), job('it', 'Tả hình', { dependsOn: [1] }), job('support', 'Viết luật')),
    })
    const id = await command()
    await approve()
    expect(steps()).toEqual([['sales', 'awaiting'], ['it', 'blocked'], ['support', 'done']])
    runner.decide(pending()[0]!.id, 'rejected', null)
    await runner.settled()
    expect(steps()).toEqual([['sales', 'rejected'], ['it', 'stopped'], ['support', 'done']])
    expect(store.task(id)?.result).toMatch(/PHẦN CÒN THIẾU[\s\S]*Viết quảng cáo: đã từ chối[\s\S]*Tả hình: đã dừng/)
  })
})

describe('Quản lý kiểm tra', () => {
  it('chấm theo cả tiêu chí của việc lẫn tiêu chí chất lượng cố định của người làm', async () => {
    const { command, approve, of } = setup({ plan: () => plan(job('design', 'Viết luật', { outputs: ['luat.md'] })) })
    await command()
    await approve()
    expect(of('check')[0]?.prompt).toContain('- Đúng yêu cầu')
    expect(of('check')[0]?.prompt).toContain('Tiêu chí chất lượng của Game Design')
  })

  it('trong lệnh, lượt tự rà sửa được file nháp trước khi nộp', async () => {
    const { command, approve, read } = setup({
      plan: () => plan(job('design', 'Viết luật', { outputs: ['luat.md'] })),
      result: (request) => (request.turns.at(-1)?.note?.includes('tự rà') ? [create('luat.md', 'bản kỹ hơn')] : DEFAULTS.result(request)),
    })
    await command()
    await approve()
    expect(read('lenh-1/ban-1/luat.md')).toBe('bản kỹ hơn')
  })

  it('trả lại kèm lý do, đạt rồi mới ghi file', async () => {
    let checks = 0
    const seen: boolean[] = []
    const { dir, store, command, approve, of, runner } = setup({
      plan: () => plan(job('design', 'Viết luật', { outputs: ['luat.md'] })),
      check: () => {
        seen.push(existsSync(join(dir, 'lenh-1/ban-1/luat.md')))
        return checks++ ? { passed: true, reason: 'Đạt' } : { passed: false, reason: 'Thiếu cách tính điểm' }
      },
    })
    const id = await command()
    await approve()
    await runner.settled()
    expect(seen).toEqual([false, false])
    expect(existsSync(join(dir, 'lenh-1/ban-1/luat.md'))).toBe(true)
    const again = of('result').filter((request) => request.agentId === 'design' && !request.turns.length)[1]!
    expect(again.prompt).toContain('1. Quản lý: Thiếu cách tính điểm')
    expect(again.prompt).toContain('File nháp bạn đã tạo')
    const [child] = store.childrenOf(id)
    expect(store.taskDetail(child!.id)).toMatchObject({ status: 'done', checks: [{ passed: false }, { passed: true }], draftFiles: [], createdFiles: ['lenh-1/ban-1/luat.md'] })
  })

  it('đủ số lần trả lại thì báo Tổng giám đốc: nhận luôn thì đi tiếp', async () => {
    const { dir, store, command, approve, pending, of } = setup({
      plan: () => plan(job('design', 'Viết luật', { outputs: ['luat.md'] })), check: () => ({ passed: false, reason: 'Chưa đủ' }),
    })
    const id = await command()
    await approve()
    expect(of('check')).toHaveLength(MAX_RETURNS + 1)
    expect(pending()).toMatchObject([{ purpose: 'stuck', reason: 'Chưa đủ' }])
    expect(existsSync(join(dir, 'lenh-1'))).toBe(false)
    await approve()
    expect(existsSync(join(dir, 'lenh-1/ban-1/luat.md'))).toBe(true)
    expect(store.task(id)?.result).toContain('bạn đã nhận dù chưa đạt')
  })

  it('cho làm lại kèm ghi chú thì được đếm lại từ đầu', async () => {
    const { runner, command, approve, pending, of } = setup({ check: ({ prompt }) => ({ passed: prompt.includes('đã theo ý bạn'), reason: 'Chưa đủ' }), result: ({ prompt }) => result({ result: prompt.includes('Viết ngắn thôi') ? 'đã theo ý bạn' : 'dài' }) })
    await command()
    await approve()
    runner.decide(pending()[0]!.id, 'revised', 'Viết ngắn thôi')
    await runner.settled()
    expect(of('check')).toHaveLength(MAX_RETURNS + 2)
    expect(pending()).toEqual([])
  })

  it('thiếu file đầu ra thì trả lại mà không tốn lượt chấm', async () => {
    const { command, approve, of, store, pending } = setup({ plan: () => plan(job('design', 'Viết luật', { outputs: ['luat.md'] })), result: () => result() })
    const id = await command()
    await approve()
    expect(of('check')).toHaveLength(0)
    expect(store.checksOf(store.childrenOf(id)[0]!.id)[0]?.reason).toContain('còn thiếu: luat.md')
    expect(pending()[0]?.purpose).toBe('stuck')
  })

  it('không chấm được thì không coi là đạt', async () => {
    const { command, approve, pending } = setup({ check: () => ({ hỏng: true }) })
    await command()
    await approve()
    expect(pending()).toMatchObject([{ purpose: 'stuck', reason: expect.stringContaining('chưa chấm được') }])
  })
})

describe('quyền', () => {
  it('nhóm nhạy cảm vẫn chờ Tổng giám đốc dù Quản lý đã chấm đạt, và chưa ghi file', async () => {
    const { dir, store, command, approve, pending } = setup({
      plan: () => plan(job('design', 'Viết luật', { outputs: ['luat.md'] })), result: (request) => (request.turns.length ? result({ group: 'money', request: { action: 'Mua nhạc', reason: 'r', cost: '10 USD', impact: 'i', reversible: 'v' } }) : DEFAULTS.result(request)),
    })
    const id = await command()
    await approve()
    expect(pending()).toMatchObject([{ purpose: 'result', group: 'money', action: 'Mua nhạc', cost: '10 USD' }])
    expect(existsSync(join(dir, 'lenh-1'))).toBe(false)
    expect(store.taskDetail(store.childrenOf(id)[0]!.id)?.draftFiles).toHaveLength(1)
    await approve()
    expect(store.task(id)?.status).toBe('done')
    expect(existsSync(join(dir, 'lenh-1/ban-1/luat.md'))).toBe(true)
  })

  it('ghi đè file có sẵn thì chờ Tổng giám đốc, từ chối thì file giữ nguyên', async () => {
    for (const decision of ['approved', 'rejected'] as const) {
      const { dir, runner, command, approve, pending, read } = setup({
        plan: () => plan(job('design', 'Sửa file co-san.md')),
        result: ({ turns }) => (turns.length ? result() : [{ id: '1', name: 'workspace_propose_overwrite', input: { path: 'co-san.md', content: 'mới' } }]),
      })
      writeFileSync(join(dir, 'co-san.md'), 'cũ')
      await command()
      await approve()
      expect(pending()).toMatchObject([{ purpose: 'result', group: 'none', fileChanges: 1 }])
      expect(read('co-san.md')).toBe('cũ')
      runner.decide(pending()[0]!.id, decision, null)
      await runner.settled()
      expect(read('co-san.md')).toBe(decision === 'approved' ? 'mới' : 'cũ')
    }
  })

  it('không tạo được file ngoài kế hoạch, không đụng được file của lệnh bằng ghi đè hay xoá', async () => {
    const { dir, store, command, approve } = setup({
      plan: () => plan(job('dev', 'Viết code', { outputs: ['game.js'] })),
      result: ({ turns }) => (turns.length ? result() : [
        create('khac.js'), create('../ngoai.js'), create('lenh-9/ban-1/khac.js'), create('.env'),
        { id: 'x', name: 'workspace_propose_delete', input: { path: 'lenh-1/ban-1/game.js' } }, create('workspace/lenh-1/ban-1/game.js', 'đúng'),
      ]),
    })
    const id = await command()
    await approve()
    const denied = store.logs({ limit: 100, type: 'file' }).filter(({ message }) => message.startsWith('Không thực hiện được'))
    expect(denied).toHaveLength(5)
    expect(readFileSync(join(dir, 'lenh-1/ban-1/game.js'), 'utf8')).toBe('đúng')
    expect(store.taskDetail(store.childrenOf(id)[0]!.id)?.createdFiles).toEqual(['lenh-1/ban-1/game.js'])
    expect(existsSync(join(dir, 'khac.js'))).toBe(false)
  })

  it('thư mục lệnh cũ còn file thì dùng thư mục khác, không đè lên', async () => {
    const { dir, command, approve, read } = setup({ plan: () => plan(job('design', 'Viết luật', { outputs: ['luat.md'] })) })
    mkdirSync(join(dir, 'lenh-1/ban-1'), { recursive: true })
    writeFileSync(join(dir, 'lenh-1/ban-1/luat.md'), 'bản cũ')
    await command()
    await approve()
    expect(read('lenh-1/ban-1/luat.md')).toBe('bản cũ')
    expect(read('lenh-1-2/ban-1/luat.md')).toBe('nội dung luat.md')
  })
})

describe('QA rà cuối', () => {
  const product = () => plan(job('dev', 'Viết code', { outputs: ['index.html', 'game.js'] }))
  const bug = { summary: 'Có lỗi', result: 'Đã đọc', issues: [{ file: 'game.js', problem: 'Sai điểm', fix: 'Cộng 1' }] }

  it('có lỗi thì Lập trình sửa vào thư mục mới, bản cũ giữ nguyên, rồi QA rà lại', async () => {
    const { store, command, approve, steps, read, of } = setup({
      plan: product, qa: ({ prompt }) => (prompt.includes('đã sửa') ? DEFAULTS.qa({} as ModelRequest) : bug),
      result: (request) => (request.prompt.includes('Chỉ được sửa các file') ? request.turns.length ? result() : [create('game.js', 'đã sửa')] : DEFAULTS.result(request)),
    })
    const id = await command()
    await approve()
    expect(steps()).toEqual([['dev', 'done'], ['qa', 'done'], ['dev', 'done'], ['qa', 'done']])
    expect([read('lenh-1/ban-1/game.js'), read('lenh-1/ban-2/game.js'), read('lenh-1/ban-2/index.html')]).toEqual(['nội dung game.js', 'đã sửa', 'nội dung index.html'])
    expect(of('qa')[0]?.tools).not.toContainEqual(expect.objectContaining({ name: 'workspace_create_file' }))
    const report = store.task(id)!.result!
    expect(report).toContain('ban-2')
    expect(report).toContain('CÁCH CHẠY (chưa được chạy thử)')
    expect(report).not.toContain('Lỗi QA còn lại')
  })

  it('sửa tối đa số vòng cho phép, lỗi còn lại vào báo cáo', async () => {
    const { store, command, approve, of } = setup({ plan: product, qa: () => bug })
    const id = await command()
    await approve()
    expect(of('qa')).toHaveLength(MAX_FIX_ROUNDS + 1)
    expect(store.childrenOf(id).filter(({ agentId }) => agentId === 'dev')).toHaveLength(MAX_FIX_ROUNDS + 1)
    expect(store.task(id)?.result).toContain('Lỗi QA còn lại, game.js: Sai điểm')
  })

  it('lệnh không tạo file thì không cần QA', async () => {
    const { command, approve, of, store } = setup()
    const id = await command()
    await approve()
    expect(of('qa')).toHaveLength(0)
    expect(store.task(id)?.result).toContain('Lệnh này không tạo file nào')
  })
})

describe('giới hạn và nút Dừng', () => {
  it('không bao giờ vượt số lượt của lệnh, và vẫn có báo cáo', async () => {
    const { store, command, approve, requests } = setup({ plan: () => plan(...(['sales', 'support', 'liveops', 'it'] as const).map((id) => job(id, 'Làm việc này'))) }, { tasks: 6, calls: 5, usd: 50 })
    const id = await command()
    await approve()
    expect(requests).toHaveLength(5)
    expect(requests.at(-1)?.output).toBe('report')
    expect(store.task(id)).toMatchObject({ status: 'done', result: expect.stringContaining('Lệnh đã dùng hết 5 lượt') })
  })

  it('không bao giờ vượt số tiền của lệnh', async () => {
    const { store, command, approve } = setup({ plan: () => plan(...(['sales', 'support', 'liveops', 'it'] as const).map((id) => job(id, 'Làm việc này'))) }, { tasks: 6, calls: 80, usd: 0.4 })
    const id = await command()
    await approve()
    const { spent, reserved } = store.orderUsage(id)
    expect(spent + reserved).toBeLessThanOrEqual(0.4)
    expect(store.task(id)?.result).toContain('có thể vượt trần 0,4 USD')
  })

  it('Dừng: bỏ kết quả đang dở, không gọi thêm model, rút thẻ duyệt, giữ file đã tạo', async () => {
    let release = () => {}
    const { dir, store, runner, command, pending, order, steps, requests } = setup({
      plan: () => plan(job('design', 'Viết luật', { outputs: ['luat.md'] }), job('marketing', 'Viết quảng cáo', { outputs: ['quang-cao.md'] }), job('dev', 'Viết code', { dependsOn: [1], outputs: ['code.js'] }), job('it', 'Việc cuối', { dependsOn: [3] })),
      result: async (request) => {
        if (request.agentId === 'dev') await new Promise<void>((resolve) => { release = resolve })
        return DEFAULTS.result(request)
      },
    })
    const id = await command()
    runner.decide(pending()[0]!.id, 'approved', null)
    await expect.poll(() => [requests.some(({ agentId }) => agentId === 'dev'), pending().length]).toEqual([true, 1])
    runner.stopOrder(order().id)
    const before = requests.length
    release()
    await runner.settled()
    expect(requests).toHaveLength(before)
    expect(store.task(id)?.status).toBe('stopped')
    expect(steps()).toEqual([['design', 'done'], ['marketing', 'stopped'], ['dev', 'stopped'], ['it', 'stopped']])
    expect(pending()).toEqual([])
    expect(existsSync(join(dir, 'lenh-1/ban-1/luat.md'))).toBe(true)
    expect(() => runner.stopOrder(order().id)).toThrow('đã kết thúc')
    expect(() => runner.retry(id)).toThrow(ActionError)
  })
})

describe('dừng giữa chừng rồi chạy tiếp', () => {
  it('backend tắt khi đang làm và đang kiểm tra: mở lại thì tự làm tiếp', async () => {
    const { store, runner, command, approve, pending } = setup({ plan: () => plan(job('support', 'Viết luật'), job('sales', 'Viết quảng cáo')) })
    const id = await command()
    await approve()
    expect(pending()).toHaveLength(1)
    const [first] = store.childrenOf(id)
    store.db.prepare("UPDATE tasks SET status = 'running' WHERE id = ?").run(first!.id)
    runner.recover()
    runner.pump()
    await runner.settled()
    expect(store.task(first!.id)?.status).toBe('done')
    store.db.prepare("UPDATE tasks SET status = 'checking' WHERE id = ?").run(first!.id)
    runner.pump()
    await runner.settled()
    expect(store.task(first!.id)?.status).toBe('done')
  })

  it('hết lượt trong ngày lúc kiểm tra: đợi rồi kiểm tra tiếp, không coi là trả lại', async () => {
    const over = { yes: true }
    const { clock, store, runner, command, approve } = setup({
      check: () => {
        if (over.yes) throw new ProviderError('hết lượt', { maybeBilled: false, retryable: false, quotaResetAt: NOON + 3600_000 })
        return { passed: true, reason: 'Đạt' }
      },
    })
    const id = await command()
    await approve()
    const [child] = store.childrenOf(id)
    expect(store.task(child!.id)).toMatchObject({ status: 'checking', returns: 0, error: 'hết lượt' })
    over.yes = false
    clock.now += 3600_001
    runner.pump()
    await runner.settled()
    expect(store.task(id)?.status).toBe('done')
  })

  it('mục tiêu dở dang của bản web cũ được đóng lại, việc con vẫn duyệt được', async () => {
    const { store, runner } = setup()
    const old = store.createTask({ agentId: 'pm', title: 'Mục tiêu cũ', detail: '', group: null })
    const child = store.createTask({ agentId: 'design', title: 'Việc cũ', detail: '', group: null, parentId: old })
    store.moveTask(old, ['queued'], { status: 'delegating' })
    runner.recover()
    runner.pump()
    await runner.settled()
    expect(store.task(old)?.status).toBe('stopped')
    runner.decide(store.approvalsOf(child)[0]!.id, 'approved', null)
    expect(store.task(child)?.status).toBe('done')
  })
})

it('Quản lý lần lượt đi tới từng agent vừa được giao, rồi về phòng họp', async () => {
  const { clock, store, runner, command, pending } = setup({ plan: () => plan(job('design', 'Viết luật', { outputs: ['luat.md'] }), job('art', 'Tả hình', { outputs: ['hinh.md'] })), result: () => new Promise(() => {}) })
  await command()
  runner.decide(pending()[0]!.id, 'approved', null)
  const visiting = () => store.agents().find((agent) => agent.id === 'pm')?.visiting
  const seen: (AgentId | null | undefined)[] = [visiting()]
  for (const wait of [12_000, 12_000]) {
    clock.now += wait
    seen.push(visiting())
  }
  expect(seen).toEqual(['design', 'art', null])
  expect(store.agents().find((agent) => agent.id === 'design')?.status).toBe('working')
  runner.stop()
})

it('chạy trọn một lệnh qua API với model giả', async () => {
  const parts = setup({}, undefined, new MockProvider())
  const { runner, dir, store } = parts
  const { app } = createApp(parts)
  const headers = { host: 'localhost' }
  const post = async (url: string, payload: object = {}) => {
    const response = await app.inject({ method: 'POST', url, headers, payload })
    await runner.settled()
    return response
  }
  const state = async () => (await app.inject({ url: '/api/state', headers })).json<Snapshot>()
  await post('/api/tasks', { agentId: 'pm', title: 'Làm trang đố vui, thử hỏi lại, thử trả lại' })
  let [order] = (await state()).orders
  expect(order).toMatchObject({ status: 'awaiting', questions: [expect.any(String), expect.any(String)], steps: [] })
  expect((await post(`/api/orders/${order!.id}/answer`, { answers: ['Máy tính', '10'] })).statusCode).toBe(200)
  ;[order] = (await state()).orders
  expect(order!.steps.map(({ agentId, taskId, group }) => [agentId, taskId, group])).toEqual([['design', null, 'none'], ['art', null, 'none'], ['dev', null, 'none'], ['marketing', null, 'ads']])
  await post(`/api/approvals/${(await state()).approvals.find(({ status }) => status === 'pending')!.id}/approve`)
  await post(`/api/approvals/${(await state()).approvals.find(({ status }) => status === 'pending')!.id}/approve`)
  ;[order] = (await state()).orders
  expect(order).toMatchObject({ status: 'done', folder: 'lenh-1/ban-2', questions: [] })
  expect(order!.steps.map(({ kind, status, returns }) => [kind, status, returns])).toEqual([['work', 'done', 0], ['work', 'done', 0], ['work', 'done', 1], ['work', 'done', 0], ['qa', 'done', 0], ['fix', 'done', 0], ['qa', 'done', 0]])
  expect(readFileSync(join(dir, 'lenh-1/ban-2/game.js'), 'utf8')).toContain('Đã sửa lỗi')
  expect(store.task(order!.taskId)?.result).toContain('Bấm đúp vào index.html')
  expect((await post('/api/orders/99/stop')).statusCode).toBe(404)
  expect((await post(`/api/orders/${order!.id}/stop`)).statusCode).toBe(409)
  await app.close()
})
