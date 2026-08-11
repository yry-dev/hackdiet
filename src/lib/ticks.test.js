import { describe, it, expect } from 'vitest'
import { niceStep, stepDecimals, axisTicks } from './ticks.js'

describe('niceStep', () => {
  it('picks a step of 1, 2, 5 or 10 times a power of ten', () => {
    for (const span of [0.3, 1, 4, 8, 17, 60, 230, 1400]) {
      const step = niceStep(span)
      const mantissa = step / Math.pow(10, Math.floor(Math.log10(step)))
      expect([1, 2, 5, 10]).toContain(Math.round(mantissa * 10) / 10)
    }
  })

  it('never picks 2.5, which cannot be labelled as an integer', () => {
    // A span of 8 asks for intervals of 1.6, which is where 2.5 used to win.
    expect(niceStep(8)).toBe(2)
  })

  it('yields roughly the requested number of intervals', () => {
    for (const span of [1, 7, 23, 96, 340]) {
      const n = span / niceStep(span, 5)
      expect(n).toBeGreaterThanOrEqual(2)
      expect(n).toBeLessThanOrEqual(10)
    }
  })

  it('rounds to the nearest nice step rather than always up', () => {
    // An ideal step of 2.4 belongs at 2; rounding up to 5 halves the gridlines.
    expect(niceStep(12, 5)).toBe(2)
  })

  it('never leaves a realistic weight range with fewer than three gridlines', () => {
    // A goal line well below the data stretches the domain; the axis still has
    // to be readable.
    for (const [min, max] of [
      [86, 96],
      [70.5, 72],
      [180, 220],
      [50, 51],
    ]) {
      expect(axisTicks(min, max).length).toBeGreaterThanOrEqual(3)
    }
  })

  it('returns zero for a non-positive or unusable span', () => {
    expect(niceStep(0)).toBe(0)
    expect(niceStep(-5)).toBe(0)
    expect(niceStep(NaN)).toBe(0)
  })
})

describe('stepDecimals', () => {
  it('needs no decimals for whole-number steps', () => {
    expect(stepDecimals(1)).toBe(0)
    expect(stepDecimals(2)).toBe(0)
    expect(stepDecimals(50)).toBe(0)
  })

  it('adds decimals for fractional steps', () => {
    expect(stepDecimals(0.5)).toBe(1)
    expect(stepDecimals(0.1)).toBe(1)
    expect(stepDecimals(0.05)).toBe(2)
    expect(stepDecimals(0.01)).toBe(2)
  })
})

describe('axisTicks', () => {
  it('produces evenly spaced ticks', () => {
    const ticks = axisTicks(87.5, 95.5)
    const gaps = ticks.slice(1).map((t, i) => t.value - ticks[i].value)
    for (const g of gaps) expect(g).toBeCloseTo(gaps[0], 10)
  })

  it('regression: the 88/90/93/95 ladder is gone', () => {
    // This range used to select a 2.5 step and round its labels to integers,
    // producing gridlines labelled 88, 90, 93, 95.
    const labels = axisTicks(87.5, 95.5).map((t) => t.label)
    expect(labels).toEqual(['88', '90', '92', '94'])
  })

  it('keeps every tick inside the domain', () => {
    for (const t of axisTicks(87.5, 95.5)) {
      expect(t.value).toBeGreaterThanOrEqual(87.5)
      expect(t.value).toBeLessThanOrEqual(95.5)
    }
  })

  it('labels fractional steps without collisions', () => {
    const labels = axisTicks(70.1, 70.9).map((t) => t.label)
    expect(new Set(labels).size).toBe(labels.length)
    expect(labels.every((l) => l.includes('.'))).toBe(true)
  })

  it('does not accumulate floating-point drift', () => {
    for (const t of axisTicks(0, 1)) {
      expect(t.label).not.toMatch(/999999|000000\d/)
    }
  })

  it('returns nothing for a degenerate domain', () => {
    expect(axisTicks(5, 5)).toEqual([])
    expect(axisTicks(10, 5)).toEqual([])
  })

  it('handles a large range', () => {
    const ticks = axisTicks(0, 1000)
    expect(ticks.length).toBeGreaterThan(2)
    expect(ticks[ticks.length - 1].value).toBeLessThanOrEqual(1000)
  })
})
