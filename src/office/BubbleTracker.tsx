import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, type RefObject } from 'react'
import { MathUtils, Vector3 } from 'three'
import type { Walker } from './walker'

const HEAD = 1.62
const STEM = 14
const GAP = 6
const EDGE = 8

/**
 * Đặt bong bóng HTML lên trên đầu từng nhân vật.
 * Khi các nhân vật ở gần nhau, bong bóng phía sau được đẩy lên để không che nhau.
 */
export function BubbleTracker({ walkers, layer }: { walkers: Walker[]; layer: RefObject<HTMLDivElement | null> }) {
  const { camera, size } = useThree()
  const lifts = useMemo(() => new Map<string, number>(), [])
  const point = useMemo(() => new Vector3(), [])

  useFrame((_, delta) => {
    if (!layer.current) return
    const items = walkers.flatMap((w) => {
      const bubble = layer.current!.querySelector<HTMLElement>(`.bubble[data-agent="${w.id}"]`)
      const stem = layer.current!.querySelector<HTMLElement>(`.bubble-stem[data-agent="${w.id}"]`)
      if (!bubble || !stem) return []
      point.set(w.x, HEAD, w.z).project(camera)
      const x = ((point.x + 1) / 2) * size.width
      const y = ((1 - point.y) / 2) * size.height
      const width = bubble.offsetWidth
      const height = bubble.offsetHeight
      const left = MathUtils.clamp(x - width / 2, EDGE, Math.max(EDGE, size.width - width - EDGE))
      return [{ id: w.id, bubble, stem, x, y, left, width, height }]
    })

    // Xếp từ gần đến xa, mỗi bong bóng né những cái đã đặt trước nó.
    items.sort((a, b) => b.y - a.y)
    const placed: { left: number; right: number; top: number; bottom: number }[] = []
    for (const item of items) {
      let bottom = item.y - STEM
      for (const other of [...placed].sort((a, b) => b.bottom - a.bottom)) {
        const besides = item.left > other.right + GAP || item.left + item.width < other.left - GAP
        if (!besides && bottom > other.top - GAP && bottom - item.height < other.bottom + GAP) bottom = other.top - GAP
      }
      placed.push({ left: item.left, right: item.left + item.width, top: bottom - item.height, bottom })

      const target = item.y - bottom
      const lift = MathUtils.damp(lifts.get(item.id) ?? target, target, 10, delta)
      lifts.set(item.id, lift)
      const top = Math.max(EDGE, item.y - lift - item.height)
      const stemTop = top + item.height
      item.bubble.style.transform = `translate(${item.left}px, ${top}px)`
      item.bubble.style.visibility = 'visible'
      item.stem.style.transform = `translate(${item.x - 1}px, ${stemTop - 1}px)`
      item.stem.style.height = `${Math.max(0, item.y - stemTop)}px`
      item.stem.style.visibility = 'visible'
    }
  })

  return null
}
