import { useSyncExternalStore } from 'react'
import type { Agent, Snapshot } from '../../shared/types'

export interface Live {
  /** connecting: chưa nhận dữ liệu lần nào. lost: đang tự nối lại, data (nếu có) là bản cuối. */
  link: 'connecting' | 'live' | 'lost'
  data: Snapshot | null
}

let state: Live = { link: 'connecting', data: null }
const listeners = new Set<() => void>()
let source: EventSource | null = null
let timer: ReturnType<typeof setTimeout> | undefined

function set(next: Live) {
  state = next
  for (const listener of listeners) listener()
}

/** Máy chủ gửi nhịp mỗi 5 giây. Quá lâu không thấy gì thì nối lại: máy vừa ngủ dậy, hoặc proxy của Vite giữ kết nối dù backend đã tắt. */
function expectSignal() {
  clearTimeout(timer)
  timer = setTimeout(reconnect, 12_000)
}

function reconnect() {
  source?.close()
  set({ ...state, link: 'lost' })
  connect()
}

function connect() {
  const current = new EventSource('/api/events')
  source = current
  expectSignal()
  current.onmessage = (event) => {
    expectSignal()
    set({ link: 'live', data: JSON.parse(event.data as string) as Snapshot })
  }
  current.addEventListener('ping', expectSignal)
  current.onerror = () => {
    if (current !== source) return
    set({ ...state, link: 'lost' })
    // Trình duyệt tự nối lại khi rớt mạng, nhưng bỏ cuộc nếu máy chủ trả về mã lỗi.
    if (current.readyState === EventSource.CLOSED) {
      clearTimeout(timer)
      timer = setTimeout(connect, 3000)
    }
  }
}

function subscribe(listener: () => void) {
  if (!listeners.size) connect()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (listeners.size) return
    clearTimeout(timer)
    source?.close()
    source = null
  }
}

export const useLive = () => useSyncExternalStore(subscribe, () => state)

const NO_AGENTS: Agent[] = []
/** Trạng thái các agent, tự cập nhật. Rỗng khi chưa nối được backend. */
export const useAgents = (): Agent[] => useLive().data?.agents ?? NO_AGENTS
