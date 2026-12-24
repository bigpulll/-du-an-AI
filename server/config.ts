import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { type Price, PRICES, type RealProvider } from './llm/pricing'

export interface Config {
  provider: 'mock' | RealProvider
  apiKey: string | null
  /** Nhà cung cấp đã có key trong khi web đang giả lập, để nhắc lúc khởi động. */
  unusedKeys: RealProvider[]
  model: string
  effort: Effort
  price: Price
  maxOutputTokens: number
  dailyLimitUsd: number
  enforceBudget: boolean
  demoActivity: boolean
  /** Support tự tóm tắt phản hồi mỗi khi có dữ liệu của ngày mới. */
  dailyDigest: boolean
  port: number
}

const KEY_NAME: Record<RealProvider, string> = { anthropic: 'ANTHROPIC_API_KEY', gemini: 'GEMINI_API_KEY' }
/** Flash-Lite có số lượt miễn phí mỗi ngày cao hơn hẳn Flash, mà một mục tiêu qua PM cần nhiều lượt. */
const DEFAULT_MODEL: Record<RealProvider, string> = { anthropic: 'claude-opus-5-6', gemini: 'gemini-3.5-flash-lite' }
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

/**
 * Cấu hình chỉ lấy từ tệp .env, không lấy từ biến môi trường của máy: một API key
 * có sẵn trên máy cho việc khác sẽ không vô tình bị dùng và tính tiền ở đây.
 */
export function readConfig(env: NodeJS.Dict<string>): Config {
  const keyOf = (name: RealProvider) => env[KEY_NAME[name]]?.trim() || null
  const wanted = env.AI_PROVIDER?.trim() || 'mock'
  // auto là giá trị của bản .env.example cũ. Nay có key thôi thì chưa đủ để gọi model thật, phải chọn rõ.
  const provider = wanted === 'auto' ? 'mock' : (wanted as Config['provider'])
  if (provider !== 'mock' && !REAL.includes(provider)) {
    throw new Error(`AI_PROVIDER trong .env phải là mock, anthropic hoặc gemini, đang là "${wanted}".`)
  }
  const apiKey = provider === 'mock' ? null : keyOf(provider)
  if (provider !== 'mock' && !apiKey) throw new Error(`AI_PROVIDER là ${provider} nhưng .env chưa có ${KEY_NAME[provider]}.`)

  const model = env.AI_MODEL?.trim() || DEFAULT_MODEL[provider === 'mock' ? 'anthropic' : provider]
  const owner = REAL.find((name) => model in PRICES[name])
  if (provider !== 'mock' && owner && owner !== provider) {
    throw new Error(`AI_MODEL là ${model} nhưng AI_PROVIDER là ${provider}. Hãy để trống AI_MODEL để dùng ${DEFAULT_MODEL[provider]}.`)
  }
  const effort = (env.AI_EFFORT?.trim() || 'medium') as Effort
  if (!EFFORTS.includes(effort)) throw new Error(`AI_EFFORT trong .env phải là một trong: ${EFFORTS.join(', ')}.`)

  const known = owner && PRICES[owner][model]
  if (!known && !(env.AI_PRICE_INPUT && env.AI_PRICE_OUTPUT)) {
    throw new Error(`Chưa có giá của model "${model}" nên không giữ được hạn mức. Hãy điền AI_PRICE_INPUT và AI_PRICE_OUTPUT (USD cho 1 triệu token) trong .env.`)
  }
  const input = positive(env, 'AI_PRICE_INPUT', known?.input ?? 0)
  const output = positive(env, 'AI_PRICE_OUTPUT', known?.output ?? 0)

  return {
    provider,
    apiKey,
    unusedKeys: provider === 'mock' ? REAL.filter(keyOf) : [],
    model,
    effort,
    price: { input, output },
    maxOutputTokens: Math.floor(positive(env, 'AI_MAX_OUTPUT_TOKENS', 6000)),
    dailyLimitUsd: positive(env, 'DAILY_LIMIT_USD', 1),
    enforceBudget: provider !== 'mock' || env.MOCK_ENFORCE_LIMIT === 'true',
    demoActivity: provider === 'mock' && env.MOCK_ACTIVITY !== 'false',
    dailyDigest: env.SUPPORT_DAILY_SUMMARY?.trim() !== 'false',
    port: Math.floor(positive(env, 'PORT', 8787)),
  }
}

export const loadEnvFile = (path: string) => (existsSync(path) ? parseEnv(readFileSync(path, 'utf8')) : {})
