export interface Sample {
  /** Khoảng cách giữa hai khung hình, ms. */
  frame: number
  /** Thời gian trình duyệt chuẩn bị khung hình đó, chưa tính phần card đồ hoạ. */
  cpu: number
}

export interface Report {
  average: number
  /** FPS của 1% khung hình chậm nhất, cho biết có bị giật không. */
  slowest: number
  cpu: number
}

export function summarize(samples: Sample[]): Report {
  if (!samples.length) return { average: 0, slowest: 0, cpu: 0 }
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
  const slow = samples.map(({ frame }) => frame).sort((a, b) => b - a).slice(0, Math.ceil(samples.length / 100))
  return {
    average: (1000 * samples.length) / sum(samples.map(({ frame }) => frame)),
    slowest: (1000 * slow.length) / sum(slow),
    cpu: sum(samples.map(({ cpu }) => cpu)) / samples.length,
  }
}
