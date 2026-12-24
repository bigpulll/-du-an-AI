import { expect, it } from 'vitest'
import { summarize } from './fps'

it('tính FPS trung bình theo thời gian và tách riêng các khung hình chậm nhất', () => {
  const samples = Array.from({ length: 200 }, (_, i) => ({ frame: i < 2 ? 100 : 10, cpu: 3 }))
  const { average, slowest, cpu } = summarize(samples)
  expect(average).toBeCloseTo(200_000 / (198 * 10 + 200))
  expect(slowest).toBeCloseTo(10)
  expect(cpu).toBe(3)
})

it('không có khung hình nào thì trả về 0', () => {
  expect(summarize([])).toEqual({ average: 0, slowest: 0, cpu: 0 })
})
