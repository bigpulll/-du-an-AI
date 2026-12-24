import { createPortal, useFrame } from '@react-three/fiber'
import { type Ref, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Bone, Color, type Group, MathUtils, Matrix4, type Mesh, MeshBasicMaterial, MeshLambertMaterial, Skeleton, SkinnedMesh, type SpriteMaterial } from 'three'
import { AGENT_STATUS, type AgentStatus } from '../../shared/types'
import { CAST, type CastId, deskSeat, meetingSeat, type OfficeAgent, type Spot, visitorSpot, visitSpot } from './agents'
import { claimCafeSpot, crowd, releaseCafeSpot } from './crowd'
import { buildFigure, type Joint, JOINTS } from './figure'
import { LiveScreen } from './LiveScreen'
import { reducedMotion } from './motion'
import { findPath, isFree, type Point } from './nav'
import { blend, BODY, createPose, type Pose, settle, walk } from './pose'
import { glowTexture } from './textures'

const BODY_MATERIAL = new MeshLambertMaterial({ vertexColors: true })
const STROLL = 0.95
/** Đi xa thì bước nhanh hơn để tới nơi trong khoảng 10 giây. */
const TRIP_SECONDS = 10
const MAX_SPEED = 2.1
const TURN_RATE = 6
const STAND_UP = 0.45
const MAX_STEP = 0.1
const SIDESTEP = 0.3
/** Đỏ đậm hơn màu chữ báo lỗi, để ánh đèn nổi trên sàn gỗ. */
const ALARM = '#ff4a3d'

interface RigHandle { apply: (pose: Pose) => void }

type Bones = Record<Joint | 'hips', Bone>

/** Các khớp lồng nhau, mỗi khớp là một điểm xoay. */
function buildBones(): Bones {
  const bone = (parent: Bone | null, x: number, y: number) => {
    const node = new Bone()
    node.position.set(x, y, 0)
    parent?.add(node)
    return node
  }
  const hips = bone(null, 0, 0)
  const torso = bone(hips, 0, 0)
  const upperArmL = bone(torso, -BODY.shoulderX, BODY.shoulderY)
  const upperArmR = bone(torso, BODY.shoulderX, BODY.shoulderY)
  const thighL = bone(hips, -BODY.hipX, 0)
  const thighR = bone(hips, BODY.hipX, 0)
  return {
    hips, torso, upperArmL, upperArmR, thighL, thighR,
    head: bone(torso, 0, BODY.neckY),
    foreArmL: bone(upperArmL, 0, -BODY.upperArm),
    foreArmR: bone(upperArmR, 0, -BODY.upperArm),
    shinL: bone(thighL, 0, -BODY.thigh),
    shinR: bone(thighR, 0, -BODY.thigh),
  }
}

/** Cả người là một lưới gắn vào khung xương, nên mỗi nhân vật chỉ tốn một lệnh vẽ. */
function Rig({ id, holding, ref }: { id: CastId; holding: boolean; ref: Ref<RigHandle> }) {
  const { bones, body } = useMemo(() => {
    const bones = buildBones()
    const body = new SkinnedMesh(buildFigure(CAST[id].look), BODY_MATERIAL)
    // Mỗi khối được dựng quanh chính khớp của nó, nên không cần tư thế gốc.
    const skeleton = new Skeleton(JOINTS.map((joint) => bones[joint]), JOINTS.map(() => new Matrix4()))
    body.bind(skeleton, new Matrix4())
    body.frustumCulled = false
    return { bones, body }
  }, [id])
  useEffect(() => () => {
    body.geometry.dispose()
    body.skeleton.dispose()
  }, [body])

  useImperativeHandle(ref, () => ({
    apply(p) {
      bones.hips.position.y = p.hipY
      bones.torso.rotation.set(-p.lean, p.twist, p.sway)
      bones.head.rotation.set(-p.nod, p.turn, p.tilt, 'YXZ')
      for (const side of ['L', 'R'] as const) {
        const arm = p[`arm${side}`]
        const leg = p[`leg${side}`]
        bones[`upperArm${side}`].rotation.set(arm.swing, arm.yaw, arm.roll, 'YXZ')
        bones[`foreArm${side}`].rotation.x = arm.elbow
        bones[`thigh${side}`].rotation.x = leg.hip
        bones[`shin${side}`].rotation.x = leg.knee
      }
    },
  }), [bones])

  return (
    <>
      <primitive object={bones.hips} dispose={null} />
      <primitive object={body} dispose={null} />
      {holding && createPortal(
        <mesh position={[-0.06, -BODY.foreArm - 0.02, 0.02]} rotation-x={-0.5}>
          <boxGeometry args={[0.24, 0.32, 0.012]} />
          <meshLambertMaterial color="#fbf7ee" />
        </mesh>,
        bones.foreArmR,
      )}
    </>
  )
}

