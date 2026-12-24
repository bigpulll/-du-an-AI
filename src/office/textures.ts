import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'

function canvas(width: number, height: number) {
  const element = document.createElement('canvas')
  element.width = width
  element.height = height
  return { element, ctx: element.getContext('2d')! }
}

/** Sàn gỗ: các thanh so le, mỗi thanh lệch tông và có vân nhẹ. */
export function woodTexture() {
  const size = 1024
  const rows = 8
  const { element, ctx } = canvas(size, size)
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const height = size / rows
  for (let row = 0; row < rows; row++) {
    const shift = ((row * 5) % 8) * (size / 8)
    for (let k = 0; k < 2; k++) {
      const x = shift + (k * size) / 2
      const paint = (left: number) => {
        ctx.fillRect(left, row * height, size / 2, height)
      }
      ctx.fillStyle = `hsl(${29 + random() * 5} ${42 + random() * 8}% ${54 + random() * 9}%)`
      paint(x)
      paint(x - size)
      for (let i = 0; i < 9; i++) {
        ctx.fillStyle = `rgba(90,52,22,${0.04 + random() * 0.07})`
        const y = row * height + random() * height
        for (const left of [x, x - size]) ctx.fillRect(left, y, size / 2, 1 + random() * 3)
      }
      ctx.fillStyle = 'rgba(60,32,12,.5)'
      for (const left of [x, x - size]) ctx.fillRect(left, row * height, 3, height)
    }
    ctx.fillStyle = 'rgba(60,32,12,.45)'
    ctx.fillRect(0, row * height, size, 3)
  }
  const texture = new CanvasTexture(element)
  texture.colorSpace = SRGBColorSpace
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.anisotropy = 8
  return texture
}

export const LABEL_PIXELS = { width: 512, height: 112 }

/** Biển tên khu: chữ trên nền tối bo góc, có vạch màu nhận diện của khu. */
export function labelTexture(text: string, color: string) {
  const { width, height } = LABEL_PIXELS
  const { element, ctx } = canvas(width, height)
  ctx.font = "600 52px 'Be Vietnam Pro', sans-serif"
  ctx.textBaseline = 'middle'
  const textWidth = ctx.measureText(text).width
  const boxWidth = textWidth + 76
  const left = (width - boxWidth) / 2
  ctx.fillStyle = 'rgba(7,26,36,.86)'
  ctx.beginPath()
  ctx.roundRect(left, 10, boxWidth, height - 20, 18)
  ctx.fill()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.roundRect(left + 20, 32, 10, height - 64, 5)
  ctx.fill()
  ctx.fillStyle = '#e6f1f4'
  ctx.fillText(text, left + 46, height / 2 + 3)
  const texture = new CanvasTexture(element)
  texture.colorSpace = SRGBColorSpace
  return texture
}

let glow: CanvasTexture | undefined

/** Vệt tròn mờ dần ra ngoài, dùng cho quầng sáng và bóng dưới chân. */
export function glowTexture() {
  if (glow) return glow
  const { element, ctx } = canvas(128, 128)
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, 'rgba(255,255,255,1)')
  gradient.addColorStop(0.45, 'rgba(255,255,255,.45)')
  gradient.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  glow = new CanvasTexture(element)
  glow.colorSpace = SRGBColorSpace
  return glow
}
