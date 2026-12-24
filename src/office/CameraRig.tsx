import { CameraControls } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { type Ref, useEffect, useImperativeHandle, useRef } from 'react'
import { Box3, Vector3 } from 'three'
import { homeView } from './camera'
import { BUILDING } from './layout'

export interface CameraHandle {
  home: () => void
  zoom: (factor: number) => void
}

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export function CameraRig({ ref, onExplore }: { ref: Ref<CameraHandle>; onExplore: () => void }) {
  const controls = useRef<CameraControls>(null)
  const atHome = useRef(true)
  const aspect = useThree((state) => state.size.width / state.size.height)

  const goHome = (animate: boolean) => {
    const { position, target, distance } = homeView(aspect)
    controls.current!.maxDistance = distance * 1.25
    atHome.current = true
    void controls.current!.setLookAt(...position.toArray(), ...target.toArray(), animate && !reducedMotion())
  }

  // Đổi cỡ cửa sổ thì canh lại, trừ khi người xem đã tự xoay hoặc phóng to.
  useEffect(() => {
    controls.current!.setBoundary(new Box3(new Vector3(BUILDING.x0, 0, BUILDING.z0), new Vector3(BUILDING.x1, 1.5, BUILDING.z1)))
    if (atHome.current) goHome(false)
  }, [aspect])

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
