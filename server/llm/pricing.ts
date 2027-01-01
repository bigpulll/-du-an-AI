/** USD cho 1 triệu token. */
export interface Price { input: number; output: number }
export type RealProvider = 'anthropic' | 'gemini' | 'openai'

export const PRICES: Record<RealProvider, Record<string, Price>> = {
  /** Nguồn: https://platform.claude.com/docs/en/about-claude/pricing, xem ngày 2026-12-24. */
  anthropic: {
    'claude-opus-5-6': { input: 4, output: 20 },
    'claude-sonnet-5-6': { input: 2, output: 10 },
    // Giá cho prompt tới 100.000 token. Đầu vào ở đây bị giới hạn thấp hơn nhiều.
    'claude-haiku-5-5': { input: 0.1, output: 0.5 },
  },
  /**
   * Giá của gói trả phí, đã gồm token suy nghĩ. Cả ba model đều có gói miễn phí, nhưng API không
   * cho biết key thuộc gói nào, nên luôn tính như trả phí để hạn mức không bao giờ bị thiếu.
   * Nguồn: https://aistudio.google.com/docs/pricing, xem ngày 2026-12-24.
   */
  gemini: {
    'gemini-3.5-flash-lite': { input: 0.3, output: 2.5 },
    'gemini-3.1-flash-lite': { input: 0.25, output: 1.5 },
    // Giá từ 2027-01-01. Trước ngày đó Google thu một nửa.
    'gemini-3.8-flash': { input: 1.5, output: 7.5 },
  },
  /**
   * Giá Standard cho yêu cầu tới 272.000 token, đã gồm token suy nghĩ.
   * Nguồn: https://developers.openai.com/api/docs/pricing, xem ngày 2027-01-02.
   */
  openai: {
    'gpt-6.1-terra': { input: 1, output: 5 },
    'gpt-6-luna': { input: 0.1, output: 0.5 },
    'gpt-6.2-sol': { input: 2, output: 10 },
    'gpt-6.3-astra': { input: 8, output: 40 },
  },
}

export const costOf = (price: Price, inputTokens: number, outputTokens: number) =>
  (inputTokens * price.input + outputTokens * price.output) / 1_000_000
