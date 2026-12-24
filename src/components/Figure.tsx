import { PROFILES } from '../data/seed'
import type { Agent } from '../data/types'

/** Hình nhỏ của nhân vật, cùng kiểu khối và cùng tư thế với phòng 3D. */
export function Figure({ agent }: { agent: Agent }) {
  const { color, hair } = PROFILES[agent.id]
  const broken = agent.status === 'loi'
  const shirt = broken ? '#ff5a52' : color
  const skin = broken ? '#ff8f88' : '#f0c9a4'
  const top = broken ? '#a8322d' : hair
  const seated = agent.status !== 'ranh'

  return (
    <svg className="figure" viewBox="0 0 64 64" aria-hidden="true">
      <g transform={seated ? 'translate(0 7)' : undefined}>
        <rect x="24" y="8" width="16" height="15" fill={skin} />
        <rect x="23" y="5" width="18" height="6" fill={top} />
        <rect x="28" y="15" width="2" height="3" fill="#131d33" />
        <rect x="35" y="15" width="2" height="3" fill="#131d33" />
        <rect x="22" y="25" width="20" height="18" fill={shirt} />
        {!seated && (
          <>
            <rect x="17" y="26" width="4" height="15" fill={shirt} transform="rotate(14 19 26)" />
            <rect x="43" y="26" width="4" height="15" fill={shirt} transform="rotate(-14 45 26)" />
            <rect x="24" y="43" width="7" height="16" fill="#3a4a6d" transform="rotate(12 27 43)" />
            <rect x="33" y="43" width="7" height="16" fill="#3a4a6d" transform="rotate(-12 37 43)" />
          </>
        )}
      </g>
      {seated && <path d="M17 33h5v15h-5zM42 33h5v15h-5z" fill={shirt} />}
      {seated && <rect x="6" y="48" width="52" height="5" fill="#7d6250" />}
      {(agent.status === 'dang-lam' || broken) && (
        <path d="M25 39h14v9H25z" fill={broken ? '#5c2430' : '#d7e0ef'} />
      )}
      {agent.status === 'hop' && <path d="M8 44h8v4H8zM48 44h8v4h-8z" fill="#d7e0ef" />}
      {seated && <path d="M11 53h4v9h-4zM49 53h4v9h-4z" fill="#5b4840" />}
    </svg>
  )
}
