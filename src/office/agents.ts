import type { Agent, Approval } from '../../shared/types'
import { type Item, roomAt } from './layout'
import { isFree } from './nav'

export interface Spot {
  x: number
  z: number
  /** 0 là quay mặt về -z. */
  heading: number
}

export interface Look {
  shirt: string
  skin: string
  hair: string
  trousers: string
  style: 'short' | 'bob' | 'bun' | 'cap' | 'swept'
  accessory?: 'headset' | 'glasses'
}

type Placement = Pick<Item, 'x' | 'z' | 'turn'>

interface Cast {
  look: Look
  desk: Placement
}

/** Ngoại hình và bàn riêng của từng agent. Agent chưa có ở đây thì không hiện trong văn phòng. */
export const CAST = {
  dev: {
    desk: { x: -10.6, z: -6.4, turn: 0 },
    look: { shirt: '#5b78d6', skin: '#e8b48c', hair: '#2b211d', trousers: '#39434f', style: 'cap' },
  },
  marketing: {
    desk: { x: -4.9, z: -6.4, turn: 0 },
    look: { shirt: '#d9708f', skin: '#f0c3a0', hair: '#5a3424', trousers: '#3b3f58', style: 'bob' },
  },
  sales: {
    desk: { x: 1.1, z: -3.4, turn: 1 },
    look: { shirt: '#d58a3c', skin: '#d99f75', hair: '#1f1b1b', trousers: '#4a4038', style: 'swept' },
  },
  support: {
    desk: { x: -10.7, z: 1.85, turn: 0 },
    look: { shirt: '#3f9d8c', skin: '#eebc96', hair: '#33231c', trousers: '#3a4a50', style: 'bun', accessory: 'headset' },
  },
  it: {
    desk: { x: -6.9, z: 5.4, turn: 1 },
    look: { shirt: '#7f8f45', skin: '#dba67e', hair: '#3b2a20', trousers: '#40464b', style: 'short', accessory: 'glasses' },
  },
  pm: {
    desk: { x: 1.1, z: -5.7, turn: 1 },
    look: { shirt: '#8a63b8', skin: '#e6b08a', hair: '#241c1a', trousers: '#33363d', style: 'bob', accessory: 'glasses' },
  },
  design: {
    desk: { x: -12.7, z: -6.4, turn: 0 },
    look: { shirt: '#d9b23c', skin: '#f0c6a4', hair: '#7a4526', trousers: '#4b4a5c', style: 'bun' },
  },
  qa: {
    desk: { x: -8.5, z: -6.4, turn: 0 },
    look: { shirt: '#b5483c', skin: '#cf956c', hair: '#1d1918', trousers: '#3d4348', style: 'swept', accessory: 'glasses' },
  },
  art: {
    desk: { x: -11.3, z: -1.85, turn: 2 },
    look: { shirt: '#3fa7b5', skin: '#f2c8a8', hair: '#9a4f63', trousers: '#5a4636', style: 'cap' },
  },
  liveops: {
    desk: { x: -6.9, z: 3.1, turn: 1 },
    look: { shirt: '#c25fa8', skin: '#e3ab82', hair: '#2a1d18', trousers: '#37424a', style: 'swept', accessory: 'headset' },
  },
  ua: {
    desk: { x: -2.8, z: -6.4, turn: 0 },
    look: { shirt: '#4f9f5b', skin: '#f0c4a2', hair: '#4a2c20', trousers: '#454055', style: 'short', accessory: 'glasses' },
  },
} satisfies Record<string, Cast>

export type CastId = keyof typeof CAST
export const CAST_IDS = Object.keys(CAST) as CastId[]

/** Phần dữ liệu của agent mà văn phòng cần. */
export type OfficeAgent = Pick<Agent, 'name' | 'role' | 'permission' | 'status' | 'currentTask' | 'currentTaskId' | 'costToday' | 'visiting'> & {
  id: CastId
  /** Các việc có kết quả chờ duyệt, cũ nhất trước. Agent vẫn có thể đang làm việc khác. */
  pendingTasks: number[]
}

