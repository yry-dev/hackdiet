import { describe, it, expect } from 'vitest'
import {
  isIsoDate,
  daysInMonth,
  daysBetween,
  addDays,
  dateRange,
  dayName,
  monthKey,
  monthLabel,
  startOfMonth,
  endOfMonth,
  addMonths,
  formatDate,
  toIso,
} from './dates.js'

describe('isIsoDate', () => {
  it('accepts real calendar dates', () => {
    expect(isIsoDate('2026-08-10')).toBe(true)
    expect(isIsoDate('2024-02-29')).toBe(true)
  })

  it('rejects malformed and impossible dates', () => {
    expect(isIsoDate('2026-8-10')).toBe(false)
    expect(isIsoDate('2026-13-01')).toBe(false)
    expect(isIsoDate('2026-02-30')).toBe(false)
    expect(isIsoDate('2025-02-29')).toBe(false)
    expect(isIsoDate('')).toBe(false)
    expect(isIsoDate(null)).toBe(false)
  })
})

describe('daysInMonth', () => {
  it('knows month lengths and leap years', () => {
    expect(daysInMonth(2026, 1)).toBe(31)
    expect(daysInMonth(2026, 2)).toBe(28)
    expect(daysInMonth(2024, 2)).toBe(29)
    expect(daysInMonth(2000, 2)).toBe(29)
    expect(daysInMonth(1900, 2)).toBe(28)
    expect(daysInMonth(2026, 4)).toBe(30)
  })
})

describe('daysBetween', () => {
  it('counts forward and backward', () => {
    expect(daysBetween('2026-01-01', '2026-01-11')).toBe(10)
    expect(daysBetween('2026-01-11', '2026-01-01')).toBe(-10)
    expect(daysBetween('2026-01-01', '2026-01-01')).toBe(0)
  })

  it('crosses month and year boundaries', () => {
    expect(daysBetween('2026-01-31', '2026-02-01')).toBe(1)
    expect(daysBetween('2025-12-31', '2026-01-01')).toBe(1)
    expect(daysBetween('2026-01-01', '2027-01-01')).toBe(365)
  })

  it('is immune to daylight saving shifts', () => {
    // US DST begins 2026-03-08; a naive local-time diff would give 89.96 days.
    expect(daysBetween('2026-03-01', '2026-05-30')).toBe(90)
  })
})

describe('addDays', () => {
  it('moves forward and backward across boundaries', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  })

  it('is the inverse of daysBetween', () => {
    expect(addDays('2026-01-01', daysBetween('2026-01-01', '2026-07-04'))).toBe('2026-07-04')
  })
})

describe('dateRange', () => {
  it('is inclusive of both ends', () => {
    expect(dateRange('2026-01-01', '2026-01-03')).toEqual([
      '2026-01-01',
      '2026-01-02',
      '2026-01-03',
    ])
  })

  it('is empty when the end precedes the start', () => {
    expect(dateRange('2026-01-03', '2026-01-01')).toEqual([])
  })
})

describe('month helpers', () => {
  it('derives keys, labels and bounds', () => {
    expect(monthKey('2026-08-10')).toBe('2026-08')
    expect(monthLabel('2026-08')).toBe('August 2026')
    expect(startOfMonth('2026-08-10')).toBe('2026-08-01')
    expect(endOfMonth('2026-02-10')).toBe('2026-02-28')
    expect(endOfMonth('2024-02-10')).toBe('2024-02-29')
  })

  it('shifts month keys across years', () => {
    expect(addMonths('2026-01', -1)).toBe('2025-12')
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2026-06', 12)).toBe('2027-06')
  })
})

describe('formatting', () => {
  it('names weekdays', () => {
    expect(dayName('2026-08-10')).toBe('Mon')
  })

  it('formats a readable date', () => {
    expect(formatDate('2026-08-10')).toBe('10 Aug 2026')
  })

  it('uses local components when converting a Date', () => {
    expect(toIso(new Date(2026, 7, 10, 23, 30))).toBe('2026-08-10')
  })
})
