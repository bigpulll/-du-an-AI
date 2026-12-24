import { describe, expect, it } from 'vitest'
import { createSnapshot, step } from './simulation'

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
}

describe('mô phỏng trạng thái', () => {
  it('giữ dữ liệu nhất quán qua nhiều lượt', () => {
    const seen = new Set<string>()
    for (let seed = 1; seed <= 20; seed++) {
      const random = seeded(seed)
      let s = createSnapshot()
      let alone = 0
      for (let i = 0; i < 300; i++) {
        const before = s
        s = step(s, random)
        const changed = s.agents.filter((a, k) => a.status !== before.agents[k].status)
        expect(changed).toHaveLength(1)
        expect(s.agents.filter((a) => a.status === 'loi').length).toBeLessThanOrEqual(1)

        for (const a of s.agents) {
          seen.add(a.status)
          const active = s.tasks.filter((t) => t.agentId === a.id && t.state === 'dang-lam')
          expect(active.length).toBeLessThanOrEqual(1)
          if (a.status === 'dang-lam') expect(active[0]?.title).toBe(a.activity)
          if (a.status === 'ranh') expect(active).toHaveLength(0)
          expect(s.tasks.filter((t) => t.agentId === a.id && t.state === 'cho').length).toBeGreaterThanOrEqual(2)
        }
        expect(new Set(s.tasks.map((t) => t.id)).size).toBe(s.tasks.length)
        expect(s.tasks.length).toBeLessThan(25)

        alone = s.agents.filter((a) => a.status === 'hop').length === 1 ? alone + 1 : 0
        expect(alone).toBeLessThanOrEqual(3)
        expect(s.meeting !== null).toBe(s.agents.some((a) => a.status === 'hop'))
      }
    }
    expect(seen).toEqual(new Set(['ranh', 'dang-lam', 'hop', 'loi']))
  })
})
