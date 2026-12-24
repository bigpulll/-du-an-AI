import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'

// Chỉ lấy số cổng. Không đưa gì khác trong .env vào giao diện.
const port = (existsSync('.env') && parseEnv(readFileSync('.env', 'utf8')).PORT?.trim()) || '8787'

export default defineConfig({
  // Đường dẫn tương đối để bản build chạy được ở bất kỳ thư mục nào.
  base: './',
  plugins: [react()],
  // three.js là một khối lớn nhưng chỉ tải khi mở Văn phòng 3D.
  server: {
    proxy: { '/api': `http://127.0.0.1:${port}` },
    // File của agent chỉ là dữ liệu: không phục vụ ra trình duyệt, không làm trang tải lại.
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/workspace/**', '**/data/**'] },
    watch: { ignored: ['**/workspace/**', '**/data/**'] },
  },
  optimizeDeps: { entries: ['index.html'] },
  // Không để "npm test" chạy nhầm file kiểm tra mà agent viết trong workspace/.
  test: { include: ['server/**/*.test.ts', 'src/**/*.test.ts'] },
  build: { chunkSizeWarningLimit: 1300 },
})
