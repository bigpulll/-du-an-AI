import type { Store } from '../store'
import { vnDay } from '../time'
import { maskPatterns } from '../insight/privacy'
import { costOf, type Price } from './pricing'
import { type ModelProvider, type ModelReply, type ModelRequest, ProviderError } from './types'

/** Không chờ lâu hơn mức này, dù nhà cung cấp dặn lâu hơn. */
const MAX_WAIT_MS = 65_000
const RETRY_DELAYS = [2000, 8000]
/** Gói miễn phí giới hạn số lượt mỗi phút, mà nhiều agent chạy cùng lúc. Đợi qua phút sau vẫn hơn là báo lỗi. */
const RATE_LIMIT_DELAYS = [2000, 8000, 20_000, 40_000, 60_000]

export const missingKeyMessage = (key: string) => `Chưa có ${key} trong tệp .env nên agent chưa làm việc được. Điền key rồi tắt và chạy lại web.`

export class BudgetError extends Error {}

export interface GatewayOptions {
  price: Price
  dailyLimitUsd: number
  /** Tên biến API key còn thiếu trong .env. Còn thiếu thì không gọi model. */
  missingKey?: string | null
  /** Thời gian chờ trước mỗi lần thử lại, mili giây. */
  retryDelays?: number[]
  /** Ẩn thông tin cá nhân. Mặc định chỉ lọc theo khuôn mẫu, không biết tên người chơi. */
  mask?: (text: string) => string
}

/** Cửa duy nhất để gọi model: giữ tiền trước, gọi, rồi ghi token và chi phí thật. */
export class Gateway {
  /** Số lần gọi chưa xong, và những việc đang đợi một lần gọi xong để có tiền gọi tiếp. */
  private inFlight = 0
  private waiting: (() => void)[] = []

  constructor(private readonly store: Store, readonly provider: ModelProvider, readonly options: GatewayOptions) {}

  /**
   * Ẩn thông tin cá nhân trong mọi thứ backend gửi đi. turns.raw là lời của chính model, phải gửi lại y nguyên,
   * và chỉ được viết ra từ nội dung đã ẩn.
   */
  private hidden(request: ModelRequest): ModelRequest {
    const mask = this.options.mask ?? maskPatterns
    return {
      ...request,
      system: mask(request.system),
      prompt: mask(request.prompt),
      turns: request.turns.map((turn) => ({ ...turn, results: turn.results.map((result) => ({ ...result, text: mask(result.text) })) })),
    }
  }

  async call(original: ModelRequest): Promise<ModelReply> {
    if (this.options.missingKey) throw new ProviderError(missingKeyMessage(this.options.missingKey), { maybeBilled: false, retryable: false })
    const request = this.hidden(original)
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.once(request)
      } catch (error) {
        if (!(error instanceof ProviderError) || !error.options.retryable) throw error
        const delay = (this.options.retryDelays ?? (error.options.rateLimited ? RATE_LIMIT_DELAYS : RETRY_DELAYS))[attempt]
        if (delay === undefined) throw error
        await new Promise((resolve) => setTimeout(resolve, Math.max(delay, Math.min(error.options.retryAfterMs ?? 0, MAX_WAIT_MS))))
      }
    }
  }

  private async once(request: ModelRequest): Promise<ModelReply> {
    const { provider } = this
    const { price } = this.options
    const worstCase = costOf(price, provider.maxInputTokens(request), request.maxOutputTokens)
    let callId = this.reserve(request, worstCase)
    while (callId === null) {
      await new Promise<void>((resolve) => this.waiting.push(resolve))
      callId = this.reserve(request, worstCase)
    }
    this.inFlight++
    try {
      return await this.send(request, callId, worstCase)
    } finally {
      this.inFlight--
      for (const wake of this.waiting.splice(0)) wake()
    }
  }

  private async send(request: ModelRequest, callId: number, worstCase: number): Promise<ModelReply> {
    const { provider, store } = this
    const { price } = this.options
    let reply: ModelReply
    try {
      reply = await provider.call(request)
    } catch (error) {
      // Không chắc đã bị tính tiền hay chưa thì tính mức tối đa, để không bao giờ vượt hạn mức.
      const maybeBilled = !(error instanceof ProviderError) || error.options.maybeBilled
      store.settleCall(callId, {
        status: maybeBilled ? 'unknown' : 'error',
        model: provider.model,
        inputTokens: 0,
        outputTokens: 0,
        costUsd: maybeBilled ? worstCase : 0,
      })
      throw error
    }

    store.settleCall(callId, {
      status: 'ok',
      model: reply.model,
      inputTokens: reply.inputTokens,
      outputTokens: reply.outputTokens,
      costUsd: costOf(price, reply.inputTokens, reply.outputTokens),
    })
    store.log('call', `Gọi ${provider.name}: ${reply.inputTokens} token vào, ${reply.outputTokens} token ra`, request.agentId, request.taskId)
    return reply
  }

  /**
   * Kiểm tra và giữ tiền trong cùng một giao dịch, nên các agent gọi cùng lúc không thể vượt hạn mức.
   * null: tiền còn đủ nhưng đang được giữ cho lần gọi khác. Lần đó thường tốn ít hơn mức giữ, nên hãy đợi nó xong.
   */
  private reserve(request: ModelRequest, worstCase: number): number | null {
    const { store, provider, options } = this
    return store.transaction(() => {
      const { spent, reserved } = store.spentOn(vnDay(store.now()))
      if (spent + reserved + worstCase > options.dailyLimitUsd) {
        if (this.inFlight > 0 && spent + worstCase <= options.dailyLimitUsd) return null
        throw new BudgetError('Lần gọi này có thể vượt ngân sách hôm nay nên đã dừng.')
      }
      return store.reserveCall({ agentId: request.agentId, taskId: request.taskId, provider: provider.name, model: provider.model, costUsd: worstCase })
    })
  }
}
