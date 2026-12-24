import { z } from 'zod'

const amount = z.number().min(0).max(1_000_000_000)

export const EconomyInput = z.object({
  days: z.number().int().min(1).max(365).describe('Số ngày thật cần mô phỏng, 1 đến 365'),
  startingGold: amount.describe('Vàng ban đầu của người chơi mới'),
  players: z.array(z.object({
    name: z.string().min(1).max(60).describe('Tên nhóm người chơi'),
    sessionsPerDay: z.number().min(0).max(100).describe('Số phiên chơi mỗi ngày thật'),
    goldPerSession: amount.describe('Vàng lãi trung bình mỗi phiên, đã trừ nguyên liệu'),
  })).min(1).max(6).describe('Các nhóm người chơi, 1 đến 6 nhóm'),
  items: z.array(z.object({
    name: z.string().min(1).max(60).describe('Tên món'),
    price: z.number().min(1).max(1_000_000_000).describe('Giá lần mua đầu, từ 1 trở lên'),
    growthPercent: z.number().min(0).max(1000).describe('Mỗi lần mua sau đắt hơn bao nhiêu phần trăm, 0 nếu giá không đổi'),
    maxPurchases: z.number().int().min(1).max(1000).describe('Số lần mua tối đa trong cả kỳ, 1 đến 1000'),
  })).max(12).describe('Các món tiêu vàng, xếp theo thứ tự người chơi muốn mua. Tối đa 12 món'),
})
export type EconomyInput = z.infer<typeof EconomyInput>

const format = (value: number) => Math.round(value).toLocaleString('vi-VN')

/**
 * Mô phỏng từng ngày, không ngẫu nhiên: nhận vàng của ngày, rồi mua lần lượt theo thứ tự ưu tiên.
 * Người chơi để dành cho món đứng trước, không mua món sau khi chưa đủ tiền cho món trước.
 */
export function simulateEconomy(input: EconomyInput) {
  return input.players.map((player) => {
    const daily = player.sessionsPerDay * player.goldPerSession
    const bought = input.items.map((item) => ({ name: item.name, count: 0, firstDay: null as number | null, nextPrice: item.price }))
    let gold = input.startingGold
    let spent = 0
    let idleFrom: number | null = null
    for (let day = 1; day <= input.days; day++) {
      gold += daily
      for (const [index, item] of input.items.entries()) {
        const state = bought[index]!
        while (state.count < item.maxPurchases && gold >= state.nextPrice) {
          gold -= state.nextPrice
          spent += state.nextPrice
          state.count++
          state.firstDay ??= day
          state.nextPrice = Math.round(state.nextPrice * (1 + item.growthPercent / 100))
        }
        if (state.count < item.maxPurchases) break
      }
      if (idleFrom === null && bought.every((state, index) => state.count >= input.items[index]!.maxPurchases)) idleFrom = day
    }
    const earned = input.startingGold + daily * input.days
    return { name: player.name, daily, earned, spent, left: gold, bought, idleFrom }
  })
}

export function economyReport(input: EconomyInput): string {
  const lines = [`Mô phỏng ${input.days} ngày, bắt đầu với ${format(input.startingGold)} vàng.`]
  for (const player of simulateEconomy(input)) {
    const share = player.earned > 0 ? Math.round((player.spent / player.earned) * 100) : 0
    lines.push('', `${player.name}: kiếm ${format(player.daily)} vàng/ngày, tiêu ${share}% số vàng có được, còn dư ${format(player.left)} vàng.`)
    for (const item of player.bought) {
      lines.push(item.firstDay === null
        ? `- ${item.name}: chưa mua được, giá ${format(item.nextPrice)} vàng`
        : `- ${item.name}: mua lần đầu ngày ${item.firstDay}, tổng ${item.count} lần`)
    }
    if (player.idleFrom !== null && player.idleFrom < input.days) lines.push(`- Mua hết mọi món từ ngày ${player.idleFrom}, sau đó vàng chỉ tích lại`)
  }
  return lines.join('\n')
}