/** Dấu chấm than nảy nhẹ trên đầu khi chờ duyệt. */
function Exclamation() {
  const ref = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (reducedMotion()) return
    ref.current!.position.y = 1.86 + Math.abs(Math.sin(clock.elapsedTime * 2.6)) * 0.14
    ref.current!.rotation.y = Math.sin(clock.elapsedTime * 1.3) * 0.5
  })
  return (
    <group ref={ref} position-y={1.86}>
      <mesh position-y={0.3}>
        <cylinderGeometry args={[0.105, 0.055, 0.42, 16]} />
        <meshBasicMaterial color={AGENT_STATUS.waiting.color} toneMapped={false} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.075, 16, 12]} />
        <meshBasicMaterial color={AGENT_STATUS.waiting.color} toneMapped={false} />
      </mesh>
    </group>
  )
}

/** Đèn báo lỗi: nháy khoảng 1 lần mỗi giây, đủ chậm để không gây chói mắt. */
function Alarm() {
  const bulb = useRef<Mesh>(null)
  const halo = useRef<Group>(null)
  const aura = useRef<SpriteMaterial>(null)
  const glow = useMemo(() => new MeshBasicMaterial({
    map: glowTexture(), color: ALARM, transparent: true, depthWrite: false, toneMapped: false,
  }), [])
  useEffect(() => () => glow.dispose(), [glow])
  useFrame(({ clock }) => {
    const on = reducedMotion() ? 1 : MathUtils.smoothstep(Math.sin(clock.elapsedTime * Math.PI * 2 * 1.1), -0.25, 0.35)
    glow.opacity = 0.1 + on * 0.8
    aura.current!.opacity = on * 0.75
    ;(bulb.current!.material as MeshBasicMaterial).color.set('#5a1712').lerp(ERROR_ON, on)
    halo.current!.scale.setScalar(0.85 + on * 0.25)
  })
  return (
    <>
      <mesh ref={bulb} position-y={1.88}>
        <sphereGeometry args={[0.12, 18, 14]} />
        <meshBasicMaterial toneMapped={false} />
      </mesh>
      <group ref={halo}>
        <mesh position-y={0.03} rotation-x={-Math.PI / 2} material={glow}>
          <planeGeometry args={[4.4, 4.4]} />
        </mesh>
        <sprite position-y={1.88} scale={0.9}>
          <spriteMaterial ref={aura} map={glow.map} color={ALARM} transparent depthWrite={false} toneMapped={false} />
        </sprite>
      </group>
    </>
  )
}
const ERROR_ON = new Color(ALARM)

/** Góc quay ngắn nhất từ a đến b. */
const shortest = (a: number, b: number) => MathUtils.euclideanModulo(b - a + Math.PI, Math.PI * 2) - Math.PI

const isSeated = (status: AgentStatus) => status !== 'idle' && status !== 'waiting'

function destination(id: CastId, status: AgentStatus, visiting: CastId | null): Spot {
  if (status === 'idle') return claimCafeSpot(id)
  releaseCafeSpot(id)
  if (visiting) return visitSpot(visiting)
  if (status === 'meeting') return meetingSeat(id)
  return status === 'waiting' ? visitorSpot(id) : deskSeat(id)
}

