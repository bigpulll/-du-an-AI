import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { CanvasTexture, type MeshBasicMaterial, SRGBColorSpace } from 'three'
import { STATUS } from './agents'
import type { Item } from './layout'
import { isTyping } from './pose'
import { reducedMotion } from './Character'

const WIDTH = 160
const HEIGHT = 93
const LINE = 11
const COLORS = ['#7ff0ff', '#9ff5c0', '#ffd99a', '#e6f1f4']

/** Màn hình của bàn đang có người: chữ chạy theo nhịp gõ, hoặc báo lỗi đỏ. */
export function LiveScreen({ desk, mode, offset }: { desk: Pick<Item, 'x' | 'z' | 'turn'>; mode: 'code' | 'error'; offset: number }) {
  const material = useRef<MeshBasicMaterial>(null)
  const screen = useMemo(() => {
    const element = document.createElement('canvas')
    element.width = WIDTH
    element.height = HEIGHT
    const texture = new CanvasTexture(element)
    texture.colorSpace = SRGBColorSpace
    const ctx = element.getContext('2d')!
    const lines = Array.from({ length: 7 }, (_, i) => ({ indent: (i % 3) * 12, length: 40 + ((i * 37) % 70), color: COLORS[i % 4] }))
    return { texture, ctx, lines }
  }, [])
  useEffect(() => () => screen.texture.dispose(), [screen])

  const clock = useRef({ time: offset, next: 0 })
  useFrame((_, delta) => {
    const state = clock.current
    if (state.next > 0 && reducedMotion()) return
    state.time += Math.min(delta, 0.1)
    const { ctx, lines, texture } = screen

    if (mode === 'code') material.current!.color.setScalar(0.92 + Math.sin(state.time * 23) * 0.05 + Math.sin(state.time * 7.3) * 0.05)
    // Chỉ vẽ lại vài lần mỗi giây, không phải mỗi khung hình.
    if (state.time < state.next) return
    state.next = state.time + (mode === 'code' ? 0.09 : 0.45)

    if (mode === 'error') {
      const bright = Math.floor(state.time / 0.45) % 2 === 0
      ctx.fillStyle = bright ? '#c42f25' : '#7c1c16'
      ctx.fillRect(0, 0, WIDTH, HEIGHT)
      ctx.fillStyle = '#fff'
      ctx.beginPath()
      ctx.moveTo(80, 14)
      ctx.lineTo(118, 78)
      ctx.lineTo(42, 78)
      ctx.fill()
      ctx.fillStyle = STATUS.error.color
      ctx.fillRect(76, 34, 8, 24)
      ctx.fillRect(76, 63, 8, 8)
    } else {
      const last = lines[lines.length - 1]
      if (isTyping(state.time)) {
        last.length += 6 + Math.random() * 12
        if (last.length > 60 + Math.random() * 80) {
          lines.shift()
          lines.push({ indent: Math.floor(Math.random() * 3) * 12, length: 6, color: COLORS[Math.floor(Math.random() * 4)] })
        }
      }
      ctx.fillStyle = '#14526b'
      ctx.fillRect(0, 0, WIDTH, HEIGHT)
      lines.forEach((line, i) => {
        ctx.fillStyle = line.color
        ctx.fillRect(10 + line.indent, 10 + i * LINE, Math.min(line.length, WIDTH - 20 - line.indent), 5)
      })
    }
    texture.needsUpdate = true
  })

  return (
    <group position={[desk.x, 0, desk.z]} rotation-y={(desk.turn * Math.PI) / 2}>
      <mesh position={[-0.05, 1.12, -0.165]}>
        <planeGeometry args={[0.78, 0.4524]} />
        <meshBasicMaterial ref={material} map={screen.texture} toneMapped={false} />
      </mesh>
    </group>
  )
}
