import { type Item, type ItemKind, LEAF_OFFSET, leafCenter, ROOMS, type Wall, WALL_THICKNESS as THICKNESS } from './layout'

/** Một khối hình học đơn giản. Mọi khối cùng hình và chất liệu được vẽ trong một lần gọi. */
export interface Piece {
  shape: 'box' | 'soft' | 'cylinder' | 'cone' | 'ball'
  material: 'solid' | 'glass' | 'glow'
  position: [number, number, number]
  size: [number, number, number]
  color: string
  /** Góc xoay quanh trục đứng và trục ngang, radian. */
  turnY?: number
  tiltX?: number
}

type Vec = [number, number, number]

const make = (shape: Piece['shape'], material: Piece['material'] = 'solid') =>
  (position: Vec, size: Vec, color: string, extra: Pick<Piece, 'turnY' | 'tiltX'> = {}): Piece => ({ shape, material, position, size, color, ...extra })

const box = make('box')
const soft = make('soft')
const cylinder = make('cylinder')
const cone = make('cone')
const ball = make('ball')
const glass = make('box', 'glass')
const glow = make('box', 'glow')

const C = {
  oak: '#c58f58', walnut: '#65483a', cream: '#efe0c8', metal: '#4b545a', dark: '#2b343b',
  white: '#f4f0e8', leaf: '#4f8f4a', leafLight: '#74ad5a', clay: '#c4714a', glass: '#bfe8f0',
  seat: '#3d4c57', sofa: '#a5674c', lamp: '#ffd99a',
}
const BOOKS = ['#c4574a', '#e0a545', '#3f8f8a', '#5b78d6', '#efe0c8', '#8c5a86', '#6d8f4a']

function chair(z: number, color = C.seat): Piece[] {
  return [
    soft([0, 0.47, z], [0.48, 0.09, 0.46], color),
    soft([0, 0.8, z + 0.22], [0.44, 0.5, 0.07], color),
    cylinder([0, 0.25, z], [0.06, 0.4, 0.06], C.metal),
    box([0, 0.05, z], [0.48, 0.04, 0.06], C.metal),
    box([0, 0.05, z], [0.06, 0.04, 0.48], C.metal),
  ]
}

function legs(x: number, z: number, height: number, color: string): Piece[] {
  return [[-x, -z], [x, -z], [-x, z], [x, z]].map(([a, b]) => box([a, height / 2, b], [0.05, height, 0.05], color))
}

/** Màn hình quay về +z, có vài vạch sáng gợi nội dung đang mở. */
function monitor(x: number, y: number, z: number, width: number, seed: number): Piece[] {
  const height = width * 0.58
  const lines = ['#7ff0ff', '#9ff5c0', '#ffd99a', '#7ff0ff'].map((color, i) => {
    const w = width * (0.3 + ((seed * 7 + i * 5) % 9) / 20)
    return glow([x - width * 0.42 + w / 2, y + height * (0.28 - i * 0.18), z + 0.028], [w, height * 0.07, 0.004], color)
  })
  return [
    box([x, y, z], [width + 0.04, height + 0.04, 0.04], C.dark),
    glow([x, y, z + 0.022], [width, height, 0.006], '#1d6f8f'),
    ...lines,
  ]
}

