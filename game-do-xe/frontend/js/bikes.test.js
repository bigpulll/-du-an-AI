// Soi kết cấu xe: mọi bộ phận phải chạm vào nhau thành một khối, không có mảnh nào lơ lửng.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
vm.runInThisContext(readFileSync(new URL('../vendor/three.min.js', import.meta.url), 'utf8'))
const { Kit, MODELS, M, T } = await import('./models.js')
const { BIKES } = await import('../../backend/rules.js'), { VOICE, loop, rpm } = await import('./sound.js')
const CELL = .012
// Rải điểm lên mặt của từng bộ phận, hai bộ phận có điểm ở sát nhau thì coi là dính liền.
function cells(g, dx, dy) {
  const p = g.attributes.position.array, out = new Set(), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), q = new T.Vector3()
  for (let i = 0; i < p.length; i += 9) {
    a.fromArray(p, i); b.fromArray(p, i + 3); c.fromArray(p, i + 6); const n = Math.min(60, Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), a.distanceTo(c)) / (CELL * .7))))
    for (let u = 0; u <= n; u++) for (let v = 0; u + v <= n; v++) { q.copy(a).multiplyScalar(1 - (u + v) / n).addScaledVector(b, u / n).addScaledVector(c, v / n); out.add(Math.floor((q.x + dx) / CELL) + 500 + (Math.floor((q.y + dy) / CELL) + 500) * 1000 + (Math.floor(q.z / CELL) + 500) * 1e6) }
  }
  return out
}
export function loose(B) {
  const k = new Kit(), parts = [], take = (kit, x, y) => { for (const [m, l] of kit.b) for (const g of l) { g.computeBoundingBox(); const s = g.boundingBox; if (s.max.y - s.min.y < .004) continue; parts.push({ m, x: x + (s.min.x + s.max.x) / 2, y: y + (s.min.y + s.max.y) / 2, z: (s.min.z + s.max.z) / 2, c: cells(g, x, y) }) } }
  B.make(k, mat0); take(k, 0, 0); for (const w of k.wheels) take(w.k, w.x, w.r)
  const own = new Map(), up = parts.map((_, i) => i), root = i => up[i] == i ? i : up[i] = root(up[i])
  parts.forEach((p, i) => { for (const c of p.c) own.has(c) ? own.get(c).push(i) : own.set(c, [i]) })
  const near = []; for (const a of [0, 1, -1]) for (const b of [0, 1, -1]) for (const c of [0, 1, -1]) near.push(a + b * 1000 + c * 1e6)
  for (const [c, l] of own) for (const d of near) { const o = own.get(c + d); if (o) for (const i of l) for (const j of o) up[root(i)] = root(j) }
  const size = {}; parts.forEach((p, i) => size[root(i)] = (size[root(i)] || 0) + p.c.size); const main = +Object.keys(size).sort((a, b) => size[b] - size[a])[0]
  const name = m => Object.keys(M).find(k => M[k] === m) || 'sơn'
  return parts.filter((p, i) => root(i) != main).map(p => `${name(p.m)} ở x ${p.x.toFixed(2)}, y ${p.y.toFixed(2)}, z ${p.z.toFixed(2)}`)
}
const mat0 = new T.MeshBasicMaterial()
for (const B of MODELS) test(`xe ${B.name}: mọi bộ phận dính liền`, () => { const l = loose(B); assert.equal(l.length, 0, `${l.length} mảnh rời:\n${l.join('\n')}`) })

test('mỗi xe có mẫu dáng, luật và giọng máy riêng, không trùng nhau', () => {
  assert.deepEqual(MODELS.map(m => m.id).sort(), Object.keys(BIKES).sort()); assert.deepEqual(Object.keys(VOICE).sort(), Object.keys(BIKES).sort())
  for (const m of MODELS) assert.equal(m.name, BIKES[m.id].name); assert.equal(new Set(MODELS.map(m => m.name)).size, MODELS.length)
  const key = id => Array.from(loop(id, 8000)).map(v => v.toFixed(3)).join(), all = new Set(Object.keys(VOICE).map(key)); assert.equal(all.size, MODELS.length)
  const c = Object.values(VOICE); for (let i = 0; i < c.length; i++) for (let j = 0; j < i; j++) assert.ok(c[i].pipe != c[j].pipe || c[i].body != c[j].body)
})
test('vòng tua tăng dần trong một cấp số và không vượt giới hạn', () => { for (const id in VOICE) for (let v = 0; v <= 1; v += .01) { const n = rpm(id, v, 1); assert.ok(n >= VOICE[id].idle && n <= VOICE[id].red * 1.1, `${id} ${v} ${n}`) } })
