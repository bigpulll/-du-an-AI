import { useFrame } from '@react-three/fiber'
import { type Ref, useEffect, useImperativeHandle, useMemo, useRef } from 'react'
import { Color, type Group, MathUtils, type Mesh, MeshBasicMaterial, MeshLambertMaterial, type SpriteMaterial } from 'three'
import { CAFE_WALK, type Department, LOOKS, spotFor, STATUS, type Status } from './agents'
import { buildFigure } from './figure'
import { ROOMS } from './layout'
import { blend, BODY, createPose, type Pose, settle, walk } from './pose'
import { glowTexture } from './textures'

const BODY_MATERIAL = new MeshLambertMaterial({ vertexColors: true })
const WALK_SPEED = 0.95
const PAUSE = 3
const MAX_STEP = 0.1

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

interface RigHandle { apply: (pose: Pose) => void }

/** Bộ xương: các nhóm lồng nhau, mỗi nhóm xoay quanh một khớp. */
function Rig({ department, holding, ref }: { department: Department; holding: boolean; ref: Ref<RigHandle> }) {
  const figure = useMemo(() => buildFigure(LOOKS[department], ROOMS.find((room) => room.id === department)!.color), [department])
  useEffect(() => () => Object.values(figure).forEach((geometry) => geometry.dispose()), [figure])

  const hips = useRef<Group>(null)
  const torso = useRef<Group>(null)
  const head = useRef<Group>(null)
  const shoulders = useRef<(Group | null)[]>([])
  const elbows = useRef<(Group | null)[]>([])
  const thighs = useRef<(Group | null)[]>([])
  const knees = useRef<(Group | null)[]>([])

  useImperativeHandle(ref, () => ({
    apply(p) {
      hips.current!.position.y = p.hipY
      torso.current!.rotation.set(-p.lean, p.twist, p.sway)
      head.current!.rotation.set(-p.nod, p.turn, p.tilt, 'YXZ')
      for (let i = 0; i < 2; i++) {
        const arm = i ? p.armR : p.armL
        const leg = i ? p.legR : p.legL
        shoulders.current[i]!.rotation.set(arm.swing, arm.yaw, arm.roll, 'YXZ')
        elbows.current[i]!.rotation.x = arm.elbow
        thighs.current[i]!.rotation.x = leg.hip
        knees.current[i]!.rotation.x = leg.knee
      }
    },
  }), [])

  return (
    <group ref={hips}>
      <group ref={torso}>
        <mesh geometry={figure.torso} material={BODY_MATERIAL} />
        <group ref={head} position-y={BODY.neckY}>
          <mesh geometry={figure.head} material={BODY_MATERIAL} />
        </group>
        {[-1, 1].map((side, i) => (
          <group key={side} ref={(node) => { shoulders.current[i] = node }} position={[side * BODY.shoulderX, BODY.shoulderY, 0]}>
            <mesh geometry={figure.upperArm} material={BODY_MATERIAL} />
            <group ref={(node) => { elbows.current[i] = node }} position-y={-BODY.upperArm}>
              <mesh geometry={figure.foreArm} material={BODY_MATERIAL} />
              {holding && side === 1 && (
                <mesh position={[-0.06, -BODY.foreArm - 0.02, 0.02]} rotation-x={-0.5}>
                  <boxGeometry args={[0.24, 0.32, 0.012]} />
                  <meshLambertMaterial color="#fbf7ee" />
                </mesh>
              )}
            </group>
          </group>
        ))}
      </group>
      {[-1, 1].map((side, i) => (
        <group key={side} ref={(node) => { thighs.current[i] = node }} position-x={side * BODY.hipX}>
          <mesh geometry={figure.thigh} material={BODY_MATERIAL} />
          <group ref={(node) => { knees.current[i] = node }} position-y={-BODY.thigh}>
            <mesh geometry={figure.shin} material={BODY_MATERIAL} />
          </group>
        </group>
      ))}
    </group>
  )
}

