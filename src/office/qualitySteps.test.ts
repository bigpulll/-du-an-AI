import { expect, it } from 'vitest'
import { firstStep, nextQuality, STEPS } from './qualitySteps'

const run = (fps: number[]) => fps.reduce((state, value) => nextQuality(state.step, state.slow, value), { step: 0, slow: 0 })

it('khựng một hai giây thì giữ nguyên độ nét', () => {
  expect(run([60, 20, 20, 60, 20, 20]).step).toBe(0)
})

it('chậm kéo dài thì giảm từng mức và dừng ở mức thấp nhất', () => {
  expect(run([30, 30, 30]).step).toBe(1)
  expect(run(Array(30).fill(20)).step).toBe(STEPS.length - 1)
})

it('bắt đầu từ mức hợp với màn hình', () => {
  expect([1, 1.25, 1.5, 2].map((ratio) => STEPS[firstStep(ratio)])).toEqual([1, 1.3, 1.75, 1.75])
})
