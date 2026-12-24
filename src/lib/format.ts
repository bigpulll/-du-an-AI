import { useEffect, useState } from 'react'

const zone = 'Asia/Ho_Chi_Minh'
const clock = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: zone })
const dayMonth = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', timeZone: zone })
const number = new Intl.NumberFormat('vi-VN')
const cents = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const fine = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 4, maximumFractionDigits: 4 })

export const count = (value: number) => number.format(value)
/** Số tiền nhỏ hiện bốn chữ số lẻ, vì một lần gọi thường chưa tới 1 cent. */
export const usd = (value: number) => `${(value !== 0 && value < 0.1 ? fine : cents).format(value)} USD`

export function time(at: number, now = Date.now()) {
  const sameDay = dayMonth.format(at) === dayMonth.format(now)
  return sameDay ? clock.format(at) : `${clock.format(at)}, ${dayMonth.format(at)}`
}

export function elapsed(from: number, now: number) {
  const minutes = Math.floor((now - from) / 60_000)
  if (minutes < 1) return 'dưới 1 phút'
  if (minutes < 60) return `${minutes} phút`
  const hours = Math.floor(minutes / 60)
  return hours < 24 ? `${hours} giờ` : `${Math.floor(hours / 24)} ngày`
}

export function useNow() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 20_000)
    return () => clearInterval(timer)
  }, [])
  return now
}
