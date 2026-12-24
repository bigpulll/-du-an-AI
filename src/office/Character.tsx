import { useFrame } from '@react-three/fiber'
import { useRef, type RefObject } from 'react'
import { MathUtils, type Group } from 'three'
import { PROFILES } from '../data/seed'
import type { Agent } from '../data/types'
import type { Walker } from './walker'

const HIP = 0.5

function Part({ at, size, color, glow }: { at: [number, number, number]; size: [number, number, number]; color: string; glow: boolean }) {
  return (
    <mesh position={at} castShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.8} emissive="#ff2a1f" emissiveIntensity={glow ? 0.45 : 0} />
    </mesh>
  )
}

/** Nhân vật dựng bằng khối hộp. Vị trí do `walker` quyết định, ở đây chỉ lo tư thế. */
export function Character({ agent, walker }: { agent: Agent; walker: Walker }) {
  const root = useRef<Group>(null)
  const legL = useRef<Group>(null)
  const legR = useRef<Group>(null)
  const armL = useRef<Group>(null)
  const armR = useRef<Group>(null)
  const stride = useRef(0)

  const broken = agent.status === 'loi'
  const { color, hair } = PROFILES[agent.id]
  const shirt = broken ? '#f03a30' : color
  const skin = broken ? '#ff7d74' : '#f0c9a4'
  const top = broken ? '#8f1f1a' : hair
  const trousers = broken ? '#b3261e' : '#2a3654'

  useFrame((_, delta) => {
    if (!root.current) return
    if (walker.moving) stride.current += delta * 9
    const swing = walker.moving ? Math.sin(stride.current) * 0.6 : 0
    const typing = walker.seated && agent.status === 'dang-lam' ? Math.sin(performance.now() / 90) * 0.06 : 0

    root.current.position.set(walker.x, walker.moving ? Math.abs(Math.cos(stride.current)) * 0.04 : 0, walker.z)
    root.current.rotation.y = walker.facing

    const pose = (ref: RefObject<Group | null>, angle: number) => {
      if (ref.current) ref.current.rotation.x = MathUtils.damp(ref.current.rotation.x, angle, 14, delta)
    }
    const thigh = walker.seated ? -Math.PI / 2 : 0
    const reach = walker.seated ? -1.15 : 0
    pose(legL, thigh + swing)
    pose(legR, thigh - swing)
    pose(armL, reach - swing + typing)
    pose(armR, reach + swing - typing)
  })

  return (
    <group ref={root}>
      <group ref={legL} position={[-0.11, HIP, 0]}>
        <Part at={[0, -0.24, 0]} size={[0.17, 0.5, 0.19]} color={trousers} glow={broken} />
      </group>
      <group ref={legR} position={[0.11, HIP, 0]}>
        <Part at={[0, -0.24, 0]} size={[0.17, 0.5, 0.19]} color={trousers} glow={broken} />
      </group>
      <Part at={[0, HIP + 0.27, 0]} size={[0.46, 0.54, 0.28]} color={shirt} glow={broken} />
      <group ref={armL} position={[-0.3, HIP + 0.48, 0]}>
        <Part at={[0, -0.2, 0]} size={[0.13, 0.46, 0.16]} color={shirt} glow={broken} />
      </group>
      <group ref={armR} position={[0.3, HIP + 0.48, 0]}>
        <Part at={[0, -0.2, 0]} size={[0.13, 0.46, 0.16]} color={shirt} glow={broken} />
      </group>
      <Part at={[0, HIP + 0.77, 0]} size={[0.4, 0.4, 0.38]} color={skin} glow={broken} />
      <Part at={[0, HIP + 0.97, -0.02]} size={[0.44, 0.13, 0.44]} color={top} glow={broken} />
      <Part at={[0, HIP + 0.82, -0.2]} size={[0.44, 0.28, 0.08]} color={top} glow={broken} />
      <Part at={[-0.09, HIP + 0.77, 0.195]} size={[0.05, 0.08, 0.01]} color="#17223b" glow={false} />
      <Part at={[0.09, HIP + 0.77, 0.195]} size={[0.05, 0.08, 0.01]} color="#17223b" glow={false} />
    </group>
  )
}
