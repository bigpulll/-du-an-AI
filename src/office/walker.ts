import type { AgentId, Status } from '../data/types'
import { DESK_SEATS, MEETING_SEATS, ROAM, buildGraph, findRoute, type Graph, type Point } from './layout'

const SPEED = 2.6
const TURN_SPEED = 10

/** Mỗi agent đi lệch lối một chút để không giẫm lên nhau khi gặp ở lối đi. */
const LANES: Record<AgentId, Point> = {
  marketing: [-0.2, -0.2],
  'kinh-doanh': [0.2, -0.2],
  cskh: [-0.2, 0.2],
  it: [0.2, 0.2],
}
const START: Record<AgentId, string> = { marketing: 'a2', 'kinh-doanh': 'b2', cskh: 'a4', it: 'b4' }

export interface Walker {
  id: AgentId
  graph: Graph
  x: number
  z: number
  facing: number
  moving: boolean
  seated: boolean
  /** Nút vừa đi qua. Khi `path` còn phần tử, agent ở trên đoạn từ `node` tới `path[0]`. */
  node: string
  path: string[]
  wait: number
}

const seatFor = (status: Status) => (status === 'dang-lam' ? 'desk' : status === 'hop' ? 'meeting' : null)

export function createWalker(id: AgentId, status: Status): Walker {
  // Mở trang lúc agent đang lỗi thì cho ngồi tại bàn của mình.
  const node = seatFor(status) ?? (status === 'loi' ? 'desk' : START[id])
  const w: Walker = { id, graph: buildGraph(id, LANES[id]), x: 0, z: 0, facing: 0, moving: false, seated: false, node, path: [], wait: 1 }
  arrive(w, node)
  return w
}

function arrive(w: Walker, node: string) {
  ;[w.x, w.z] = w.graph.points[node]
  w.node = node
  w.seated = node === 'desk' || node === 'meeting'
  if (w.seated) w.facing = (node === 'desk' ? DESK_SEATS : MEETING_SEATS)[w.id].facing
}

/** Lập đường mới, kể cả khi đang ở giữa một đoạn: đi tiếp hoặc quay đầu trên chính đoạn đó. */
function goTo(w: Walker, target: string) {
  const next = w.path[0]
  if (!next) {
    w.path = findRoute(w.graph, w.node, target).slice(1)
    return
  }
  const onward = findRoute(w.graph, next, target)
  if (onward[1] !== w.node) {
    w.path = onward
    return
  }
  w.path = onward.slice(1)
  w.node = next
}

function turnToward(current: number, target: number, amount: number) {
  const diff = Math.atan2(Math.sin(target - current), Math.cos(target - current))
  return Math.abs(diff) <= amount ? target : current + Math.sign(diff) * amount
}

export interface MoveOptions {
  /** Các điểm mà agent khác đang đứng hoặc đang đi tới. */
  busy: Set<string>
  /** Chuyển chỗ ngay, dành cho người dùng chọn giảm chuyển động. */
  instant: boolean
  random?: () => number
}

const destination = (w: Walker) => w.path.at(-1) ?? w.node
export const busyNodes = (walkers: Walker[], self: Walker) => new Set(walkers.filter((w) => w !== self).map(destination))

export function moveWalker(w: Walker, status: Status, delta: number, { busy, instant, random = Math.random }: MoveOptions) {
  w.moving = false
  if (status === 'loi') return

  const seat = seatFor(status)
  if (seat) {
    if (destination(w) !== seat) goTo(w, seat)
  } else {
    const leaving = !ROAM.includes(destination(w))
    if (w.path.length === 0) w.wait -= delta
    if (leaving || (w.path.length === 0 && w.wait <= 0 && !instant)) {
      const free = ROAM.filter((n) => n !== w.node && !busy.has(n))
      goTo(w, free[Math.floor(random() * free.length)])
      w.wait = 0.8 + random() * 1.5
    }
  }

  if (instant) {
    if (w.path.length > 0) arrive(w, w.path.at(-1)!)
    w.path = []
    return
  }

  let budget = SPEED * delta
  while (w.path.length > 0 && budget > 0) {
    const [x, z] = w.graph.points[w.path[0]]
    const dx = x - w.x
    const dz = z - w.z
    const left = Math.hypot(dx, dz)
    w.moving = true
    w.seated = false
    if (left > 0.01) w.facing = turnToward(w.facing, Math.atan2(dx, dz), TURN_SPEED * delta)
    if (left > budget) {
      w.x += (dx / left) * budget
      w.z += (dz / left) * budget
      return
    }
    budget -= left
    arrive(w, w.path.shift()!)
  }
  if (w.seated) w.moving = false
}
