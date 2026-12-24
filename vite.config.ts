import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  // Đường dẫn tương đối để bản build chạy được ở bất kỳ thư mục nào.
  base: './',
  plugins: [react()],
  // three.js là một khối lớn nhưng chỉ tải khi mở Văn phòng 3D.
  build: { chunkSizeWarningLimit: 1300 },
})
