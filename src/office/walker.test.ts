import { describe, expect, it } from 'vitest'
import { AGENT_IDS } from '../data/seed'
import { createSnapshot, step } from '../data/simulation'
import { COFFEE_TABLE, DESKS, DESK_SIZE, MEETING, MEETING_TABLE, ROOM, SOFA } from './layout'
import { busyNodes, createWalker, moveWalker } from './walker'

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
}

const box = (x: number, z: number, width: number, depth: number) => [x - width / 2, x + width / 2, z - depth / 2, z + depth / 2]
const furniture = [
  ...AGENT_IDS.map((id) => box(DESKS[id][0], DESKS[id][1], DESK_SIZE.width, DESK_SIZE.depth)),
  ...[MEETING_TABLE, SOFA, COFFEE_TABLE].map((f) => box(f.x, f.z, f.width, f.depth)),
  [MEETING.minX, MEETING.minX, MEETING.minZ, MEETING.doorMinZ],
  [MEETING.minX, MEETING.minX, MEETING.doorMaxZ, MEETING.maxZ],
  [MEETING.minX, MEETING.maxX, MEETING.maxZ, MEETING.maxZ],
]
const RADIUS = 0.2

/** Ném lỗi trực tiếp thay vì gọi expect ở từng khung hình, để bài kiểm tra chạy nhanh. */
function assertClear(x: number, z: number) {
  const inRoom =
    x > ROOM.minX + RADIUS && x < ROOM.maxX - RADIUS && z > ROOM.minZ + RADIUS && z < ROOM.maxZ - RADIUS
  const touches = furniture.some(
    ([x1, x2, z1, z2]) => Math.hypot(Math.max(x1 - x, 0, x - x2), Math.max(z1 - z, 0, z - z2)) < RADIUS,
  )
  if (!inRoom || touches) throw new Error(`Nhân vật chạm đồ vật hoặc tường ở (${x.toFixed(2)}, ${z.toFixed(2)})`)
}

describe('di chuyển trong văn phòng', () => {
  // Lượt 5 giây là nhịp thật; lượt 0,7 giây ép agent đổi ý giữa đường.
  it.each([5, 0.7])('không xuyên đồ vật khi mỗi lượt dài %s giây', (seconds) => {
    for (let seed = 1; seed <= 6; seed++) {
      const random = seeded(seed)
      let s = createSnapshot()
      const walkers = s.agents.map((a) => createWalker(a.id, a.status))
      for (let tick = 0; tick < 150; tick++) {
        s = step(s, random)
        for (let frame = 0; frame < seconds * 20; frame++) {
          s.agents.forEach((a, i) => {
            const w = walkers[i]
            const { x, z } = w
            moveWalker(w, a.status, 0.05, { busy: busyNodes(walkers, w), instant: false, random })
            const moved = Math.hypot(w.x - x, w.z - z)
            if (moved > 0.14) throw new Error(`${a.id} nhảy cóc ${moved.toFixed(2)} m`)
            if (a.status === 'loi' && moved > 0) throw new Error(`${a.id} vẫn di chuyển khi đang lỗi`)
            assertClear(w.x, w.z)
          })
        }
        if (seconds === 5) {
          s.agents.forEach((a, i) => {
            const w = walkers[i]
            const settled = s.tick - a.changedAt >= 1
            if (a.status === 'ranh') expect(w.seated).toBe(false)
            if (settled && (a.status === 'dang-lam' || a.status === 'hop')) {
              expect(w.seated, `${a.id} chưa tới chỗ ngồi`).toBe(true)
              expect(w.x > MEETING.minX && w.z < MEETING.maxZ).toBe(a.status === 'hop')
            }
          })
        }
      }
    }
  })
})
