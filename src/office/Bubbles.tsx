import { useFrame, useThree } from '@react-three/fiber'
import { useRef } from 'react'
import { Vector3 } from 'three'
import { AGENT_STATUS, type AgentStatus } from '../../shared/types'
import type { CastId, OfficeAgent } from './agents'
import { crowd } from './crowd'

const EVERY = 0.12
const GAP = 3
/** Độ cao của bong bóng, chừa chỗ cho dấu chấm than và đèn báo lỗi. */
const HEIGHT: Record<AgentStatus, number> = { working: 1.8, idle: 1.85, meeting: 1.8, waiting: 2.75, error: 2.2 }

const elements = new Map<CastId, HTMLElement>()

/** Bong bóng tên và việc đang làm. Là nút bấm nên dùng được cả bằng bàn phím. */
export function Bubbles({ agents, selected, onSelect }: { agents: OfficeAgent[]; selected: CastId | null; onSelect: (id: CastId) => void }) {
  return agents.map(({ id, name, status, currentTask }) => {
    const { label, color, icon } = AGENT_STATUS[status]
    return (
      <div key={id} className="bubble-anchor" data-height={HEIGHT[status]} ref={(node) => { if (node) elements.set(id, node); else elements.delete(id) }}>
        <button type="button" className={id === selected ? 'bubble selected' : 'bubble'} aria-pressed={id === selected} onClick={() => onSelect(id)}>
          <span className="bubble-name">
            <span style={{ color }} aria-hidden="true">{icon}</span> {name}
            <span className="sr-only">, {label}</span>
          </span>
          {currentTask && <span className="bubble-task">{currentTask}</span>}
        </button>
      </div>
    )
  })
}

/**
 * Đặt bong bóng theo vị trí nhân vật trên màn hình. Các bong bóng đè nhau được
 * nhấc lên thành chồng, người đứng gần được ưu tiên giữ chỗ.
 */
export function BubbleLayout() {
  const { width, height } = useThree((state) => state.size)
  const wait = useRef(0)
  const point = useRef(new Vector3())

  useFrame(({ camera }, delta) => {
    const shown: { element: HTMLElement; x: number; foot: number }[] = []
    for (const [id, anchor] of elements) {
      const place = crowd.get(id)
      if (!place) continue
      const p = point.current.set(place.x, Number(anchor.dataset.height), place.z).project(camera)
      const visible = p.z < 1 && Math.abs(p.x) < 1.2 && Math.abs(p.y) < 1.2
      anchor.style.visibility = visible ? 'visible' : 'hidden'
      if (!visible) continue
      const x = ((p.x + 1) / 2) * width
      const y = ((1 - p.y) / 2) * height
      anchor.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
      anchor.style.zIndex = String(Math.round(y) + 100)
      shown.push({ element: anchor.firstElementChild as HTMLElement, x, foot: y - 6 })
    }

    wait.current -= delta
    if (wait.current > 0) return
    wait.current = EVERY
    const bubbles = shown
      .map((bubble) => ({ ...bubble, width: bubble.element.offsetWidth, height: bubble.element.offsetHeight, lift: 0 }))
      .sort((a, b) => b.foot - a.foot)
    bubbles.forEach((bubble, i) => {
      for (let tries = 0; tries < i; tries++) {
        const top = bubble.foot - bubble.lift - bubble.height
        const hit = bubbles.slice(0, i).find((other) => Math.abs(other.x - bubble.x) < (other.width + bubble.width) / 2 + GAP
          && bubble.foot - bubble.lift > other.foot - other.lift - other.height - GAP
          && top < other.foot - other.lift + GAP)
        if (!hit) break
        bubble.lift = bubble.foot - (hit.foot - hit.lift - hit.height - GAP) + 0.5
      }
      // Không đẩy ra khỏi mép trên khung hình.
      bubble.lift = Math.max(0, Math.min(bubble.lift, bubble.foot - bubble.height - GAP))
    })
    for (const { element, lift } of bubbles) element.style.setProperty('--lift', lift.toFixed(0))
  })
  return null
}
