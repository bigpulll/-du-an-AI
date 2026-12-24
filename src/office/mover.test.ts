import { describe, expect, it } from 'vitest'
import { CAST_IDS, type CastId, deskSeat, type Spot, visitorSpot, visitSpot } from './agents'
import { Mover, type Neighbour } from './mover'
import { OBSTACLES } from './nav'

const FRAME = 1 / 60
/** Bán kính thân người, nhỏ hơn khoảng cách mà phần tìm đường chừa ra. */
const BODY = 0.15
const touches = (x: number, z: number) => OBSTACLES.some((o) => Math.hypot(Math.max(o.x0 - x, 0, x - o.x1), Math.max(o.z0 - z, 0, z - o.z1)) < BODY)
/** Ra vào ghế thì được sát bàn mình. */
const nearSeat = ({ x, z }: { x: number; z: number }) => CAST_IDS.some((id) => Math.hypot(deskSeat(id).x - x, deskSeat(id).z - z) < 0.8)

/** Đi cho tới nơi, kiểm tra từng khung hình. */
function walk(mover: Mover, frames: number, others: Neighbour[] = []) {
  for (let i = 0; i < frames && !mover.settled; i++) {
    const before = { ...mover.shown }
    mover.step(FRAME, others)
    const now = mover.shown
    // Nhanh nhất 2,1 m/s, cộng phần né sang bên.
    expect(Math.hypot(now.x - before.x, now.z - before.z)).toBeLessThan(0.09)
    if (!nearSeat(now) && touches(now.x, now.z)) throw new Error(`Chạm vật cản ở (${now.x.toFixed(2)}, ${now.z.toFixed(2)})`)
  }
}

describe('đi lại', () => {
  it('đổi hướng ở bất kỳ chỗ nào trên đường vẫn đi liền mạch và tới đúng ghế', () => {
    for (const id of CAST_IDS) {
      const others: Spot[] = [visitorSpot(id), visitSpot('art'), visitSpot('support')]
      for (const there of others) {
        for (const turnAt of [10, 35, 60, 90, 150, 240, 400]) {
          const mover = new Mover(deskSeat(id), true)
          mover.goTo(there, false)
          walk(mover, turnAt)
          mover.goTo(deskSeat(id), true)
          walk(mover, 3000)
          expect(mover.settled).toBe(true)
          expect(Math.hypot(mover.x - deskSeat(id).x, mover.z - deskSeat(id).z)).toBeLessThan(0.031)
        }
      }
    }
  }, 60_000)

  it('né người khác cũng không lấn vào tường hay bàn', () => {
    const ids: CastId[] = ['dev', 'support', 'marketing', 'liveops', 'pm']
    const crowd = ids.map((id) => {
      const mover = new Mover(visitorSpot(id), false)
      mover.goTo(deskSeat(id), true)
      return mover
    })
    for (let i = 0; i < 1500; i++) {
      for (const mover of crowd) walk(mover, 1, crowd.filter((other) => other !== mover).map((other) => ({ ...other.shown, moving: other.walking })))
    }
    expect(crowd.every((mover) => mover.settled)).toBe(true)
  })

  it('có việc mới khi đang ngồi ở bàn thì ngồi yên, không đứng dậy', () => {
    const mover = new Mover(deskSeat('qa'), true)
    mover.goTo(deskSeat('qa'), true)
    mover.step(FRAME, [])
    expect(mover).toMatchObject({ settled: true, walking: false, travelled: 0 })
  })

  it('đổi ý khi chưa rời ghế thì ngồi lại tại chỗ', () => {
    const mover = new Mover(deskSeat('qa'), true)
    mover.goTo(visitorSpot('qa'), false)
    walk(mover, 5)
    mover.goTo(deskSeat('qa'), true)
    walk(mover, 60)
    expect(mover.settled).toBe(true)
    expect(mover.travelled).toBe(0)
  })
})
