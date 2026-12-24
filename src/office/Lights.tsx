import { useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { ROOMS } from './layout'

export function Lights() {
  const gl = useThree((state) => state.gl)
  const invalidate = useThree((state) => state.invalidate)

  // Phòng và đồ đạc đứng yên nên bản đồ bóng chỉ cần tính một lần.
  useEffect(() => {
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
    invalidate()
  }, [gl, invalidate])

  return (
    <>
      <hemisphereLight args={['#ffe9cc', '#5b4534', 1.25]} />
      <directionalLight
        position={[-9, 17, 9]}
        color="#ffdfb0"
        intensity={1.9}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-17}
        shadow-camera-right={17}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
        shadow-camera-near={1}
        shadow-camera-far={45}
      />
      {ROOMS.map((room) => (
        <pointLight
          key={room.id}
          position={[(room.x0 + room.x1) / 2, 2.3, (room.z0 + room.z1) / 2]}
          color="#ffb765"
          intensity={9}
          distance={6.5}
          decay={1.6}
        />
      ))}
    </>
  )
}
