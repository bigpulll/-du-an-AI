import { AGENT_IDS, ERROR_POOL, IDLE_POOL, MEETING_POOL, PROFILES, TASK_POOL } from './seed'
import type { Agent, AgentId, Snapshot, Status, Task } from './types'

export type Random = () => number

/** Mỗi agent giữ một trạng thái ít nhất chừng này lượt, đủ để đi tới nơi trong phòng 3D. */
export const MIN_TICKS = 2
const WAITING_PER_AGENT = 2
const MAX_DONE = 6

const pick = <T>(items: readonly T[], random: Random): T => items[Math.floor(random() * items.length)]

/** Bổ sung việc chờ và bỏ bớt việc đã xong cũ để danh sách không dài mãi. */
function balanceTasks(tasks: Task[]): Task[] {
  const result = [...tasks]
  let nextId = Math.max(0, ...tasks.map((t) => t.id)) + 1
  for (const agentId of AGENT_IDS) {
    while (result.filter((t) => t.agentId === agentId && t.state === 'cho').length < WAITING_PER_AGENT) {
      const pool = TASK_POOL[agentId]
      const open = new Set(result.filter((t) => t.state !== 'xong').map((t) => t.title))
      const offset = nextId % pool.length
      const title = [...pool.slice(offset), ...pool.slice(0, offset)].find((t) => !open.has(t))!
      result.push({ id: nextId++, title, agentId, state: 'cho' })
    }
  }
  // Việc xong được đưa lên đầu mảng, nên phần dư ở cuối là việc cũ nhất.
  const done = result.filter((t) => t.state === 'xong').slice(0, MAX_DONE)
  return [...done, ...result.filter((t) => t.state !== 'xong')]
}

function changeAgent(s: Snapshot, id: AgentId, status: Status, activity: string): Snapshot {
  return {
    ...s,
    agents: s.agents.map((a) => (a.id === id ? { ...a, status, activity, changedAt: s.tick } : a)),
  }
}

function startWork(s: Snapshot, id: AgentId): Snapshot {
  const task =
    s.tasks.find((t) => t.agentId === id && t.state === 'dang-lam') ??
    s.tasks.find((t) => t.agentId === id && t.state === 'cho')!
  const tasks = s.tasks.map((t) => (t.id === task.id ? { ...t, state: 'dang-lam' as const } : t))
  return changeAgent({ ...s, tasks: balanceTasks(tasks) }, id, 'dang-lam', task.title)
}

function finishWork(s: Snapshot, id: AgentId, random: Random): Snapshot {
  const task = s.tasks.find((t) => t.agentId === id && t.state === 'dang-lam')
  const tasks = task ? [{ ...task, state: 'xong' as const }, ...s.tasks.filter((t) => t.id !== task.id)] : s.tasks
  return changeAgent({ ...s, tasks: balanceTasks(tasks) }, id, 'ranh', pick(IDLE_POOL, random))
}

const joinMeeting = (s: Snapshot, id: AgentId) => changeAgent(s, id, 'hop', `Họp: ${s.meeting!.topic}`)

export function createSnapshot(): Snapshot {
  const agents: Agent[] = AGENT_IDS.map((id) => ({
    id,
    name: PROFILES[id].name,
    department: PROFILES[id].department,
    status: 'ranh',
    activity: IDLE_POOL[2],
    changedAt: -MIN_TICKS,
  }))
  const done: Task[] = [
    { id: 1, title: TASK_POOL['kinh-doanh'][2], agentId: 'kinh-doanh', state: 'xong' },
    { id: 2, title: TASK_POOL.it[3], agentId: 'it', state: 'xong' },
  ]
  let s: Snapshot = { tick: 0, agents, tasks: balanceTasks(done), meeting: null }
  for (const id of ['marketing', 'cskh', 'it'] as const) s = startWork(s, id)
  return { ...s, agents: s.agents.map((a) => ({ ...a, changedAt: -MIN_TICKS })) }
}

/** Một lượt mô phỏng: đúng một agent đổi trạng thái. */
export function step(previous: Snapshot, random: Random = Math.random): Snapshot {
  let s: Snapshot = { ...previous, tick: previous.tick + 1 }
  const ready = s.agents.filter((a) => s.tick - a.changedAt >= MIN_TICKS)
  const inMeeting = s.agents.filter((a) => a.status === 'hop')

  // Lỗi luôn được khắc phục trước, rồi agent làm tiếp việc dang dở.
  const broken = ready.find((a) => a.status === 'loi')
  if (broken) return startWork(s, broken.id)

  // Đã mở cuộc họp thì gọi cho đủ người, để không ai phải ngồi họp một mình.
  if (s.meeting && !s.meeting.started) {
    const guest = ready.find((a) => a.status === 'ranh' || a.status === 'dang-lam')
    if (guest) {
      s = joinMeeting(s, guest.id)
      const started = inMeeting.length + 1 >= s.meeting!.size
      return { ...s, meeting: { ...s.meeting!, started } }
    }
  }

  // Còn một người trong phòng nghĩa là họp xong.
  if (s.meeting?.started && inMeeting.length === 1) {
    return { ...startWork(s, inMeeting[0].id), meeting: null }
  }

  const candidates = ready.length > 0 ? ready : s.agents
  const agent = pick(candidates, random)
  const roll = random()

  switch (agent.status) {
    case 'ranh':
      if (!s.meeting && roll < 0.25) return openMeeting(s, agent.id, random)
      return startWork(s, agent.id)
    case 'dang-lam':
      if (roll < 0.25 && !s.agents.some((a) => a.status === 'loi')) {
        return changeAgent(s, agent.id, 'loi', `Lỗi: ${pick(ERROR_POOL[agent.id], random)}`)
      }
      if (!s.meeting && roll < 0.5) return openMeeting(s, agent.id, random)
      return finishWork(s, agent.id, random)
    case 'hop':
    case 'loi':
      return startWork(s, agent.id)
  }
}

function openMeeting(s: Snapshot, id: AgentId, random: Random): Snapshot {
  const meeting = { topic: pick(MEETING_POOL, random), size: random() < 0.5 ? 2 : 3, started: false }
  return joinMeeting({ ...s, meeting }, id)
}
