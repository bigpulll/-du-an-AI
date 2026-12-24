import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { firstStep, nextQuality, STEPS } from './qualitySteps'

/** Máy vẽ chậm thì giảm dần độ nét. Không tự tăng lại, để hình khỏi lúc nét lúc mờ. */
export function Quality() {
  const setDpr = useThree((state) => state.setDpr)
  const state = useRef({ step: firstStep(devicePixelRatio), slow: 0, frames: 0, since: 0 })

  const apply = (step: number) => setDpr(Math.min(devicePixelRatio, STEPS[step]))
  useEffect(() => apply(state.current.step), [])

  useFrame(() => {
    const now = performance.now()
    const s = state.current
    s.frames++
    if (!s.since || now - s.since > 3000) {
      // Vừa mở trang, vừa quay lại tab hoặc vừa đóng hộp thoại: bắt đầu đếm lại.
      Object.assign(s, { since: now, frames: 0, slow: 0 })
      return
    }
    if (now - s.since < 1000) return
    const next = nextQuality(s.step, s.slow, (s.frames * 1000) / (now - s.since))
    if (next.step !== s.step) apply(next.step)
    Object.assign(s, next, { since: now, frames: 0 })
  })
  return null
}
