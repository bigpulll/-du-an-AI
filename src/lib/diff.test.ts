import { describe, expect, it } from 'vitest'
import { diffLines } from './diff'

const show = (before: string, after: string) => diffLines(before, after).map(({ kind, text }) => `${{ same: ' ', added: '+', removed: '-', skipped: '~' }[kind]}${text}`)

describe('so sánh nội dung file', () => {
  it('chỉ ra đúng dòng thêm và bớt', () => {
    expect(show('a\nb\nc\n', 'a\nB\nc\nd\n')).toEqual([' a', '-b', '+B', ' c', '+d'])
  })
  it('xoá file thì hiện mọi dòng sẽ mất', () => expect(show('a\nb\n', '')).toEqual(['-a', '-b']))
  it('file trống', () => expect(show('', 'a')).toEqual(['+a']))
  it('khác mỗi xuống dòng cuối cũng phải hiện', () => expect(show('a', 'a\n')).toEqual([' a', '+']))
  it('thu gọn đoạn dài không đổi, giữ mọi thay đổi', () => {
    const lines = Array.from({ length: 30 }, (_, index) => `dòng ${index}`)
    const after = lines.map((line, index) => (index === 15 ? 'mới' : line))
    expect(show(lines.join('\n'), after.join('\n'))).toEqual(['~12 dòng không đổi', ' dòng 12', ' dòng 13', ' dòng 14', '-dòng 15', '+mới', ' dòng 16', ' dòng 17', ' dòng 18', '~11 dòng không đổi'])
  })
  it('file rất dài vẫn xong nhanh và không giấu dòng nào', () => {
    const make = (mark: string) => Array.from({ length: 20_000 }, (_, index) => `${mark}${index}`).join('\n')
    expect(diffLines(make('a'), make('b'))).toHaveLength(40_000)
  })
})
