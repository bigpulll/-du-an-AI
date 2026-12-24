import { fileURLToPath } from 'node:url'
import { createApp } from './app'
import { type Config, loadEnvFile, readConfig } from './config'
import { openDb } from './db'
import { AnthropicProvider } from './llm/anthropic'
import { Gateway } from './llm/gateway'
import { GeminiProvider } from './llm/gemini'
import { MockProvider } from './llm/mock'
import type { ModelProvider } from './llm/types'
import { Dataset } from './insight/dataset'
import { FileTools } from './mcp/client'
import { AgentFiles } from './agents'
import { Runner } from './runner'
import { seedDemo, startSimulator } from './simulator'
import { Store } from './store'

/** Đủ để agent ở phòng xa nhất đi tới phòng họp trong Văn phòng 3D. */
const BRIEFING_MS = 15_000

const root = (path: string) => fileURLToPath(new URL(`../${path}`, import.meta.url))

function createProvider(config: Config): ModelProvider {
  if (config.provider === 'anthropic') return new AnthropicProvider(config.apiKey!, config.model, config.effort)
  if (config.provider === 'gemini') return new GeminiProvider(config.apiKey!, config.model, config.effort)
  return new MockProvider()
}

async function main() {
  const config = readConfig(loadEnvFile(root('.env')))
  const provider = createProvider(config)

  // Hai tệp riêng để dữ liệu và chi phí giả lập không lẫn với thật.
  const store = new Store(openDb(root(provider.simulated ? 'data/gia-lap.db' : 'data/cong-ty-ai.db')), Date.now, BRIEFING_MS)
  // Trước khi bật MCP server, để thư mục workspace/ luôn có sẵn.
  const dataset = new Dataset(root('workspace/data'))
  const copied = dataset.seed()
  const gateway = new Gateway(store, provider, {
    price: config.price,
    dailyLimitUsd: config.dailyLimitUsd,
    enforceBudget: config.enforceBudget,
    mask: dataset.mask,
  })
  const fileTools = new FileTools(root('workspace'))
  const runner = new Runner(store, gateway, config.maxOutputTokens, new AgentFiles(), fileTools, dataset)
  const { app, watching } = createApp({ store, runner, gateway, webRoot: root('dist') })

  // Mở cổng trước: nếu một backend khác đang chạy thì dừng ở đây, không đụng vào việc của nó.
  await app.listen({ host: '127.0.0.1', port: config.port })
  runner.recover()
  // Bật sẵn để lỗi, nếu có, hiện ngay lúc khởi động. Lỗi đã được in ra, và mỗi việc sẽ thử bật lại.
  void fileTools.tools().catch(() => {})
  if (config.demoActivity) seedDemo(store, runner)
  runner.resumePaused()
  if (config.dailyDigest) runner.digest()
  runner.pump()

  const stopSimulator = config.demoActivity ? startSimulator(store, runner, watching) : () => {}
  const daily = setInterval(() => {
    runner.resumePaused()
    if (config.dailyDigest) runner.digest()
    store.emit('change')
  }, 60_000)

  console.log(`Backend Công ty AI: http://localhost:${config.port}`)
  console.log(provider.simulated ? 'Chế độ giả lập, không gọi model thật.' : `Dùng ${provider.name} (${provider.model}), tối đa ${config.dailyLimitUsd} USD/ngày.`)
  if (copied.length) console.log(`Đã chép ${copied.length} file dữ liệu giả vào workspace/data.`)
  console.log(`File của agent nằm ở: ${fileTools.dir}`)
  if (config.unusedKeys.length) console.log(`.env đã có API key. Muốn dùng model thật thì đặt AI_PROVIDER=${config.unusedKeys.join(' hoặc AI_PROVIDER=')}.`)

  let closing = false
  const close = async () => {
    if (closing) return
    closing = true
    stopSimulator()
    clearInterval(daily)
    runner.stop()
    await app.close()
    await fileTools.close()
    // Dồn mọi thay đổi vào tệp .db chính, để chép riêng tệp đó đi sao lưu là đủ.
    store.db.close()
    process.exit(0)
  }
  process.on('SIGINT', close)
  process.on('SIGTERM', close)
}

main().catch((error: NodeJS.ErrnoException) => {
  console.error(error.code === 'EADDRINUSE' ? 'Cổng của backend đang được dùng. Tắt bản đang chạy hoặc đổi PORT trong .env.' : `Không chạy được backend: ${error.message}`)
  process.exit(1)
})
