import { constants, closeSync, existsSync, fstatSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, realpathSync, renameSync, type Stats, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, sep } from 'node:path'
import type { FileChange } from '../shared/types'

/** Đủ cho tài liệu và mã nguồn, mà vẫn đọc trọn được trong một lượt gọi model. */
export const MAX_FILE_BYTES = 60_000
const MAX_PATH = 200
/** Chặn trên khi duyệt thư mục, để một thư mục khổng lồ không làm treo web. */
const MAX_ENTRIES = 5000

export type Change = Pick<FileChange, 'action' | 'path' | 'before' | 'after'>
export interface NewFile { path: string; content: string }
export interface Entry { path: string; bytes: number }

/** Lỗi do đường dẫn hoặc nội dung không được phép. Thông báo được đưa cho agent và Nhật ký. */
export class WorkspaceError extends Error {}

/** Tên thiết bị của Windows: mở "CON" hay "NUL.txt" ở thư mục nào cũng ra thiết bị, không ra file. */
const DEVICE = /^(?:con|prn|aux|nul|conin\$|conout\$|com[\d¹²³]|lpt[\d¹²³])\s*(?:\.|$)/i
/** Bấm đúp trên Windows là chạy hoặc tự mở liên kết. Agent không được tạo ra chúng. */
const RUNNABLE = /\.(?:bat|cmd|com|exe|scr|pif|msi|ps1|psm1|vbs|vbe|jse|wsf|wsh|hta|lnk|url|reg|scf|inf|cpl|dll)$/i

/**
 * Kiểm tra chỉ dựa vào chữ, theo luật của cả Windows lẫn Linux trên mọi máy.
 * Trả về các phần của đường dẫn. Mảng rỗng là chính thư mục workspace/.
 */
