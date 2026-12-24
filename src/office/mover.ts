import type { Spot } from './agents'
import { findPath, isFree, type Point } from './nav'

/** Đi xa thì bước nhanh hơn để tới nơi trong khoảng 10 giây. */
const TRIP_SECONDS = 10
const MIN_SPEED = 1.2
const MAX_SPEED = 2.1
const TURN_RATE = 6
const STAND_UP = 0.45
/** Tab bị ẩn lâu thì khung hình đầu tiên có delta rất lớn, chặn lại để không nhảy cóc. */
const MAX_STEP = 0.1
const SIDESTEP = 0.3
/** Nhìn trước bấy nhiêu mét, để thôi né trước khi tới cửa hay góc bàn. */
const LOOK_AHEAD = 0.7

export interface Neighbour extends Point { moving: boolean }

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
/** Góc quay ngắn nhất từ a đến b. */
export function shortest(a: number, b: number) {
  const turn = (b - a + Math.PI) % (Math.PI * 2)
  return (turn < 0 ? turn + Math.PI * 2 : turn) - Math.PI
}

/** Đưa một người từ chỗ đang đứng tới đích: đứng dậy, đi theo đường qua cửa, quay đúng hướng rồi ngồi xuống. */
export class Mover {
  x: number
  z: number
  heading: number
  /** Lệch sang phải bao nhiêu mét để né người khác. */
  aside = 0
  travelled = 0
  walking = false
  /** Đã tới chỗ và quay đúng hướng. */
  settled = true
  private path: Point[] = []
  private speed = MIN_SPEED
  /** Thời gian còn lại để đứng dậy trước khi bước đi. */
  private rising = 0

  constructor(private spot: Spot, private seated: boolean) {
    this.x = spot.x
    this.z = spot.z
    this.heading = spot.heading
  }

  /** Đổi đích lúc nào cũng được: đường mới tính từ đúng chỗ đang đứng. */
  goTo(spot: Spot, seated: boolean) {
    const same = spot.x === this.spot.x && spot.z === this.spot.z && spot.heading === this.spot.heading
    const wasSeated = this.settled && this.seated
    this.seated = seated
    if (same) return
    this.spot = spot
    // Đổi ý khi chưa kịp rời ghế thì ngồi lại, không bước ra rồi bước vào.
    this.path = Math.hypot(spot.x - this.x, spot.z - this.z) < 0.03 ? [] : findPath(this, spot)
    let length = 0
    let from: Point = this
    for (const point of this.path) {
      length += Math.hypot(point.x - from.x, point.z - from.z)
      from = point
    }
    this.speed = clamp(length / TRIP_SECONDS, MIN_SPEED, MAX_SPEED)
    if (wasSeated) this.rising = STAND_UP
    this.settled = false
  }

  step(frameDelta: number, others: Iterable<Neighbour>) {
    const delta = Math.min(frameDelta, MAX_STEP)
    this.walking = false
    if (this.settled) return
    if (this.rising > 0) {
      this.rising -= delta
      return
    }
    const [next] = this.path
    if (next) {
      this.walking = true
      const dx = next.x - this.x
      const dz = next.z - this.z
      const distance = Math.hypot(dx, dz)
      if (distance < 0.015) {
        this.path.shift()
      } else {
        const gap = this.turn(Math.atan2(-dx, -dz), delta)
        // Quay người gần xong mới bước nhanh, tránh cảnh đi ngang như cua.
        const step = Math.min(distance, this.speed * delta * clamp(1.3 - Math.abs(gap), 0, 1))
        this.x += (dx / distance) * step
        this.z += (dz / distance) * step
        this.travelled += step
      }
    } else if (Math.abs(this.turn(this.spot.heading, delta)) < 0.02) {
      this.settled = true
    }
    this.avoid(delta, others)
  }

  private turn(heading: number, delta: number) {
    const gap = shortest(this.heading, heading)
    this.heading += clamp(gap, -TURN_RATE * delta, TURN_RATE * delta)
    return gap
  }

  /** Chỗ thật sự đang đứng, tính cả phần né sang bên. */
  get shown(): Point {
    return this.beside(this.aside)
  }

  private beside(aside: number, ahead = 0): Point {
    const cos = Math.cos(this.heading)
    const sin = Math.sin(this.heading)
    return { x: this.x + cos * aside - sin * ahead, z: this.z - sin * aside - cos * ahead }
  }

  /** Gặp người khác thì né sang bên, miễn là bên đó và phía trước không có tường hay đồ đạc. */
  private avoid(delta: number, others: Iterable<Neighbour>) {
    let wanted = 0
    if (this.path.length > 1) {
      for (const other of others) {
        const dx = other.x - this.x
        const dz = other.z - this.z
        if (Math.hypot(dx, dz) > 1.2) continue
        // Cùng đi thì ai cũng né sang phải mình; người đứng yên thì né sang phía trống.
        wanted = other.moving || dx * Math.cos(this.heading) - dz * Math.sin(this.heading) <= 0 ? SIDESTEP : -SIDESTEP
        break
      }
      for (const ahead of [0, LOOK_AHEAD / 2, LOOK_AHEAD]) {
        const { x, z } = this.beside(wanted, ahead)
        if (!isFree(x, z)) wanted = 0
      }
    }
    this.aside = wanted + (this.aside - wanted) * Math.exp(-5 * delta)
    // Đang lệch mà gặp góc tường thì thu lại vừa đủ để không chạm.
    while (Math.abs(this.aside) > 0.01) {
      const { x, z } = this.shown
      if (isFree(x, z)) break
      this.aside *= 0.9
    }
  }
}
