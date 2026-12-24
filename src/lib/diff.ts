export interface DiffLine { kind: 'same' | 'added' | 'removed' | 'skipped'; text: string }

/** Số dòng không đổi giữ lại quanh mỗi chỗ đổi. */
const CONTEXT = 3
/** Bảng so sánh lớn hơn mức này thì hiện cả đoạn cũ rồi cả đoạn mới, để trình duyệt không bị đứng. */
const MAX_CELLS = 4_000_000

/** So sánh theo dòng. Chỉ thu gọn dòng không đổi, mọi dòng thêm và bớt đều được trả về. */
export function diffLines(before: string, after: string): DiffLine[] {
  const a = split(before)
  const b = split(after)
  // Cả hai cùng kết thúc bằng xuống dòng thì phần trống cuối không phải một dòng. Chỉ một bên có thì đó là khác biệt.
  if ((!a.length || a.at(-1) === '') && (!b.length || b.at(-1) === '')) {
    a.pop()
    b.pop()
  }
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let end = 0
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++
  const same = (text: string): DiffLine => ({ kind: 'same', text })
  return collapse([
    ...a.slice(0, start).map(same),
    ...middle(a.slice(start, a.length - end), b.slice(start, b.length - end)),
    ...a.slice(a.length - end).map(same),
  ])
}

const split = (text: string) => (text === '' ? [] : text.split('\n'))

function middle(a: string[], b: string[]): DiffLine[] {
  const removed = (text: string): DiffLine => ({ kind: 'removed', text })
  const added = (text: string): DiffLine => ({ kind: 'added', text })
  if (a.length * b.length > MAX_CELLS) return [...a.map(removed), ...b.map(added)]
  // common[i][j]: số dòng chung nhiều nhất của phần còn lại, tính từ dòng i và dòng j.
  const width = b.length + 1
  const common = new Uint32Array((a.length + 1) * width)
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      common[i * width + j] = a[i] === b[j] ? common[(i + 1) * width + j + 1]! + 1 : Math.max(common[(i + 1) * width + j]!, common[i * width + j + 1]!)
    }
  }
  const lines: DiffLine[] = []
  let i = 0
  let j = 0
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      lines.push({ kind: 'same', text: a[i]! })
      i++
      j++
    } else if (i < a.length && (j === b.length || common[(i + 1) * width + j]! >= common[i * width + j + 1]!)) lines.push(removed(a[i++]!))
    else lines.push(added(b[j++]!))
  }
  return lines
}

function collapse(lines: DiffLine[]): DiffLine[] {
  const near = new Uint8Array(lines.length)
  lines.forEach((line, index) => {
    if (line.kind !== 'same') near.fill(1, Math.max(0, index - CONTEXT), index + CONTEXT + 1)
  })
  const result: DiffLine[] = []
  for (let index = 0; index < lines.length;) {
    if (near[index]) {
      result.push(lines[index++]!)
      continue
    }
    const from = index
    while (index < lines.length && !near[index]) index++
    // Một dòng thì hiện luôn, thu gọn cũng không ngắn hơn.
    result.push(index - from === 1 ? lines[from]! : { kind: 'skipped', text: `${index - from} dòng không đổi` })
  }
  return result
}
