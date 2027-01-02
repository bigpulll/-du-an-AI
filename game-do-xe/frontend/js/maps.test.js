import test from 'node:test'
import assert from 'node:assert/strict'
import { PHO_DEM, YARD, TOWN, collide } from './maps.js'
import { BIKES, SLOTS, stats, raceRivals } from '../../backend/rules.js'
import { Track, WIDTH, drive, tune, walls, newBike, robotRider, Rival, even, RIVAL_SKILL } from './physics.js'

// Đi loang từ điểm xuất phát để chắc chắn mọi chỗ cần tới đều tới được.
function reach(map, r) {
  const st = .5, key = (x, z) => Math.round(x / st) + ',' + Math.round(z / st), seen = new Set(), q = [[map.start[0], map.start[1]]]; seen.add(key(...q[0]))
  while (q.length) { const [x, z] = q.pop(); for (const [a, b] of [[st, 0], [-st, 0], [0, st], [0, -st]]) { const p = { x: x + a, z: z + b }, k = key(p.x, p.z); if (seen.has(k) || collide(p, r, map)) continue; seen.add(k); q.push([x + a, z + b]) } }
  return (x, z, d) => [...seen].some(k => { const [a, b] = k.split(',').map(n => n * st); return Math.hypot(a - x, b - z) < d })
}
test('Bãi Phế Liệu: đủ 16 chỗ lục, tới được hết, không nằm trong đống sắt', () => {
  const ok = reach(YARD, .4); assert.equal(YARD.spots.length, 16)
  for (const [x, z] of YARD.spots) { assert.ok(!collide({ x, z }, .3, YARD), `vướng ${x},${z}`); assert.ok(ok(x, z, 1.5), `không tới được ${x},${z}`) }
  assert.ok(ok(...YARD.gate, 2)); assert.ok(ok(...YARD.fish, 1.2))
})
test('khu phố: đi bộ tới được mọi nhân vật và cổng', () => { const ok = reach(TOWN, .7); for (const k in TOWN.at) assert.ok(ok(...TOWN.at[k], 2.6), k) })

const T = new Track(PHO_DEM)
function race(st, skill, rivals = [168, 158, 148]) {
  const t = tune(st), g = T.at(-16, 2), b = newBike(g.x, g.z, g.h), pr = T.profile(t); let loc = T.locate(b.x, b.z), s = -16, prev = loc.s, time = 0
  while (s < T.len * 2 && time < 300) { drive(b, t, robotRider(T, pr, b, loc, skill), 1 / 60); loc = T.locate(b.x, b.z, loc.s); walls(b, loc); let d = loc.s - prev; if (d < -T.len / 2) d += T.len; if (d > T.len / 2) d -= T.len; s += d; prev = loc.s; time += 1 / 60 }
  const rv = rivals.map((p, i) => { const r = new Rival(T, even(p), -4 - i * 4, 0, RIVAL_SKILL, i); let t = 0; while (r.s < T.len * 2) { r.update(1 / 60, [], true); t += 1 / 60 } return t })
  return 1 + rv.filter(x => x < time).length
}
test('đường đua rộng rãi và độ xe thì thứ hạng tốt lên', () => {
  assert.ok(1 / Math.max(...T.p.map(q => Math.abs(q.k))) > WIDTH / 2 + 1)
  const a = race({ speed: 34, accel: 37, grip: 41, brake: 34 }, .95), b = race({ speed: 45, accel: 45, grip: 55, brake: 45 }, .95)
  assert.ok(a >= 3, `xe 146 điểm về hạng ${a}`); assert.equal(b, 1)
})
test('đua tự do công bằng với mọi xe: xe mới nào cũng về được đích và có cơ hội thắng', () => {
  for (const id in BIKES) {
    const slots = Object.fromEntries(SLOTS.map(k => [k, { type: k, lvl: 1, cond: 100, size: BIKES[id].frame }])), st = stats({ id, slots }), s = { bikes: [{ id, slots }], current: id }, rank = race(st, .95, raceRivals(s, 'free'))
    assert.ok(rank <= 3, `${id} về hạng ${rank}`)
  }
})
