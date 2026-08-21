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
  const monthOnly = [
    'Date,Weight,Rung,Flag,Comment',
    'StartTrend,0,1,1234567890,1234567890,1.0',
    '2026-08-01,171.5,12,0,',
    '2026-08-02,170.8,12,1,ate the whole cake',
    '2026-08-03,,,,',
    '2026-08-04,169.9,,0,',
  ].join('\r\n')

  // The shape of a whole-database export, as Fourmilab writes it.
  const database = [
    'Epoch,2026-08-10T21:35:25Z',
    'User,1.0,fls,,,,someone@example.com,2023-10-15T17:19:34Z',
    'Preferences,1.0,pound,pound,calorie,0,.',
    'Diet-Plan,1.0,-500,200,180,2026-01-01T00:00:00Z,0',
    monthOnly,
  ].join('\r\n')

  it('reads a bare month of day rows', () => {
    const { entries, skipped, errors } = parseCsv(monthOnly, 'lb')
    expect(errors).toEqual([])
    expect(entries).toHaveLength(3)
    // The header, the StartTrend line, and the all-blank day are all skipped.
    expect(skipped).toBe(3)
  })

  it('takes the unit from the file rather than the fallback', () => {
    // The fallback says kg, but the file's Preferences record says pound.
    const { entries, unit } = parseCsv(database, 'kg')
    expect(unit).toBe('lb')
    expect(fromKg(entries[0].weightKg, 'lb')).toBeCloseTo(171.5, 6)
  })

  it('falls back to the given unit when the file does not say', () => {
    const { entries, unit, settings } = parseCsv(monthOnly, 'lb')
    expect(unit).toBe('lb')
    expect(settings).toBeNull()
    expect(fromKg(entries[0].weightKg, 'lb')).toBeCloseTo(171.5, 6)
  })

  it('reads the settings and plan records', () => {
    const { settings, plan } = parseCsv(database, 'kg')
    expect(settings).toMatchObject({ weightUnit: 'lb', energyUnit: 'cal' })
    expect(plan.dailyCalories).toBe(-500)
    expect(plan.startDate).toBe('2026-01-01')
    expect(fromKg(plan.startKg, 'lb')).toBeCloseTo(200, 6)
    expect(fromKg(plan.goalKg, 'lb')).toBeCloseTo(180, 6)
  })

  it("treats the reference's 1970 timestamp as no date at all", () => {
    const { plan } = parseCsv('Diet-Plan,1.0,-500,0,0,1970-01-01T00:00:00Z,0', 'kg')
    expect(plan.startDate).toBeNull()
    expect(plan.startKg).toBeNull()
  })

  it('reads rung, flag and comment', () => {
    const { entries } = parseCsv(monthOnly, 'lb')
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
  const db = {
    entries: {
      '2026-08-02': { weightKg: toKg(170.8, 'lb'), rung: 12, flag: true, comment: 'x,y' },
      '2026-08-01': { weightKg: toKg(171.5, 'lb'), rung: null, flag: false, comment: '' },
    },
    settings: {
      weightUnit: 'lb',
      energyUnit: 'cal',
      heightCm: 175,
      goalKg: toKg(160, 'lb'),
      showRungs: true,
      chartRange: 90,
      chartFrom: null,
      chartTo: null,
    },
    plan: {
      startDate: '2026-01-01',
      startKg: toKg(200, 'lb'),
      goalKg: toKg(180, 'lb'),
      dailyCalories: -500,
      mode: 'calories',
      targetDate: null,
    },
  }

  const lines = (options = {}) => toCsv(db, { unit: 'lb', now: 0, ...options }).split('\r\n')

  it('writes the database records in the reference order', () => {
    const l = lines()
    expect(l[0]).toBe('Epoch,1970-01-01T00:00:00Z')
    expect(l[1]).toMatch(/^User,1\.0,/)
    expect(l[2]).toMatch(/^Preferences,1\.0,pound,pound,calorie,0,\./)
    expect(l[3]).toMatch(/^Diet-Plan,1\.0,-500,200\.0,180\.0,2026-01-01T00:00:00Z,0/)
    expect(l[4]).toBe('Date,Weight,Rung,Flag,Comment')
    expect(l[5]).toMatch(/^StartTrend,/)
  })

  it('writes every day of each month the log touches', () => {
    // Two logged days in August, but August has 31 of them.
    const days = lines().filter((l) => /^\d{4}-\d{2}-\d{2},/.test(l))
    expect(days).toHaveLength(31)
    expect(days[0]).toMatch(/^2026-08-01,171\.5,,0,/)
    expect(days[30]).toBe('2026-08-31,,,0,')
  })

  it('starts a fresh month block for each month', () => {
    const csv = toCsv(
      { entries: { '2026-01-05': { weightKg: 80 }, '2026-03-05': { weightKg: 79 } } },
      { unit: 'kg', now: 0 },
    )
    expect(csv.split('Date,Weight,Rung,Flag,Comment').length - 1).toBe(2)
    // The empty February between them is not invented.
    expect(csv).not.toContain('2026-02-')
  })

  it('quotes a comment containing a comma', () => {
    expect(toCsv(db, { unit: 'lb', now: 0 })).toContain('"x,y"')
  })

  it("carries the month's opening trend into StartTrend", () => {
    const l = lines({ trend: [{ date: '2026-07-31', trend: toKg(172, 'lb') }] })
    expect(l[5].split(',')[1]).toMatch(/^172\.0+$/)
  })

  it('round-trips the whole database through parseCsv', () => {
    const csv = toCsv(db, { unit: 'lb', digits: 4, now: 0 })
    const back = parseCsv(csv, 'kg')

    expect(back.unit).toBe('lb')
    expect(back.entries).toHaveLength(2)
    expect(back.entries[0].date).toBe('2026-08-01')
    expect(back.entries[0].weightKg).toBeCloseTo(db.entries['2026-08-01'].weightKg, 6)
    expect(back.entries[1].flag).toBe(true)
    expect(back.entries[1].comment).toBe('x,y')

    expect(back.settings).toMatchObject({
      weightUnit: 'lb',
      energyUnit: 'cal',
      heightCm: 175,
      showRungs: true,
      chartRange: 90,
    })
    expect(back.settings.goalKg).toBeCloseTo(db.settings.goalKg, 6)
    expect(back.plan).toMatchObject({
      dailyCalories: -500,
      mode: 'calories',
      startDate: '2026-01-01',
      targetDate: null,
    })
    expect(back.plan.startKg).toBeCloseTo(db.plan.startKg, 6)
  })

  it('accepts a bare array of entries', () => {
    const csv = toCsv([{ date: '2026-01-01', weightKg: null, rung: 3, flag: false, comment: '' }], {
      unit: 'kg',
      now: 0,
    })
    expect(csv).toContain('2026-01-01,,3,0,')
  })
})
