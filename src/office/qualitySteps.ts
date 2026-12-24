/** Các mức độ nét: số pixel vẽ tối đa cho mỗi pixel CSS. Mức cuối chỉ hơi mờ, chữ vẫn đọc được. */
export const STEPS = [1.75, 1.3, 1, 0.8]
/** Màn hình thường (tỷ lệ 1) thì hai mức đầu không khác gì, nên bắt đầu từ mức có tác dụng. */
export const firstStep = (ratio: number) => Math.max(0, STEPS.filter((step) => step >= ratio).length - 1)
const SMOOTH_FPS = 45
/** Chậm liền mấy giây thì mới giảm, để một lần khựng khi tải không bị tính. */
const PATIENCE = 3

export function nextQuality(step: number, slow: number, fps: number): { step: number; slow: number } {
  if (fps >= SMOOTH_FPS) return { step, slow: 0 }
  if (slow + 1 < PATIENCE || step === STEPS.length - 1) return { step, slow: slow + 1 }
  return { step: step + 1, slow: 0 }
}
