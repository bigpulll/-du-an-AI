import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { MathUtils, type MeshStandardMaterial, type PointLight } from 'three'
import { AGENT_IDS, PROFILES } from '../data/seed'
import type { Agent } from '../data/types'
import { COFFEE_TABLE, DESKS, DESK_SEATS, DESK_SIZE, MEETING, MEETING_SEATS, MEETING_TABLE, ROOM, SOFA, type Seat } from './layout'

type Vec3 = [number, number, number]

const WOOD = '#8a684f'
const WOOD_DARK = '#5b4538'
const WALL_HEIGHT = 2.7

function Block({ at, size, color, cast = true }: { at: Vec3; size: Vec3; color: string; cast?: boolean }) {
  return (
    <mesh position={at} castShadow={cast} receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.85} />
    </mesh>
  )
}

function Glass({ at, size }: { at: Vec3; size: Vec3 }) {
  return (
    <mesh position={at}>
      <boxGeometry args={size} />
      <meshStandardMaterial color="#9cc4e8" transparent opacity={0.16} roughness={0.1} depthWrite={false} />
    </mesh>
  )
}

/** Đèn sáng dần khi có người dùng chỗ này và tắt dần khi họ rời đi. */
function Lamp({ at, on, power, reach }: { at: Vec3; on: boolean; power: number; reach: number }) {
  const light = useRef<PointLight>(null)
  const bulb = useRef<MeshStandardMaterial>(null)
  useFrame((_, delta) => {
    const level = on ? 1 : 0.04
    if (light.current) light.current.intensity = MathUtils.damp(light.current.intensity, level * power, 4, delta)
    if (bulb.current) bulb.current.emissiveIntensity = MathUtils.damp(bulb.current.emissiveIntensity, level * 2, 4, delta)
  })
  return (
    <group position={at}>
      <pointLight ref={light} color="#ffc27a" intensity={0} distance={reach} decay={1.6} position={[0, -0.12, 0]} />
      <mesh>
        <boxGeometry args={[0.26, 0.12, 0.26]} />
        <meshStandardMaterial ref={bulb} color="#e9c493" emissive="#ffb45c" emissiveIntensity={0} />
      </mesh>
    </group>
  )
}

function Chair({ seat, color }: { seat: Seat; color: string }) {
  return (
    <group position={[seat.at[0], 0, seat.at[1]]} rotation-y={seat.facing}>
      <Block at={[0, 0.42, 0]} size={[0.56, 0.08, 0.54]} color={color} />
      <Block at={[0, 0.72, -0.29]} size={[0.56, 0.56, 0.07]} color={color} />
      <Block at={[0, 0.2, 0]} size={[0.1, 0.38, 0.1]} color="#26334f" />
      <Block at={[0, 0.03, 0]} size={[0.5, 0.05, 0.5]} color="#26334f" />
    </group>
  )
}

function Table({ x, z, width, depth, height }: { x: number; z: number; width: number; depth: number; height: number }) {
  const legX = width / 2 - 0.1
  const legZ = depth / 2 - 0.1
  return (
    <group position={[x, 0, z]}>
      <Block at={[0, height - 0.04, 0]} size={[width, 0.08, depth]} color={WOOD} />
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <Block key={`${sx}${sz}`} at={[sx * legX, (height - 0.08) / 2, sz * legZ]} size={[0.08, height - 0.08, 0.08]} color={WOOD_DARK} />
        )),
      )}
    </group>
  )
}

function Desk({ agent }: { agent: Agent }) {
  const [x, z] = DESKS[agent.id]
  const { color } = PROFILES[agent.id]
  return (
    <group>
      <Table x={x} z={z} width={DESK_SIZE.width} depth={DESK_SIZE.depth} height={0.76} />
      <Chair seat={DESK_SEATS[agent.id]} color="#4a5c85" />
      <group position={[x, 0.76, z]}>
        {/* Máy tính xách tay, màn hình quay về phía người ngồi */}
        <Block at={[0, 0.015, -0.1]} size={[0.5, 0.03, 0.32]} color="#aebbd2" />
        <group position={[0, 0.03, 0.07]} rotation-x={0.25}>
          <Block at={[0, 0.16, 0]} size={[0.5, 0.32, 0.025]} color="#aebbd2" />
        </group>
        <Block at={[-0.68, 0.2, 0.18]} size={[0.05, 0.4, 0.05]} color="#26334f" />
        <Block at={[0.62, 0.05, 0.12]} size={[0.26, 0.1, 0.34]} color="#dfe6f2" />
      </group>
      {/* Tấm chắn trước bàn mang màu của phòng ban */}
      <Block at={[x, 0.44, z + DESK_SIZE.depth / 2 - 0.02]} size={[DESK_SIZE.width - 0.2, 0.46, 0.04]} color={color} />
      <Lamp at={[x - 0.62, 1.2, z + 0.1]} on={agent.status === 'dang-lam'} power={7} reach={4.5} />
    </group>
  )
}

