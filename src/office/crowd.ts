import type { CastId } from './agents'
import type { Neighbour } from './mover'

/** Vị trí hiện tại của mọi người, cập nhật mỗi khung hình; không đi qua React để khỏi vẽ lại giao diện. */
export const crowd = new Map<CastId, Neighbour>()

export function* neighbours(id: CastId) {
  for (const [other, place] of crowd) if (other !== id) yield place
}
