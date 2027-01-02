// Máy chủ của game. Chỉ dùng thứ có sẵn trong Node.js nên không cần cài gì thêm.
// Giữ tiến trình trong SQLite và chạy luật game ở rules.js. Giao diện chỉ gửi lệnh, không tự sửa tiền hay kho.
import { createServer } from 'node:http'
import { readFile, mkdir } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { dirname, extname, join, resolve, sep } from 'node:path'
import { apply, view, emptyState, RuleError } from './rules.js'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'), WEB = join(ROOT, 'frontend')
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png' }

export function openStore(file) {
  const db = new DatabaseSync(file)
  db.exec(`PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS saves(id TEXT PRIMARY KEY, state TEXT NOT NULL, updated TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS actions(n INTEGER PRIMARY KEY AUTOINCREMENT, save TEXT NOT NULL, action TEXT NOT NULL, at TEXT NOT NULL);`)
  const get = db.prepare('SELECT state FROM saves WHERE id=?'), put = db.prepare('INSERT INTO saves VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET state=excluded.state, updated=excluded.updated')
  const log = db.prepare('INSERT INTO actions(save,action,at) VALUES(?,?,?)')
  return {
    load: id => { const r = get.get(id); return r ? JSON.parse(r.state) : emptyState() },
    save: (id, state, action) => { const at = new Date().toISOString(); db.exec('BEGIN'); try { put.run(id, JSON.stringify(state), at); log.run(id, JSON.stringify(action), at); db.exec('COMMIT') } catch (e) { db.exec('ROLLBACK'); throw e } },
    close: () => db.close(),
  }
}

export function makeServer(store) {
  const json = (res, code, body) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)) }
  const local = h => /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(h ?? '')
  return createServer(async (req, res) => {
    try {
      // Chỉ nhận yêu cầu từ chính trang này, để web khác mở cùng lúc không sửa được tiến trình.
      if (!local(req.headers.host) || (req.headers.origin && !local(req.headers.origin.replace(/^https?:\/\//, '')))) return json(res, 403, { error: 'Không được phép' })
      const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
      if (path == '/api/state' && req.method == 'GET') return json(res, 200, { app: 'gara', state: view(store.load('main')) })
      if (path == '/api/action') {
        if (req.method != 'POST' || !/^application\/json/.test(req.headers['content-type'] ?? '')) return json(res, 405, { error: 'Sai cách gọi' })
        let raw = ''; for await (const c of req) { raw += c; if (raw.length > 6e4) return json(res, 413, { error: 'Lệnh quá dài' }) }
        let action; try { action = JSON.parse(raw) } catch { return json(res, 400, { error: 'Lệnh không đọc được' }) }
        if (action?.type == 'newGame') action.seed = Math.floor(Math.random() * 2 ** 31)
        const r = apply(store.load('main'), action); store.save('main', r.state, action)
        return json(res, 200, { state: view(r.state), events: r.events })
      }
      if (req.method != 'GET') return json(res, 405, { error: 'Sai cách gọi' })
      const file = path == '/backend/rules.js' ? join(ROOT, 'backend', 'rules.js') : resolve(WEB, '.' + (path == '/' ? '/index.html' : path))
      if (!file.startsWith(WEB + sep) && path != '/backend/rules.js') return json(res, 404, { error: 'Không có trang này' })
      const body = await readFile(file).catch(() => null)
      if (!body) return json(res, 404, { error: 'Không có trang này' })
      res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' }); res.end(body)
    } catch (e) {
      if (e instanceof RuleError) return json(res, 422, { error: e.message })
      console.error(e); if (!res.headersSent) json(res, 500, { error: 'Máy chủ gặp lỗi' })
    }
  })
}

if (process.argv[1] && resolve(process.argv[1]) == fileURLToPath(import.meta.url)) {
  const dir = join(ROOT, 'data'), port = Number(process.env.GAME_PORT) || 8790
  await mkdir(dir, { recursive: true })
  const s = makeServer(openStore(join(dir, 'game.sqlite')))
  s.on('error', e => { console.error(e.code == 'EADDRINUSE' ? `Cổng ${port} đang được dùng. Có thể game đang mở sẵn: http://127.0.0.1:${port}` : e.message); process.exit(1) })
  s.listen(port, '127.0.0.1', () => console.log(`Game đang chạy ở http://127.0.0.1:${port}\nĐóng cửa sổ này là tắt game. Tiến trình đã được lưu.`))
}
