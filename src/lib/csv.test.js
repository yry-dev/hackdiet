import { describe, it, expect } from 'vitest'
import { parseCsv, toCsv, parseCsvLine, encodeCsvLine } from './csv.js'
import { fromKg, toKg } from './units.js'

describe('parseCsvLine', () => {
  it('splits plain fields', () => {
    expect(parseCsvLine('a,b,c')).toEqual(['a', 'b', 'c'])
  })

  it('keeps commas inside quoted fields', () => {
    expect(parseCsvLine('a,"b,c",d')).toEqual(['a', 'b,c', 'd'])
  })

  it('unescapes doubled quotes', () => {
    expect(parseCsvLine('a,"say ""hi""",c')).toEqual(['a', 'say "hi"', 'c'])
  })

  it('preserves empty fields', () => {
    expect(parseCsvLine('a,,c')).toEqual(['a', '', 'c'])
  })
})

describe('encodeCsvLine', () => {
  it('leaves plain fields alone', () => {
    expect(encodeCsvLine(['a', 'b'])).toBe('a,b')
  })

  it('quotes fields containing a comma, quote, or newline', () => {
    expect(encodeCsvLine(['a,b'])).toBe('"a,b"')
    expect(encodeCsvLine(['say "hi"'])).toBe('"say ""hi"""')
    expect(encodeCsvLine(['a\nb'])).toBe('"a\nb"')
  })

  it('renders null and undefined as empty', () => {
    expect(encodeCsvLine([null, undefined])).toBe(',')
  })
})

describe('parseCsv', () => {
  const fourmilab = [
    'Date,Weight,Rung,Flag,Comment',
    'StartTrend,0,pound,1234567890,1234567890,1.0',
    '2026-08-01,171.5,12,0,',
    '2026-08-02,170.8,12,1,ate the whole cake',
    '2026-08-03,,,,',
    '2026-08-04,169.9,,0,',
  ].join('\r\n')

  it('reads a Fourmilab-format export', () => {
    const { entries, skipped, errors } = parseCsv(fourmilab, 'lb')
    expect(errors).toEqual([])
    expect(entries).toHaveLength(3)
    // The header, the StartTrend line, and the all-blank day are all skipped.
    expect(skipped).toBe(3)
  })

  it('converts weights from the file unit into kilograms', () => {
    const { entries } = parseCsv(fourmilab, 'lb')
    expect(fromKg(entries[0].weightKg, 'lb')).toBeCloseTo(171.5, 6)
  })

  it('reads rung, flag and comment', () => {
    const { entries } = parseCsv(fourmilab, 'lb')
    expect(entries[1]).toMatchObject({
      date: '2026-08-02',
      rung: 12,
      flag: true,
      comment: 'ate the whole cake',
    })
    expect(entries[0].flag).toBe(false)
    expect(entries[2].rung).toBeNull()
  })

  it('ignores any line without a strict ISO date', () => {
    const { entries, skipped } = parseCsv(
      ['not a date,1,2,3', '2026-13-01,80,,,', '2026-02-30,80,,,', '2026-01-01,80,,,'].join('\n'),
      'kg',
    )
    expect(entries).toHaveLength(1)
    expect(entries[0].date).toBe('2026-01-01')
    expect(skipped).toBe(3)
  })

  it('accepts a comma as a decimal separator', () => {
    const { entries } = parseCsv('2026-01-01,"72,5",,,', 'kg')
    expect(entries[0].weightKg).toBeCloseTo(72.5, 10)
  })

  it('reports an unusable weight instead of importing garbage', () => {
    const { entries, errors } = parseCsv('2026-01-01,heavy,,,', 'kg')
    expect(entries).toHaveLength(0)
    expect(errors).toHaveLength(1)
    expect(errors[0]).toContain('Line 1')
  })

  it('rejects a non-positive weight', () => {
    const { errors } = parseCsv('2026-01-01,0,,,\n2026-01-02,-5,,,', 'kg')
    expect(errors).toHaveLength(2)
  })

  it('clamps rungs to the 0..48 ladder', () => {
    const { entries } = parseCsv('2026-01-01,80,99,,\n2026-01-02,80,-5,,', 'kg')
    expect(entries[0].rung).toBe(48)
    expect(entries[1].rung).toBe(0)
  })

  it('handles bare LF, CRLF and CR line endings', () => {
    for (const eol of ['\n', '\r\n', '\r']) {
      const { entries } = parseCsv(['2026-01-01,80,,,', '2026-01-02,81,,,'].join(eol), 'kg')
      expect(entries).toHaveLength(2)
    }
  })

  it('keeps a comment-only day', () => {
    const { entries } = parseCsv('2026-01-01,,,,just a note', 'kg')
    expect(entries).toHaveLength(1)
    expect(entries[0].weightKg).toBeNull()
    expect(entries[0].comment).toBe('just a note')
  })
})

describe('toCsv', () => {
  const entries = [
    { date: '2026-08-02', weightKg: toKg(170.8, 'lb'), rung: 12, flag: true, comment: 'x,y' },
    { date: '2026-08-01', weightKg: toKg(171.5, 'lb'), rung: null, flag: false, comment: '' },
  ]

  it('writes the Fourmilab header', () => {
    const lines = toCsv(entries, { unit: 'lb' }).split('\r\n')
    expect(lines[0]).toBe('Date,Weight,Rung,Flag,Comment')
    expect(lines[1]).toMatch(/^StartTrend,0,lb,/)
  })

  it('sorts rows by date', () => {
    const lines = toCsv(entries, { unit: 'lb' }).split('\r\n')
    expect(lines[2]).toMatch(/^2026-08-01/)
    expect(lines[3]).toMatch(/^2026-08-02/)
  })

  it('quotes a comment containing a comma', () => {
    expect(toCsv(entries, { unit: 'lb' })).toContain('"x,y"')
  })

  it('round-trips through parseCsv without losing data', () => {
    const { entries: back } = parseCsv(toCsv(entries, { unit: 'lb', digits: 4 }), 'lb')
    expect(back).toHaveLength(2)
    expect(back[0].date).toBe('2026-08-01')
    expect(back[0].weightKg).toBeCloseTo(entries[1].weightKg, 6)
    expect(back[1].flag).toBe(true)
    expect(back[1].comment).toBe('x,y')
  })

  it('leaves the weight column empty for a day with no weigh-in', () => {
    const csv = toCsv([{ date: '2026-01-01', weightKg: null, rung: 3, flag: false, comment: '' }], {
      unit: 'kg',
    })
    expect(csv).toContain('2026-01-01,,3,0,')
  })
})
