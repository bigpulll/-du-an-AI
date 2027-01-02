// Cầu nối giữa giao diện và phần luật.
// Chạy bằng choi-game.bat: mọi lệnh gửi tới máy chủ trong backend/server.js.
// Mở bằng link: cùng bộ luật đó chạy ngay trong trang, tiến trình lưu trong trình duyệt và trong tài khoản nếu được.
import { apply, view, emptyState, RuleError } from '../backend/rules.js'
export { RuleError }

const KEY = 'gara-hoi-sinh'
const late = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(undefined), ms))])

async function server() {
  const r = await fetch('/api/state'); const d = await r.json(); if (d.app != 'gara') throw new Error('không phải máy chủ game')
  return {
    where: 'máy này', state: d.state,
    async act(a) {
      const r = await fetch('/api/action', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(a) }), d = await r.json()
      if (r.status == 422) throw new RuleError(d.error); if (!r.ok) throw new Error(d.error); return d
    },
  }
}

async function local() {
  let box = { rev: 0, s: emptyState() }, cloud = null, timer = 0, busy = false
  const good = b => b && Number.isInteger(b.rev) && b.s && b.s.v == 1
  try { const b = JSON.parse(localStorage.getItem(KEY)); if (good(b)) box = b } catch { }
  const push = async () => { if (!cloud || busy) return; busy = true; const rev = box.rev; try { await cloud.set({ rev, json: JSON.stringify(box.s) }) } catch { } busy = false; if (box.rev != rev) later() }
  const later = () => { clearTimeout(timer); timer = setTimeout(push, 1500) }
  const connect = (async () => {
    const use = self.claude?.use; if (!use) return
    const [db, user] = await Promise.all([use('db'), use('user')]); const id = await user?.id(); if (!db || !id) return
    const doc = db.doc(`data/users/${id}/main`), snap = await doc.get(), d = snap.exists ? snap.data() : null
    let got = null; if (d) try { got = { rev: d.rev, s: JSON.parse(d.json) } } catch { }
    return { doc, got: good(got) ? got : null }
  })().catch(() => null)
  const first = await late(connect, box.s.started ? 2500 : 5000)
  if (first) { cloud = first.doc; if (first.got && first.got.rev > box.rev) box = first.got }
  else connect.then(c => { if (c && !(c.got && c.got.rev > box.rev)) { cloud = c.doc; later() } })
  return {
    where: 'trình duyệt này', state: view(box.s),
    async act(a) {
      if (a.type == 'newGame') a = { ...a, seed: Math.floor(Math.random() * 2 ** 31) }
      const r = apply(box.s, a); box = { rev: box.rev + 1, s: r.state }
      try { localStorage.setItem(KEY, JSON.stringify(box)) } catch { }
      later(); return { state: view(r.state), events: r.events }
    },
  }
}
export async function connect() {
  if (/^(127\.0\.0\.1|localhost)$/.test(location.hostname)) try { return await server() } catch { }
  return local()
}
