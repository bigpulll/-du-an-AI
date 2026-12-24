import { CAFE_SPOTS, type CastId } from './agents'

/** Vị trí hiện tại của mọi người, cập nhật mỗi khung hình; không đi qua React để khỏi vẽ lại giao diện. */
export const crowd = new Map<CastId, { x: number; z: number; moving: boolean }>()

const claims = new Map<CastId, number>()

/** Chọn một chỗ còn trống trong khu cà phê, khác chỗ đang đứng. */
export function claimCafeSpot(id: CastId) {
  const taken = new Set(claims.values())
  const free = CAFE_SPOTS.map((_, i) => i).filter((i) => !taken.has(i))
  const spot = free.length ? free[Math.floor(Math.random() * free.length)] : claims.get(id) ?? 0
  claims.set(id, spot)
  return CAFE_SPOTS[spot]
}

export const releaseCafeSpot = (id: CastId) => { claims.delete(id) }
