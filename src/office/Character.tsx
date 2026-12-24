import { createPortal, useFrame } from '@react-three/fiber'
import { type Ref, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Bone, Color, type Group, MathUtils, Matrix4, type Mesh, MeshBasicMaterial, MeshLambertMaterial, Skeleton, SkinnedMesh, type SpriteMaterial } from 'three'
import { AGENT_STATUS, type AgentStatus } from '../../shared/types'
import { CAST, type CastId, deskSeat, type OfficeAgent, type Spot, visitorSpot, visitSpot } from './agents'
import { crowd, neighbours } from './crowd'
import { buildFigure, type Joint, JOINTS } from './figure'
import { LiveScreen } from './LiveScreen'
import { reducedMotion } from './motion'
import { Mover } from './mover'
import { blend, BODY, createPose, type Pose, settle, stand, walk } from './pose'
import { glowTexture } from './textures'

const BODY_MATERIAL = new MeshLambertMaterial({ vertexColors: true })
/** Thời gian trộn tư thế chậm hơn khi chuyển giữa ngồi, đứng và đi, ở giây. */
const EASING = 0.6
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

/** Chờ duyệt thì ra phòng Tổng giám đốc, đi giao việc thì tới bàn người nhận, còn lại đều ở bàn của mình. */
function destination(id: CastId, status: AgentStatus, visiting: CastId | null): Spot {
  if (visiting) return visitSpot(visiting)
  return status === 'waiting' ? visitorSpot(id) : deskSeat(id)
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
  const mover = useRef<Mover>(null)
  const clock = useRef({ time: index * 1.7, easing: 0, walking: false })
  const [current, target] = useMemo(() => [createPose(), createPose()], [])
  const [arrived, setArrived] = useState(true)
  const [hovered, setHovered] = useState(false)

  // Mở trang thì đứng sẵn ở chỗ của mình; sau đó đổi trạng thái là đi bộ tới từ chỗ đang đứng.
  useLayoutEffect(() => {
    const spot = destination(id, status, visiting)
    const seated = status !== 'waiting'
    if (mover.current) {
      mover.current.goTo(spot, seated)
      clock.current.easing = EASING
      setArrived(mover.current.settled)
    } else {
      mover.current = new Mover(spot, seated)
      settle(current, status, clock.current.time)
      crowd.set(id, { x: spot.x, z: spot.z, moving: false })
    }
  }, [id, status, visiting])

  useEffect(() => () => { crowd.delete(id) }, [id])

  useFrame((_, frameDelta) => {
    const delta = Math.min(frameDelta, 0.1)
    const move = mover.current!
    const state = clock.current
    const wasSettled = move.settled
    move.step(delta, neighbours(id))
    if (move.settled && !wasSettled) setArrived(true)
    if (move.walking !== state.walking || move.settled !== wasSettled) state.easing = EASING
    state.walking = move.walking
    // Người dùng tắt hiệu ứng chuyển động thì vẫn đi bộ, nhưng tới nơi là ngồi yên.
    if (!reducedMotion() || !move.settled) state.time += delta
    state.easing = Math.max(0, state.easing - delta)

    root.current!.position.set(move.x, 0, move.z)
    root.current!.rotation.y = move.heading
    body.current!.position.x = move.aside
    Object.assign(crowd.get(id)!, move.shown, { moving: move.walking })

    if (move.walking) walk(target, move.travelled)
    else if (move.settled) settle(target, status, state.time)
    else stand(target, state.time)
    blend(current, target, 1 - Math.exp(-(state.easing > 0 ? 7 : 14) * delta))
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
      {arrived && (status === 'working' || status === 'error') && <LiveScreen desk={CAST[id].desk} mode={status === 'error' ? 'error' : 'code'} offset={index} />}
    </>
  )
}

/** Bóng tròn dưới chân, rẻ hơn nhiều so với tính bóng đổ thật mỗi khung hình. */
const SHADOW = new MeshBasicMaterial({ map: glowTexture(), color: '#1c0f06', transparent: true, opacity: 0.55, depthWrite: false })
