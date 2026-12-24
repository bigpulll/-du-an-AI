import { useFrame, useThree } from '@react-three/fiber'
import { useRef } from 'react'
import { Vector3 } from 'three'
import { AGENT_STATUS, type AgentStatus } from '../../shared/types'
import type { CastId, OfficeAgent } from './agents'
import { placeBubbles, type Rect, stem } from './bubbleLayout'
import { crowd } from './crowd'
import { roomAt } from './layout'

const EVERY = 0.12
/** Khoảng hở giữa đầu nhân vật và bong bóng, khớp với office.css. */
const STEM = 6
/** Một khu có từ ngần này người thì bong bóng chỉ hiện tên. */
const CROWDED = 3
/** Độ cao của bong bóng, chừa chỗ cho dấu chấm than và đèn báo lỗi. */
const HEIGHT: Record<AgentStatus, number> = { working: 1.8, idle: 1.8, meeting: 1.8, waiting: 2.75, error: 2.2 }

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
          {status === 'idle' ? <span className="bubble-idle">Chờ việc</span> : currentTask && <span className="bubble-task">{currentTask}</span>}
        </button>
      </div>
    )
  })
}

interface Shown { id: CastId; element: HTMLElement; x: number; foot: number; room: string }

/** Đặt bong bóng theo vị trí nhân vật trên màn hình, người đứng gần được ưu tiên giữ chỗ. */
export function BubbleLayout() {
  const { width, height } = useThree((state) => state.size)
  const wait = useRef(0)
  const point = useRef(new Vector3())
  const shifts = useRef(new Map<CastId, number>())

  useFrame(({ camera }, delta) => {
    const shown: Shown[] = []
    const people = new Map<string, number>()
    for (const [id, anchor] of elements) {
      const place = crowd.get(id)
      if (!place) continue
      const room = roomAt(place.x, place.z)?.id ?? 'corridor'
      people.set(room, (people.get(room) ?? 0) + 1)
      const p = point.current.set(place.x, Number(anchor.dataset.height), place.z).project(camera)
      const x = ((p.x + 1) / 2) * width
      const y = ((1 - p.y) / 2) * height
      // Đầu nhân vật đã ra khỏi khung hình thì bong bóng cũng ẩn theo.
      const visible = p.z < 1 && x > 0 && x < width && y > 0 && y < height + 40
      anchor.style.visibility = visible ? 'visible' : 'hidden'
      if (!visible) continue
      anchor.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
      anchor.style.zIndex = String(Math.round(y) + 100)
      shown.push({ id, element: anchor.firstElementChild as HTMLElement, x, foot: y - STEM, room })
    }

    wait.current -= delta
    if (wait.current > 0 || !shown.length) return
    wait.current = EVERY
    for (const { element, room } of shown) element.classList.toggle('compact', people.get(room)! >= CROWDED)

    const office = shown[0].element.closest('.office')!
    const origin = office.getBoundingClientRect()
    // Nút điều khiển và bảng chi tiết nằm trên văn phòng, bong bóng phải tránh.
    const blocked = [...office.querySelectorAll('[data-keep-clear]')].map((element): Rect => {
      const { left, right, top, bottom } = element.getBoundingClientRect()
      return { left: left - origin.left, right: right - origin.left, top: top - origin.top, bottom: bottom - origin.top }
    }).filter((rect) => rect.right > rect.left)

    const selected = ({ element }: Shown) => Number(element.classList.contains('selected'))
    shown.sort((a, b) => selected(b) - selected(a) || b.foot - a.foot)
    const places = placeBubbles(shown.map(({ id, element, x, foot }) => ({
      x, foot, width: element.offsetWidth, height: element.offsetHeight, shift: shifts.current.get(id) ?? 0,
    })), { width, height }, blocked)
    const lines = places.map(({ lift, shift }, i) => stem(lift, shift, shown[i].element.offsetWidth, STEM))
    places.forEach(({ lift, shift }, i) => {
      const { id, element } = shown[i]
      element.style.setProperty('--stem', `${lines[i].length.toFixed(0)}px`)
      element.style.setProperty('--tilt', `${lines[i].tilt.toFixed(3)}rad`)
      shifts.current.set(id, shift)
      element.style.setProperty('--lift', lift.toFixed(0))
      element.style.setProperty('--shift', shift.toFixed(0))
    })
  })
  return null
}
