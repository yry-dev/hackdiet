import { describe, it, expect } from 'vitest'
import {
  fromKg,
  toKg,
  deltaFromKg,
  fromCalories,
  toCalories,
  formatWeight,
  formatVariance,
  CALORIES_PER_WEIGHT_UNIT,
  LB_PER_KG,
} from './units.js'

describe('weight conversion', () => {
  it('uses the reference conversion factors', () => {
    expect(fromKg(1, 'lb')).toBeCloseTo(2.2046226, 7)
    expect(toKg(1, 'lb')).toBeCloseTo(0.45359237, 8)
  })

  it('is a no-op for kilograms', () => {
    expect(fromKg(72.5, 'kg')).toBe(72.5)
    expect(toKg(72.5, 'kg')).toBe(72.5)
  })

  it('handles stones as fourteen pounds', () => {
    expect(fromKg(toKg(14, 'lb'), 'st')).toBeCloseTo(1, 10)
    expect(toKg(1, 'st')).toBeCloseTo(6.35029318, 8)
  })

  it('round-trips through every unit', () => {
    for (const unit of ['kg', 'lb', 'st']) {
      expect(toKg(fromKg(80, unit), unit)).toBeCloseTo(80, 10)
    }
  })

  it('propagates NaN rather than inventing a number', () => {
    expect(fromKg(NaN, 'kg')).toBeNaN()
    expect(toKg(NaN, 'lb')).toBeNaN()
  })

  it('rejects an unknown unit', () => {
    expect(() => fromKg(1, 'furlong')).toThrow()
    expect(() => toKg(1, 'furlong')).toThrow()
  })
})

describe('delta units', () => {
  it('reports stone deltas in pounds, as the reference does', () => {
    expect(deltaFromKg(1, 'st')).toBeCloseTo(LB_PER_KG, 7)
    expect(deltaFromKg(1, 'lb')).toBeCloseTo(LB_PER_KG, 7)
    expect(deltaFromKg(1, 'kg')).toBe(1)
  })
})

describe('energy conversion', () => {
  it('matches CALORIES_PER_ENERGY_UNIT', () => {
    expect(fromCalories(1, 'cal')).toBe(1)
    expect(fromCalories(1, 'kJ')).toBeCloseTo(0.239045, 6)
    expect(toCalories(1, 'kJ')).toBeCloseTo(4.18331, 4)
  })

  it('round-trips', () => {
    expect(toCalories(fromCalories(500, 'kJ'), 'kJ')).toBeCloseTo(500, 8)
  })
})

describe('constants', () => {
  it('carries the reference calories per weight unit', () => {
    expect(CALORIES_PER_WEIGHT_UNIT).toEqual({ kg: 7716, lb: 3500, st: 3500 })
  })
})

describe('formatVariance', () => {
  it('always signs a non-zero variance', () => {
    expect(formatVariance(1.8)).toBe('+1.8')
    expect(formatVariance(-1.7)).toBe('−1.7')
  })

  it('uses a real minus sign, not a hyphen', () => {
    expect(formatVariance(-1.7).charCodeAt(0)).toBe(0x2212)
  })

  it('writes a value that rounds to zero without a sign', () => {
    expect(formatVariance(0)).toBe('0.0')
    expect(formatVariance(0.04)).toBe('0.0')
    expect(formatVariance(-0.04)).toBe('0.0')
  })

  it('signs a value just past the rounding boundary', () => {
    expect(formatVariance(0.05)).toBe('+0.1')
    expect(formatVariance(-0.05)).toBe('−0.1')
  })

  it('is blank when there is no variance', () => {
    expect(formatVariance(null)).toBe('')
    expect(formatVariance(undefined)).toBe('')
    expect(formatVariance(NaN)).toBe('')
  })

  it('honours the digits it is given', () => {
    expect(formatVariance(1.849, 2)).toBe('+1.85')
    expect(formatVariance(-0.004, 2)).toBe('0.00')
  })
})

describe('formatWeight', () => {
  it('formats in the display unit', () => {
    expect(formatWeight(toKg(171.5, 'lb'), 'lb')).toBe('171.5')
  })

  it('shows an em dash for missing data', () => {
    expect(formatWeight(NaN, 'kg')).toBe('—')
  })
})
