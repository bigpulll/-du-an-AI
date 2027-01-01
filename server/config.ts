import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import type { OrderLimits } from '../shared/types'
import { ORDER_LIMITS } from './llm/gateway'
import { type Price, PRICES, type RealProvider } from './llm/pricing'

export interface Config {
  provider: RealProvider
  /** null khi .env chưa có key. Web vẫn mở để hướng dẫn cách đặt. */
  apiKey: string | null
  keyName: string
  /** Model của các agent chỉ đọc. */
  model: string
  effort: Effort
  price: Price
  maxOutputTokens: number
  /** Model của Quản lý và các agent tạo file. */
  strong: { model: string; price: Price; maxOutputTokens: number }
  dailyLimitUsd: number
  orderLimits: OrderLimits
  /** Support tự tóm tắt phản hồi mỗi khi có dữ liệu của ngày mới. */
  dailyDigest: boolean
  port: number
}

const KEY_NAME: Record<RealProvider, string> = { anthropic: 'ANTHROPIC_API_KEY', gemini: 'GEMINI_API_KEY', openai: 'OPENAI_API_KEY' }
/** Flash-Lite có số lượt miễn phí mỗi ngày cao hơn hẳn Flash, mà một lệnh qua Quản lý cần nhiều lượt. */
const DEFAULT_MODEL: Record<RealProvider, string> = { anthropic: 'claude-haiku-5-5', gemini: 'gemini-3.5-flash-lite', openai: 'gpt-6-luna' }
/** Gemini giữ Flash-Lite: gói miễn phí của Flash chỉ đủ khoảng một lệnh mỗi ngày. */
const STRONG_MODEL: Record<RealProvider, string> = { anthropic: 'claude-sonnet-5-6', gemini: 'gemini-3.5-flash-lite', openai: 'gpt-6.2-sol' }
/** Giá trị của các bản .env cũ, khi web còn chế độ giả lập. */
const RETIRED = ['mock', 'auto']
const REAL = Object.keys(KEY_NAME) as RealProvider[]

const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const
export type Effort = (typeof EFFORTS)[number]

function positive(env: NodeJS.Dict<string>, name: string, fallback: number): number {
  const raw = env[name]?.trim()
  if (!raw) return fallback
  const value = Number(raw)
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${name} trong .env phải là số lớn hơn 0, đang là "${raw}".`)
  return value
}

/** tier: phần đuôi của tên biến, trống hoặc _STRONG. */
function readModel(env: NodeJS.Dict<string>, provider: RealProvider, tier: '' | '_STRONG', fallback: string): { model: string; price: Price } {
  const name = `AI_MODEL${tier}`
  const model = env[name]?.trim() || fallback
  const owner = REAL.find((other) => model in PRICES[other])
  if (owner && owner !== provider) throw new Error(`${name} là ${model} nhưng AI_PROVIDER là ${provider}. Hãy để trống ${name} để dùng ${fallback}.`)
  const known = owner && PRICES[owner][model]
  const [input, output] = [`AI_PRICE${tier}_INPUT`, `AI_PRICE${tier}_OUTPUT`] as const
  if (!known && !(env[input] && env[output])) {
    throw new Error(`Chưa có giá của model "${model}" nên không giữ được hạn mức. Hãy điền ${input} và ${output} (USD cho 1 triệu token) trong .env.`)
  }
  return { model, price: { input: positive(env, input, known?.input ?? 0), output: positive(env, output, known?.output ?? 0) } }
}

/**
 * Cấu hình chỉ lấy từ tệp .env, không lấy từ biến môi trường của máy: một API key
 * có sẵn trên máy cho việc khác sẽ không vô tình bị dùng và tính tiền ở đây.
 */
export function readConfig(env: NodeJS.Dict<string>): Config {
  const wanted = env.AI_PROVIDER?.trim() || 'gemini'
  const provider = (RETIRED.includes(wanted) ? 'gemini' : wanted) as RealProvider
  if (!REAL.includes(provider)) throw new Error(`AI_PROVIDER trong .env phải là gemini, anthropic hoặc openai, đang là "${wanted}".`)

  const effort = (env.AI_EFFORT?.trim() || 'medium') as Effort
  if (!EFFORTS.includes(effort)) throw new Error(`AI_EFFORT trong .env phải là một trong: ${EFFORTS.join(', ')}.`)

  const basic = readModel(env, provider, '', DEFAULT_MODEL[provider])
  // Đặt AI_MODEL đắt hơn mức mạnh mặc định thì nhóm tạo file không được dùng model kém hơn.
  const usual = STRONG_MODEL[provider]
  const strong = !env.AI_MODEL_STRONG?.trim() && basic.price.output > PRICES[provider][usual]!.output ? basic : readModel(env, provider, '_STRONG', usual)

  return {
    provider,
    apiKey: env[KEY_NAME[provider]]?.trim() || null,
    keyName: KEY_NAME[provider],
    ...basic,
    effort,
    strong: { ...strong, maxOutputTokens: Math.floor(positive(env, 'AI_MAX_OUTPUT_TOKENS_STRONG', 16_000)) },
    maxOutputTokens: Math.floor(positive(env, 'AI_MAX_OUTPUT_TOKENS', 6000)),
    dailyLimitUsd: positive(env, 'DAILY_LIMIT_USD', 1),
    orderLimits: {
      tasks: Math.max(1, Math.floor(positive(env, 'ORDER_MAX_TASKS', ORDER_LIMITS.tasks))),
      calls: Math.max(2, Math.floor(positive(env, 'ORDER_MAX_CALLS', ORDER_LIMITS.calls))),
      usd: positive(env, 'ORDER_LIMIT_USD', ORDER_LIMITS.usd),
    },
    dailyDigest: env.SUPPORT_DAILY_SUMMARY?.trim() !== 'false',
    port: Math.floor(positive(env, 'PORT', 8787)),
  }
}

export const loadEnvFile = (path: string) => (existsSync(path) ? parseEnv(readFileSync(path, 'utf8')) : {})
