import { Canvas } from '@react-three/fiber'
import { Fragment, useRef } from 'react'
import { useCompany } from '../data/store'
import { CAMERA_POSITION, Scene } from '../office/Scene'

export function Office() {
  const { agents } = useCompany()
  const layer = useRef<HTMLDivElement>(null)
  return (
    <section className="office">
      <h1>Văn phòng 3D</h1>
      <Canvas
        orthographic
        shadows="percentage"
        dpr={[1, 2]}
        camera={{ position: CAMERA_POSITION, near: 0.1, far: 80 }}
        fallback={<p className="loading">Trình duyệt này không hỗ trợ WebGL nên chưa xem được phòng 3D.</p>}
      >
        <Scene agents={agents} layer={layer} />
      </Canvas>
      <div className="bubbles" ref={layer}>
        {agents.map((agent) => (
          <Fragment key={agent.id}>
            <div className="bubble-stem" data-agent={agent.id} data-status={agent.status} />
            <div className="bubble" data-agent={agent.id} data-status={agent.status}>
              <strong>
                {agent.name}, {agent.department}
              </strong>
              {agent.activity}
            </div>
          </Fragment>
        ))}
      </div>
      <p className="hint">Kéo để xoay, cuộn hoặc chụm hai ngón để phóng to.</p>
    </section>
  )
}
