import { BUILDING, DOOR_JAMB, footprint, type Item, ITEMS, LEAF_OFFSET, leafCenter, type Rect, WALL_THICKNESS, WALLS } from './layout'

export interface Point { x: number; z: number }

const CELL = 0.1
/** Khoảng cách tối thiểu từ tâm người đến tường và đồ đạc. */
export const BODY_RADIUS = 0.25
const COLS = Math.round((BUILDING.x1 - BUILDING.x0) / CELL) + 1
const ROWS = Math.round((BUILDING.z1 - BUILDING.z0) / CELL) + 1

/** Bàn liền ghế được tách thành hai vùng để người ta len vào ghế từ bên cạnh. */
function solids(item: Item): Rect[] {
  if (item.kind !== 'desk' && item.kind !== 'ceoDesk') return [footprint(item)]
  const wide = item.kind === 'desk' ? 0.8 : 1.1
  const deep = item.kind === 'desk' ? 0.38 : 0.45
  const chair = item.kind === 'desk' ? 0.78 : 0.84
  const place = (a: number, b: number, c: number, d: number): Rect => {
    const cos = Math.round(Math.cos((item.turn * Math.PI) / 2))
    const sin = Math.round(Math.sin((item.turn * Math.PI) / 2))
    const xs = [a * cos + c * sin, b * cos + d * sin]
    const zs = [-a * sin + c * cos, -b * sin + d * cos]
    return { x0: item.x + Math.min(...xs), x1: item.x + Math.max(...xs), z0: item.z + Math.min(...zs), z1: item.z + Math.max(...zs) }
  }
  return [place(-wide, wide, -deep, deep), place(-0.25, 0.25, chair - 0.25, chair + 0.3)]
}

function wallRects(): Rect[] {
  return WALLS.flatMap((wall) => {
    const rect = (from: number, to: number, offset = 0, depth = WALL_THICKNESS): Rect => {
      const a = wall.at + offset - depth / 2
      const b = wall.at + offset + depth / 2
      return wall.axis === 'x' ? { x0: from, x1: to, z0: a, z1: b } : { x0: a, x1: b, z0: from, z1: to }
    }
    const rects: Rect[] = []
    let cursor = wall.from
    for (const opening of [...wall.openings].sort((a, b) => a.at - b.at)) {
      const half = opening.width / 2 - DOOR_JAMB
      rects.push(rect(cursor, opening.at - half))
      if (opening.leaf) {
        const center = leafCenter(wall, opening)
        rects.push(rect(center - opening.width / 2, center + opening.width / 2, LEAF_OFFSET, 0.05))
      }
      cursor = opening.at + half
    }
    rects.push(rect(cursor, wall.to))
    return rects
  })
}

export const OBSTACLES: Rect[] = [...wallRects(), ...ITEMS.flatMap(solids)]

const col = (x: number) => Math.round((x - BUILDING.x0) / CELL)
const row = (z: number) => Math.round((z - BUILDING.z0) / CELL)
const pointOf = (node: number): Point => ({ x: BUILDING.x0 + (node % COLS) * CELL, z: BUILDING.z0 + Math.floor(node / COLS) * CELL })

/** 1 là đi được và nối thông với hành lang. */
const walkable = (() => {
  const open = new Uint8Array(COLS * ROWS).fill(1)
  for (const { x0, x1, z0, z1 } of OBSTACLES) {
    for (let j = Math.max(0, row(z0 - BODY_RADIUS)); j <= Math.min(ROWS - 1, row(z1 + BODY_RADIUS)); j++) {
      for (let i = Math.max(0, col(x0 - BODY_RADIUS)); i <= Math.min(COLS - 1, col(x1 + BODY_RADIUS)); i++) {
        const { x, z } = pointOf(j * COLS + i)
        const dx = Math.max(x0 - x, 0, x - x1)
        const dz = Math.max(z0 - z, 0, z - z1)
        if (Math.hypot(dx, dz) < BODY_RADIUS - 1e-6) open[j * COLS + i] = 0
      }
    }
  }
  const linked = new Uint8Array(COLS * ROWS)
  const queue = [row(0) * COLS + col(0)]
  linked[queue[0]] = 1
  while (queue.length) {
    const node = queue.pop()!
    const i = node % COLS
    const j = Math.floor(node / COLS)
    for (const [a, b] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) {
      const next = b * COLS + a
      if (a < 0 || b < 0 || a >= COLS || b >= ROWS || !open[next] || linked[next]) continue
      linked[next] = 1
      queue.push(next)
    }
  }
  return linked
})()

export function isFree(x: number, z: number) {
  const i = col(x)
  const j = row(z)
  return i >= 0 && j >= 0 && i < COLS && j < ROWS && walkable[j * COLS + i] === 1
}

