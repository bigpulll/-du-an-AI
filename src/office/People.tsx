import { DESKS, PREVIEW } from './agents'
import { Character } from './Character'
import { LiveScreen } from './LiveScreen'

export function People() {
  return PREVIEW.map(({ department, status }, i) => (
    <group key={department}>
      <Character department={department} status={status} offset={i * 1.7} />
      {(status === 'working' || status === 'error') && (
        <LiveScreen desk={DESKS[department]} mode={status === 'error' ? 'error' : 'code'} offset={i} />
      )}
    </group>
  ))
}
