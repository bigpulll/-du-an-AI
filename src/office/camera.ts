import { PerspectiveCamera, Vector3 } from 'three'
import { BUILDING } from './layout'

export const FOV = 28
/** Góc nhìn chéo 45 độ theo phương ngang, nhìn xuống khoảng 42 độ. */
const AZIMUTH = Math.PI / 4
const ELEVATION = (42 * Math.PI) / 180

/**
 * Góc nhìn mặc định: lùi vừa đủ để thấy trọn văn phòng ở mọi tỉ lệ khung hình,
 * và dời điểm nhìn để văn phòng nằm giữa khung (phối cảnh làm nó lệch nếu nhìn vào tâm).
 */
export function homeView(aspect: number, margin = 1.06): { position: Vector3; target: Vector3; distance: number } {
  const direction = new Vector3(
    Math.sin(AZIMUTH) * Math.cos(ELEVATION), Math.sin(ELEVATION), Math.cos(AZIMUTH) * Math.cos(ELEVATION),
  )
  const probe = new PerspectiveCamera(FOV, aspect)
  probe.position.copy(direction)
  probe.lookAt(0, 0, 0)
  probe.updateMatrixWorld()
  const toView = probe.matrixWorldInverse.clone().setPosition(0, 0, 0)
  const right = new Vector3().setFromMatrixColumn(probe.matrixWorld, 0)
  const up = new Vector3().setFromMatrixColumn(probe.matrixWorld, 1)
  const tanY = Math.tan((FOV * Math.PI) / 360)
  const tanX = tanY * aspect

  const corners: Vector3[] = []
  for (const x of [BUILDING.x0, BUILDING.x1]) for (const z of [BUILDING.z0, BUILDING.z1]) {
    // Phía xa chừa thêm chỗ cho bong bóng trên đầu nhân vật.
    for (const y of [-0.3, z === BUILDING.z0 ? 3.4 : 1.6]) corners.push(new Vector3(x, y, z))
  }

  const target = new Vector3()
  let distance = 60
  for (let pass = 0; pass < 12; pass++) {
    const seen = corners.map((corner) => {
      const p = corner.clone().sub(target).applyMatrix4(toView)
      return { x: p.x / ((distance - p.z) * tanX), y: p.y / ((distance - p.z) * tanY) }
    })
    const xs = seen.map((p) => p.x)
    const ys = seen.map((p) => p.y)
    const [left, rightEdge, bottom, top] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    target.addScaledVector(right, ((left + rightEdge) / 2) * distance * tanX)
    target.addScaledVector(up, ((bottom + top) / 2) * distance * tanY)
    distance *= Math.max((rightEdge - left) / 2, (top - bottom) / 2) * margin
  }
  // Đưa điểm nhìn về mặt sàn để xoay quanh văn phòng cho tự nhiên.
  const position = target.clone().addScaledVector(direction, distance)
  const drop = target.y / direction.y
  target.addScaledVector(direction, -drop)
  return { position, target, distance: distance + drop }
}
