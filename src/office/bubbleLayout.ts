/** Vùng chữ nhật trên màn hình, tính bằng pixel. */
export interface Rect { left: number; right: number; top: number; bottom: number }

export interface Placing {
  /** Điểm trên đầu nhân vật mà cuống bong bóng chỉ vào. */
  x: number
  foot: number
  width: number
  height: number
  /** Độ lệch ngang của lần xếp trước, để bong bóng không nhảy qua nhảy lại. */
  shift: number
}

const GAP = 3
/** Các mức lệch ngang được thử, tính theo chiều rộng bong bóng. */
const SHIFTS = [0, -0.22, 0.22, -0.42, 0.42, -0.9, 0.9, -1.4, 1.4]
/** Lệch quá mức này thì đầu nhân vật không còn nằm dưới bong bóng, cuống phải nghiêng. */
const STRAIGHT = 0.45
/** Lệch ngang khó nhìn hơn nhấc lên cùng số pixel. */
const SHIFT_COST = 0.7
const KEEP_BONUS = 14

const overlaps = (a: Rect, b: Rect) => a.left < b.right + GAP && a.right > b.left - GAP && a.top < b.bottom + GAP && a.bottom > b.top - GAP

/** Cuống nối từ đầu nhân vật lên đáy bong bóng: dài bao nhiêu pixel, nghiêng bao nhiêu radian. */
export function stem(lift: number, shift: number, width: number, gap: number) {
  const side = Math.abs(shift) <= width * STRAIGHT ? 0 : shift - Math.sign(shift) * width * 0.4
  const up = Math.max(0, lift + gap)
  return { length: Math.hypot(side, up), tilt: Math.atan2(side, up) }
}

/**
 * Tìm chỗ cho từng bong bóng, theo thứ tự ưu tiên của danh sách: gần đầu nhân vật nhất
 * mà không đè lên bong bóng đã xếp và các vùng cấm. lift là số pixel nhấc lên, shift là lệch ngang.
 */
export function placeBubbles(bubbles: Placing[], screen: { width: number; height: number }, blocked: Rect[]): { lift: number; shift: number }[] {
  const taken = [...blocked]
  return bubbles.map(({ x, foot, width, height, shift: before }) => {
    let best: { lift: number; shift: number; cost: number } | null = null
    for (const share of SHIFTS) {
      // Sát mép màn hình thì dồn vào trong.
      const shift = Math.max(GAP + width / 2 - x, Math.min(share * width, screen.width - GAP - width / 2 - x))
      const rect = { left: x + shift - width / 2, right: x + shift + width / 2, top: foot - height, bottom: foot }
      const slack = Math.min(0, rect.top - GAP)
      rect.top -= slack
      rect.bottom -= slack
      for (let hit = taken.find((other) => overlaps(rect, other)); hit; hit = taken.find((other) => overlaps(rect, other))) {
        rect.bottom = hit.top - GAP
        rect.top = rect.bottom - height
      }
      if (rect.top < GAP) continue
      const lift = foot - rect.bottom
      const cost = Math.abs(lift) + Math.abs(shift) * SHIFT_COST - (Math.abs(shift - before) < 2 ? KEEP_BONUS : 0)
      if (!best || cost < best.cost) best = { lift, shift, cost }
    }
    // Hết chỗ phía trên thì đành để sát đầu nhân vật.
    const { lift, shift } = best ?? { lift: 0, shift: 0 }
    taken.push({ left: x + shift - width / 2, right: x + shift + width / 2, top: foot - lift - height, bottom: foot - lift })
    return { lift, shift }
  })
}