function nearestFree({ x, z }: Point): number {
  let best = -1
  let bestDistance = Infinity
  const reach = 12
  for (let j = Math.max(0, row(z) - reach); j <= Math.min(ROWS - 1, row(z) + reach); j++) {
    for (let i = Math.max(0, col(x) - reach); i <= Math.min(COLS - 1, col(x) + reach); i++) {
      const node = j * COLS + i
      if (!walkable[node]) continue
      const p = pointOf(node)
      const distance = Math.hypot(p.x - x, p.z - z)
      if (distance < bestDistance) [best, bestDistance] = [node, distance]
    }
  }
  return best
}

export function clearLine(a: Point, b: Point) {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (CELL / 2))
  for (let k = 0; k <= steps; k++) {
    const t = steps ? k / steps : 0
    if (!isFree(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return false
  }
  return true
}

/** Hàng đợi ưu tiên nhỏ gọn cho thuật toán A*. */
class Heap {
  private nodes: number[] = []
  private costs: number[] = []
  get size() { return this.nodes.length }

  push(node: number, cost: number) {
    let i = this.nodes.length
    this.nodes.push(node)
    this.costs.push(cost)
    while (i > 0) {
      const parent = (i - 1) >> 1
      if (this.costs[parent] <= cost) break
      this.swap(i, parent)
      i = parent
    }
  }

  pop() {
    const top = this.nodes[0]
    this.swap(0, this.nodes.length - 1)
    this.nodes.pop()
    this.costs.pop()
    for (let i = 0; ;) {
      const left = i * 2 + 1
      let least = i
      if (left < this.costs.length && this.costs[left] < this.costs[least]) least = left
      if (left + 1 < this.costs.length && this.costs[left + 1] < this.costs[least]) least = left + 1
      if (least === i) return top
      this.swap(i, least)
      i = least
    }
  }

  private swap(a: number, b: number) {
    [this.nodes[a], this.nodes[b]] = [this.nodes[b], this.nodes[a]];
    [this.costs[a], this.costs[b]] = [this.costs[b], this.costs[a]]
  }
}

function search(start: number, goal: number): number[] | null {
  const cost = new Float32Array(COLS * ROWS).fill(Infinity)
  const from = new Int32Array(COLS * ROWS).fill(-1)
  const gi = goal % COLS
  const gj = Math.floor(goal / COLS)
  const estimate = (i: number, j: number) => Math.hypot(i - gi, j - gj)
  const heap = new Heap()
  cost[start] = 0
  heap.push(start, 0)
  while (heap.size) {
    const node = heap.pop()
    if (node === goal) {
      const path = [goal]
      while (from[path[0]] >= 0) path.unshift(from[path[0]])
      return path
    }
    const i = node % COLS
    const j = Math.floor(node / COLS)
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        const a = i + di
        const b = j + dj
        if ((!di && !dj) || a < 0 || b < 0 || a >= COLS || b >= ROWS) continue
        const next = b * COLS + a
        // Không cắt chéo qua góc đồ đạc.
        if (!walkable[next] || !walkable[j * COLS + a] || !walkable[b * COLS + i]) continue
        const total = cost[node] + (di && dj ? Math.SQRT2 : 1)
        if (total >= cost[next] - 1e-4) continue
        cost[next] = total
        from[next] = node
        heap.push(next, total + estimate(a, b))
      }
    }
  }
  return null
}

/**
 * Các điểm dẫn đường từ chỗ hiện tại tới đích, đi qua cửa và vòng qua đồ đạc.
 * Ghế nằm trong vùng bị chặn, nên đoạn đầu và đoạn cuối là bước ngắn ra vào ghế.
 */
export function findPath(from: Point, to: Point): Point[] {
  const start = nearestFree(from)
  const goal = nearestFree(to)
  const nodes = start >= 0 && goal >= 0 ? search(start, goal) : null
  if (!nodes) throw new Error(`Không có đường từ (${from.x}, ${from.z}) tới (${to.x}, ${to.z})`)

  // Bỏ các điểm thừa: từ mỗi điểm nhìn thẳng được tới đâu thì đi thẳng tới đó.
  const points = nodes.map(pointOf)
  const path = [points[0]]
  for (let i = 0; i < points.length - 1;) {
    let next = i + 1
    for (let j = points.length - 1; j > next; j--) {
      if (clearLine(points[i], points[j])) next = j
    }
    path.push(points[next])
    i = next
  }
  path.push({ x: to.x, z: to.z })
  return path.filter((p, i) => i === path.length - 1 || Math.hypot(p.x - from.x, p.z - from.z) > 0.02 || i > 0)
}
