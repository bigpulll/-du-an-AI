const VN_OFFSET = 7 * 3_600_000

/** Ngày theo giờ Việt Nam (UTC+7, không đổi giờ theo mùa), YYYY-MM-DD. */
export const vnDay = (at: number) => new Date(at + VN_OFFSET).toISOString().slice(0, 10)

/** Mốc 0 giờ Việt Nam của ngày chứa thời điểm này. */
export const vnDayStart = (at: number) => Date.parse(`${vnDay(at)}T00:00:00Z`) - VN_OFFSET
