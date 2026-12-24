import { describe, expect, it } from 'vitest'
import { type Placing, placeBubbles, type Rect } from './bubbleLayout'

const screen = { width: 1100, height: 700 }
const rects = (bubbles: Placing[], blocked: Rect[] = [], size = screen) => placeBubbles(bubbles, size, blocked).map(({ lift, shift }, i): Rect => {
  const { x, foot, width, height } = bubbles[i]
  return { left: x + shift - width / 2, right: x + shift + width / 2, top: foot - lift - height, bottom: foot - lift }
})
const hits = (all: Rect[]) => all.flatMap((a, i) => all.slice(i + 1).filter((b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top))
const crowd = (x: number, foot: number): Placing[] => Array.from({ length: 11 }, (_, i) => ({ x: x + (i % 4) * 22, foot: foot - i * 9, width: 96, height: 28, shift: 0 }))

describe('xếp bong bóng tên', () => {
  it('đứng một mình thì nằm ngay trên đầu', () => {
    expect(placeBubbles([{ x: 500, foot: 300, width: 100, height: 28, shift: 0 }], screen, [])).toEqual([{ lift: 0, shift: 0 }])
  })

  it('11 người đứng sát nhau không ai bị đè, kể cả trên điện thoại', () => {
    expect(hits(rects(crowd(700, 420)))).toEqual([])
    expect(hits(rects(crowd(300, 380), [], { width: 390, height: 640 }))).toEqual([])
  })

  it('tránh các nút điều khiển và không tràn khỏi màn hình', () => {
    const buttons = { left: 860, right: 1090, top: 16, bottom: 60 }
    const all = rects(crowd(1020, 330), [buttons])
    expect(hits([buttons, ...all])).toEqual([])
    for (const rect of all) {
      expect(rect.top).toBeGreaterThanOrEqual(0)
      expect(rect.right).toBeLessThanOrEqual(screen.width)
    }
  })
})