interface Motion {
  time: number
  travelled: number
  spot: Spot
  path: Point[]
  speed: number
  /** Thời gian còn lại để đứng dậy trước khi bước đi. */
  rising: number
  /** Đã tới chỗ và quay đúng hướng. */
  settled: boolean
  seated: boolean
  pause: number
  /** Đang chuyển giữa ngồi, đứng và đi: trộn tư thế chậm hơn cho mềm. */
  easing: number
}

export function Character({ agent, index, selected, onSelect }: {
  agent: OfficeAgent
  index: number
  selected: boolean
  onSelect: (id: CastId) => void
}) {
  const { id, visiting } = agent
  // Đi giao việc thì đứng cầm tờ việc cạnh bàn, giống lúc chờ duyệt nhưng không có dấu chấm than.
  const { status: actual } = agent
  const status: AgentStatus = visiting ? 'waiting' : actual
  const root = useRef<Group>(null)
  const body = useRef<Group>(null)
  const rig = useRef<RigHandle>(null)
  const motion = useRef<Motion>(null)
  const [current, target] = useMemo(() => [createPose(), createPose()], [])
  const [atDesk, setAtDesk] = useState(false)
  const [hovered, setHovered] = useState(false)

  const goTo = (spot: Spot, speed?: number) => {
    const state = motion.current!
    const position = root.current!.position
    state.spot = spot
    if (Math.hypot(spot.x - position.x, spot.z - position.z) < 0.03) {
      state.path = []
      return
    }
    state.path = findPath(position, spot)
    let length = 0
    state.path.forEach((p, i) => {
      const before = i ? state.path[i - 1] : position
      length += Math.hypot(p.x - before.x, p.z - before.z)
    })
    state.speed = speed ?? MathUtils.clamp(length / TRIP_SECONDS, 1.2, MAX_SPEED)
    state.rising = state.seated ? STAND_UP : 0
    state.easing = 0.6
    state.settled = false
    state.seated = false
    setAtDesk(false)
  }

  // Lần đầu xuất hiện thì đứng sẵn ở chỗ của mình; sau đó đổi trạng thái là đi bộ tới.
  useLayoutEffect(() => {
    const spot = destination(id, status, visiting)
    const first = !motion.current
    motion.current ??= {
      time: index * 1.7, travelled: 0, spot, path: [], speed: STROLL, rising: 0, settled: true, seated: isSeated(status), pause: 2 + index % 3, easing: 0,
    }
    if (first || reducedMotion()) {
      Object.assign(motion.current, { spot, path: [], settled: true, seated: isSeated(status) })
      root.current!.position.set(spot.x, 0, spot.z)
      root.current!.rotation.y = spot.heading
      settle(current, status, motion.current.time)
      crowd.set(id, { x: spot.x, z: spot.z, moving: false })
      setAtDesk(status === 'working' || status === 'error')
    } else {
      goTo(spot)
      if (!motion.current.path.length) motion.current.easing = 0.6
    }
  }, [id, status, visiting])

  useEffect(() => () => {
    crowd.delete(id)
    releaseCafeSpot(id)
  }, [id])

  useFrame((_, frameDelta) => {
    const group = root.current!
    const { position, rotation } = group
    const state = motion.current!
    // Tab bị ẩn lâu thì khung đầu tiên có delta rất lớn, chặn lại để không nhảy cóc.
    const delta = reducedMotion() ? 0 : Math.min(frameDelta, MAX_STEP)
    state.time += delta
    state.easing = Math.max(0, state.easing - delta)

    let walking = false
    if (state.rising > 0) {
      state.rising -= delta
    } else if (state.path.length) {
      const [next] = state.path
      const dx = next.x - position.x
      const dz = next.z - position.z
      const distance = Math.hypot(dx, dz)
      if (distance < 0.015) {
        state.path.shift()
      } else {
        const gap = shortest(rotation.y, Math.atan2(-dx, -dz))
        rotation.y += MathUtils.clamp(gap, -TURN_RATE * delta, TURN_RATE * delta)
        // Quay người gần xong mới bước nhanh, tránh cảnh đi ngang như cua.
        const step = Math.min(distance, state.speed * delta * MathUtils.clamp(1.3 - Math.abs(gap), 0, 1))
        position.x += (dx / distance) * step
        position.z += (dz / distance) * step
        state.travelled += step
      }
      walking = true
      if (!state.path.length) state.easing = 0.6
    } else if (!state.settled) {
      const gap = shortest(rotation.y, state.spot.heading)
      rotation.y += MathUtils.clamp(gap, -TURN_RATE * delta, TURN_RATE * delta)
      if (Math.abs(gap) < 0.02) {
        state.settled = true
        state.seated = isSeated(status)
        state.easing = 0.6
        state.pause = 4 + Math.random() * 6
        if (status === 'working' || status === 'error') setAtDesk(true)
      }
    } else if (status === 'idle' && delta > 0) {
      state.pause -= delta
      if (state.pause <= 0) goTo(claimCafeSpot(id), STROLL)
    }

    // Gặp người khác thì né sang bên, miễn là bên đó không có tường hay đồ đạc.
    let aside = 0
    if (walking && state.path.length > 1) {
      const rightX = Math.cos(rotation.y)
      const rightZ = -Math.sin(rotation.y)
      for (const [otherId, other] of crowd) {
        if (otherId === id) continue
        const dx = other.x - position.x
        const dz = other.z - position.z
        if (Math.hypot(dx, dz) > 1.2) continue
        // Cùng đi thì ai cũng né sang phải mình; người đứng yên thì né sang phía trống.
        aside = other.moving || dx * rightX + dz * rightZ <= 0 ? SIDESTEP : -SIDESTEP
        break
      }
      if (aside && !isFree(position.x + rightX * aside, position.z + rightZ * aside)) aside = 0
    }
    body.current!.position.x = MathUtils.damp(body.current!.position.x, aside, 5, delta)

    const place = crowd.get(id)!
    const shift = body.current!.position.x
    place.x = position.x + Math.cos(rotation.y) * shift
    place.z = position.z - Math.sin(rotation.y) * shift
    place.moving = walking

    if (walking) walk(target, state.travelled)
    else settle(target, state.settled ? status : 'idle', state.time)
    if (delta > 0) blend(current, target, 1 - Math.exp(-(state.easing > 0 ? 7 : 14) * delta))
    rig.current!.apply(current)
  })

  useEffect(() => {
    if (!hovered) return
    document.body.style.cursor = 'pointer'
    return () => { document.body.style.cursor = '' }
  }, [hovered])

  return (
    <>
      <group ref={root}>
        <group ref={body}>
          <Rig ref={rig} id={id} holding={status === 'waiting'} />
          <mesh position-y={0.02} rotation-x={-Math.PI / 2} material={SHADOW}>
            <planeGeometry args={[0.95, 0.95]} />
          </mesh>
          {selected && (
            <mesh position-y={0.035} rotation-x={-Math.PI / 2}>
              <ringGeometry args={[0.46, 0.53, 40]} />
              <meshBasicMaterial color="#22d3ee" toneMapped={false} transparent depthWrite={false} />
            </mesh>
          )}
          {actual === 'waiting' && <Exclamation />}
          {status === 'error' && <Alarm />}
          {/* Vùng bấm vô hình, rộng hơn người một chút cho dễ trúng. */}
          <mesh
            visible={false}
            position-y={0.95}
            onClick={(event) => {
              // Vừa kéo để xoay thì không tính là bấm.
              if (event.delta > 5) return
              event.stopPropagation()
              onSelect(id)
            }}
            onPointerOver={(event) => { event.stopPropagation(); setHovered(true) }}
            onPointerOut={() => setHovered(false)}
          >
            <boxGeometry args={[0.8, 1.9, 0.8]} />
          </mesh>
        </group>
      </group>
      {atDesk && <LiveScreen desk={CAST[id].desk} mode={status === 'error' ? 'error' : 'code'} offset={index} />}
    </>
  )
}

/** Bóng tròn dưới chân, rẻ hơn nhiều so với tính bóng đổ thật mỗi khung hình. */
const SHADOW = new MeshBasicMaterial({ map: glowTexture(), color: '#1c0f06', transparent: true, opacity: 0.55, depthWrite: false })
