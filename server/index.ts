import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createApp } from './app'
import { type Config, loadEnvFile, readConfig } from './config'
import { openDb } from './db'
import { AnthropicProvider } from './llm/anthropic'
import { Gateway } from './llm/gateway'
import { GeminiProvider } from './llm/gemini'
import { OpenAIProvider } from './llm/openai'
import type { ModelProvider } from './llm/types'
import { Dataset } from './insight/dataset'
import { FileTools } from './mcp/client'
import { AgentFiles } from './agents'
import { Runner } from './runner'
import { Store } from './store'

const root = (path: string) => fileURLToPath(new URL(`../${path}`, import.meta.url))

function createProvider(config: Config, model: string): ModelProvider {
  if (config.provider === 'anthropic') return new AnthropicProvider(config.apiKey ?? '', model, config.effort)
  if (config.provider === 'openai') return new OpenAIProvider(config.apiKey ?? '', model, config.effort)
  return new GeminiProvider(config.apiKey ?? '', model, config.effort)
}

async function main() {
  const config = readConfig(loadEnvFile(root('.env')))
  const provider = createProvider(config, config.model)

  const store = new Store(openDb(root('data/cong-ty-ai.db')))
  // Trước khi bật MCP server, để thư mục workspace/ luôn có sẵn.
  const dataset = new Dataset(root('workspace/data'))
  const copied = dataset.seed()
  const gateway = new Gateway(store, provider, {
    price: config.price,
    strong: { ...config.strong, provider: createProvider(config, config.strong.model) },
    dailyLimitUsd: config.dailyLimitUsd,
    orderLimits: config.orderLimits,
    missingKey: config.apiKey ? null : config.keyName,
    mask: dataset.mask,
  })
  const fileTools = new FileTools(root('workspace'))
  const runner = new Runner(store, gateway, config.maxOutputTokens, new AgentFiles(), fileTools, dataset)
  const { app } = createApp({ store, runner, gateway, webRoot: root('dist') })

  // Mở cổng trước: nếu một backend khác đang chạy thì dừng ở đây, không đụng vào việc của nó.
  await app.listen({ host: '127.0.0.1', port: config.port })
  runner.recover()
  // Bật sẵn để lỗi, nếu có, hiện ngay lúc khởi động. Lỗi đã được in ra, và mỗi việc sẽ thử bật lại.
  void fileTools.tools().catch(() => {})
  runner.resumePaused()
  if (config.dailyDigest) runner.digest()
  runner.pump()

  const daily = setInterval(() => {
    runner.resumePaused()
    if (config.dailyDigest) runner.digest()
    // Đã tới giờ có lượt gọi mới thì các việc đang chờ chạy tiếp.
    runner.pump()
    store.emit('change')
  }, 60_000)

  console.log(`Backend Công ty AI: http://localhost:${config.port}`)
  console.log(config.apiKey ? `Dùng ${provider.name}: ${config.strong.model} cho Quản lý và nhóm tạo file, ${config.model} cho nhóm chỉ đọc, tối đa ${config.dailyLimitUsd} USD/ngày.` : `CHƯA CÓ API KEY: mở tệp ${root('.env')}, điền ${config.keyName}, rồi tắt và chạy lại. Chưa có key thì không giao việc được.`)
  if (existsSync(root('data/gia-lap.db'))) console.log('Web không còn chế độ giả lập. Dữ liệu giả lập cũ vẫn nằm ở data/gia-lap.db nhưng không hiện nữa.')
  if (copied.length) console.log(`Đã chép ${copied.length} file dữ liệu giả vào workspace/data.`)
  console.log(`File của agent nằm ở: ${fileTools.dir}`)

  let closing = false
  const close = async () => {
    if (closing) return
    closing = true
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
