import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { type Price, PRICES } from './llm/pricing'

export interface Config {
  provider: 'mock' | 'anthropic'
  apiKey: string | null
  model: string
  effort: Effort
  price: Price
  maxOutputTokens: number
  dailyLimitUsd: number
  enforceBudget: boolean
  demoActivity: boolean
  port: number
}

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
  const apiKey = env.ANTHROPIC_API_KEY?.trim() || null
  const wanted = env.AI_PROVIDER?.trim() || 'auto'
  if (!['auto', 'mock', 'anthropic'].includes(wanted)) {
    throw new Error(`AI_PROVIDER trong .env phải là auto, mock hoặc anthropic, đang là "${wanted}".`)
  }
  if (wanted === 'anthropic' && !apiKey) throw new Error('AI_PROVIDER là anthropic nhưng .env chưa có ANTHROPIC_API_KEY.')
  const provider = wanted === 'mock' || !apiKey ? 'mock' : 'anthropic'

  const model = env.AI_MODEL?.trim() || 'claude-opus-5-6'
  const effort = (env.AI_EFFORT?.trim() || 'medium') as Effort
  if (!EFFORTS.includes(effort)) throw new Error(`AI_EFFORT trong .env phải là một trong: ${EFFORTS.join(', ')}.`)

  const known = PRICES[model]
  if (!known && !(env.AI_PRICE_INPUT && env.AI_PRICE_OUTPUT)) {
    throw new Error(`Chưa có giá của model "${model}" nên không giữ được hạn mức. Hãy điền AI_PRICE_INPUT và AI_PRICE_OUTPUT (USD cho 1 triệu token) trong .env.`)
  }
  const input = positive(env, 'AI_PRICE_INPUT', known?.input ?? 0)
  const output = positive(env, 'AI_PRICE_OUTPUT', known?.output ?? 0)

  return {
    provider,
    apiKey,
    model,
    effort,
    price: { input, output },
    maxOutputTokens: Math.floor(positive(env, 'AI_MAX_OUTPUT_TOKENS', 6000)),
    dailyLimitUsd: positive(env, 'DAILY_LIMIT_USD', 1),
    enforceBudget: provider !== 'mock' || env.MOCK_ENFORCE_LIMIT === 'true',
    demoActivity: provider === 'mock' && env.MOCK_ACTIVITY !== 'false',
    port: Math.floor(positive(env, 'PORT', 8787)),
  }
}

export const loadEnvFile = (path: string) => (existsSync(path) ? parseEnv(readFileSync(path, 'utf8')) : {})
