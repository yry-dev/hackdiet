import { describe, it, expect } from 'vitest'
import { computeTrendSeries, fitSlope, nextTrend, minMaxMean, slopeOverRange } from './trend.js'

describe('nextTrend', () => {
  it('matches the book\'s worked example from Pencil and Paper', () => {
    // "Today's weight 171.5, yesterday's trend 173.2" -> 173.0 after rounding.
    expect(nextTrend(173.2, 171.5)).toBeCloseTo(173.03, 5)
    expect(Number(nextTrend(173.2, 171.5).toFixed(1))).toBe(173.0)
  })

  it('moves one tenth of the way toward the weight', () => {
    expect(nextTrend(100, 110)).toBeCloseTo(101, 10)
    expect(nextTrend(100, 90)).toBeCloseTo(99, 10)
  })

  it('leaves the trend alone when the weight is already on it', () => {
    expect(nextTrend(80, 80)).toBe(80)
  })
})

describe('computeTrendSeries', () => {
  it('returns nothing for no usable entries', () => {
    expect(computeTrendSeries([])).toEqual([])
    expect(computeTrendSeries([{ date: '2026-01-01', weight: 0 }])).toEqual([])
    expect(computeTrendSeries([{ date: '2026-01-01', weight: NaN }])).toEqual([])
  })

  it('seeds the trend with the first weight, so trend[0] === weight[0]', () => {
    const s = computeTrendSeries([{ date: '2026-01-01', weight: 80 }])
    expect(s).toHaveLength(1)
    expect(s[0].trend).toBeCloseTo(80, 10)
  })

  it('applies the 10% rule day by day', () => {
    const s = computeTrendSeries([
      { date: '2026-01-01', weight: 80 },
      { date: '2026-01-02', weight: 82 },
      { date: '2026-01-03', weight: 81 },
    ])
    expect(s[0].trend).toBeCloseTo(80, 10)
    expect(s[1].trend).toBeCloseTo(80.2, 10)
    expect(s[2].trend).toBeCloseTo(80.28, 10)
  })

  it('carries the trend forward unchanged across skipped days', () => {
    const s = computeTrendSeries([
      { date: '2026-01-01', weight: 80 },
      { date: '2026-01-04', weight: 82 },
    ])
    expect(s.map((p) => p.date)).toEqual([
      '2026-01-01',
      '2026-01-02',
      '2026-01-03',
      '2026-01-04',
    ])
    expect(s[1].trend).toBeCloseTo(80, 10)
    expect(s[2].trend).toBeCloseTo(80, 10)
    expect(s[1].weight).toBeNull()
    expect(s[3].trend).toBeCloseTo(80.2, 10)
  })

  it('honours a carry-forward trend from a previous period', () => {
    const s = computeTrendSeries([{ date: '2026-01-01', weight: 171.5 }], 173.2)
    expect(s[0].trend).toBeCloseTo(173.03, 5)
  })

  it('ignores a zero or missing carry-forward, as the reference does', () => {
    const s = computeTrendSeries([{ date: '2026-01-01', weight: 90 }], 0)
    expect(s[0].trend).toBeCloseTo(90, 10)
  })

  it('sorts unordered input', () => {
    const s = computeTrendSeries([
      { date: '2026-01-03', weight: 81 },
      { date: '2026-01-01', weight: 80 },
      { date: '2026-01-02', weight: 82 },
    ])
    expect(s[0].date).toBe('2026-01-01')
    expect(s[2].trend).toBeCloseTo(80.28, 10)
  })

  it('lets a later duplicate entry for a date win', () => {
    const s = computeTrendSeries([
      { date: '2026-01-01', weight: 80 },
      { date: '2026-01-01', weight: 90 },
    ])
    expect(s).toHaveLength(1)
    expect(s[0].trend).toBeCloseTo(90, 10)
  })

  it('converges toward a stable weight', () => {
    const entries = []
    for (let i = 1; i <= 100; i++) {
      entries.push({ date: `2026-01-${String(i).padStart(2, '0')}`, weight: 70 })
    }
    const s = computeTrendSeries([{ date: '2025-12-31', weight: 90 }, ...entries.slice(0, 31)])
    expect(s[s.length - 1].trend).toBeLessThan(75)
    expect(s[s.length - 1].trend).toBeGreaterThan(70)
  })
})

describe('fitSlope', () => {
  it('returns zero for fewer than two points', () => {
    expect(fitSlope([])).toBe(0)
    expect(fitSlope([5])).toBe(0)
  })

  it('recovers the slope of a perfect line', () => {
    expect(fitSlope([1, 2, 3, 4, 5])).toBeCloseTo(1, 10)
    expect(fitSlope([10, 8, 6, 4, 2])).toBeCloseTo(-2, 10)
  })

  it('returns zero for a flat series', () => {
    expect(fitSlope([7, 7, 7, 7])).toBeCloseTo(0, 10)
  })

  it('fits a least-squares line through noisy points', () => {
    // y = 2x with alternating +/-1 noise; the noise cancels.
    expect(fitSlope([3, 3, 7, 7, 11])).toBeCloseTo(2, 10)
  })

  it('skips non-finite values rather than poisoning the fit', () => {
    expect(fitSlope([1, NaN, 2, 3])).toBeCloseTo(1, 10)
  })
})

describe('minMaxMean', () => {
  it('summarises a series', () => {
    expect(minMaxMean([3, 1, 2])).toEqual({ min: 1, max: 3, mean: 2, n: 3 })
  })

  it('reports NaN for an empty series', () => {
    const r = minMaxMean([])
    expect(r.n).toBe(0)
    expect(r.mean).toBeNaN()
  })
})

describe('slopeOverRange', () => {
  const series = [
    { date: '2026-01-01', trend: 10 },
    { date: '2026-01-02', trend: 9 },
    { date: '2026-01-03', trend: 8 },
    { date: '2026-01-04', trend: 7 },
  ]

  it('fits over the whole series by default', () => {
    expect(slopeOverRange(series)).toBeCloseTo(-1, 10)
  })

  it('restricts the fit to the window', () => {
    expect(slopeOverRange(series, '2026-01-03')).toBeCloseTo(-1, 10)
    expect(slopeOverRange(series, '2026-01-04')).toBe(0)
  })
})
