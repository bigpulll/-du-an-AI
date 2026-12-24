import type { CastId, OfficeAgent } from './agents'
import { BubbleLayout } from './Bubbles'
import { Character } from './Character'

export function People({ agents, selected, onSelect }: { agents: OfficeAgent[]; selected: CastId | null; onSelect: (id: CastId) => void }) {
  return (
    <>
      {agents.map((agent, i) => (
        <Character key={agent.id} agent={agent} index={i} selected={agent.id === selected} onSelect={onSelect} />
      ))}
      <BubbleLayout />
    </>
  )
}
