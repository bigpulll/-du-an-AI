/**
 * Mặt bằng văn phòng, đơn vị mét. x sang phải, z về phía người xem.
 * Đây là nguồn duy nhất cho tường, cửa và đồ đạc: phần dựng hình và phần
 * tìm đường của nhân vật đều đọc từ đây.
 */
export const BUILDING = { x0: -14, x1: 14, z0: -7, z1: 7 }
export const CORRIDOR = { z0: -1.3, z1: 1.3 }

export type RoomId = 'dev' | 'marketing' | 'sales' | 'ceo' | 'support' | 'it' | 'meeting' | 'cafe'

export interface Room {
  id: RoomId
  name: string
  x0: number
  x1: number
  z0: number
  z1: number
  /** Lối vào nằm trên vách hành lang. */
  door: { x: number; width: number; leaf: boolean }
  /** Màu nhận diện của khu, dùng cho thảm và áo nhân vật. */
  color: string
}

const back = { z0: BUILDING.z0, z1: CORRIDOR.z0 }
const front = { z0: CORRIDOR.z1, z1: BUILDING.z1 }

export const ROOMS: Room[] = [
  { id: 'dev', name: 'Phát triển game', x0: -14, x1: -6, ...back, door: { x: -7.2, width: 1.3, leaf: true }, color: '#5b78d6' },
  { id: 'marketing', name: 'Marketing', x0: -6, x1: 0.5, ...back, door: { x: -0.7, width: 1.3, leaf: true }, color: '#d9708f' },
  { id: 'sales', name: 'Kinh doanh', x0: 0.5, x1: 7, ...back, door: { x: 5.8, width: 1.3, leaf: true }, color: '#d58a3c' },
  { id: 'ceo', name: 'Tổng giám đốc', x0: 7, x1: 14, ...back, door: { x: 8.3, width: 1.3, leaf: true }, color: '#8a4b3a' },
  { id: 'support', name: 'CSKH', x0: -14, x1: -7.5, ...front, door: { x: -8.7, width: 1.3, leaf: true }, color: '#3f9d8c' },
  { id: 'it', name: 'IT', x0: -7.5, x1: -1, ...front, door: { x: -2.2, width: 1.3, leaf: true }, color: '#7f8f45' },
  { id: 'meeting', name: 'Phòng họp', x0: -1, x1: 7.5, ...front, door: { x: 0.3, width: 1.3, leaf: true }, color: '#6a7f8c' },
  { id: 'cafe', name: 'Pha cà phê', x0: 7.5, x1: 14, ...front, door: { x: 10.8, width: 4, leaf: false }, color: '#b98a5a' },
]

/** Khu chứa điểm này; undefined là hành lang. */
export const roomAt = (x: number, z: number) => ROOMS.find((room) => x > room.x0 && x < room.x1 && z > room.z0 && z < room.z1)

export const ENTRANCE = { z: 0, width: 1.8 }

export type ItemKind =
  | 'desk' | 'ceoDesk' | 'shelf' | 'whiteboard' | 'plant' | 'floorLamp' | 'sofa' | 'arcade'
  | 'roundTable' | 'serverRack' | 'meetingTable' | 'chair' | 'screen' | 'counter' | 'fridge' | 'easel'

/** Hình chiếu xuống sàn khi chưa xoay: [x nhỏ, x lớn, z nhỏ, z lớn] quanh điểm đặt. */
export const FOOTPRINT: Record<ItemKind, [number, number, number, number]> = {
  desk: [-0.8, 0.8, -0.38, 1.08],
  ceoDesk: [-1.1, 1.1, -0.45, 1.15],
  shelf: [-0.6, 0.6, -0.18, 0.18],
  whiteboard: [-0.9, 0.9, -0.08, 0.2],
  plant: [-0.28, 0.28, -0.28, 0.28],
  floorLamp: [-0.2, 0.2, -0.2, 0.2],
  sofa: [-0.95, 0.95, -0.42, 0.42],
  arcade: [-0.36, 0.36, -0.42, 0.42],
  roundTable: [-0.45, 0.45, -0.45, 0.45],
  serverRack: [-0.4, 0.4, -0.42, 0.42],
  meetingTable: [-2.35, 2.35, -0.65, 0.65],
  chair: [-0.27, 0.27, -0.27, 0.27],
  screen: [-1.1, 1.1, -0.06, 0.06],
  counter: [-1.6, 1.6, -0.35, 0.35],
  fridge: [-0.36, 0.36, -0.36, 0.36],
  easel: [-0.42, 0.42, -0.3, 0.3],
}

