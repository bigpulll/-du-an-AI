import { Canvas } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import { Building } from './Building'
import { FOV } from './camera'
import { type CameraHandle, CameraRig } from './CameraRig'
import { Lights } from './Lights'
import { People } from './People'

export default function OfficePage() {
  const camera = useRef<CameraHandle>(null)
  const [explored, setExplored] = useState(false)
  const [fontReady, setFontReady] = useState(false)

  // Tên khu được vẽ bằng canvas nên cần phông chữ tải xong trước.
  useEffect(() => {
    const load = document.fonts.load("600 104px 'Be Vietnam Pro'", 'Phát triển game')
    const timeout = new Promise((resolve) => setTimeout(resolve, 2500))
    void Promise.race([load, timeout]).catch(() => undefined).then(() => setFontReady(true))
  }, [])

  if (!fontReady) return <div className="notice" role="status">Đang mở văn phòng…</div>

  return (
    <>
      <Canvas
        shadows="percentage"
        dpr={[1, 1.75]}
        camera={{ fov: FOV, near: 1, far: 220 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        role="img"
        aria-label="Văn phòng nhìn chéo từ trên xuống, gồm tám khu: Phát triển game, Marketing, Kinh doanh, Tổng giám đốc, CSKH, IT, phòng họp và khu pha cà phê."
      >
        <color attach="background" args={['#071a24']} />
        <Lights />
        <Building />
        <People />
        <CameraRig ref={camera} onExplore={() => setExplored(true)} />
      </Canvas>
      <div className="camera-controls">
        <button type="button" className="button icon" aria-label="Phóng to" onClick={() => camera.current?.zoom(0.75)}>+</button>
        <button type="button" className="button icon" aria-label="Thu nhỏ" onClick={() => camera.current?.zoom(1.33)}>−</button>
        <button type="button" className="button" onClick={() => camera.current?.home()}>Về góc mặc định</button>
      </div>
      {!explored && <p className="hint">
        <span className="mouse">Kéo để xoay, lăn chuột để phóng to, kéo chuột phải để dời.</span>
        <span className="touch">Một ngón để xoay, hai ngón để phóng to và dời.</span>
      </p>}
    </>
  )
}
