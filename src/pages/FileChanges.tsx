import { useMemo } from 'react'
import type { ApprovalStatus, FileChange } from '../../shared/types'
import { type DiffLine, diffLines } from '../lib/diff'

const SIGN: Record<DiffLine['kind'], string> = { same: '', added: '+', removed: '−', skipped: '⋯' }
const SPOKEN: Partial<Record<DiffLine['kind'], string>> = { added: 'Thêm: ', removed: 'Bớt: ' }

const STATE: Record<ApprovalStatus, string> = { pending: 'Chưa áp dụng', approved: 'Đã áp dụng', revised: 'Không áp dụng', rejected: 'Không áp dụng', withdrawn: 'Không áp dụng' }

function Change({ change }: { change: FileChange }) {
  const lines = useMemo(() => diffLines(change.before, change.after ?? ''), [change.before, change.after])
  const total = (kind: DiffLine['kind']) => lines.filter((line) => line.kind === kind).length
  const deleting = change.action === 'delete'
  return (
    <li>
      <h4><b className={change.action}>{deleting ? 'Xoá' : 'Ghi đè'}</b> workspace/{change.path}</h4>
      <small>{deleting ? `Mất toàn bộ nội dung, ${total('removed')} dòng.` : `Thêm ${total('added')} dòng, bớt ${total('removed')} dòng.`}</small>
      {lines.length > 0 && (
        <div className="diff" role="region" tabIndex={0} aria-label={`Nội dung thay đổi của ${change.path}`}>
          {lines.map((line, index) => (
            <div key={index} className={line.kind}>
              <span aria-hidden="true">{SIGN[line.kind]}</span>
              <span>{SPOKEN[line.kind] && <span className="sr-only">{SPOKEN[line.kind]}</span>}{line.text || ' '}</span>
            </div>
          ))}
        </div>
      )}
    </li>
  )
}

/** Các file sẽ bị ghi đè hoặc xoá nếu đồng ý, kèm từng dòng thêm và bớt. */
export function FileChanges({ changes, status = 'pending' }: { changes: FileChange[]; status?: ApprovalStatus }) {
  if (!changes.length) return null
  return (
    <div>
      <h3 className="changes-title">Thay đổi file: {STATE[status].toLowerCase()}</h3>
      <ul className="changes">{changes.map((change) => <Change key={change.id} change={change} />)}</ul>
    </div>
  )
}

/** File mới của việc trong lệnh. Được chấm đạt, hoặc bạn đồng ý, thì mới ghi vào workspace/. */
export function DraftFiles({ files }: { files: { path: string; content: string }[] }) {
  if (!files.length) return null
  return (
    <div>
      <h3 className="changes-title">File nháp, chưa có trong workspace</h3>
      <ul className="changes">{files.map(({ path, content }) => (
        <li key={path}><details className="draft-file"><summary>{path}</summary><pre className="diff">{content}</pre></details></li>
      ))}</ul>
    </div>
  )
}

/** Đường dẫn đầy đủ, để chép thẳng vào File Explorer. */
export function CreatedFiles({ files, workspace }: { files: string[]; workspace: string | null }) {
  if (!files.length) return null
  const slash = workspace?.includes('\\') ? '\\' : '/'
  return (
    <div>
      <h3 className="changes-title">File đã tạo</h3>
      <ul className="changes">{files.map((file) => <li key={file}><code className="path">{[workspace ?? 'workspace', ...file.split('/')].join(slash)}</code></li>)}</ul>
    </div>
  )
}
