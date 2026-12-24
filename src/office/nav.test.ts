import { describe, expect, it } from 'vitest'
import { AGENT_IDS } from '../../shared/types'
import { CAFE_SPOTS, CAST_IDS, deskSeat, meetingSeat, type Spot, visitorSpot, visitSpot } from './agents'
import { findPath, isFree, OBSTACLES } from './nav'

const seats: [string, Spot][] = CAST_IDS.flatMap((id): [string, Spot][] => [[`bàn ${id}`, deskSeat(id)], [`họp ${id}`, meetingSeat(id)]])
const standing: [string, Spot][] = [
  ...CAST_IDS.map((id): [string, Spot] => [`chờ ${id}`, visitorSpot(id)]),
  ...CAST_IDS.map((id): [string, Spot] => [`giao việc cho ${id}`, visitSpot(id)]),
  ...CAFE_SPOTS.map((spot, i): [string, Spot] => [`cà phê ${i}`, spot]),
]
const all = [...seats, ...standing]

describe('đường đi trong văn phòng', () => {
  it('đủ chỗ riêng cho mọi agent, và khu cà phê còn chỗ để đổi', () => {
    for (const list of [CAST_IDS.map(meetingSeat), CAST_IDS.map(visitorSpot), CAST_IDS.map(deskSeat)]) {
      expect(new Set(list.map(({ x, z }) => `${x}/${z}`)).size).toBe(AGENT_IDS.length)
    }
    expect(CAFE_SPOTS.length).toBeGreaterThan(AGENT_IDS.length)
  })

  it('chỗ đứng nào cũng trống', () => {
    expect(standing.filter(([, { x, z }]) => !isFree(x, z)).map(([name]) => name)).toEqual([])
  })

  it('hai chỗ bất kỳ đều đi tới nhau được mà không xuyên tường hay đồ đạc', () => {
    const problems: string[] = []
    for (const [a, from] of all) {
      for (const [b, to] of all) {
        if (a === b) continue
        const path = findPath(from, to)
        // Bỏ bước ngắn ra vào ghế ở hai đầu; phần giữa phải thông thoáng.
        for (let i = 0; i < path.length - 2; i++) {
          const [p, q] = [path[i], path[i + 1]]
          const steps = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 0.05)
          for (let k = 0; k <= steps; k++) {
            const x = p.x + ((q.x - p.x) * k) / steps
            const z = p.z + ((q.z - p.z) * k) / steps
            const hit = OBSTACLES.some((o) => x > o.x0 - 0.17 && x < o.x1 + 0.17 && z > o.z0 - 0.17 && z < o.z1 + 0.17
              && Math.hypot(Math.max(o.x0 - x, 0, x - o.x1), Math.max(o.z0 - z, 0, z - o.z1)) < 0.17)
            if (hit) problems.push(`${a} tới ${b}`)
          }
        }
      }
    }
    expect([...new Set(problems)]).toEqual([])
  }, 60_000)

  it('vào ghế từ bên cạnh, không xuyên qua bàn hay lưng ghế', () => {
    const wrong = seats.filter(([, seat]) => {
      const path = findPath({ x: 0, z: 0 }, seat)
      const before = path[path.length - 2]
      const dx = before.x - seat.x
      const dz = before.z - seat.z
      const forward = -Math.sin(seat.heading) * dx - Math.cos(seat.heading) * dz
      return Math.hypot(dx, dz) > 0.75 || Math.abs(forward) > 0.2
    }).map(([name]) => name)
    expect(wrong).toEqual([])
  })
})
