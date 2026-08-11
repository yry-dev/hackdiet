import { describe, it, expect } from 'vitest'
import {
  dailyCalories,
  bmi,
  bmiCategory,
  summarise,
  projectGoalDate,
  variance,
  varianceBand,
} from './stats.js'
import { computeTrendSeries } from './trend.js'
import { toKg } from './units.js'

describe('dailyCalories', () => {
  it('matches the book\'s worked example', () => {
    // Pencil and Paper: trend 167 -> 160 lb over 31 days is a 790 cal/day deficit.
    const slopeLbPerDay = -7 / 31
    const slopeKgPerDay = toKg(slopeLbPerDay, 'lb')
    expect(Math.abs(dailyCalories(slopeKgPerDay, 'lb'))).toBeCloseTo(790, 0)
  })

  it('uses 7716 calories per kilogram', () => {
    expect(dailyCalories(-1, 'kg')).toBeCloseTo(-7716, 6)
  })

  it('uses 3500 calories per pound', () => {
    expect(dailyCalories(toKg(-1, 'lb'), 'lb')).toBeCloseTo(-3500, 6)
  })

  it('reports stone deficits per pound, as the reference does', () => {
    expect(dailyCalories(toKg(-1, 'lb'), 'st')).toBeCloseTo(-3500, 6)
  })

  it('signs a gain positive and a loss negative', () => {
    expect(dailyCalories(0.01, 'kg')).toBeGreaterThan(0)
    expect(dailyCalories(-0.01, 'kg')).toBeLessThan(0)
  })
})

describe('variance', () => {
  it('is the weight minus the trend', () => {
    expect(variance(171.5, 173.2)).toBeCloseTo(-1.7, 10)
    expect(variance(175.0, 173.2)).toBeCloseTo(1.8, 10)
  })

  it('is zero when the weight sits exactly on the trend', () => {
    expect(variance(80, 80)).toBe(0)
  })

  it('is null for a day with no weigh-in', () => {
    expect(variance(null, 80)).toBeNull()
    expect(variance(undefined, 80)).toBeNull()
    expect(variance(NaN, 80)).toBeNull()
  })

  it('is null when there is no trend yet', () => {
    expect(variance(80, null)).toBeNull()
    expect(variance(80, NaN)).toBeNull()
  })

  it('rejects non-positive values, as the reference does', () => {
    expect(variance(0, 80)).toBeNull()
    expect(variance(80, 0)).toBeNull()
    expect(variance(-5, 80)).toBeNull()
  })
})

describe('varianceBand', () => {
  it('reads below the trend as below, above as above', () => {
    expect(varianceBand(-1.7)).toBe('below')
    expect(varianceBand(1.8)).toBe('above')
  })

  it('calls a value that rounds to zero level, not below or above', () => {
    // The reference colours these black rather than green or red, so the band
    // has to round exactly as the label does.
    expect(varianceBand(0)).toBe('level')
    expect(varianceBand(0.04)).toBe('level')
    expect(varianceBand(-0.04)).toBe('level')
  })

  it('bands a value just past the rounding boundary', () => {
    expect(varianceBand(0.05)).toBe('above')
    expect(varianceBand(-0.05)).toBe('below')
  })

  it('honours the digits it is given', () => {
    expect(varianceBand(0.004, 2)).toBe('level')
    expect(varianceBand(0.004, 3)).toBe('above')
  })

  it('is null when there is no variance', () => {
    expect(varianceBand(null)).toBeNull()
    expect(varianceBand(NaN)).toBeNull()
  })
})

describe('bmi', () => {
  it('computes kg over metres squared', () => {
    expect(bmi(70, 175)).toBeCloseTo(22.857, 3)
  })

  it('refuses nonsense input', () => {
    expect(bmi(70, 0)).toBeNaN()
    expect(bmi(70, null)).toBeNaN()
    expect(bmi(NaN, 175)).toBeNaN()
  })

  it('bands values on the standard cutoffs', () => {
    expect(bmiCategory(17)).toBe('underweight')
    expect(bmiCategory(22)).toBe('normal')
    expect(bmiCategory(27)).toBe('overweight')
    expect(bmiCategory(33)).toBe('obese')
    expect(bmiCategory(NaN)).toBeNull()
  })
})

describe('summarise', () => {
  const entries = []
  for (let i = 0; i < 30; i++) {
    const d = `2026-01-${String(i + 1).padStart(2, '0')}`
    // Losing 0.1 kg/day with alternating noise.
    entries.push({ date: d, weight: 90 - i * 0.1 + (i % 2 ? 0.5 : -0.5) })
  }
  const series = computeTrendSeries(entries)

  it('reports an empty summary for no data', () => {
    const s = summarise([])
    expect(s.days).toBe(0)
    expect(s.weeklyRate).toBe(0)
  })

  it('recovers a downward rate through the noise', () => {
    const s = summarise(series, { unit: 'kg' })
    expect(s.days).toBe(30)
    expect(s.weighInCount).toBe(30)
    expect(s.slopePerDay).toBeLessThan(0)
    expect(s.weeklyRate).toBeCloseTo(s.slopePerDay * 7, 10)
    expect(s.dailyCalories).toBeLessThan(0)
  })

  it('reports the last recorded weight and trend', () => {
    const s = summarise(series)
    expect(s.lastDate).toBe('2026-01-30')
    expect(s.currentWeight).toBeCloseTo(entries[29].weight, 10)
    expect(s.currentTrend).toBeCloseTo(series[29].trend, 10)
  })

  it('honours a date window', () => {
    const s = summarise(series, { from: '2026-01-20', to: '2026-01-30' })
    expect(s.days).toBe(11)
    expect(s.firstDate).toBe('2026-01-20')
  })

  it('computes the flagged fraction', () => {
    const s = summarise(series, { flaggedDays: 3 })
    expect(s.flaggedFraction).toBeCloseTo(0.1, 10)
  })

  it('reports total change as the movement of the trend', () => {
    const s = summarise(series)
    expect(s.totalChange).toBeCloseTo(s.currentTrend - s.startTrend, 10)
    expect(s.totalChange).toBeLessThan(0)
  })
})

describe('projectGoalDate', () => {
  it('projects days remaining at the current rate', () => {
    const r = projectGoalDate(90, 85, -0.05, '2026-01-01')
    expect(r.days).toBe(100)
  })

  it('reports a goal already met', () => {
    const r = projectGoalDate(85, 85, -0.05, '2026-01-01')
    expect(r.reached).toBe(true)
    expect(r.days).toBe(0)
  })

  it('returns null when moving away from the goal', () => {
    expect(projectGoalDate(90, 85, 0.05, '2026-01-01')).toBeNull()
  })

  it('returns null when the trend is flat', () => {
    expect(projectGoalDate(90, 85, 0, '2026-01-01')).toBeNull()
  })

  it('returns null for unusable input', () => {
    expect(projectGoalDate(NaN, 85, -0.05, '2026-01-01')).toBeNull()
  })
})
