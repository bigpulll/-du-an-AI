const query = matchMedia('(prefers-reduced-motion: reduce)')

/** Người dùng đã bật "giảm chuyển động" trong hệ điều hành. */
export const reducedMotion = () => query.matches