export function inOffice(agents: Agent[], approvals: Approval[]): OfficeAgent[] {
  const pending = approvals.filter((approval) => approval.status === 'pending').sort((a, b) => a.id - b.id)
  return agents.flatMap((agent) => (agent.id in CAST
    ? [{ ...agent, id: agent.id as CastId, pendingTasks: pending.filter((approval) => approval.agentId === agent.id).map((approval) => approval.taskId) }]
    : []))
}

/** Người ngồi hơi nhích về phía bàn so với tâm món đồ. */
function seatOf({ x, z, turn }: Placement, offset: number): Spot {
  const heading = (turn * Math.PI) / 2
  return { x: x + Math.sin(heading) * offset, z: z + Math.cos(heading) * offset, heading }
}

export const deskSeat = (id: CastId) => seatOf(CAST[id].desk, 0.7)

/** Chỗ Quản lý đứng khi tới giao việc: cạnh ghế, trong cùng phòng, quay mặt về người ngồi. */
export function visitSpot(id: CastId): Spot {
  const seat = deskSeat(id)
  const room = roomAt(seat.x, seat.z)
  for (const distance of [0.95, 1.15, 1.35, 1.6]) {
    // Bắt đầu từ phía sau ghế rồi toả sang hai bên, để không che màn hình.
    for (const turn of [0.6, -0.6, 0, 1.2, -1.2, 1.8, -1.8]) {
      const x = seat.x + Math.sin(seat.heading + turn) * distance
      const z = seat.z + Math.cos(seat.heading + turn) * distance
      if (isFree(x, z) && roomAt(x, z) === room) return { x, z, heading: Math.atan2(x - seat.x, z - seat.z) }
    }
  }
  return meetingSeat(id)
}

/** Mỗi agent có một ghế họp riêng, nên bao nhiêu người họp cùng lúc cũng không trùng chỗ. */
const MEETING: Placement[] = [
  { x: 3.12, z: 3.25, turn: 2 },
  { x: 1.95, z: 3.25, turn: 2 },
  { x: 4.28, z: 3.25, turn: 2 },
  { x: 0.95, z: 4.3, turn: 3 },
  { x: 6.45, z: 4.3, turn: 1 },
  { x: 3.7, z: 5.35, turn: 0 },
  { x: 1.36, z: 5.35, turn: 0 },
  { x: 6.04, z: 5.35, turn: 0 },
  { x: 4.87, z: 5.35, turn: 0 },
  { x: 5.45, z: 3.25, turn: 2 },
  { x: 2.53, z: 5.35, turn: 0 },
]
export const meetingSeat = (id: CastId) => seatOf(MEETING[CAST_IDS.indexOf(id)], -0.06)

/** Chỗ chờ trước bàn Tổng giám đốc, ai cũng quay mặt về bàn. */
const VISITORS: [number, number][] = [
  [9.5, -4.6], [10.2, -3.6], [11.3, -3.6], [12.3, -3.6], [9.2, -3.4], [10.7, -2.5], [11.8, -2.5], [9.7, -2.4], [12.4, -1.75],
  [8.3, -4.3], [8.5, -2.5],
]
export function visitorSpot(id: CastId): Spot {
  const [x, z] = VISITORS[CAST_IDS.indexOf(id)]
  return { x, z, heading: Math.atan2(-(11.2 - x), -(-5 - z)) }
}

/** Các chỗ đứng nghỉ trong khu cà phê; nhiều hơn số agent để luôn còn chỗ trống mà đổi. */
export const CAFE_SPOTS: Spot[] = [
  { x: 8.75, z: 3.1, heading: Math.PI / 2 },
  { x: 8.75, z: 5.2, heading: Math.PI / 2 },
  { x: 10.1, z: 2.4, heading: Math.PI },
  { x: 12.4, z: 2.4, heading: Math.PI * 0.75 },
  { x: 13.3, z: 3.9, heading: Math.PI / 2 },
  { x: 10.3, z: 5, heading: -Math.PI * 0.8 },
  { x: 12.4, z: 4.7, heading: Math.PI * 0.3 },
  { x: 8.75, z: 4.15, heading: Math.PI / 2 },
  { x: 10.6, z: 6.2, heading: -Math.PI / 2 },
  { x: 9.6, z: 3.4, heading: -Math.PI / 2 },
  { x: 11.3, z: 2.3, heading: Math.PI },
  { x: 13.5, z: 6.5, heading: Math.PI / 4 },
]
