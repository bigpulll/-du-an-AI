import { useSyncExternalStore } from 'react'

export const PAGES = {
  'tong-quan': 'Tổng quan',
  lenh: 'Lệnh',
  'nhan-su-ai': 'Nhân sự AI',
  'cong-viec': 'Công việc',
  'cho-duyet': 'Chờ duyệt',
  'chi-phi': 'Chi phí',
  'nhat-ky': 'Nhật ký',
  'van-phong-3d': 'Văn phòng 3D',
} as const
export type PageId = keyof typeof PAGES

const read = (): PageId => {
  const id = location.hash.replace(/^#\/?/, '')
  return id in PAGES ? (id as PageId) : 'tong-quan'
}
const subscribe = (listener: () => void) => {
  addEventListener('hashchange', listener)
  return () => removeEventListener('hashchange', listener)
}

export const usePage = () => useSyncExternalStore(subscribe, read)
export const href = (page: PageId) => `#/${page}`