/** Dấu chấm than nảy nhẹ trên đầu khi chờ duyệt. */
function Exclamation() {
  const ref = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (reducedMotion()) return
    ref.current!.position.y = 2.15 + Math.abs(Math.sin(clock.elapsedTime * 2.6)) * 0.14
    ref.current!.rotation.y = Math.sin(clock.elapsedTime * 1.3) * 0.5
  })
  return (
    <group ref={ref} position-y={2.15}>
      <mesh position-y={0.3}>
        <cylinderGeometry args={[0.105, 0.055, 0.42, 16]} />
        <meshBasicMaterial color={STATUS.waiting.color} toneMapped={false} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.075, 16, 12]} />
        <meshBasicMaterial color={STATUS.waiting.color} toneMapped={false} />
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
    map: glowTexture(), color: STATUS.error.color, transparent: true, depthWrite: false, toneMapped: false,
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
          <spriteMaterial ref={aura} map={glow.map} color={STATUS.error.color} transparent depthWrite={false} toneMapped={false} />
        </sprite>
      </group>
    </>
  )
}
const ERROR_ON = new Color(STATUS.error.color)

/** Góc quay ngắn nhất từ a đến b. */
const shortest = (a: number, b: number) => MathUtils.euclideanModulo(b - a + Math.PI, Math.PI * 2) - Math.PI

export function Character({ department, status, offset }: { department: Department; status: Status; offset: number }) {
  const root = useRef<Group>(null)
  const rig = useRef<RigHandle>(null)
  const motion = useRef({ time: offset, travelled: 0, leg: 1, pause: 0, started: false })
  const [current, target] = useMemo(() => [createPose(), createPose()], [])
  const start = spotFor(department, status)

  useFrame((_, frameDelta) => {
    const body = root.current!
    const state = motion.current
    const still = reducedMotion()
    // Tab bị ẩn lâu thì khung đầu tiên có delta rất lớn, chặn lại để không nhảy cóc.
    const delta = still ? 0 : Math.min(frameDelta, MAX_STEP)
    state.time += delta

    let walking = false
    if (status === 'idle' && !still) {
      const goal = CAFE_WALK[state.leg]
      const dx = goal.x - body.position.x
      const dz = goal.z - body.position.z
      const distance = Math.hypot(dx, dz)
      if (state.pause > 0) {
        state.pause -= delta
      } else if (distance > 0.02) {
        const heading = Math.atan2(-dx, -dz)
        const gap = shortest(body.rotation.y, heading)
        body.rotation.y += MathUtils.clamp(gap, -4 * delta, 4 * delta)
        // Quay người gần xong mới bước đi, tránh cảnh đi ngang như cua.
        const step = Math.min(distance, WALK_SPEED * delta * MathUtils.clamp(1.3 - Math.abs(gap), 0, 1))
        body.position.x += (dx / distance) * step
        body.position.z += (dz / distance) * step
        state.travelled += step
        walking = step > 0
      } else {
        state.leg = 1 - state.leg
        state.pause = PAUSE
      }
    }

    if (walking) walk(target, state.travelled)
    else settle(target, status, state.time)
    blend(current, target, state.started ? 1 - Math.exp(-14 * delta) : 1)
    state.started = true
    rig.current!.apply(current)
  })

  return (
    <group ref={root} position={[start.x, 0, start.z]} rotation-y={start.heading}>
      <Rig ref={rig} department={department} holding={status === 'waiting'} />
      <mesh position-y={0.02} rotation-x={-Math.PI / 2} material={SHADOW}>
        <planeGeometry args={[0.95, 0.95]} />
      </mesh>
      {status === 'waiting' && <Exclamation />}
      {status === 'error' && <Alarm />}
    </group>
  )
}

/** Bóng tròn dưới chân, rẻ hơn nhiều so với tính bóng đổ thật mỗi khung hình. */
const SHADOW = new MeshBasicMaterial({ map: glowTexture(), color: '#1c0f06', transparent: true, opacity: 0.55, depthWrite: false })
