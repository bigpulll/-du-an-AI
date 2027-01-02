import test from 'node:test'
import assert from 'node:assert/strict'
import { Crowd, CROWD } from './crowd.js'
import { TOWN, collide } from './maps.js'

test('người dân đi lại suốt 5 phút, không vướng nhà, không ai đứng kẹt, không đè lên người chơi', () => {
  let s = 7; const c = new Crowd(CROWD, () => (s = s * 16807 % 2147483647) / 2147483647), me = { x: 0, z: 4 }, far = c.list.map(() => 0), last = c.list.map(p => [p.x, p.z]); let crush = 0
  for (let i = 0; i < 300 * 30; i++) {
    me.x = Math.sin(i / 700) * 40; c.update(1 / 30, me)
    c.list.forEach((p, j) => { assert.ok(!collide({ x: p.x, z: p.z }, .3, TOWN)); far[j] += Math.hypot(p.x - last[j][0], p.z - last[j][1]); last[j] = [p.x, p.z]; if (Math.hypot(p.x - me.x, p.z - me.z) < .4) crush++ })
  }
  assert.ok(Math.min(...far) > 150, `có người chỉ đi ${Math.min(...far)} m`); assert.ok(crush < 30, `đè ${crush} lần`)
})
