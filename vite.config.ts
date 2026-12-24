import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  plugins: [react()],
  // Three.js nằm trong gói riêng, chỉ tải khi mở trang Văn phòng 3D.
  build: { chunkSizeWarningLimit: 1200 },
})