const BUILD: Record<ItemKind, (color: string, seed: number) => Piece[]> = {
  desk: (color, seed) => [
    box([0, 0.74, 0], [1.6, 0.05, 0.76], C.oak),
    ...legs(0.74, 0.32, 0.72, C.metal),
    box([0.56, 0.5, 0.02], [0.36, 0.42, 0.6], C.cream),
    ...monitor(-0.05, 1.12, -0.2, 0.78, seed),
    box([-0.05, 0.85, -0.22], [0.06, 0.2, 0.04], C.dark),
    box([-0.05, 0.775, -0.2], [0.3, 0.02, 0.18], C.dark),
    box([-0.05, 0.78, 0.17], [0.5, 0.025, 0.17], C.white),
    box([-0.05, 0.795, 0.17], [0.46, 0.01, 0.13], '#8d979c'),
    soft([0.32, 0.78, 0.18], [0.07, 0.035, 0.11], C.white),
    // Đèn bàn và cốc
    cylinder([-0.68, 0.78, -0.22], [0.16, 0.03, 0.16], C.dark),
    cylinder([-0.68, 0.95, -0.22], [0.025, 0.34, 0.025], C.dark),
    { ...cone([-0.68, 1.14, -0.19], [0.2, 0.15, 0.2], color) },
    { ...ball([-0.68, 1.075, -0.19], [0.1, 0.06, 0.1], C.lamp), material: 'glow' },
    cylinder([0.62, 0.81, 0.1], [0.08, 0.1, 0.08], color),
    ...chair(0.78, color),
  ],
  ceoDesk: () => [
    box([0, 0.76, 0], [2.2, 0.07, 0.86], C.walnut),
    box([-0.98, 0.37, 0], [0.12, 0.72, 0.78], C.walnut),
    box([0.98, 0.37, 0], [0.12, 0.72, 0.78], C.walnut),
    box([0, 0.46, -0.34], [1.86, 0.5, 0.05], '#7d5b45'),
    ...monitor(0.1, 1.12, -0.12, 0.8, 3),
    box([0.1, 0.85, -0.14], [0.06, 0.18, 0.04], C.dark),
    box([0.1, 0.805, 0.22], [0.5, 0.025, 0.17], C.white),
    box([-0.62, 0.81, 0.12], [0.3, 0.03, 0.4], C.white, { turnY: 0.15 }),
    // Cúp trên bàn
    cylinder([0.8, 0.85, -0.1], [0.14, 0.1, 0.14], C.dark),
    { ...cone([0.8, 1, -0.1], [0.18, 0.22, 0.18], '#e8b94e'), tiltX: Math.PI },
    ...chair(0.84, '#5a3226'),
    soft([0, 1.12, 1.07], [0.32, 0.2, 0.08], '#5a3226'),
  ],
  shelf: (_, seed) => {
    const parts: Piece[] = [
      box([-0.58, 0.85, 0], [0.04, 1.7, 0.34], C.walnut),
      box([0.58, 0.85, 0], [0.04, 1.7, 0.34], C.walnut),
      box([0, 0.85, -0.16], [1.16, 1.7, 0.02], '#7d5b45'),
    ]
    for (let row = 0; row < 5; row++) parts.push(box([0, 0.03 + row * 0.41, 0], [1.16, 0.04, 0.34], C.walnut))
    for (let row = 0; row < 4; row++) {
      let x = -0.53
      for (let i = 0; x < 0.36 - ((row + seed) % 3) * 0.2; i++) {
        const n = (seed * 13 + row * 7 + i * 5) % 11
        const width = 0.05 + (n % 4) * 0.012
        const height = 0.23 + (n % 5) * 0.022
        parts.push(box([x + width / 2, 0.05 + row * 0.41 + height / 2, 0.02], [width, height, 0.22], BOOKS[(n + i) % BOOKS.length]))
        x += width + 0.008
      }
      if ((row + seed) % 3) parts.push(ball([0.44, 0.13 + row * 0.41, 0.03], [0.16, 0.16, 0.16], BOOKS[(row + seed) % BOOKS.length]))
    }
    return parts
  },
  whiteboard: (color) => [
    box([0, 1.25, 0], [1.8, 1.02, 0.04], C.metal),
    box([0, 1.25, 0.022], [1.72, 0.94, 0.01], '#fbfaf6'),
    box([-0.4, 1.55, 0.03], [0.7, 0.03, 0.004], C.dark),
    box([-0.5, 1.4, 0.03], [0.5, 0.02, 0.004], '#5f8fd0'),
    box([-0.45, 1.3, 0.03], [0.6, 0.02, 0.004], '#5f8fd0'),
    box([-0.55, 1.2, 0.03], [0.4, 0.02, 0.004], '#5f8fd0'),
    ...[[0.25, 1.42], [0.5, 1.42], [0.25, 1.17], [0.5, 1.17], [0.72, 1.3]].map(([x, y], i) =>
      box([x, y, 0.03], [0.17, 0.17, 0.006], ['#ffd76b', color, '#a8dcb4', '#ffd76b', color][i])),
    box([0, 0.73, 0.07], [1.5, 0.03, 0.1], C.metal),
    box([-0.8, 0.4, 0], [0.04, 0.8, 0.04], C.metal),
    box([0.8, 0.4, 0], [0.04, 0.8, 0.04], C.metal),
  ],
  plant: (_, seed) => [
    cylinder([0, 0.2, 0], [0.4, 0.4, 0.4], seed % 2 ? C.clay : C.white),
    cylinder([0, 0.41, 0], [0.34, 0.02, 0.34], '#4a3626'),
    cylinder([0, 0.65, 0], [0.05, 0.5, 0.05], C.walnut),
    ...Array.from({ length: 9 }, (_, i) => {
      const angle = i * 2.4 + seed
      const reach = 0.08 + (i % 3) * 0.06
      return ball([Math.cos(angle) * reach, 0.72 + i * 0.075, Math.sin(angle) * reach], [0.34, 0.15, 0.24], i % 2 ? C.leaf : C.leafLight, { turnY: -angle, tiltX: 0.35 })
    }),
  ],
  floorLamp: () => [
    cylinder([0, 0.02, 0], [0.36, 0.04, 0.36], C.dark),
    cylinder([0, 0.8, 0], [0.035, 1.56, 0.035], C.dark),
    { ...cylinder([0, 1.7, 0], [0.38, 0.32, 0.38], '#ffdf9f'), material: 'glow' },
    cylinder([0, 1.87, 0], [0.39, 0.02, 0.39], '#c89a5a'),
    cylinder([0, 1.54, 0], [0.39, 0.02, 0.39], '#c89a5a'),
  ],
  sofa: () => [
    soft([0, 0.25, 0.04], [1.88, 0.3, 0.76], C.sofa),
    soft([0, 0.6, 0.33], [1.88, 0.6, 0.18], C.sofa),
    soft([-0.85, 0.48, 0], [0.18, 0.36, 0.8], C.sofa),
    soft([0.85, 0.48, 0], [0.18, 0.36, 0.8], C.sofa),
    soft([-0.38, 0.45, -0.04], [0.74, 0.14, 0.6], '#b87c60'),
    soft([0.38, 0.45, -0.04], [0.74, 0.14, 0.6], '#b87c60'),
    soft([-0.5, 0.65, 0.16], [0.36, 0.34, 0.12], '#f0d5a8', { tiltX: 0.25 }),
  ],
  arcade: () => [
    box([0, 0.45, 0], [0.68, 0.9, 0.7], '#32407a'),
    box([0, 1.2, -0.14], [0.68, 0.7, 0.44], '#32407a'),
    glow([0, 1.2, 0.085], [0.52, 0.42, 0.01], '#2a9bc0'),
    glow([-0.1, 1.26, 0.093], [0.1, 0.1, 0.004], '#ffd76b'),
    glow([0.12, 1.12, 0.093], [0.16, 0.05, 0.004], '#ff8f7a'),
    glow([0, 1.63, 0.03], [0.6, 0.14, 0.12], '#ffc76b'),
    box([0, 0.92, 0.22], [0.66, 0.06, 0.34], C.dark),
    cylinder([-0.16, 1, 0.24], [0.03, 0.12, 0.03], C.metal),
    ball([-0.16, 1.07, 0.24], [0.08, 0.08, 0.08], '#e05b4b'),
    cylinder([0.08, 0.96, 0.24], [0.07, 0.03, 0.07], '#ffd76b'),
    cylinder([0.2, 0.96, 0.22], [0.07, 0.03, 0.07], '#5fc98a'),
  ],
  roundTable: () => [
    cylinder([0, 0.73, 0], [0.9, 0.05, 0.9], C.oak),
    cylinder([0, 0.36, 0], [0.08, 0.7, 0.08], C.metal),
    cylinder([0, 0.02, 0], [0.5, 0.04, 0.5], C.metal),
    cylinder([0.16, 0.8, 0.1], [0.08, 0.09, 0.08], C.white),
    cylinder([-0.18, 0.8, -0.08], [0.08, 0.09, 0.08], C.clay),
  ],
  serverRack: (_, seed) => [
    box([0, 0.8, 0], [0.78, 1.6, 0.8], '#46545e'),
    ...Array.from({ length: 7 }, (_, i) => box([0, 0.24 + i * 0.19, 0.405], [0.68, 0.14, 0.02], '#5c6d78')),
    ...Array.from({ length: 7 }, (_, i) =>
      glow([-0.26 + ((i * 3 + seed) % 4) * 0.07, 0.24 + i * 0.19, 0.418], [0.12, 0.025, 0.006], i % 3 ? '#7fe3f5' : '#ffd76b')),
  ],
  meetingTable: () => [
    { ...cylinder([0, 0.74, 0], [3.8, 0.06, 1.3], C.walnut) },
    box([-0.9, 0.36, 0], [0.12, 0.7, 0.6], C.metal),
    box([0.9, 0.36, 0], [0.12, 0.7, 0.6], C.metal),
    box([-0.7, 0.785, 0.2], [0.3, 0.02, 0.21], C.white, { turnY: 0.2 }),
    box([0.75, 0.785, -0.2], [0.3, 0.02, 0.21], C.white, { turnY: -0.15 }),
    cylinder([0, 0.8, 0], [0.24, 0.05, 0.24], C.dark),
  ],
  chair: () => chair(0),
  screen: () => [
    box([0, 1.25, 0], [2.2, 1.1, 0.05], C.dark),
    glow([0, 1.25, 0.03], [2.1, 1, 0.01], '#1d6f8f'),
    ...[0.3, 0.5, 0.42, 0.66, 0.78].map((h, i) => glow([-0.75 + i * 0.26, 0.85 + h / 2, 0.038], [0.16, h, 0.004], i === 4 ? '#ffd99a' : '#7ff0ff')),
    glow([0.7, 1.5, 0.038], [0.5, 0.05, 0.004], '#e6f1f4'),
    glow([0.62, 1.36, 0.038], [0.34, 0.04, 0.004], '#a5dbe6'),
    box([-0.8, 0.36, 0], [0.06, 0.72, 0.06], C.metal),
    box([0.8, 0.36, 0], [0.06, 0.72, 0.06], C.metal),
  ],
  // Giá vẽ với bức tranh đèn lồng đang dở. Mặt tranh quay về +z.
  easel: () => [
    box([-0.32, 0.75, 0.02], [0.045, 1.5, 0.045], C.walnut),
    box([0.32, 0.75, 0.02], [0.045, 1.5, 0.045], C.walnut),
    box([0, 0.72, -0.14], [0.045, 1.46, 0.045], C.walnut, { tiltX: 0.18 }),
    box([0, 0.66, 0.08], [0.8, 0.04, 0.12], C.walnut),
    box([0, 1.08, 0.06], [0.76, 0.8, 0.035], C.white),
    box([0, 1.08, 0.08], [0.7, 0.74, 0.006], '#274a5b'),
    box([0, 0.8, 0.085], [0.7, 0.18, 0.006], '#6f8f55'),
    { ...ball([-0.14, 1.18, 0.09], [0.24, 0.28, 0.02], '#c9483b') },
    { ...ball([0.18, 1.02, 0.09], [0.18, 0.2, 0.02], '#f2b35a') },
    box([-0.14, 1.37, 0.09], [0.012, 0.12, 0.01], C.cream),
    ...['#c9483b', '#f2b35a', '#6f8f55'].map((color, i) => cylinder([0.12 + i * 0.09, 0.71, 0.1], [0.06, 0.08, 0.06], color)),
  ],
  counter: () => [
    box([0, 0.45, 0], [3.16, 0.9, 0.6], C.cream),
    box([0, 0.93, 0.01], [3.2, 0.06, 0.68], C.walnut),
    ...[-1.17, -0.39, 0.39, 1.17].flatMap((x) => [
      box([x, 0.46, 0.305], [0.72, 0.76, 0.02], '#e3cfae'),
      box([x, 0.76, 0.32], [0.2, 0.025, 0.02], C.metal),
    ]),
    // Máy pha cà phê
    soft([-0.9, 1.18, -0.05], [0.56, 0.44, 0.42], '#b5574b'),
    box([-0.9, 1.05, 0.18], [0.44, 0.05, 0.12], C.metal),
    glow([-0.9, 1.3, 0.165], [0.3, 0.05, 0.01], '#ffd99a'),
    ...[-0.35, -0.2, -0.05, 0.1].map((x, i) => cylinder([x, 1.01, 0.08], [0.09, 0.1, 0.09], [C.white, C.clay, C.white, '#3f8f8a'][i])),
    cylinder([0.55, 1.08, -0.05], [0.18, 0.24, 0.18], '#6b4128'),
    cylinder([0.8, 1.05, -0.05], [0.16, 0.18, 0.16], '#e8d3a8'),
    { ...ball([1.25, 1.05, 0], [0.34, 0.16, 0.34], '#e0a545') },
  ],
  fridge: () => [
    soft([0, 0.85, 0], [0.7, 1.7, 0.7], '#7fb5ad'),
    box([0, 1.12, 0.35], [0.66, 0.015, 0.01], '#4f7f78'),
    box([-0.25, 1.32, 0.37], [0.03, 0.22, 0.03], C.white),
    box([-0.25, 0.86, 0.37], [0.03, 0.34, 0.03], C.white),
  ],
}

