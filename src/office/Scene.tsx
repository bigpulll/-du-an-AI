import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo, type RefObject } from 'react'
import { MathUtils, OrthographicCamera } from 'three'
import type { Agent } from '../data/types'
import { BubbleTracker } from './BubbleTracker'
import { Character } from './Character'
import { Room } from './Room'
import { busyNodes, createWalker, moveWalker } from './walker'

const CAMERA_ANGLE = Math.PI / 4
const CAMERA_TILT = MathUtils.degToRad(57)

/** Thu phóng để cả căn phòng vừa khung nhìn ở mọi kích thước màn hình. */
function FitRoom() {
  const { camera, size, invalidate } = useThree()
  useLayoutEffect(() => {
    if (!(camera instanceof OrthographicCamera)) return
    camera.zoom = Math.min(size.width / 21.6, size.height / 15.5)
    camera.updateProjectionMatrix()
    invalidate()
  }, [camera, size, invalidate])
  return null
}

export function Scene({ agents, layer }: { agents: Agent[]; layer: RefObject<HTMLDivElement | null> }) {
  // Chỉ lấy trạng thái lúc mở trang; từ đó trở đi walker được cập nhật theo từng khung hình.
  const walkers = useMemo(() => agents.map((a) => createWalker(a.id, a.status)), [])
  const reducedMotion = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])

  useFrame((_, delta) => {
    // Quay lại từ tab khác có thể tạo ra một khung hình rất dài.
    const time = Math.min(delta, 0.1)
    agents.forEach((agent, i) => {
      const walker = walkers[i]
      moveWalker(walker, agent.status, time, { busy: busyNodes(walkers, walker), instant: reducedMotion })
    })
  })

  return (
    <>
      <FitRoom />
      <hemisphereLight args={['#dbe4f7', '#5a5f78', 2]} />
      <directionalLight
        position={[5, 14, 8]}
        color="#e6ecff"
        intensity={1.7}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
        shadow-bias={-0.0005}
      />
      <Room agents={agents} />
      {agents.map((agent, i) => (
        <Character key={agent.id} agent={agent} walker={walkers[i]} />
      ))}
      <BubbleTracker walkers={walkers} layer={layer} />
      <OrbitControls
        target={[0, 0.6, 0]}
        enablePan={false}
        zoomSpeed={2}
        minAzimuthAngle={CAMERA_ANGLE - 0.5}
        maxAzimuthAngle={CAMERA_ANGLE + 0.5}
        minPolarAngle={CAMERA_TILT - 0.3}
        maxPolarAngle={CAMERA_TILT + 0.15}
        minZoom={12}
        maxZoom={140}
      />
    </>
  )
}

const DISTANCE = 30
export const CAMERA_POSITION: [number, number, number] = [
  DISTANCE * Math.sin(CAMERA_TILT) * Math.sin(CAMERA_ANGLE),
  DISTANCE * Math.cos(CAMERA_TILT) + 0.6,
  DISTANCE * Math.sin(CAMERA_TILT) * Math.cos(CAMERA_ANGLE),
]