function MeetingRoom({ inUse }: { inUse: boolean }) {
  const { minX, maxX, minZ, maxZ, doorMinZ, doorMaxZ } = MEETING
  const height = 2.1
  const frame = '#46597f'
  return (
    <group>
      <mesh position={[(minX + maxX) / 2, 0.012, (minZ + maxZ) / 2]} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[maxX - minX, maxZ - minZ]} />
        <meshStandardMaterial color="#55678a" roughness={1} />
      </mesh>
      <Glass at={[minX, height / 2, (minZ + doorMinZ) / 2]} size={[0.05, height, doorMinZ - minZ]} />
      <Glass at={[minX, height / 2, (doorMaxZ + maxZ) / 2]} size={[0.05, height, maxZ - doorMaxZ]} />
      <Glass at={[(minX + maxX) / 2, height / 2, maxZ]} size={[maxX - minX, height, 0.05]} />
      {[minZ, doorMinZ, doorMaxZ, maxZ].map((z) => (
        <Block key={z} at={[minX, height / 2, z]} size={[0.08, height, 0.08]} color={frame} />
      ))}
      <Block at={[maxX, height / 2, maxZ]} size={[0.08, height, 0.08]} color={frame} />
      <Block at={[minX, height, (minZ + maxZ) / 2]} size={[0.08, 0.08, maxZ - minZ]} color={frame} />
      <Block at={[(minX + maxX) / 2, height, maxZ]} size={[maxX - minX, 0.08, 0.08]} color={frame} />

      <Table {...MEETING_TABLE} height={0.76} />
      {AGENT_IDS.map((id) => (
        <Chair key={id} seat={MEETING_SEATS[id]} color="#6d7fa8" />
      ))}
      <Block at={[MEETING_TABLE.x, 1.55, minZ + 0.06]} size={[2.2, 1.1, 0.06]} color="#dfe6f2" cast={false} />
      <Lamp at={[MEETING_TABLE.x, 2.3, MEETING_TABLE.z]} on={inUse} power={14} reach={6} />
    </group>
  )
}

function Plant({ x, z, scale = 1 }: { x: number; z: number; scale?: number }) {
  return (
    <group position={[x, 0, z]} scale={scale}>
      <Block at={[0, 0.2, 0]} size={[0.4, 0.4, 0.4]} color="#a9654a" />
      <Block at={[0, 0.7, 0]} size={[0.5, 0.6, 0.5]} color="#3f8f6b" />
      <Block at={[0.12, 1.1, -0.06]} size={[0.32, 0.4, 0.32]} color="#4fa57d" />
    </group>
  )
}

function Lounge() {
  const { x, z, width, depth } = SOFA
  return (
    <group>
      <mesh position={[5.2, 0.012, 2.3]} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[4, 3]} />
        <meshStandardMaterial color="#6a5a72" roughness={1} />
      </mesh>
      <Block at={[x, 0.24, z]} size={[width, 0.4, depth]} color="#a4586b" />
      <Block at={[x, 0.62, z - depth / 2 + 0.1]} size={[width, 0.5, 0.2]} color="#a4586b" />
      <Block at={[x - width / 2 + 0.1, 0.5, z]} size={[0.2, 0.28, depth]} color="#a4586b" />
      <Block at={[x + width / 2 - 0.1, 0.5, z]} size={[0.2, 0.28, depth]} color="#a4586b" />
      <Table {...COFFEE_TABLE} height={0.4} />
      {/* Cây nước */}
      <Block at={[7.4, 0.5, 0.6]} size={[0.44, 1, 0.44]} color="#dfe6f2" />
      <Block at={[7.4, 1.2, 0.6]} size={[0.32, 0.4, 0.32]} color="#79b7e6" />
    </group>
  )
}

function Window({ at, turned = false }: { at: Vec3; turned?: boolean }) {
  return (
    <group position={at} rotation-y={turned ? Math.PI / 2 : 0}>
      <mesh>
        <boxGeometry args={[2.2, 1.2, 0.05]} />
        <meshBasicMaterial color="#0d1730" />
      </mesh>
      {/* Đèn thành phố ngoài cửa sổ */}
      {[[-0.8, -0.35], [-0.55, 0.05], [-0.3, -0.2], [0.1, -0.4], [0.35, 0.1], [0.6, -0.15], [0.85, -0.4]].map(([x, y]) => (
        <mesh key={x} position={[x, y, 0.03]}>
          <planeGeometry args={[0.09, 0.12]} />
          <meshBasicMaterial color="#f6c67b" />
        </mesh>
      ))}
      <Block at={[0, 0, 0.03]} size={[0.06, 1.2, 0.05]} color="#5c719b" cast={false} />
      <Block at={[0, -0.63, 0.04]} size={[2.34, 0.08, 0.12]} color="#5c719b" cast={false} />
      <Block at={[0, 0.63, 0.04]} size={[2.34, 0.08, 0.1]} color="#5c719b" cast={false} />
    </group>
  )
}

export function Room({ agents }: { agents: Agent[] }) {
  const { minX, maxX, minZ, maxZ } = ROOM
  const width = maxX - minX
  const depth = maxZ - minZ
  return (
    <group>
      <Block at={[0, -0.15, 0]} size={[width + 0.4, 0.3, depth + 0.4]} color="#48536e" cast={false} />
      <Block at={[-0.1, WALL_HEIGHT / 2, minZ - 0.1]} size={[width + 0.2, WALL_HEIGHT, 0.2]} color="#4d5a78" cast={false} />
      <Block at={[minX - 0.1, WALL_HEIGHT / 2, 0]} size={[0.2, WALL_HEIGHT, depth]} color="#445170" cast={false} />
      <Window at={[-5.8, 1.6, minZ + 0.03]} />
      <Window at={[-2.2, 1.6, minZ + 0.03]} />
      <Window at={[minX + 0.03, 1.6, -3]} turned />
      <Window at={[minX + 0.03, 1.6, 2]} turned />

      {agents.map((agent) => (
        <Desk key={agent.id} agent={agent} />
      ))}
      <MeetingRoom inUse={agents.some((a) => a.status === 'hop')} />
      <Lounge />
      <Plant x={-7.5} z={-5.5} />
      <Plant x={1.9} z={-5.5} scale={1.15} />
      <Plant x={7.4} z={5.3} />
      <Plant x={-7.5} z={5.5} scale={0.85} />
    </group>
  )
}
