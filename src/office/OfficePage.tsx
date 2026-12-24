import { Canvas } from '@react-three/fiber'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AgentPanel } from './AgentPanel'
import type { CastId } from './agents'
import { Bubbles } from './Bubbles'
import { Building } from './Building'
import { FOV } from './camera'
import { type CameraHandle, CameraRig } from './CameraRig'
import { FpsMeter } from './FpsMeter'
import { Lights } from './Lights'
import './office.css'
import { People } from './People'
import { Quality } from './Quality'
import { DEMO, useOffice } from './source'

/** paused: có hộp thoại che phía trên, không cần vẽ liên tục. */
export default function OfficePage({ paused }: { paused: boolean }) {
  const camera = useRef<CameraHandle>(null)
  const [explored, setExplored] = useState(false)
  const [fontReady, setFontReady] = useState(false)
  const [selected, setSelected] = useState<CastId | null>(null)
  const [fps, setFps] = useState<'off' | 'measuring' | string[]>('off')
  const { agents, link } = useOffice()
  const agent = agents.find(({ id }) => id === selected)
  const deselect = useCallback(() => setSelected(null), [])

  // Tên khu được vẽ bằng canvas nên cần phông chữ tải xong trước.
  useEffect(() => {
    const load = document.fonts.load("600 104px 'Be Vietnam Pro'", 'Phát triển game')
    const timeout = new Promise((resolve) => setTimeout(resolve, 2500))
    void Promise.race([load, timeout]).catch(() => undefined).then(() => setFontReady(true))
  }, [])

  if (!fontReady) return <div className="notice" role="status">Đang mở văn phòng…</div>

  return (
    <div className="office">
      <Canvas
        shadows="percentage"
        frameloop={paused ? 'demand' : 'always'}
        camera={{ fov: FOV, near: 1, far: 220 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        aria-label="Văn phòng nhìn chéo từ trên xuống, gồm tám khu: Phát triển game, Marketing, Kinh doanh, Tổng giám đốc, CSKH, IT, phòng họp và khu pha cà phê."
        onPointerMissed={deselect}
      >
        <color attach="background" args={['#071a24']} />
        <Lights />
        <Building />
        <People agents={agents} selected={selected} onSelect={setSelected} />
        {fps === 'measuring' && <FpsMeter onDone={setFps} />}
        <Quality />
        <CameraRig ref={camera} follow={agent ? selected : null} onExplore={() => setExplored(true)} />
      </Canvas>
      <Bubbles agents={agents} selected={selected} onSelect={setSelected} />
      {!agents.length && (
        <p data-keep-clear className="office-status" role="status">
          {link === 'connecting' ? 'Đang tải trạng thái agent…' : link === 'lost' ? 'Chưa nối được với backend nên văn phòng đang trống. Chạy npm run dev, nhân vật sẽ tự hiện ra.' : 'Chưa có agent nào.'}
        </p>
      )}
      {DEMO && <p data-keep-clear className="office-status demo">Bản xem thử, dữ liệu mẫu</p>}
      <div data-keep-clear className={agent ? 'camera-controls beside-panel' : 'camera-controls'}>
        <button type="button" className="button icon" aria-label="Phóng to" onClick={() => camera.current?.zoom(0.75)}>+</button>
        <button type="button" className="button icon" aria-label="Thu nhỏ" onClick={() => camera.current?.zoom(1.33)}>−</button>
        <button type="button" className="button" onClick={() => { deselect(); camera.current?.home() }}>Về góc mặc định</button>
        <button type="button" className="button measure" disabled={fps === 'measuring'} onClick={() => setFps('measuring')}>Đo FPS</button>
      </div>
      {fps !== 'off' && (
        <div className="fps" role="status">
          {fps === 'measuring' ? 'Đang đo trong 10 giây, đừng chuyển tab…' : (
            <>
              {fps.map((line) => <p key={line}>{line}</p>)}
              <button type="button" className="button" onClick={() => setFps('off')}>Đóng</button>
            </>
          )}
        </div>
      )}
      {agent && <AgentPanel key={agent.id} agent={agent} onClose={deselect} />}
      {!explored && !agent && <p className="hint">
        <span className="mouse">Kéo để xoay, lăn chuột để phóng to, bấm vào nhân vật để xem việc.</span>
        <span className="touch">Một ngón để xoay, hai ngón để phóng to, chạm vào nhân vật để xem việc.</span>
      </p>}
    </div>
  )
}
