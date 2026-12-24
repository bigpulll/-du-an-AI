import { useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { FOV } from './camera'
import { Batch } from './Batch'
import { BUILDING, ITEMS, ROOMS, WALLS } from './layout'
import { itemPieces, wallPieces } from './pieces'
import { LABEL_PIXELS, labelTexture, woodTexture } from './textures'

const WIDTH = BUILDING.x1 - BUILDING.x0
const DEPTH = BUILDING.z1 - BUILDING.z0
const PLANK_TILE = 4

function Floor() {
  const wood = useMemo(() => {
    const texture = woodTexture()
    texture.repeat.set(WIDTH / PLANK_TILE, DEPTH / PLANK_TILE)
    return texture
  }, [])
  useEffect(() => () => wood.dispose(), [wood])
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[WIDTH, DEPTH]} />
        <meshLambertMaterial map={wood} />
      </mesh>
      <mesh position-y={-0.16}>
        <boxGeometry args={[WIDTH + 0.5, 0.3, DEPTH + 0.5]} />
        <meshLambertMaterial color="#6b4228" />
      </mesh>
    </>
  )
}

/** Thảm màu nhận diện và biển tên của khu. */
function RoomFloor({ room }: { room: (typeof ROOMS)[number] }) {
  const { width: screenWidth, height: screenHeight } = useThree((state) => state.size)
  const label = useMemo(() => labelTexture(room.name, room.color), [room])
  useEffect(() => () => label.dispose(), [label])
  const x = (room.x0 + room.x1) / 2
  const inset = 0.35

  // Biển tên giữ nguyên cỡ chữ trên màn hình dù phóng to hay thu nhỏ.
  const labelHeight = screenWidth < 700 ? 22 : 32
  const scale = (labelHeight / screenHeight) * 2 * Math.tan((FOV * Math.PI) / 360)
  return (
    <>
      <mesh position={[x, 0.008, (room.z0 + room.z1) / 2]} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[room.x1 - room.x0 - inset * 2, room.z1 - room.z0 - inset * 2]} />
        <meshLambertMaterial color={room.color} transparent opacity={0.42} depthWrite={false} />
      </mesh>
      <sprite position={[x, 0.2, room.z1 + (room.z0 < 0 ? -0.1 : 0.3)]} scale={[scale * (LABEL_PIXELS.width / LABEL_PIXELS.height), scale, 1]} renderOrder={10}>
        <spriteMaterial map={label} sizeAttenuation={false} depthTest={false} toneMapped={false} />
      </sprite>
    </>
  )
}

export function Building() {
  const pieces = useMemo(() => [...WALLS.flatMap(wallPieces), ...ITEMS.flatMap(itemPieces)], [])
  return (
    <>
      <Floor />
      {ROOMS.map((room) => <RoomFloor key={room.id} room={room} />)}
      <Batch pieces={pieces} />
    </>
  )
}
