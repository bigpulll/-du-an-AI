import { describe, expect, it } from 'vitest'
import { BUILDING, CORRIDOR, footprint, ITEMS, ROOMS, type Rect } from './layout'

const overlap = (a: Rect, b: Rect) => a.x0 < b.x1 - 1e-6 && b.x0 < a.x1 - 1e-6 && a.z0 < b.z1 - 1e-6 && b.z0 < a.z1 - 1e-6
const label = (i: number) => `${ITEMS[i].room}/${ITEMS[i].kind}#${i}`

describe('mặt bằng văn phòng', () => {
  it('mọi món đồ nằm gọn trong phòng của nó', () => {
    const outside = ITEMS.flatMap((item, i) => {
      const room = item.room === 'corridor' ? { ...BUILDING, ...CORRIDOR } : ROOMS.find((r) => r.id === item.room)!
      const f = footprint(item)
      const wall = 0.05
      return f.x0 >= room.x0 + wall && f.x1 <= room.x1 - wall && f.z0 >= room.z0 + wall && f.z1 <= room.z1 - wall ? [] : [label(i)]
    })
    expect(outside).toEqual([])
  })

  it('đồ đạc không chồng lên nhau', () => {
    const clashes: string[] = []
    ITEMS.forEach((a, i) => ITEMS.slice(i + 1).forEach((b, j) => {
      if (overlap(footprint(a), footprint(b))) clashes.push(`${label(i)} và ${label(i + 1 + j)}`)
    }))
    expect(clashes).toEqual([])
  })

  it('cửa phòng nào cũng thông thoáng cả hai phía', () => {
    const blocked = ROOMS.flatMap((room) => {
      const wallZ = room.z1 === CORRIDOR.z0 ? CORRIDOR.z0 : CORRIDOR.z1
      const { x, width } = room.door
      const clear: Rect = { x0: x - width / 2, x1: x + width / 2, z0: wallZ - 1, z1: wallZ + 1 }
      return ITEMS.some((item) => overlap(footprint(item), clear)) ? [room.name] : []
    })
    expect(blocked).toEqual([])
  })
})