export function splitPath(path: string): string[] {
  const deny = (reason: string): never => {
    throw new WorkspaceError(`Đường dẫn bị chặn: ${reason}. Chỉ dùng đường dẫn tương đối trong workspace/, ví dụ ghi-chu/y-tuong.md.`)
  }
  if (path.length > MAX_PATH) deny(`dài quá ${MAX_PATH} ký tự`)
  if (/\p{C}/u.test(path)) deny('có ký tự điều khiển hoặc ký tự ẩn')
  // Dấu hai chấm: ổ đĩa (C:\, C:ten) và luồng dữ liệu ẩn của NTFS (.env::$DATA).
  if (/^[\\/~]/.test(path) || path.includes(':')) deny('đường dẫn tuyệt đối hoặc có dấu hai chấm')
  const parts = path.split(/[\\/]/).filter((part) => part !== '' && part !== '.')
  for (const part of parts) {
    if (part === '..') deny('có ".."')
    // Windows tự bỏ dấu chấm và dấu cách ở cuối, nên ".env." chính là ".env".
    if (/^\s|[.\s]$/.test(part)) deny('tên bắt đầu bằng dấu cách, hoặc kết thúc bằng dấu chấm hay dấu cách')
    if (/\.env(?:\.|$)/i.test(part)) deny('file .env chứa bí mật')
    // .git/hooks, .vscode/tasks.json... có thể khiến máy tự chạy lệnh.
    if (part.startsWith('.')) deny('tên bắt đầu bằng dấu chấm')
    if (/[<>"|?*]/.test(part)) deny('có ký tự Windows không cho phép')
    // Tên rút gọn 8.3: ENV~1 có thể chính là .env.
    if (/~\d/.test(part)) deny('tên rút gọn kiểu ENV~1')
    if (DEVICE.test(part)) deny('tên thiết bị của Windows')
  }
  return parts
}

/**
 * Dữ liệu người chơi. Agent chỉ được nhận bản đã ẩn thông tin và đã tính xong từ server/insight/,
 * nên công cụ file không thấy thư mục này. Windows không phân biệt chữ hoa.
 */
const isPrivate = ([first]: string[]) => first?.toLowerCase() === 'data'

const allowed = (name: string) => {
  try {
    return splitPath(name).length === 1
  } catch {
    return false
  }
}

const code = (error: unknown) => (error as NodeJS.ErrnoException).code
const lstat = (path: string): Stats | undefined => lstatSync(path, { throwIfNoEntry: false })

export function checkSize(text: string) {
  if (text.includes('\0')) throw new WorkspaceError('Chỉ ghi được file văn bản.')
  if (Buffer.byteLength(text) > MAX_FILE_BYTES) throw new WorkspaceError(`Nội dung dài quá ${MAX_FILE_BYTES / 1000} KB. Hãy tách thành nhiều file.`)
}

/** Model luôn viết xuống dòng kiểu Linux. Giữ kiểu xuống dòng và BOM của file gốc để bản so sánh chỉ hiện chỗ thật sự đổi. */
function likeOriginal(before: string, after: string) {
  let text = after
  if (before.includes('\r\n') && !text.includes('\r\n')) text = text.replace(/\n/g, '\r\n')
  if (before.startsWith('\uFEFF') && !text.startsWith('\uFEFF')) text = `\uFEFF${text}`
  return text
}

/**
 * Mọi thao tác file của agent đi qua đây. MCP server chỉ dùng list, read, create và propose.
 * applyAll chỉ được backend gọi: ghi đè, xoá sau khi Tổng giám đốc đồng ý, file mới của lệnh sau khi Quản lý chấm đạt.
 */
export class Workspace {
  private readonly root: string

  constructor(dir: string) {
    mkdirSync(dir, { recursive: true })
    if (lstatSync(dir).isSymbolicLink()) throw new WorkspaceError('Thư mục workspace/ không được là liên kết tới nơi khác.')
    this.root = realpathSync.native(dir)
  }

  list(path = ''): Entry[] {
    const start = splitPath(path)
    const { full, stat } = this.locate(start)
    if (!stat) throw new WorkspaceError(`Không có thư mục "${start.join('/')}".`)
    if (!stat.isDirectory()) throw new WorkspaceError(`"${start.join('/')}" là file, không phải thư mục.`)
    const found: Entry[] = []
    let seen = 0
    const walk = (folder: string, prefix: string[]) => {
      for (const name of readdirSync(folder).sort()) {
        if (++seen > MAX_ENTRIES) return
        // Thứ không đọc được thì cũng không hiện ra.
        if (!allowed(name) || isPrivate([...prefix, name])) continue
        const entry = lstat(join(folder, name))
        if (entry?.isDirectory()) walk(join(folder, name), [...prefix, name])
        else if (entry?.isFile() && entry.nlink <= 1) found.push({ path: [...prefix, name].join('/'), bytes: entry.size })
      }
    }
    walk(full, start)
    return found
  }

  read(path: string): string {
    const { full, name, stat } = this.file(path)
    if (!stat) throw new WorkspaceError(`Không có file "${name}". Hãy liệt kê để xem tên đúng.`)
    return this.load(full, name, stat)
  }

  exists(path: string): boolean {
    return this.locate(splitPath(path)).stat !== undefined
  }

  /** Kiểm tra trước một file mới mà chưa ghi. Trả về tên đã chuẩn hoá. */
  checkNew(path: string, content = ''): string {
    const { name, stat } = this.file(path)
    if (RUNNABLE.test(name)) throw new WorkspaceError('Không được tạo loại file có thể chạy trên Windows.')
    if (stat) throw new WorkspaceError(`File "${name}" đã có.`)
    checkSize(content)
    return name
  }

  /** Chỉ tạo mới. Cờ "wx" khiến hệ điều hành từ chối nếu tên đã có, kể cả khi vừa được tạo xong. */
  create(path: string, content: string): Entry {
    const { full, name, stat } = this.file(path)
    if (RUNNABLE.test(name)) throw new WorkspaceError('Không được tạo loại file có thể chạy trên Windows.')
    checkSize(content)
    const exists = () => new WorkspaceError(`File "${name}" đã có. Muốn thay nội dung thì dùng công cụ đề xuất ghi đè.`)
    if (stat) throw exists()
    mkdirSync(dirname(full), { recursive: true })
    this.inside(dirname(full))
    try {
      writeFileSync(full, content, { flag: 'wx' })
    } catch (error) {
      throw code(error) === 'EEXIST' ? exists() : error
    }
    return { path: name, bytes: Buffer.byteLength(content) }
  }

  /** Chỉ soạn đề xuất, không đụng tới file. */
  propose(path: string, content: string | null): Change {
    const { name } = this.file(path)
    const before = this.read(path)
    if (content === null) return { action: 'delete', path: name, before, after: null }
    if (RUNNABLE.test(name)) throw new WorkspaceError('Không được ghi loại file có thể chạy trên Windows.')
    const after = likeOriginal(before, content)
    checkSize(after)
    if (after === before) throw new WorkspaceError(`Nội dung mới giống hệt file "${name}" hiện tại.`)
    return { action: 'overwrite', path: name, before, after }
  }

  /** Áp dụng hết hoặc không áp dụng gì, gồm cả file mới. File đã khác lúc đề xuất thì dừng, vì bạn duyệt một nội dung khác. */
  applyAll(changes: Change[], created: NewFile[] = []) {
    for (const change of changes) this.verify(change)
    for (const { path, content } of created) this.checkNew(path, content)
    const done: Change[] = []
    const added: string[] = []
    try {
      for (const { path, content } of created) added.push(this.create(path, content).path)
      for (const change of changes) {
        const full = this.verify(change)
        if (change.after === null) unlinkSync(full)
        else this.replace(full, change.after)
        done.push(change)
      }
    } catch (error) {
      for (const change of done.reverse()) this.replace(this.file(change.path).full, change.before)
      for (const path of added) unlinkSync(this.file(path).full)
      throw error
    }
  }

  private verify(change: Change): string {
    const { full, name, stat } = this.file(change.path)
    if (!stat || this.load(full, name, stat) !== change.before) {
      throw new WorkspaceError(`File "${name}" đã thay đổi hoặc bị xoá sau khi agent đề xuất, nên chưa áp dụng gì.`)
    }
    return full
  }

  /** Ghi ra file tạm rồi đổi tên, để mất điện giữa chừng không làm hỏng file cũ. */
  private replace(full: string, content: string) {
    const temporary = join(dirname(full), `.tmp-${process.pid}-${Date.now()}`)
    try {
      writeFileSync(temporary, content, { flag: 'wx' })
      renameSync(temporary, full)
    } catch (error) {
      if (existsSync(temporary)) unlinkSync(temporary)
      throw error
    }
  }

  private file(path: string) {
    const parts = splitPath(path)
    if (!parts.length) throw new WorkspaceError('Thiếu tên file.')
    return { ...this.locate(parts), name: parts.join('/') }
  }

  /** Đi từng cấp, gặp liên kết là dừng. Với Node.js, junction của Windows cũng là liên kết tượng trưng. */
  private locate(parts: string[]): { full: string; stat: Stats | undefined } {
    if (isPrivate(parts)) throw new WorkspaceError('Đường dẫn bị chặn: data/ chứa dữ liệu người chơi, agent chỉ được nhận số liệu do web tính sẵn.')
    let full = this.root
    let stat: Stats | undefined = lstatSync(full)
    for (const part of parts) {
      if (stat && !stat.isDirectory()) throw new WorkspaceError(`Đường dẫn "${parts.join('/')}" đi qua một file.`)
      full = join(full, part)
      stat = stat && lstat(full)
      if (stat?.isSymbolicLink()) throw new WorkspaceError('Đường dẫn bị chặn: đi qua một liên kết (symlink).')
    }
    if (stat) this.inside(full)
    return { full, stat }
  }

  /** Lớp chặn cuối, theo vị trí thật trên đĩa. */
  private inside(full: string) {
    const path = relative(this.root, realpathSync.native(full))
    if (path === '..' || path.startsWith(`..${sep}`) || isAbsolute(path)) throw new WorkspaceError('Đường dẫn bị chặn: nằm ngoài workspace/.')
  }

  private load(full: string, name: string, stat: Stats): string {
    if (!stat.isFile()) throw new WorkspaceError(`"${name}" không phải file.`)
    const handle = openSync(full, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
    try {
      const opened = fstatSync(handle)
      // File có nhiều tên trên đĩa: tên kia có thể là .env ở ngoài.
      if (opened.nlink > 1) throw new WorkspaceError(`File "${name}" bị chặn: là liên kết cứng (hard link) tới một file khác.`)
      if (opened.size > MAX_FILE_BYTES) throw new WorkspaceError(`File "${name}" lớn quá ${MAX_FILE_BYTES / 1000} KB.`)
      const bytes = readFileSync(handle)
      const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
      if (text.includes('\0')) throw new TypeError()
      return text
    } catch (error) {
      if (error instanceof TypeError) throw new WorkspaceError(`File "${name}" không phải văn bản UTF-8.`)
      throw error
    } finally {
      closeSync(handle)
    }
  }
}