export interface Item {
  kind: ItemKind
  room: RoomId | 'corridor'
  x: number
  z: number
  /** Số lần xoay 90 độ quanh trục đứng. 0: người dùng món đồ nhìn về -z. */
  turn: 0 | 1 | 2 | 3
}

const item = (room: Item['room'], kind: ItemKind, x: number, z: number, turn: Item['turn'] = 0): Item => ({
  room, kind, x, z, turn,
})

export const ITEMS: Item[] = [
  item('dev', 'desk', -12.7, -6.4),
  item('dev', 'desk', -10.6, -6.4),
  item('dev', 'desk', -8.5, -6.4),
  item('dev', 'shelf', -6.75, -6.72),
  item('dev', 'arcade', -13.45, -4.45, 1),
  item('dev', 'whiteboard', -13.8, -2.8, 1),
  item('dev', 'floorLamp', -13.6, -1.65),
  // Góc Art, quay lưng về hành lang.
  item('dev', 'desk', -11.3, -1.85, 2),
  item('dev', 'easel', -9.7, -3.5, 1),
  item('dev', 'plant', -8.6, -1.75),

  item('marketing', 'desk', -4.9, -6.4),
  item('marketing', 'desk', -2.8, -6.4),
  item('marketing', 'shelf', -0.4, -6.72),
  item('marketing', 'whiteboard', -5.75, -3.2, 1),
  item('marketing', 'floorLamp', -4.9, -1.65),
  item('marketing', 'plant', 0.05, -4.7),

  item('sales', 'desk', 1.1, -5.7, 1),
  item('sales', 'desk', 1.1, -3.4, 1),
  item('sales', 'whiteboard', 3.9, -6.8),
  item('sales', 'shelf', 6.05, -6.72),
  item('sales', 'roundTable', 4.5, -4.2),
  item('sales', 'chair', 4.5, -5, 2),
  item('sales', 'chair', 4.5, -3.4, 0),
  item('sales', 'floorLamp', 3.2, -1.65),
  item('sales', 'plant', 6.55, -4.7),

  item('ceo', 'ceoDesk', 11.2, -4.9, 2),
  item('ceo', 'shelf', 9.5, -6.72),
  item('ceo', 'shelf', 12.9, -6.72),
  item('ceo', 'sofa', 13.4, -2.6, 3),
  item('ceo', 'floorLamp', 7.4, -6.6),
  item('ceo', 'plant', 13.55, -4.5),

  item('support', 'desk', -12.9, 1.85),
  item('support', 'desk', -10.7, 1.85),
  item('support', 'whiteboard', -13.8, 4.2, 1),
  item('support', 'sofa', -10.9, 6.4, 2),
  item('support', 'shelf', -7.75, 5.1, 3),
  item('support', 'floorLamp', -13.6, 6.6),
  item('support', 'plant', -7.95, 6.5),

  item('it', 'desk', -6.9, 3.1, 1),
  item('it', 'desk', -6.9, 5.4, 1),
  item('it', 'serverRack', -4.9, 1.85),
  item('it', 'serverRack', -4.05, 1.85),
  item('it', 'shelf', -1.25, 4.9, 3),
  item('it', 'floorLamp', -1.4, 3.6),
  item('it', 'plant', -1.5, 6.5),

  item('meeting', 'meetingTable', 3.7, 4.3),
  item('meeting', 'chair', 1.95, 3.25, 2),
  item('meeting', 'chair', 3.12, 3.25, 2),
  item('meeting', 'chair', 4.28, 3.25, 2),
  item('meeting', 'chair', 5.45, 3.25, 2),
  item('meeting', 'chair', 1.36, 5.35, 0),
  item('meeting', 'chair', 2.53, 5.35, 0),
  item('meeting', 'chair', 3.7, 5.35, 0),
  item('meeting', 'chair', 4.87, 5.35, 0),
  item('meeting', 'chair', 6.04, 5.35, 0),
  item('meeting', 'chair', 0.95, 4.3, 3),
  item('meeting', 'chair', 6.45, 4.3, 1),
  item('meeting', 'screen', 3.7, 1.5),
  item('meeting', 'whiteboard', -0.8, 4.8, 1),
  item('meeting', 'floorLamp', -0.6, 6.6),
  item('meeting', 'plant', 7.05, 1.8),
  item('meeting', 'plant', 7.05, 6.5),

  item('cafe', 'counter', 7.95, 4.2, 1),
  item('cafe', 'fridge', 7.98, 6.4, 1),
  item('cafe', 'roundTable', 11, 3.7),
  item('cafe', 'chair', 10.2, 3.7, 3),
  item('cafe', 'chair', 11.8, 3.7, 1),
  item('cafe', 'roundTable', 12.4, 5.8),
  item('cafe', 'chair', 11.6, 5.8, 3),
  item('cafe', 'chair', 13.2, 5.8, 1),
  item('cafe', 'floorLamp', 9.7, 6.5),
  item('cafe', 'plant', 13.5, 1.8),

  item('corridor', 'plant', 13.5, 0),
]

