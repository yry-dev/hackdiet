import { describe, it, expect } from 'vitest'
import { migrate, emptyState, DEFAULT_SETTINGS, SCHEMA_VERSION } from './storage.js'

describe('emptyState', () => {
  it('starts at the current schema version with no entries', () => {
    const s = emptyState()
    expect(s.version).toBe(SCHEMA_VERSION)
    expect(s.entries).toEqual({})
    expect(s.settings).toEqual(DEFAULT_SETTINGS)
  })

  it('hands out a fresh copy each time', () => {
    const a = emptyState()
    a.settings.weightUnit = 'kg'
    expect(emptyState().settings.weightUnit).toBe(DEFAULT_SETTINGS.weightUnit)
  })
})

describe('migrate', () => {
  it('leaves a day with no rung recorded as having no rung', () => {
    const s = migrate({
      entries: {
        '2026-01-01': { weightKg: 80, rung: null, flag: false, comment: '' },
        '2026-01-02': { weightKg: 80 },
      },
    })
    expect(s.entries['2026-01-01'].rung).toBeNull()
    expect(s.entries['2026-01-02'].rung).toBeNull()
  })

  it('survives a round trip without gaining rungs', () => {
    const original = { entries: { '2026-01-01': { weightKg: 80, rung: null, flag: false, comment: '' } } }
    const once = migrate(original)
    const twice = migrate(JSON.parse(JSON.stringify(once)))
    expect(twice.entries['2026-01-01'].rung).toBeNull()
  })

  it('falls back to an empty state for junk input', () => {
    expect(migrate(null).entries).toEqual({})
    expect(migrate('nope').entries).toEqual({})
    expect(migrate(42).entries).toEqual({})
  })

  it('keeps well-formed entries', () => {
    const s = migrate({
      entries: {
        '2026-01-01': { weightKg: 80, rung: 12, flag: true, comment: 'hi' },
      },
    })
    expect(s.entries['2026-01-01']).toEqual({
      weightKg: 80,
      rung: 12,
      flag: true,
      comment: 'hi',
    })
  })

  it('drops entries whose key is not an ISO date', () => {
    const s = migrate({ entries: { nonsense: { weightKg: 80 }, '2026-01-01': { weightKg: 80 } } })
    expect(Object.keys(s.entries)).toEqual(['2026-01-01'])
  })

  it('nulls out an unusable weight rather than dropping the day', () => {
    const s = migrate({
      entries: { '2026-01-01': { weightKg: 'heavy', comment: 'kept' } },
    })
    expect(s.entries['2026-01-01'].weightKg).toBeNull()
    expect(s.entries['2026-01-01'].comment).toBe('kept')
  })

  it('rejects a non-positive weight', () => {
    expect(migrate({ entries: { '2026-01-01': { weightKg: 0 } } }).entries['2026-01-01'].weightKg)
      .toBeNull()
    expect(migrate({ entries: { '2026-01-01': { weightKg: -5 } } }).entries['2026-01-01'].weightKg)
      .toBeNull()
  })

  it('clamps rungs to the ladder', () => {
    const s = migrate({
      entries: {
        '2026-01-01': { rung: 500 },
        '2026-01-02': { rung: -3 },
        '2026-01-03': { rung: 'x' },
      },
    })
    expect(s.entries['2026-01-01'].rung).toBe(48)
    expect(s.entries['2026-01-02'].rung).toBe(0)
    expect(s.entries['2026-01-03'].rung).toBeNull()
  })

  it('fills missing settings from the defaults', () => {
    const s = migrate({ settings: { weightUnit: 'kg' } })
    expect(s.settings.weightUnit).toBe('kg')
    expect(s.settings.energyUnit).toBe(DEFAULT_SETTINGS.energyUnit)
  })

  it('coerces a non-string comment to empty', () => {
    const s = migrate({ entries: { '2026-01-01': { weightKg: 80, comment: { a: 1 } } } })
    expect(s.entries['2026-01-01'].comment).toBe('')
  })

  it('survives a null entry value', () => {
    const s = migrate({ entries: { '2026-01-01': null } })
    expect(s.entries['2026-01-01']).toBeUndefined()
  })
})
