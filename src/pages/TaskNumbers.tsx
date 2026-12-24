import type { TaskData } from '../../shared/types'
import { FAKE_DATA_LABEL } from '../../shared/types'

/** Số do mã tính, đặt cạnh lời diễn giải của model để đối chiếu. */
export function TaskNumbers({ data }: { data: TaskData | null }) {
  if (!data) return null
  const [year, month, day] = data.asOf.split('-')
  return (
    <div className="numbers">
      {data.unmatched.length > 0 && (
        <p className="mismatch" role="note"><b>Kiểm tra lại:</b> agent viết {data.unmatched.join('; ')} nhưng số này không có trong số liệu hay tài liệu được đọc.</p>
      )}
      <details>
        <summary>Số liệu do code tính, tới ngày {day}/{month}/{year} <span className="fake">{FAKE_DATA_LABEL}</span></summary>
        <ul className="findings">{data.findings.map((line) => <li key={line}>{line}</li>)}</ul>
        {data.tables.map(({ title, columns, rows }) => (
          <div className="table" key={title} role="region" tabIndex={0} aria-label={title}>
            <table>
              <caption>{title}</caption>
              <thead><tr>{columns.map((column) => <th scope="col" key={column}>{column}</th>)}</tr></thead>
              <tbody>{rows.map((row, index) => <tr key={index}>{row.map((cell, at) => <td key={at}>{cell}</td>)}</tr>)}</tbody>
            </table>
          </div>
        ))}
      </details>
    </div>
  )
}
