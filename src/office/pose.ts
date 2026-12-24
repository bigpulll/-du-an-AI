import type { AgentStatus } from '../../shared/types'

/** Kích thước xương, mét. */
export const BODY = {
  thigh: 0.36, shin: 0.45, upperArm: 0.27, foreArm: 0.31,
  shoulderY: 0.42, shoulderX: 0.225, hipX: 0.095, neckY: 0.5,
}
const STAND = BODY.thigh + BODY.shin
const SEAT = 0.6

interface Arm { swing: number; yaw: number; roll: number; elbow: number }
interface Leg { hip: number; knee: number }

/** Góc các khớp, radian. Góc dương quanh trục ngang là đưa về phía trước. */
export interface Pose {
  hipY: number
  lean: number
  sway: number
  twist: number
  nod: number
  turn: number
  tilt: number
  armL: Arm
  armR: Arm
  legL: Leg
  legR: Leg
}

export const createPose = (): Pose => ({
  hipY: STAND, lean: 0, sway: 0, twist: 0, nod: 0, turn: 0, tilt: 0,
  armL: { swing: 0, yaw: 0, roll: 0, elbow: 0 },
  armR: { swing: 0, yaw: 0, roll: 0, elbow: 0 },
  legL: { hip: 0, knee: 0 },
  legR: { hip: 0, knee: 0 },
})

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

/**
 * Đặt bàn tay tới một điểm so với hông (forward: phía trước, up: phía trên)
 * bằng cách giải tam giác bắp tay và cẳng tay.
 */
export function reach(arm: Arm, forward: number, up: number, lean: number) {
  const { upperArm: a, foreArm: b, shoulderY } = BODY
  const f = forward - Math.sin(lean) * shoulderY
  const u = up - Math.cos(lean) * shoulderY
  const d = clamp(Math.hypot(f, u), Math.abs(a - b) + 0.01, a + b - 0.005)
  const inner = Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1))
  const lift = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1))
  arm.elbow = Math.PI - inner
  arm.swing = Math.atan2(f, -u) - lift + lean
}

function sit(p: Pose) {
  p.hipY = SEAT
  p.legL.hip = p.legR.hip = 1.3
  p.legL.knee = p.legR.knee = -1.3
}

function stand(p: Pose, t: number) {
  p.hipY = STAND
  p.lean = 0.02
  p.sway = Math.sin(t * 1.1) * 0.025
  p.twist = 0
  p.legL.hip = p.legR.hip = 0
  p.legL.knee = p.legR.knee = 0
  p.armL.swing = Math.sin(t * 1.1) * 0.04
  p.armR.swing = -p.armL.swing
  p.armL.elbow = p.armR.elbow = 0.22
  p.armL.yaw = p.armR.yaw = 0
  p.armL.roll = -0.1
  p.armR.roll = 0.1
  p.nod = 0
  p.turn = 0
  p.tilt = 0
}

/** Gõ theo từng nhịp, thỉnh thoảng dừng lại đọc màn hình. */
export const isTyping = (t: number) => (t % 5.2) < 4.2

function working(p: Pose, t: number) {
  sit(p)
  const typing = isTyping(t)
  p.lean = 0.14
  p.sway = p.twist = p.tilt = 0
  p.nod = typing ? 0.14 + Math.sin(t * 2.1) * 0.03 : 0.02
  p.turn = typing ? Math.sin(t * 0.9) * 0.06 : 0.12
  const key = (speed: number, phase: number) => (typing ? Math.max(0, Math.sin(t * speed + phase)) * 0.05 : 0)
  reach(p.armL, 0.51 + Math.sin(t * 3.1) * 0.012, 0.235 + key(19, 0), p.lean)
  reach(p.armR, 0.51 + Math.cos(t * 2.7) * 0.012, 0.235 + key(17, 2.4), p.lean)
  p.armL.yaw = -0.2 + Math.sin(t * 2.3) * 0.05
  p.armR.yaw = 0.2 + Math.sin(t * 2.9) * 0.05
  p.armL.roll = p.armR.roll = 0
}

