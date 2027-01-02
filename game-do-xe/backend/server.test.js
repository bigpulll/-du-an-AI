import test from 'node:test'
import assert from 'node:assert/strict'
import { request } from 'node:http'
import { makeServer, openStore } from './server.js'

test('máy chủ: lưu, chạy luật, chặn đường dẫn và trang lạ', async () => {
  const store = openStore(':memory:'), s = makeServer(store); await new Promise(r => s.listen(0, '127.0.0.1', r))
  const port = s.address().port, base = `http://127.0.0.1:${port}`
  const act = (a, h = {}) => fetch(base + '/api/action', { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(a) })
  const raw = (path, headers = {}) => new Promise(r => request({ port, host: '127.0.0.1', path, headers }, x => { x.resume(); r(x.statusCode) }).end())
  try {
    assert.equal((await (await fetch(base + '/api/state')).json()).state.started, false)
    assert.equal((await act({ type: 'sell', uid: 1 })).status, 422)
    assert.equal((await act({ type: 'newGame', name: 'A' })).status, 200)
    assert.equal((await act({ type: 'chooseBike', id: 'socl' })).status, 200)
    const r = await act({ type: 'buyRod' }); assert.equal(r.status, 422); assert.equal((await r.json()).error, 'Thiếu 100 xu')
    assert.equal(store.load('main').origin, 'socl')
    assert.equal((await act({ type: 'newGame' }, { origin: 'https://evil.example' })).status, 403)
    assert.equal(await raw('/api/state', { host: 'evil.example' }), 403)
    for (const p of ['/../backend/server.js', '/..%2fpackage.json', '/%2e%2e/data/game.sqlite', '/backend/server.js', '/..%5cpackage.json']) assert.equal(await raw(p), 404, p)
    assert.equal(await raw('/backend/rules.js'), 200)
  } finally { s.close(); s.closeAllConnections(); store.close() }
})
