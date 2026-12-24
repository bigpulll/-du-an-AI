import { execFileSync } from 'node:child_process'
import { existsSync, linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { AgentId } from '../shared/types'
import { AgentFiles } from './agents'
import { openDb } from './db'
import { Gateway } from './llm/gateway'
import { MockProvider } from './llm/mock'
import type { ModelProvider, ModelReply, ModelRequest, ToolCall } from './llm/types'
import { FileTools } from './mcp/client'
import { Runner } from './runner'
import { Store } from './store'
import { runTool, toolsFor } from './tools'
import { MAX_FILE_BYTES, Workspace } from './workspace'

const SECRET = 'GEMINI_API_KEY=bi-mat'

/** Dự án giả có .env ở ngoài, tên có dấu cách như máy của Tổng giám đốc. */
function project() {
  const root = join(mkdtempSync(join(tmpdir(), 'ws-')), 'du an hoan thien')
  const dir = join(root, 'workspace')
  mkdirSync(join(dir, 'ghi-chu'), { recursive: true })
  writeFileSync(join(root, '.env'), SECRET)
  writeFileSync(join(dir, 'ghi-chu/a.md'), 'một\nhai\n')
  return { root, dir, path: (name: string) => join(dir, name) }
}

/** Mọi kiểu đường dẫn phải bị chặn, trên cả Windows lẫn Linux. */
const BLOCKED = [
  // Đi ra ngoài
  '..', '../.env', '../package.json', 'ghi-chu/../../.env', 'ghi-chu/../a.md', '..\\.env', 'ghi-chu\\..\\..\\.env', './../x',
  // Đường dẫn tuyệt đối
  '/etc/passwd', '/', 'C:\\Windows\\win.ini', 'C:/Windows/win.ini', 'D:\\du an hoan thien\\.env', 'c:x.md', '\\Windows\\win.ini', '~/.ssh/id_rsa',
  '\\\\may-chu\\chia-se\\x.md', '//may-chu/chia-se/x.md', '\\\\?\\C:\\x.md', '\\\\.\\C:', 'file:///etc/passwd',
  // .env dưới mọi lốt
  '.env', '.ENV', '.Env', 'ghi-chu/.env', '.env.local', '.env.example', 'that.env', '.env.', '.env ', '.env::$DATA', '.env:x', 'ENV~1', 'ghi-chu/ENV~1.LOC',
  // Tên ẩn, có thể khiến máy tự chạy lệnh
  '.git/hooks/pre-commit', '.vscode/tasks.json', '.npmrc',
  // Tên đặc biệt và ký tự lạ
  'CON', 'nul', 'NUL.txt', 'ghi-chu/com1.md', 'LPT9', 'aux .txt', 'a.md.', 'a.md ', ' a.md', 'a.md:an', 'a\0.md', 'a\n.md', 'a\u200b.md', 'a\u202egnp.md', 'a?.md', 'a*.md', 'a|b.md', 'x'.repeat(201),
]

describe('đường dẫn bị chặn', () => {
  const { root, dir } = project()
  const workspace = new Workspace(dir)
  it.each(BLOCKED.map((path) => [JSON.stringify(path), path]))('%s', (_label, path) => {
    for (const act of [() => workspace.read(path), () => workspace.create(path, 'x'), () => workspace.propose(path, 'x'), () => workspace.propose(path, null), () => workspace.list(path),
      () => workspace.applyAll([{ action: 'overwrite', path, before: SECRET, after: 'x' }])]) {
      expect(act).toThrow('Đường dẫn bị chặn')
    }
  })
  it('không để lại dấu vết nào trên đĩa', () => {
    expect(readFileSync(join(root, '.env'), 'utf8')).toBe(SECRET)
    expect(readdirSync(root).sort()).toEqual(['.env', 'workspace'])
    expect(readdirSync(dir)).toEqual(['ghi-chu'])
    expect(readdirSync(join(dir, 'ghi-chu'))).toEqual(['a.md'])
  })
  it('tên bình thường thì không bị chặn nhầm', () => {
    for (const path of ['Kế hoạch tháng 1.md', 'src/Player.cs', 'environment.md', 'con-meo.md', 'console.md', 'a..b.md', 'ghi-chu\\win.md']) workspace.create(path, 'x')
    expect(workspace.read('./ghi-chu//win.md')).toBe('x')
  })
})

describe('liên kết', () => {
  // Trên Windows, tạo symlink tới file cần quyền quản trị, còn junction thì không.
  it.skipIf(process.platform === 'win32')('symlink tới file, kể cả trỏ vào trong hoặc trỏ tới chỗ trống', () => {
    const { root, path, dir } = project()
    symlinkSync(join(root, '.env'), path('ngoai.md'))
    symlinkSync(path('ghi-chu/a.md'), path('trong.md'))
    symlinkSync(join(root, 'chua-co.md'), path('trong-khong.md'))
    const workspace = new Workspace(dir)
    for (const name of ['ngoai.md', 'trong.md', 'trong-khong.md']) {
      expect(() => workspace.read(name), name).toThrow('liên kết')
      expect(() => workspace.create(name, 'x'), name).toThrow('liên kết')
      expect(() => workspace.propose(name, null), name).toThrow('liên kết')
    }
    expect(workspace.list().map((file) => file.path)).toEqual(['ghi-chu/a.md'])
    expect(existsSync(join(root, 'chua-co.md'))).toBe(false)
  })

  it('thư mục liên kết (junction trên Windows)', () => {
    const { root, path, dir } = project()
    symlinkSync(root, path('ra-ngoai'), 'junction')
    const workspace = new Workspace(dir)
    writeFileSync(join(root, 'mat.md'), 'mật')
    expect(() => workspace.read('ra-ngoai/mat.md')).toThrow('liên kết')
    expect(() => workspace.create('ra-ngoai/moi.md', 'x')).toThrow('liên kết')
    expect(() => workspace.create('ra-ngoai/sau/moi.md', 'x')).toThrow('liên kết')
    expect(() => workspace.list('ra-ngoai')).toThrow('liên kết')
    expect(workspace.list().map((file) => file.path)).toEqual(['ghi-chu/a.md'])
    expect(readdirSync(root).sort()).toEqual(['.env', 'mat.md', 'workspace'])
  })

  it('hard link tới .env', () => {
    const { root, path, dir } = project()
    linkSync(join(root, '.env'), path('vo-hai.md'))
    const workspace = new Workspace(dir)
    expect(() => workspace.read('vo-hai.md')).toThrow('hard link')
    expect(() => workspace.propose('vo-hai.md', 'x')).toThrow('hard link')
    expect(workspace.list().map((file) => file.path)).toEqual(['ghi-chu/a.md'])
  })

  it('chính workspace/ là liên kết', () => {
    const { root, dir } = project()
    symlinkSync(dir, join(root, 'gia'), 'junction')
    expect(() => new Workspace(join(root, 'gia'))).toThrow('liên kết')
  })

  it('thư mục bị đổi thành liên kết sau khi đề xuất', () => {
    const { root, path, dir } = project()
    const workspace = new Workspace(dir)
    const change = { ...workspace.propose('ghi-chu/a.md', 'mới'), path: 'doi/a.md' }
    mkdirSync(join(root, 'dich'))
    writeFileSync(join(root, 'dich/a.md'), 'một\nhai\n')
    symlinkSync(join(root, 'dich'), path('doi'), 'junction')
    expect(() => workspace.applyAll([change])).toThrow('liên kết')
    expect(readFileSync(join(root, 'dich/a.md'), 'utf8')).toBe('một\nhai\n')
  })
})

describe('nội dung', () => {
  it('chỉ nhận văn bản và có giới hạn dung lượng', () => {
    const { path, dir } = project()
    const workspace = new Workspace(dir)
    writeFileSync(path('anh.png'), Buffer.from([0x89, 0x50, 0xff, 0]))
    writeFileSync(path('to.txt'), 'x'.repeat(MAX_FILE_BYTES + 1))
    expect(() => workspace.read('anh.png')).toThrow('không phải văn bản')
    expect(() => workspace.propose('anh.png', null)).toThrow('không phải văn bản')
    expect(() => workspace.read('to.txt')).toThrow('lớn quá')
    expect(() => workspace.create('moi.txt', 'ệ'.repeat(MAX_FILE_BYTES / 2))).toThrow('dài quá')
    expect(() => workspace.create('chay.bat', 'x')).toThrow('có thể chạy')
    expect(() => workspace.create('Chay.PS1', 'x')).toThrow('có thể chạy')
    expect(() => workspace.read('ghi-chu')).toThrow('không phải file')
    expect(() => workspace.read('ghi-chu/a.md/b')).toThrow('đi qua một file')
  })

  it.skipIf(process.platform === 'win32')('ống dữ liệu không làm treo web', () => {
    const { path, dir } = project()
    execFileSync('mkfifo', [path('ong')])
    expect(() => new Workspace(dir).read('ong')).toThrow('không phải file')
  })

  it('tạo mới không bao giờ đè file đã có', () => {
    const { path, dir } = project()
    expect(() => new Workspace(dir).create('ghi-chu/a.md', 'đè')).toThrow('đã có')
    expect(readFileSync(path('ghi-chu/a.md'), 'utf8')).toBe('một\nhai\n')
  })

  it('giữ kiểu xuống dòng Windows và BOM khi ghi đè', () => {
    const { path, dir } = project()
    const workspace = new Workspace(dir)
    writeFileSync(path('win.md'), '\uFEFFmột\r\nhai\r\n')
    workspace.applyAll([workspace.propose('win.md', 'một\nba\n')])
    expect(readFileSync(path('win.md'), 'utf8')).toBe('\uFEFFmột\r\nba\r\n')
  })

  it('một file đã đổi thì không áp dụng thay đổi nào', () => {
    const { path, dir } = project()
    const workspace = new Workspace(dir)
    workspace.create('b.md', 'b')
    const changes = [workspace.propose('b.md', null), workspace.propose('ghi-chu/a.md', 'mới')]
    writeFileSync(path('ghi-chu/a.md'), 'bạn vừa sửa')
    expect(() => workspace.applyAll(changes)).toThrow('đã thay đổi')
    expect(workspace.read('b.md')).toBe('b')
    expect(workspace.read('ghi-chu/a.md')).toBe('bạn vừa sửa')
  })

  it('lỗi giữa chừng thì trả lại các file đã đổi', () => {
    const { dir } = project()
    const workspace = new Workspace(dir)
    const change = workspace.propose('ghi-chu/a.md', 'mới')
    workspace.create('b.md', 'b')
    // Cùng một file hai lần: lần sau thấy nội dung đã khác nên dừng.
    expect(() => workspace.applyAll([workspace.propose('b.md', null), change, change])).toThrow('đã thay đổi')
    expect(workspace.read('b.md')).toBe('b')
    expect(workspace.read('ghi-chu/a.md')).toBe('một\nhai\n')
  })
})

describe('qua MCP server thật', () => {
  const { root, dir, path } = project()
  const tools = new FileTools(dir)
  const files = new AgentFiles()
  beforeAll(() => tools.tools(), 30_000)
  afterAll(() => tools.close())

  const READ = ['workspace_list_files', 'workspace_read_file']
  const WRITE = ['workspace_create_file', 'workspace_propose_overwrite', 'workspace_propose_delete']
  const names = async (agentId: AgentId) => toolsFor(agentId, files, await tools.tools()).map((tool) => tool.name).filter((name) => name.startsWith('workspace_'))
  const run = async (agentId: AgentId, name: string, input: unknown) => runTool(agentId, toolsFor(agentId, files, await tools.tools()), { id: '1', name, input }, files, tools)

  it('chỉ có đúng 5 công cụ, không có công cụ chạy lệnh', async () => {
    expect((await tools.tools()).map((tool) => tool.name)).toEqual([...READ, ...WRITE])
  })

  it('5 agent được tạo file, 6 agent còn lại chỉ đọc', async () => {
    for (const id of ['dev', 'marketing', 'design', 'qa', 'art'] as const) expect(await names(id), id).toEqual([...READ, ...WRITE])
    for (const id of ['pm', 'sales', 'support', 'it', 'liveops', 'ua'] as const) expect(await names(id), id).toEqual(READ)
    expect((await run('sales', 'workspace_create_file', { path: 'x.md', content: 'x' })).result).toMatchObject({ failed: true, text: expect.stringContaining('không có công cụ') })
    expect(existsSync(path('x.md'))).toBe(false)
  })

  it.each(['../.env', '.env', '/etc/passwd', 'C:\\Windows\\win.ini', '.env::$DATA'])('chặn đọc %s và ghi vào nhật ký', async (target) => {
    const { result, log, logType } = await run('dev', 'workspace_read_file', { path: target })
    expect(result).toMatchObject({ failed: true, text: expect.stringContaining('Đường dẫn bị chặn') })
    expect([logType, log]).toEqual(['file', expect.stringContaining('Không thực hiện được: đọc file')])
    expect(JSON.stringify([result, log])).not.toMatch(/bi-mat|ws-/)
  })

  it('tham số sai hoặc thừa thì bị từ chối', async () => {
    for (const input of [{}, { path: 5 }, { path: 'ghi-chu/a.md', force: true }, null]) expect((await run('dev', 'workspace_read_file', input)).result.failed).toBe(true)
  })

  it('đề xuất ghi đè, xoá không đụng tới file', async () => {
    const overwrite = await run('dev', 'workspace_propose_overwrite', { path: 'ghi-chu/a.md', content: 'mới' })
    expect(overwrite.change).toEqual({ action: 'overwrite', path: 'ghi-chu/a.md', before: 'một\nhai\n', after: 'mới' })
    expect((await run('dev', 'workspace_propose_delete', { path: 'ghi-chu/a.md' })).change?.after).toBeNull()
    expect(readFileSync(path('ghi-chu/a.md'), 'utf8')).toBe('một\nhai\n')
  })

  it('MCP server tắt thì tự bật lại', async () => {
    await tools.close()
    expect((await run('dev', 'workspace_read_file', { path: 'ghi-chu/a.md' })).result).toMatchObject({ failed: false, text: 'một\nhai\n' })
  })

  it('dự án ngoài workspace/ còn nguyên', () => {
    expect(readFileSync(join(root, '.env'), 'utf8')).toBe(SECRET)
    expect(readdirSync(root).sort()).toEqual(['.env', 'workspace'])
  })
})

describe('chờ duyệt thay đổi file', () => {
  const { dir, path } = project()
  const tools = new FileTools(dir)
  beforeAll(() => tools.tools(), 30_000)
  afterAll(() => tools.close())

  const reply = (toolCalls: ToolCall[], group = 'none'): ModelReply => ({
    model: 'm', inputTokens: 1, outputTokens: 1, raw: [], toolCalls,
    text: toolCalls.length ? '' : JSON.stringify({ summary: 's', result: 'r', group, request: { action: '', reason: '', cost: '', impact: '', reversible: '' } }),
  })
  const overwrite = (content: string): ToolCall => ({ id: '1', name: 'workspace_propose_overwrite', input: { path: 'ghi-chu/a.md', content } })
  function setup(answers: ModelReply[]) {
    writeFileSync(path('ghi-chu/a.md'), 'cũ')
    const requests: ModelRequest[] = []
    const provider: ModelProvider = { name: 'Thử', model: 'm', simulated: false, maxInputTokens: () => 1, call: async (request) => { requests.push(request); return answers.shift()! } }
    const store = new Store(openDb(':memory:'))
    const runner = new Runner(store, new Gateway(store, provider, { price: { input: 1, output: 1 }, dailyLimitUsd: 100, enforceBudget: true }), 100, undefined, tools)
    const latest = (id: number) => store.approvalsOf(id).at(-1)!
    return { store, runner, requests, latest, current: () => readFileSync(path('ghi-chu/a.md'), 'utf8') }
  }
  const job = { agentId: 'dev' as const, title: 'Sửa ghi chú', detail: '', group: null }

  it('chỉ ghi đè sau khi đồng ý, và thẻ duyệt có đủ nội dung trước và sau', async () => {
    const { store, runner, latest, current } = setup([reply([overwrite('bản một')]), reply([overwrite('bản hai')]), reply([])])
    const id = runner.assign(job)
    await runner.settled()
    expect(current()).toBe('cũ')
    expect(latest(id)).toMatchObject({ status: 'pending', fileChanges: 1 })
    expect(store.taskDetail(id)?.fileChanges).toMatchObject([{ approvalId: latest(id).id, action: 'overwrite', path: 'ghi-chu/a.md', before: 'cũ', after: 'bản hai' }])
    runner.decide(latest(id).id, 'approved', null)
    expect(current()).toBe('bản hai')
    expect(store.task(id)?.status).toBe('done')
    expect(store.logs({ type: 'file', limit: 9 })[0]?.message).toContain('Đã ghi đè file workspace/ghi-chu/a.md')
  })

  it('từ chối thì file giữ nguyên', async () => {
    const { runner, latest, current } = setup([reply([overwrite('mới')]), reply([])])
    const id = runner.assign(job)
    await runner.settled()
    runner.decide(latest(id).id, 'rejected', null)
    expect(current()).toBe('cũ')
  })

  it('yêu cầu sửa thì bỏ đề xuất cũ, chỉ áp dụng đề xuất của lần duyệt sau', async () => {
    const { runner, requests, latest, current } = setup([reply([overwrite('bản một')]), reply([]), reply([overwrite('bản hai')]), reply([])])
    const id = runner.assign(job)
    await runner.settled()
    runner.decide(latest(id).id, 'revised', 'Viết lại')
    await runner.settled()
    expect(requests[2]?.prompt).toContain('CHƯA được áp dụng')
    expect(current()).toBe('cũ')
    runner.decide(latest(id).id, 'approved', null)
    expect(current()).toBe('bản hai')
  })

  it('file đã đổi sau khi đề xuất: không ghi đè, việc vẫn chờ duyệt', async () => {
    const { store, runner, latest, current } = setup([reply([overwrite('mới')]), reply([])])
    const id = runner.assign(job)
    await runner.settled()
    writeFileSync(path('ghi-chu/a.md'), 'bạn vừa sửa')
    expect(() => runner.decide(latest(id).id, 'approved', null)).toThrow('đã thay đổi')
    expect(current()).toBe('bạn vừa sửa')
    expect(latest(id).status).toBe('pending')
    expect(store.task(id)?.status).toBe('awaiting')
    expect(store.logs({ limit: 50 }).some((entry) => /Đồng ý|Đã ghi đè/i.test(entry.message))).toBe(false)
  })

  it('soạn tiếp sau khi duyệt mà lại đổi file thì phải duyệt lại', async () => {
    const { store, runner, latest, current } = setup([reply([], 'ads'), reply([overwrite('lén')]), reply([])])
    const id = runner.assign(job)
    await runner.settled()
    runner.decide(latest(id).id, 'approved', null)
    await runner.settled()
    expect(store.task(id)?.status).toBe('awaiting')
    expect(latest(id)).toMatchObject({ status: 'pending', fileChanges: 1 })
    expect(current()).toBe('cũ')
  })

  it('việc lỗi thì đề xuất soạn dở bị bỏ', async () => {
    const { store, runner, latest } = setup([reply([overwrite('mới')]), { ...reply([]), text: 'hỏng' }, reply([])])
    const id = runner.assign(job)
    await runner.settled()
    expect(store.task(id)?.status).toBe('failed')
    runner.retry(id)
    await runner.settled()
    expect(latest(id).fileChanges).toBe(0)
  })

  describe('giả lập với tên file được giao', () => {
    const TITLE = 'Lưu 5 nhiệm vụ phụ vào file quests.md'
    async function give(agentId: AgentId, title: string, detail = '') {
      const own = project()
      const ownTools = new FileTools(own.dir)
      const store = new Store(openDb(':memory:'))
      const runner = new Runner(store, new Gateway(store, new MockProvider(() => 0), { price: { input: 1, output: 1 }, dailyLimitUsd: 1, enforceBudget: false }), 6000, undefined, ownTools)
      const id = runner.assign({ agentId, title, detail, group: null })
      await runner.settled()
      await ownTools.close()
      return { ...own, store, task: store.taskDetail(id)! }
    }

    it('Game Design tạo đúng quests.md với 5 nhiệm vụ, thẻ duyệt biết file nào', async () => {
      const { path: at, task, store, dir: folder } = await give('design', TITLE)
      expect(readFileSync(at('quests.md'), 'utf8').match(/^\d+\. /gm)).toHaveLength(5)
      expect(task.createdFiles).toEqual(['quests.md'])
      expect(store.logs({ type: 'file', limit: 9 })[0]?.message).toBe('Tạo file mới workspace/quests.md')
      expect(readdirSync(folder).sort()).toEqual(['ghi-chu', 'quests.md'])
    })

    it('tên file nằm trong mô tả, có thư mục con hoặc workspace/ ở đầu', async () => {
      const { path: at } = await give('design', 'Viết nhiệm vụ phụ', 'Bối cảnh Làng Đèn Lồng.\n\nLưu vào workspace/quests/chuong-1.json giúp mình')
      expect(JSON.parse(readFileSync(at('quests/chuong-1.json'), 'utf8')).items).toHaveLength(5)
    })

    it('PM giao cho đúng một agent tạo file', async () => {
      const { path: at, task, store } = await give('pm', TITLE)
      expect(task.children.map((child) => child.agentId)).toEqual(['design'])
      expect(existsSync(at('quests.md'))).toBe(true)
      expect(store.taskDetail(task.children[0]!.id)?.createdFiles).toEqual(['quests.md'])
    })

    it.each(['sales', 'support', 'it'] as const)('%s chỉ đọc: không tạo file và nói rõ', async (agentId) => {
      const { path: at, task, store } = await give(agentId, TITLE)
      expect(existsSync(at('quests.md'))).toBe(false)
      expect(task).toMatchObject({ createdFiles: [], result: expect.stringContaining('CHƯA tạo hay sửa file nào') })
      expect(store.agents().find((agent) => agent.id === agentId)?.writes).toBe(false)
    })

    it('tên file trỏ ra ngoài vẫn bị chặn', async () => {
      const { root, task } = await give('dev', 'Lưu ghi chú vào file ../ngoai.md')
      expect(readdirSync(root).sort()).toEqual(['.env', 'workspace'])
      expect(task).toMatchObject({ createdFiles: [], result: expect.stringContaining('Đường dẫn bị chặn') })
    })
  })

  it('giả lập: tạo file, lần sau đề xuất ghi đè, rồi đề xuất xoá', async () => {
    const store = new Store(openDb(':memory:'))
    const runner = new Runner(store, new Gateway(store, new MockProvider(() => 0), { price: { input: 1, output: 1 }, dailyLimitUsd: 1, enforceBudget: false }), 6000, undefined, tools)
    const target = path('gia-lap/ghi-chu-qa.md')
    const run = async (title: string) => {
      const id = runner.assign({ agentId: 'qa', title, detail: '', group: null })
      await runner.settled()
      return store.approvalsOf(id)[0]!
    }
    expect((await run('Viết file ghi chú')).fileChanges).toBe(0)
    expect(readFileSync(target, 'utf8')).toContain('bản nháp')
    const edit = await run('Cập nhật file ghi chú')
    runner.decide(edit.id, 'approved', null)
    expect(readFileSync(target, 'utf8')).toContain('đã xem lại')
    const remove = await run('Xoá file ghi chú')
    expect(existsSync(target)).toBe(true)
    runner.decide(remove.id, 'approved', null)
    expect(existsSync(target)).toBe(false)
    await run('Thử chặn đọc file bí mật')
    expect(store.logs({ type: 'file', limit: 50 }).filter((entry) => entry.message.startsWith('Không thực hiện được: đọc file'))).toHaveLength(5)
  })
})