function meeting(p: Pose, t: number) {
  sit(p)
  // Nói vài giây rồi ngồi nghe vài giây.
  const talk = clamp(Math.sin(t * 0.7) * 3 + 0.8, 0, 1)
  p.lean = 0.06 + talk * 0.05
  p.sway = Math.sin(t * 0.8) * 0.02
  p.twist = Math.sin(t * 0.5) * 0.12
  p.turn = Math.sin(t * 0.6) * 0.4
  p.nod = 0.05 + (1 - talk) * Math.max(0, Math.sin(t * 4)) * 0.12
  p.tilt = 0
  reach(p.armL, 0.42, 0.24, p.lean)
  p.armL.yaw = -0.35
  reach(p.armR, 0.42 + talk * Math.sin(t * 3.3) * 0.05, 0.24 + talk * (0.17 + Math.sin(t * 4.1) * 0.07), p.lean)
  p.armR.yaw = 0.3 - talk * (0.45 + Math.sin(t * 2.6) * 0.25)
  p.armL.roll = p.armR.roll = 0
}

function waiting(p: Pose, t: number) {
  stand(p, t)
  // Cầm tờ trình phía trước, nhịp chân và nhìn quanh.
  reach(p.armR, 0.33, 0.24 + Math.sin(t * 1.6) * 0.01, p.lean)
  p.armR.yaw = 0.35
  p.armR.roll = 0
  p.turn = Math.sin(t * 0.7) * 0.35
  p.nod = 0.06
  const tap = Math.max(0, Math.sin(t * 6)) * 0.1
  p.legL.hip = tap
  p.legL.knee = -tap * 1.6
}

function error(p: Pose, t: number) {
  sit(p)
  p.lean = 0.3 + Math.sin(t * 1.4) * 0.03
  p.sway = Math.sin(t * 2.2) * 0.03
  p.twist = 0
  p.nod = 0.28
  p.turn = Math.sin(t * 3) * 0.16
  p.tilt = Math.sin(t * 2.2) * 0.05
  // Hai tay ôm hai bên đầu, khuỷu tay đưa ra ngoài.
  const headUp = Math.cos(p.lean) * 0.74
  const headForward = Math.sin(p.lean) * 0.74 + 0.08
  reach(p.armL, headForward, headUp, p.lean)
  reach(p.armR, headForward, headUp, p.lean)
  p.armL.yaw = 0.55
  p.armR.yaw = -0.55
  p.armL.roll = p.armR.roll = 0
}

/** Quãng đường đi được sau một chu kỳ hai bước chân. */
export const STRIDE = 1.3

/** Dáng đi; travelled là quãng đường đã đi để bước chân khớp với tốc độ. */
export function walk(p: Pose, travelled: number) {
  const phase = (travelled / STRIDE) * Math.PI * 2
  const s = Math.sin(phase)
  const c = Math.cos(phase)
  p.hipY = STAND - 0.055 * s * s
  p.lean = 0.06
  p.sway = c * 0.03
  p.twist = s * 0.1
  p.nod = 0
  p.turn = -s * 0.06
  p.tilt = 0
  p.legL.hip = 0.46 * s
  p.legR.hip = -0.46 * s
  p.legL.knee = -0.12 - 0.8 * Math.max(0, c)
  p.legR.knee = -0.12 - 0.8 * Math.max(0, -c)
  p.armL.swing = -0.55 * s
  p.armR.swing = 0.55 * s
  p.armL.elbow = 0.4 - 0.2 * s
  p.armR.elbow = 0.4 + 0.2 * s
  p.armL.yaw = p.armR.yaw = 0
  p.armL.roll = -0.1
  p.armR.roll = 0.1
}

const STILL: Record<AgentStatus, (p: Pose, t: number) => void> = { working, idle: stand, meeting, waiting, error }

/** Tư thế khi đã đến chỗ, theo trạng thái. */
export function settle(p: Pose, status: AgentStatus, t: number) {
  STILL[status](p, t)
}

/** Kéo tư thế hiện tại dần về tư thế đích để chuyển động không bị giật. */
export function blend(from: Pose, to: Pose, amount: number) {
  const mix = <T extends object>(a: T, b: T) => {
    for (const key in a) {
      const value = a[key]
      if (typeof value === 'number') (a as Record<string, number>)[key] = value + ((b[key] as number) - value) * amount
      else mix(value as object, b[key] as object)
    }
  }
  mix(from, to)
}
