import { CameraControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { type Ref, useEffect, useImperativeHandle, useRef } from 'react'
import { Box3, Vector3 } from 'three'
import type { CastId } from './agents'
import { FOV, homeView } from './camera'
import { crowd } from './crowd'
import { BUILDING } from './layout'
import { reducedMotion } from './motion'

export interface CameraHandle {
  home: () => void
  zoom: (factor: number) => void
}

/** Khoảng cách và góc nhìn khi tiến lại một nhân vật. */
const CLOSE_UP = 10.5
/** Điện thoại: phần trống phía trên bảng thấp hơn nên phải đứng xa hơn. */
const CLOSE_UP_NARROW = 15
/** Nhìn cao hơn giữa người một chút để chừa chỗ cho bong bóng. */
const EYE = 1.3
const CLOSE_UP_POLAR = 1.05
/** Phần màn hình bị bảng chi tiết che, khớp với office.css. */
const PANEL_WIDTH = 356
const PANEL_SHARE = 0.46

export function CameraRig({ ref, follow, onExplore }: { ref: Ref<CameraHandle>; follow: CastId | null; onExplore: () => void }) {
  const controls = useRef<CameraControls>(null)
  const atHome = useRef(true)
  const { width, height } = useThree((state) => state.size)
  const aspect = width / height
  const before = useRef<{ position: Vector3; target: Vector3 } | null>(null)
  const followed = useRef({ x: 0, z: 0 })

  const goHome = (animate: boolean) => {
    const { position, target, distance } = homeView(aspect)
    controls.current!.maxDistance = distance * 1.25
    atHome.current = true
    before.current = null
    void controls.current!.setFocalOffset(0, 0, 0, animate && !reducedMotion())
    void controls.current!.setLookAt(...position.toArray(), ...target.toArray(), animate && !reducedMotion())
  }

  // Đổi cỡ cửa sổ thì canh lại, trừ khi người xem đã tự xoay hoặc phóng to.
  useEffect(() => {
    controls.current!.setBoundary(new Box3(new Vector3(BUILDING.x0, 0, BUILDING.z0), new Vector3(BUILDING.x1, 1.5, BUILDING.z1)))
    if (atHome.current && !follow) goHome(false)
  }, [aspect])

  // Chọn một người thì tiến lại gần, chừa chỗ cho bảng chi tiết; bỏ chọn thì về góc nhìn trước đó.
  useEffect(() => {
    const camera = controls.current!
    const animate = !reducedMotion()
    const place = follow && crowd.get(follow)
    if (place) {
      before.current ??= { position: camera.getPosition(new Vector3()), target: camera.getTarget(new Vector3()) }
      followed.current = { x: place.x, z: place.z }
      const azimuth = camera.azimuthAngle
      const wide = width >= 700
      const distance = wide ? CLOSE_UP : CLOSE_UP_NARROW
      const reach = Math.sin(CLOSE_UP_POLAR) * distance
      void camera.setLookAt(
        place.x + Math.sin(azimuth) * reach, EYE + Math.cos(CLOSE_UP_POLAR) * distance, place.z + Math.cos(azimuth) * reach,
        place.x, EYE, place.z, animate,
      )
      const metresPerPixel = (2 * distance * Math.tan((FOV * Math.PI) / 360)) / height
      void camera.setFocalOffset(wide ? (PANEL_WIDTH / 2) * metresPerPixel : 0, wide ? 0 : (PANEL_SHARE / 2) * height * metresPerPixel, 0, animate)
    } else if (before.current) {
      const { position, target } = before.current
      before.current = null
      void camera.setFocalOffset(0, 0, 0, animate)
      void camera.setLookAt(...position.toArray(), ...target.toArray(), animate)
    }
  }, [follow, width, height])

  useFrame(() => {
    const place = follow && crowd.get(follow)
    if (!place || Math.hypot(place.x - followed.current.x, place.z - followed.current.z) < 0.01) return
    followed.current = { x: place.x, z: place.z }
    void controls.current!.moveTo(place.x, EYE, place.z, true)
  })

  useImperativeHandle(ref, () => ({
    home: () => {
      // Quay về theo đường ngắn nhất dù đã xoay nhiều vòng.
      controls.current!.normalizeRotations()
      goHome(true)
    },
    zoom: (factor) => {
      atHome.current = false
      void controls.current!.dollyTo(controls.current!.distance * factor, !reducedMotion())
    },
  }))

  return (
    <CameraControls
      ref={controls}
      makeDefault
      dollyToCursor
      minDistance={4}
      minPolarAngle={0.15}
      maxPolarAngle={1.32}
      smoothTime={0.3}
      onControlStart={() => {
        atHome.current = false
        onExplore()
      }}
    />
  )
}
