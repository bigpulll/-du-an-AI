import type { Item, RoomId } from './layout'

export type Status = 'working' | 'idle' | 'meeting' | 'waiting' | 'error'
export type Department = Extract<RoomId, 'dev' | 'marketing' | 'sales' | 'support' | 'it'>

export const STATUS: Record<Status, { label: string; color: string }> = {
  working: { label: 'Đang làm', color: '#5fd68a' },
  idle: { label: 'Rảnh', color: '#a5bdc6' },
  meeting: { label: 'Đang họp', color: '#b9a2ff' },
  waiting: { label: 'Chờ duyệt', color: '#f5b942' },
  error: { label: 'Lỗi', color: '#ff5a4d' },
}

export interface Look {
  skin: string
  hair: string
  trousers: string
  style: 'short' | 'bob' | 'bun' | 'cap' | 'swept'
  accessory?: 'headset' | 'glasses'
}

export const LOOKS: Record<Department, Look> = {
  dev: { skin: '#e8b48c', hair: '#2b211d', trousers: '#39434f', style: 'cap' },
  marketing: { skin: '#f0c3a0', hair: '#5a3424', trousers: '#3b3f58', style: 'bob' },
  sales: { skin: '#d99f75', hair: '#1f1b1b', trousers: '#4a4038', style: 'swept' },
  support: { skin: '#eebc96', hair: '#33231c', trousers: '#3a4a50', style: 'bun', accessory: 'headset' },
  it: { skin: '#dba67e', hair: '#3b2a20', trousers: '#40464b', style: 'short', accessory: 'glasses' },
}

/** Chỗ đứng hoặc ngồi trên sàn. heading 0 là quay mặt về -z. */
export interface Spot { x: number; z: number; heading: number }

/** Chỗ ngồi của một bàn hoặc ghế: người ngồi hơi nhích về phía bàn. */
export function seatOf({ x, z, turn }: Pick<Item, 'x' | 'z' | 'turn'>, offset: number): Spot {
  const heading = (turn * Math.PI) / 2
  return { x: x + Math.sin(heading) * offset, z: z + Math.cos(heading) * offset, heading }
}

export const DESK_SEAT = 0.7
export const CHAIR_SEAT = -0.06

/** Bàn làm việc của từng phòng ban. */
export const DESKS: Record<Department, Pick<Item, 'x' | 'z' | 'turn'>> = {
  dev: { x: -10.6, z: -6.4, turn: 0 },
  marketing: { x: -4.9, z: -6.4, turn: 0 },
  sales: { x: 1.1, z: -3.4, turn: 1 },
  support: { x: -10.7, z: 1.85, turn: 0 },
  it: { x: -6.9, z: 5.4, turn: 1 },
}

const MEETING_SEAT = seatOf({ x: 3.7, z: 3.25, turn: 2 }, CHAIR_SEAT)
const CEO_VISIT: Spot = { x: 9.55, z: -4.3, heading: -Math.PI / 2 }
/** Đoạn đi dạo trong khu cà phê, nằm giữa quầy và dãy bàn. */
export const CAFE_WALK: [Spot, Spot] = [
  { x: 9.1, z: 2.1, heading: 0 },
  { x: 9.1, z: 5.5, heading: Math.PI },
]

export function spotFor(department: Department, status: Status): Spot {
  switch (status) {
    case 'working':
    case 'error':
      return seatOf(DESKS[department], DESK_SEAT)
    case 'meeting':
      return MEETING_SEAT
    case 'waiting':
      return CEO_VISIT
    case 'idle':
      return CAFE_WALK[0]
  }
}

/** Bước 2: mỗi phòng ban giữ một trạng thái để xem đủ năm hoạt ảnh. */
export const PREVIEW: { department: Department; status: Status }[] = [
  { department: 'dev', status: 'working' },
  { department: 'marketing', status: 'waiting' },
  { department: 'sales', status: 'idle' },
  { department: 'support', status: 'meeting' },
  { department: 'it', status: 'error' },
]
