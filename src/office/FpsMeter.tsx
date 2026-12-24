import { addAfterEffect, addEffect, useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import type { WebGLRenderer } from 'three'
import { type Sample, summarize } from './fps'

const SECONDS = 10
const number = (value: number, digits = 0) => value.toLocaleString('vi-VN', { minimumFractionDigits: digits, maximumFractionDigits: digits })

function graphicsCard(gl: WebGLRenderer) {
  const context = gl.getContext()
  const info = context.getExtension('WEBGL_debug_renderer_info')
  return String(context.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : context.RENDERER))
}

/** Đo trong 10 giây rồi trả về kết quả. Đặt trong Canvas khi người dùng bấm "Đo FPS". */
export function FpsMeter({ onDone }: { onDone: (lines: string[]) => void }) {
  const gl = useThree((state) => state.gl)

  useEffect(() => {
    const samples: Sample[] = []
    let began = 0
    let previous = 0
    let calls = 0
    const stopBefore = addEffect(() => { began = performance.now() })
    const stopAfter = addAfterEffect(() => {
      if (previous) samples.push({ frame: began - previous, cpu: performance.now() - began })
      previous = began
      calls = Math.max(calls, gl.info.render.calls)
    })
    const timer = setTimeout(() => {
      const { average, slowest, cpu } = summarize(samples)
      const { width, height } = gl.domElement
      onDone([
        `FPS trung bình: ${number(average)}`,
        `FPS lúc chậm nhất: ${number(slowest)}`,
        `Xử lý mỗi khung hình: ${number(cpu, 1)} ms`,
        `Lệnh vẽ mỗi khung hình: ${number(calls)}`,
        `Độ phân giải vẽ: ${width} × ${height}`,
        `Card đồ hoạ: ${graphicsCard(gl)}`,
      ])
    }, SECONDS * 1000)
    return () => {
      stopBefore()
      stopAfter()
      clearTimeout(timer)
    }
  }, [gl, onDone])

  return null
}
