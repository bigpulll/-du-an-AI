import { AGENT_IDS } from '../data/seed'
import type { AgentId } from '../data/types'

/** Mặt sàn dùng trục x (sang phải) và z (về phía người xem). Đơn vị xấp xỉ mét. */
export type Point = readonly [x: number, z: number]

export const ROOM = { minX: -8, maxX: 8, minZ: -6, maxZ: 6 }
export const MEETING = { minX: 2.5, maxX: 8, minZ: -6, maxZ: 0, doorMinZ: -2, doorMaxZ: -0.6 }

export const DESKS: Record<AgentId, Point> = {
  marketing: [-6, -3.4],
  'kinh-doanh': [-2.2, -3.4],
  cskh: [-6, 2],
  it: [-2.2, 2],
}
export const DESK_SIZE = { width: 1.8, depth: 0.8 }
export const MEETING_TABLE = { x: 5.4, z: -3.2, width: 2.8, depth: 1.3 }
export const SOFA = { x: 5.2, z: 0.75, width: 2.4, depth: 0.9 }
export const COFFEE_TABLE = { x: 5.2, z: 2.2, width: 1.2, depth: 0.7 }

export interface Seat {
  at: Point
  /** Góc quay quanh trục đứng; 0 là nhìn về phía +z. */
  facing: number
}

const deskSeat = ([x, z]: Point): Seat => ({ at: [x, z - 0.85], facing: 0 })
export const DESK_SEATS = Object.fromEntries(AGENT_IDS.map((id) => [id, deskSeat(DESKS[id])])) as Record<AgentId, Seat>
export const MEETING_SEATS: Record<AgentId, Seat> = {
  marketing: { at: [4.5, -4.35], facing: 0 },
  'kinh-doanh': { at: [6.3, -4.35], facing: 0 },
  cskh: { at: [4.5, -2.05], facing: Math.PI },
  it: { at: [6.3, -2.05], facing: Math.PI },
}

/** Các điểm trên lối đi. Nhân vật chỉ đi theo những đoạn nối trong EDGES. */
export const NODES: Record<string, Point> = {
  a1: [-4.1, -4.25],
  a2: [-4.1, -1.3],
  a3: [-4.1, 1.15],
  a4: [-4.1, 4.4],
  b1: [0.3, -4.25],
  b2: [0.3, -1.3],
  b3: [0.3, 1.15],
  b4: [0.3, 4.4],
  west: [-6.8, -1.3],
  southWest: [-6.8, 4.4],
  lounge1: [2.6, 3.6],
  lounge2: [6.9, 3.6],
  door1: [1.6, -1.3],
  door2: [3.3, -1.3],
  meetSouth: [5.4, -1.1],
  meetWest: [3.3, -5.2],
  meetNorth: [5.4, -5.2],
}

export const EDGES: [string, string][] = [
  ['a1', 'a2'],
  ['a2', 'a3'],
  ['a3', 'a4'],
  ['b1', 'b2'],
  ['b2', 'b3'],
  ['b3', 'b4'],
  ['a2', 'b2'],
  ['a4', 'b4'],
  ['west', 'a2'],
  ['southWest', 'a4'],
  ['b4', 'lounge1'],
  ['lounge1', 'lounge2'],
  ['b2', 'door1'],
  ['door1', 'door2'],
  ['door2', 'meetSouth'],
  ['door2', 'meetWest'],
  ['meetWest', 'meetNorth'],
]

/** Điểm đi dạo khi rảnh. */
export const ROAM = ['a2', 'a4', 'b2', 'b4', 'west', 'southWest', 'lounge1', 'lounge2']

/** Lối đi chung cộng với chỗ ngồi riêng của một agent: nút lối đi -> cạnh ghế -> ghế. */
export interface Graph {
  points: Record<string, Point>
  edges: [string, string][]
}

const DESK_NODE: Record<AgentId, string> = { marketing: 'a1', 'kinh-doanh': 'b1', cskh: 'a3', it: 'b3' }

export function buildGraph(id: AgentId, lane: Point): Graph {
  const desk = DESK_SEATS[id].at
  const meeting = MEETING_SEATS[id].at
  const lanes = Object.entries(NODES).map(([node, [x, z]]) => [node, [x + lane[0], z + lane[1]]] as const)
  return {
    points: {
      ...Object.fromEntries(lanes),
      deskSide: [desk[0] + 0.75, desk[1]],
      desk,
      meetingSide: [5.4, meeting[1]],
      meeting,
    },
    edges: [
      ...EDGES,
      [DESK_NODE[id], 'deskSide'],
      ['deskSide', 'desk'],
      [meeting[1] < MEETING_TABLE.z ? 'meetNorth' : 'meetSouth', 'meetingSide'],
      ['meetingSide', 'meeting'],
    ],
  }
}

/** Đường ngắn nhất giữa hai nút, gồm cả hai đầu. */
export function findRoute({ points, edges }: Graph, from: string, to: string): string[] {
  const cost = new Map<string, number>([[from, 0]])
  const previous = new Map<string, string>()
  const open = new Set([from])
  while (open.size > 0) {
    const current = [...open].reduce((a, b) => (cost.get(a)! <= cost.get(b)! ? a : b))
    if (current === to) break
    open.delete(current)
    for (const [a, b] of edges) {
      if (a !== current && b !== current) continue
      const next = a === current ? b : a
      const total = cost.get(current)! + distance(points[a], points[b])
      if (total < (cost.get(next) ?? Infinity)) {
        cost.set(next, total)
        previous.set(next, current)
        open.add(next)
      }
    }
  }
  const route = [to]
  while (route[0] !== from) route.unshift(previous.get(route[0])!)
  return route
}

export const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
