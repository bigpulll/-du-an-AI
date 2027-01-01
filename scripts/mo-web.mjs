// Được mo-web.bat gọi: chuẩn bị những gì còn thiếu, chạy web rồi mở trình duyệt.
import { exec, spawn, spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync, utimesSync } from 'node:fs'
import { isBuiltin } from 'node:module'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'

process.chdir(fileURLToPath(new URL('..', import.meta.url)))

function fail(message) {
  console.error(`\n${message}`)
  process.exit(1)
}

const mtime = (path) => (existsSync(path) ? statSync(path).mtimeMs : 0)

/** Lần sửa mới nhất, tính cả thư mục để nhận ra file bị xoá. */
function newest(path) {
  if (!existsSync(path)) return 0
  const own = statSync(path)
  if (!own.isDirectory()) return own.mtimeMs
  return Math.max(own.mtimeMs, ...readdirSync(path).map((name) => newest(`${path}/${name}`)))
}

/** Chỉ nhận đúng web này, không nhầm với chương trình khác đang dùng cùng cổng. */
async function isRunning(url) {
  try {
    const response = await fetch(`${url}/api/state`, { signal: AbortSignal.timeout(2000) })
    return Array.isArray((await response.json()).agents)
  } catch {
    return false
  }
}

function openBrowser(url) {
  const command = { win32: 'start ""', darwin: 'open' }[process.platform] ?? 'xdg-open'
  exec(`${command} "${url}"`, (error) => {
    if (error) console.log(`Không tự mở được trình duyệt. Hãy mở ${url}`)
  })
}

if (!isBuiltin('node:sqlite')) fail(`Node.js ${process.version} quá cũ. Hãy cài bản mới ở https://nodejs.org rồi chạy lại.`)

const port = (existsSync('.env') && parseEnv(readFileSync('.env', 'utf8')).PORT?.trim()) || '8787'
const url = `http://localhost:${port}`

if (await isRunning(url)) {
  console.log(`Web đang chạy sẵn, mở ${url}`)
  openBrowser(url)
} else {
  const installed = 'node_modules/.package-lock.json'
  if (mtime(installed) < mtime('package-lock.json')) {
    console.log('Đang cài thư viện, có thể mất vài phút...')
    if (spawnSync('npm install', { stdio: 'inherit', shell: true }).status !== 0) fail('Cài thư viện không thành công. Kiểm tra mạng rồi chạy lại.')
    // npm không ghi lại tệp này khi chẳng có gì mới, nên tự đánh dấu để lần sau khỏi cài lại.
    if (existsSync(installed)) utimesSync(installed, new Date(), new Date())
  }

  const sources = ['src', 'shared', 'public', 'index.html', 'vite.config.ts', 'package-lock.json']
  if (mtime('dist/index.html') < Math.max(...sources.map(newest))) {
    console.log('Đang đóng gói giao diện...')
    if (spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build'], { stdio: 'inherit' }).status !== 0) fail('Đóng gói giao diện không thành công, xem lỗi ở trên.')
  }

  const server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { stdio: 'inherit' })
  let stopped = false
  server.on('exit', (code) => {
    stopped = true
    process.exitCode = code ?? 0
  })
  // Ctrl+C được gửi tới cả backend. Đợi nó ghi xong dữ liệu rồi mới thoát.
  process.on('SIGINT', () => {})
  process.on('SIGTERM', () => server.kill())

  while (!stopped && !(await isRunning(url))) await new Promise((done) => setTimeout(done, 300))
  if (!stopped) {
    console.log(`\nWeb đã sẵn sàng ở ${url}. Giữ cửa sổ này mở khi dùng web, muốn tắt thì bấm Ctrl+C.\n`)
    openBrowser(url)
  }
}
