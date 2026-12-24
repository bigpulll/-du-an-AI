import { useSyncExternalStore } from 'react'
import { createSnapshot, step } from './simulation'
import type { Snapshot } from './types'

/**
 * Nguồn dữ liệu duy nhất của cả ba trang.
 * Khi có backend, chỉ cần thay phần hẹn giờ bên dưới bằng dữ liệu từ máy chủ.
 */
let snapshot: Snapshot = createSnapshot()
const listeners = new Set<() => void>()
let timer: ReturnType<typeof setTimeout> | undefined

function schedule() {
  timer = setTimeout(
    () => {
      snapshot = step(snapshot)
      listeners.forEach((notify) => notify())
      schedule()
    },
    4000 + Math.random() * 2000,
  )
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (listeners.size === 1) schedule()
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) clearTimeout(timer)
  }
}

export const useCompany = () => useSyncExternalStore(subscribe, () => snapshot)