export function itemPieces(item: Item, seed: number): Piece[] {
  const color = ROOMS.find((room) => room.id === item.room)?.color ?? C.oak
  const angle = (item.turn * Math.PI) / 2
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  return BUILD[item.kind](color, seed).map((piece) => {
    const [x, y, z] = piece.position
    return { ...piece, position: [item.x + x * cos + z * sin, y, item.z - x * sin + z * cos], turnY: (piece.turnY ?? 0) + angle }
  })
}

const WALL = { solid: 1.6, low: 0.5, glass: 1.5 }
const DOOR_HEIGHT = 2.05

export function wallPieces(wall: Wall): Piece[] {
  const parts: Piece[] = []
  /** Đặt một khối dọc theo tường: tâm, độ dài, cao độ tâm, chiều cao, độ dày, độ lệch ngang. */
  const along = (create: typeof box, center: number, length: number, y: number, height: number, depth: number, color: string, offset = 0) => {
    parts.push(wall.axis === 'x'
      ? create([center, y, wall.at + offset], [length, height, depth], color)
      : create([wall.at + offset, y, center], [depth, height, length], color))
  }
  const height = WALL[wall.kind]

  const segment = (from: number, to: number) => {
    const length = to - from
    const center = (from + to) / 2
    if (length < 0.02) return
    if (wall.kind === 'glass') {
      along(box, center, length, 0.15, 0.3, THICKNESS, C.cream)
      along(glass, center, length, 0.88, 1.16, 0.03, C.glass)
      along(box, center, length, height - 0.02, 0.05, 0.07, C.walnut)
      const panels = Math.max(1, Math.round(length / 1.8))
      for (let i = 1; i < panels; i++) along(box, from + (length * i) / panels, 0.04, 0.88, 1.16, 0.05, C.walnut)
    } else {
      along(box, center, length + THICKNESS, height / 2, height, THICKNESS, C.cream)
      along(box, center, length + THICKNESS + 0.04, height + 0.02, 0.05, THICKNESS + 0.05, C.walnut)
    }
  }

  let cursor = wall.from
  for (const { at, width, leaf } of [...wall.openings].sort((a, b) => a.at - b.at)) {
    segment(cursor, at - width / 2)
    cursor = at + width / 2
    for (const side of [-1, 1]) along(box, at + side * (width / 2 + 0.03), 0.08, DOOR_HEIGHT / 2, DOOR_HEIGHT, 0.16, C.walnut)
    along(box, at, width + 0.14, DOOR_HEIGHT, 0.1, 0.16, C.walnut)
    if (leaf) {
      // Cửa kính trượt, đang mở và nép vào vách.
      const center = leafCenter(wall, { at, width, leaf })
      along(glass, center, width, 0.98, 1.9, 0.03, C.glass, LEAF_OFFSET)
      for (const side of [-1, 1]) along(box, center + side * (width / 2 - 0.03), 0.06, 0.98, 1.9, 0.045, C.oak, LEAF_OFFSET)
      along(box, center, width, 1.92, 0.06, 0.045, C.oak, LEAF_OFFSET)
      along(box, center, width, 0.05, 0.08, 0.045, C.oak, LEAF_OFFSET)
    }
  }
  segment(cursor, wall.to)
  return parts
}
