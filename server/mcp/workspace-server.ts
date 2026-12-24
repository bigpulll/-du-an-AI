import { McpServer } from '@modelcontextprotocol/server'
import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { z } from 'zod'
import { CHANGE_KEY, READ_TOOLS, WRITE_TOOLS } from './names'
import { type Change, MAX_FILE_BYTES, Workspace, WorkspaceError } from '../workspace'

/**
 * MCP server cho agent làm việc với file trong workspace/. Backend tự bật, nối qua stdio.
 * Cố ý không có công cụ ghi đè, xoá hay chạy lệnh: hai công cụ propose chỉ trả về đề xuất.
 */
const dir = process.argv[2]
if (!dir) {
  console.error('Thiếu đường dẫn thư mục workspace.')
  process.exit(1)
}
const workspace = new Workspace(dir)

const path = z.string().min(1).describe('Đường dẫn tương đối trong workspace/, dùng dấu /, ví dụ ghi-chu/y-tuong.md')
const content = z.string().describe(`Toàn bộ nội dung mới của file, dạng văn bản, tối đa ${MAX_FILE_BYTES / 1000} KB`)
const PAGE = 100

/** Lỗi lạ có thể chứa đường dẫn thật trên máy, nên không đưa cho model. */
function safely<T>(work: () => T): T {
  try {
    return work()
  } catch (error) {
    if (error instanceof WorkspaceError) throw error
    console.error(error)
    throw new Error('Không thao tác được với file. Kiểm tra file có đang bị chương trình khác giữ không.')
  }
}
const text = (value: string) => ({ content: [{ type: 'text' as const, text: value }] })
const proposal = (change: Change, value: string) => ({ ...text(value), _meta: { [CHANGE_KEY]: change } })

function createServer() {
  const server = new McpServer({ name: 'workspace-mcp-server', version: '1.0.0' })

  server.registerTool(READ_TOOLS.list, {
    title: 'Liệt kê file',
    description: `Liệt kê mọi file trong workspace/ hoặc trong một thư mục con, kèm dung lượng. Mỗi lần tối đa ${PAGE} file. Gọi trước khi đọc nếu chưa biết tên file.`,
    inputSchema: z.strictObject({
      folder: z.string().default('').describe('Thư mục con cần xem, để trống là toàn bộ workspace/'),
      offset: z.number().int().min(0).default(0).describe('Bỏ qua bao nhiêu file, để xem trang sau'),
    }),
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, async ({ folder, offset }) => {
    const files = safely(() => workspace.list(folder))
    const page = files.slice(offset, offset + PAGE)
    if (!page.length) return text(files.length ? `Chỉ có ${files.length} file.` : 'Chưa có file nào.')
    const next = offset + page.length
    return text([
      `Có ${files.length} file:`,
      ...page.map((file) => `- ${file.path} (${file.bytes} byte)`),
      ...(next < files.length ? [`Còn nữa: gọi lại với offset=${next}.`] : []),
    ].join('\n'))
  })

  server.registerTool(READ_TOOLS.read, {
    title: 'Đọc file',
    description: 'Đọc toàn bộ một file văn bản trong workspace/. Trả về đúng nội dung file. Không thấy thay đổi đang chờ duyệt.',
    inputSchema: z.strictObject({ path }),
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, async (input) => text(safely(() => workspace.read(input.path)) || '(File trống)'))

  server.registerTool(WRITE_TOOLS.create, {
    title: 'Tạo file mới',
    description: 'Tạo một file văn bản mới trong workspace/, tự tạo thư mục con nếu cần. Có hiệu lực ngay. Báo lỗi nếu file đã có, khi đó hãy đề xuất ghi đè.',
    inputSchema: z.strictObject({ path, content }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, async (input) => {
    const file = safely(() => workspace.create(input.path, input.content))
    return text(`Đã tạo ${file.path} (${file.bytes} byte).`)
  })

  server.registerTool(WRITE_TOOLS.overwrite, {
    title: 'Đề xuất ghi đè file',
    description: 'Đề xuất thay toàn bộ nội dung một file đã có. File CHƯA đổi cho tới khi Tổng giám đốc đồng ý. Hãy đọc file trước, rồi gửi trọn nội dung mới chứ không chỉ phần sửa. Đề xuất sau thay đề xuất trước của cùng file.',
    inputSchema: z.strictObject({ path, content }),
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, async (input) => {
    const change = safely(() => workspace.propose(input.path, input.content))
    return proposal(change, `Đã ghi nhận đề xuất ghi đè ${change.path}. File chưa đổi, đang chờ Tổng giám đốc duyệt.`)
  })

  server.registerTool(WRITE_TOOLS.remove, {
    title: 'Đề xuất xoá file',
    description: 'Đề xuất xoá một file văn bản. File CHƯA bị xoá cho tới khi Tổng giám đốc đồng ý.',
    inputSchema: z.strictObject({ path }),
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, async (input) => {
    const change = safely(() => workspace.propose(input.path, null))
    return proposal(change, `Đã ghi nhận đề xuất xoá ${change.path}. File vẫn còn, đang chờ Tổng giám đốc duyệt.`)
  })

  return server
}

serveStdio(createServer)
