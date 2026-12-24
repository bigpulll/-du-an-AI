/** USD cho 1 triệu token. */
export interface Price { input: number; output: number }

/** Nguồn: https://platform.claude.com/docs/en/about-claude/pricing, xem ngày 2026-12-24. */
export const PRICES: Record<string, Price> = {
  'claude-opus-5-6': { input: 4, output: 20 },
  'claude-sonnet-5-6': { input: 2, output: 10 },
  // Giá cho prompt tới 100.000 token. Đầu vào ở đây bị giới hạn thấp hơn nhiều.
  'claude-haiku-5-5': { input: 0.1, output: 0.5 },
}

export const costOf = (price: Price, inputTokens: number, outputTokens: number) =>
  (inputTokens * price.input + outputTokens * price.output) / 1_000_000
