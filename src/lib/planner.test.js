import { describe, it, expect } from 'vitest'
import { solveGoalDate, solveDailyCalories, assessPlan, planSeries } from './planner.js'
import { toKg } from './units.js'

describe('solveGoalDate', () => {
  it('divides the weight change by the daily rate implied by the deficit', () => {
    // A 7716 cal/day deficit is exactly 1 kg/day, so 5 kg takes 5 days.
    const r = solveGoalDate({
      startDate: '2026-01-01',
      startKg: 90,
      goalKg: 85,
      dailyCalories: -7716,
    })
    expect(r.days).toBe(5)
    expect(r.endDate).toBe('2026-01-06')
    expect(r.weeklyRateKg).toBeCloseTo(-7, 10)
  })

  it('handles the classic 500 cal/day deficit', () => {
    const r = solveGoalDate({
      startDate: '2026-01-01',
      startKg: toKg(200, 'lb'),
      goalKg: toKg(180, 'lb'),
      dailyCalories: -500,
    })
    // 20 lb at 500 cal/day is 20 * 3500 / 500 = 140 days.
    expect(r.days).toBe(140)
    expect(r.endDate).toBe('2026-05-21')
  })

  it('rejects a plan whose balance points the wrong way', () => {
    expect(
      solveGoalDate({ startDate: '2026-01-01', startKg: 90, goalKg: 85, dailyCalories: 500 }),
    ).toBeNull()
    expect(
      solveGoalDate({ startDate: '2026-01-01', startKg: 85, goalKg: 90, dailyCalories: -500 }),
    ).toBeNull()
  })

  it('rejects a zero balance with a nonzero goal', () => {
    expect(
      solveGoalDate({ startDate: '2026-01-01', startKg: 90, goalKg: 85, dailyCalories: 0 }),
    ).toBeNull()
  })

  it('returns the start date when already at goal', () => {
    const r = solveGoalDate({
      startDate: '2026-01-01',
      startKg: 85,
      goalKg: 85,
      dailyCalories: -500,
    })
    expect(r.days).toBe(0)
    expect(r.endDate).toBe('2026-01-01')
  })

  it('supports gaining weight on a surplus', () => {
    const r = solveGoalDate({
      startDate: '2026-01-01',
      startKg: 60,
      goalKg: 65,
      dailyCalories: 7716,
    })
    expect(r.days).toBe(5)
    expect(r.weeklyRateKg).toBeCloseTo(7, 10)
  })

  it('rejects unusable input', () => {
    expect(
      solveGoalDate({ startDate: '2026-01-01', startKg: 0, goalKg: 85, dailyCalories: -500 }),
    ).toBeNull()
    expect(
      solveGoalDate({ startDate: '2026-01-01', startKg: 90, goalKg: NaN, dailyCalories: -500 }),
    ).toBeNull()
  })
})

describe('solveDailyCalories', () => {
  it('inverts solveGoalDate', () => {
    const r = solveDailyCalories({
      startDate: '2026-01-01',
      endDate: '2026-01-06',
      startKg: 90,
      goalKg: 85,
    })
    expect(r.days).toBe(5)
    expect(r.dailyCalories).toBeCloseTo(-7716, 6)
  })

  it('reproduces 500 cal/day for 20 lb over 140 days', () => {
    const r = solveDailyCalories({
      startDate: '2026-01-01',
      endDate: '2026-05-21',
      startKg: toKg(200, 'lb'),
      goalKg: toKg(180, 'lb'),
    })
    expect(r.dailyCalories).toBeCloseTo(-500, 0)
  })

  it('rejects a target date that is not in the future', () => {
    expect(
      solveDailyCalories({
        startDate: '2026-01-06',
        endDate: '2026-01-01',
        startKg: 90,
        goalKg: 85,
      }),
    ).toBeNull()
    expect(
      solveDailyCalories({
        startDate: '2026-01-01',
        endDate: '2026-01-01',
        startKg: 90,
        goalKg: 85,
      }),
    ).toBeNull()
  })
})

describe('assessPlan', () => {
  it('calls a pound a week sustainable', () => {
    expect(assessPlan(toKg(-1, 'lb')).level).toBe('ok')
  })

  it('is not tipped over the boundary by a 500 cal/day plan', () => {
    // 500 cal/day is 1 lb/week by construction, but the kg round trip lands a
    // hair above it; the verdict must not flip on that.
    const r = solveGoalDate({
      startDate: '2026-01-01',
      startKg: 90,
      goalKg: 85,
      dailyCalories: -500,
    })
    expect(assessPlan(r.weeklyRateKg).level).toBe('ok')
  })

  it('calls a pound and a half brisk', () => {
    expect(assessPlan(toKg(-1.5, 'lb')).level).toBe('brisk')
  })

  it('flags more than two pounds a week as aggressive', () => {
    expect(assessPlan(toKg(-3, 'lb')).level).toBe('aggressive')
  })

  it('judges gains by the same magnitude', () => {
    expect(assessPlan(toKg(3, 'lb')).level).toBe('aggressive')
  })
})

describe('planSeries', () => {
  it('interpolates a straight line from start to goal', () => {
    const s = planSeries({
      startDate: '2026-01-01',
      startKg: 90,
      endDate: '2026-01-11',
      goalKg: 80,
    })
    expect(s[0]).toEqual({ date: '2026-01-01', weight: 90 })
    expect(s[s.length - 1].date).toBe('2026-01-11')
    expect(s[s.length - 1].weight).toBeCloseTo(80, 10)
  })

  it('thins long plans to stay under the point cap', () => {
    const s = planSeries(
      { startDate: '2020-01-01', startKg: 120, endDate: '2026-01-01', goalKg: 80 },
      100,
    )
    expect(s.length).toBeLessThanOrEqual(101)
    expect(s[s.length - 1].date).toBe('2026-01-01')
  })

  it('returns nothing for a non-positive span', () => {
    expect(
      planSeries({ startDate: '2026-01-05', startKg: 90, endDate: '2026-01-01', goalKg: 80 }),
    ).toEqual([])
  })
})
