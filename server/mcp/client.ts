import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { z } from 'zod'
import { type ToolSpec, ProviderError } from '../llm/types'
import { type Change, type NewFile, Workspace } from '../workspace'
import { CHANGE_KEY } from './names'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const SERVER = fileURLToPath(new URL('workspace-server.ts', import.meta.url))

const ChangeShape = z.discriminatedUnion('action', [
  z.object({ action: z.literal('overwrite'), path: z.string(), before: z.string(), after: z.string() }),
  z.object({ action: z.literal('delete'), path: z.string(), before: z.string(), after: z.null() }),
])

export interface FileAnswer { text: string; failed: boolean; change?: Change }

/** Phía backend của MCP server file. Server tắt thì lần dùng sau tự bật lại. */
export class FileTools {
  readonly dir: string
  private readonly workspace: Workspace
  private connection: Promise<{ client: Client; tools: ToolSpec[] }> | undefined

  constructor(dir: string) {
    this.dir = resolve(dir)
    this.workspace = new Workspace(dir)
  }

  async tools(): Promise<ToolSpec[]> {
    return (await this.connect()).tools
  }

  async call(name: string, input: unknown): Promise<FileAnswer> {
    const { client } = await this.connect()
    const result = await client.callTool({ name, arguments: (input ?? {}) as Record<string, unknown> })
    const text = result.content.map((block) => (block.type === 'text' ? block.text : '')).join('\n')
    const change = result._meta?.[CHANGE_KEY]
    return { text, failed: result.isError === true, ...(change !== undefined && { change: ChangeShape.parse(change) }) }
  }

  /** changes chỉ được truyền khi Tổng giám đốc vừa đồng ý. created là file mới của lệnh, đã được chấm đạt. */
  apply(changes: Change[], created: NewFile[] = []) {
    this.workspace.applyAll(changes, created)
  }

  checkNew(path: string, content?: string): string {
    return this.workspace.checkNew(path, content)
  }

  read(path: string): string {
    return this.workspace.read(path)
  }

  exists(path: string): boolean {
    return this.workspace.exists(path)
  }

  /** Đoạn chữ có nhắc tên file nào đã có không. File của các lệnh cũ không tính, vì không ghi đè hay xoá được trong lệnh. */
  mentions(text: string): boolean {
    const plain = (value: string) => value.normalize('NFC').replaceAll('\\', '/').toLowerCase()
    const words = plain(text)
    return this.workspace.list().some(({ path }) => {
      if (/^lenh-/i.test(path)) return false
      const name = plain(path.split('/').at(-1)!)
      // Chữ liền trước là một phần của tên khác, ví dụ "a.md" trong "data.md".
      return words.split(name).slice(0, -1).some((before) => !/[\p{L}\p{N}_.-]$/u.test(before))
    })
  }

  async close() {
    const connection = this.connection
    this.connection = undefined
    await connection?.then(({ client }) => client.close(), () => {})
  }

  private connect() {
    this.connection ??= this.open().catch((error) => {
      this.connection = undefined
      console.error('MCP server file không chạy được:', error)
      throw new ProviderError('Không bật được công cụ file. Khởi động lại backend rồi bấm "Chạy lại".', { maybeBilled: false, retryable: false })
    })
    return this.connection
  }

  private async open() {
    const client = new Client({ name: 'cong-ty-ai', version: '1.0.0' })
    client.onclose = () => { this.connection = undefined }
    // Không truyền env: SDK chỉ đưa sang vài biến cơ bản như PATH, nên server không thấy API key.
    await client.connect(new StdioClientTransport({ command: process.execPath, args: ['--import', 'tsx', SERVER, this.dir], cwd: ROOT }))
    const { tools } = await client.listTools()
    return { client, tools: tools.map(({ name, description, inputSchema }): ToolSpec => ({ name, description: description ?? name, input: inputSchema })) }
  }
}