export interface Rect { x0: number; x1: number; z0: number; z1: number }

/** Vùng sàn mà một món đồ chiếm chỗ. */
export function footprint({ kind, x, z, turn }: Item): Rect {
  const [a, b, c, d] = FOOTPRINT[kind]
  switch (turn) {
    case 0: return { x0: x + a, x1: x + b, z0: z + c, z1: z + d }
    case 1: return { x0: x + c, x1: x + d, z0: z - b, z1: z - a }
    case 2: return { x0: x - b, x1: x - a, z0: z - d, z1: z - c }
    case 3: return { x0: x - d, x1: x - c, z0: z + a, z1: z + b }
  }
}

export interface Wall {
  axis: 'x' | 'z'
  /** Vị trí trên trục còn lại. */
  at: number
  from: number
  to: number
  kind: 'solid' | 'low' | 'glass'
  openings: { at: number; width: number; leaf: boolean }[]
}

const doors = (z: number) => ROOMS.filter((r) => r.z0 === z || r.z1 === z).map((r) => ({ at: r.door.x, width: r.door.width, leaf: r.door.leaf }))
/** Vách giữa hai phòng cạnh nhau trong cùng một dãy. */
const partitions = (z0: number, z1: number): Wall[] =>
  ROOMS.filter((r) => r.z0 === z0 && r.x0 !== BUILDING.x0).map((r) => ({
    axis: 'z', at: r.x0, from: z0, to: z1, kind: 'glass', openings: [],
  }))

export const WALLS: Wall[] = [
  { axis: 'x', at: BUILDING.z0, from: BUILDING.x0, to: BUILDING.x1, kind: 'solid', openings: [] },
  { axis: 'z', at: BUILDING.x0, from: BUILDING.z0, to: BUILDING.z1, kind: 'solid', openings: [{ at: ENTRANCE.z, width: ENTRANCE.width, leaf: true }] },
  { axis: 'x', at: BUILDING.z1, from: BUILDING.x0, to: BUILDING.x1, kind: 'low', openings: [] },
  { axis: 'z', at: BUILDING.x1, from: BUILDING.z0, to: BUILDING.z1, kind: 'low', openings: [] },
  { axis: 'x', at: CORRIDOR.z0, from: BUILDING.x0, to: BUILDING.x1, kind: 'glass', openings: doors(CORRIDOR.z0) },
  { axis: 'x', at: CORRIDOR.z1, from: BUILDING.x0, to: BUILDING.x1, kind: 'glass', openings: doors(CORRIDOR.z1) },
  ...partitions(back.z0, back.z1),
  ...partitions(front.z0, front.z1),
]

export const WALL_THICKNESS = 0.12
/** Bề ngang mỗi trụ khung cửa lấn vào lối đi. */
export const DOOR_JAMB = 0.02
/** Cánh cửa trượt nằm lệch khỏi mặt vách một khoảng này. */
export const LEAF_OFFSET = 0.1

/** Tâm của cánh cửa trượt khi mở: nép về phía giữa phòng. */
export function leafCenter(wall: Wall, { at, width }: Wall['openings'][number]) {
  const room = ROOMS.find((r) => wall.axis === 'x' && r.door.x === at && (r.z0 === wall.at || r.z1 === wall.at))
  const direction = room && (room.x0 + room.x1) / 2 < at ? -1 : 1
  return at + direction * (width - 0.12)
}
