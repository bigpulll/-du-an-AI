import { describe, expect, it } from 'vitest'
import type { AgentStatus } from '../../shared/types'
import { BODY, createPose, reach, settle, stand, walk } from './pose'

/** Vị trí bàn tay so với hông, tính ngược từ góc khớp. */
function hand(arm: { swing: number; elbow: number }, lean: number) {
  const upper = arm.swing - lean
  const lower = upper + arm.elbow
  return {
    forward: Math.sin(lean) * BODY.shoulderY + Math.sin(upper) * BODY.upperArm + Math.sin(lower) * BODY.foreArm,
    up: Math.cos(lean) * BODY.shoulderY - Math.cos(upper) * BODY.upperArm - Math.cos(lower) * BODY.foreArm,
  }
}

describe('tư thế nhân vật', () => {
  it('bàn tay chạm đúng điểm cần với', () => {
    for (const [forward, up, lean] of [[0.45, 0.25, 0.14], [0.3, 0.7, 0.3], [0.2, 0.1, 0]]) {
      const arm = { swing: 0, yaw: 0, roll: 0, elbow: 0 }
      reach(arm, forward, up, lean)
      expect(hand(arm, lean).forward).toBeCloseTo(forward, 5)
      expect(hand(arm, lean).up).toBeCloseTo(up, 5)
    }
  })

  it('bàn chân không lún xuống sàn ở mọi trạng thái và khi đi', () => {
    const pose = createPose()
    const lowest = () => Math.min(...[pose.legL, pose.legR].map((leg) =>
      pose.hipY - Math.cos(leg.hip) * BODY.thigh - Math.cos(leg.hip + leg.knee) * BODY.shin))
    let low = Infinity
    for (let t = 0; t < 20; t += 0.05) {
      for (const status of ['working', 'idle', 'meeting', 'waiting', 'error'] as AgentStatus[]) {
        settle(pose, status, t)
        low = Math.min(low, lowest())
      }
      walk(pose, t)
      low = Math.min(low, lowest())
      stand(pose, t)
      low = Math.min(low, lowest())
    }
    expect(low).toBeGreaterThan(-0.03)
  })

  it('chờ việc thì tay để yên, đang làm thì tay gõ phím', () => {
    const travel = (status: AgentStatus) => {
      const pose = createPose()
      const heights = Array.from({ length: 200 }, (_, i) => {
        settle(pose, status, i / 60)
        return hand(pose.armL, pose.lean).up
      })
      return Math.max(...heights) - Math.min(...heights)
    }
    expect(travel('idle')).toBeLessThan(0.005)
    expect(travel('working')).toBeGreaterThan(0.03)
  })
})
