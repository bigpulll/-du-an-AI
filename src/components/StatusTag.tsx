import { STATUS_LABEL, type Status } from '../data/types'

/** Mỗi trạng thái có hình riêng, không chỉ phân biệt bằng màu. */
const SHAPE: Record<Status, string> = {
  ranh: 'M8 3a5 5 0 1 0 0 10A5 5 0 0 0 8 3Zm0 2a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z',
  'dang-lam': 'M4.5 2.5v11l9-5.5z',
  hop: 'M2 4h5v8H2zM9 4h5v8H9z',
  loi: 'M8 1.5 15 14H1zM7.2 6v4h1.6V6zm0 5v1.5h1.6V11z',
}

export function StatusTag({ status }: { status: Status }) {
  return (
    <span className="status" data-status={status}>
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path fillRule="evenodd" d={SHAPE[status]} />
      </svg>
      {STATUS_LABEL[status]}
    </span>
  )
}
