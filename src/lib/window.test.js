import { describe, it, expect } from 'vitest'
import { resolveWindow, windowHasData, RANGE_PRESETS } from './window.js'

const SPAN = { first: '2026-01-01', last: '2026-12-31' }

describe('RANGE_PRESETS', () => {
  it('offers a month, a quarter, six months, a year, all, and custom', () => {
    expect(RANGE_PRESETS.map((r) => r.value)).toEqual([30, 90, 180, 365, 'all', 'custom'])
  })

  it('gives every preset a label and a title', () => {
    for (const r of RANGE_PRESETS) {
      expect(r.label).toBeTruthy()
      expect(r.title).toBeTruthy()
    }
  })
})

describe('resolveWindow with presets', () => {
  it('counts back from the last weigh-in, not from today', () => {
    expect(resolveWindow({ ...SPAN, range: 30 })).toEqual({
      from: '2026-12-02',
      to: '2026-12-31',
    })
  })

  it('includes both endpoints, so 30 days means 30 days', () => {
    const { from, to } = resolveWindow({ ...SPAN, range: 30 })
    const days = (new Date(to) - new Date(from)) / 86400000 + 1
    expect(days).toBe(30)
  })

  it('covers about a quarter for the 90 day preset', () => {
    expect(resolveWindow({ ...SPAN, range: 90 })).toEqual({
      from: '2026-10-03',
      to: '2026-12-31',
    })
  })

  it('covers a year for the 365 day preset', () => {
    expect(resolveWindow({ ...SPAN, range: 365 })).toEqual({
      from: '2026-01-01',
      to: '2026-12-31',
    })
  })

  it('clamps a preset longer than the data to the data', () => {
    const short = { first: '2026-06-01', last: '2026-06-10' }
    expect(resolveWindow({ ...short, range: 365 })).toEqual({
      from: '2026-06-01',
      to: '2026-06-10',
    })
  })

  it('shows everything for the all preset', () => {
    expect(resolveWindow({ ...SPAN, range: 'all' })).toEqual({
      from: '2026-01-01',
      to: '2026-12-31',
    })
  })

  it('falls back to everything for a missing or nonsense preset', () => {
    for (const range of [null, undefined, 0, -5, 'wat']) {
      expect(resolveWindow({ ...SPAN, range })).toEqual({
        from: '2026-01-01',
        to: '2026-12-31',
      })
    }
  })

  it('returns nulls when there is no data', () => {
    expect(resolveWindow({ first: null, last: null, range: 30 })).toEqual({
      from: null,
      to: null,
    })
  })
})

describe('resolveWindow with a custom range', () => {
  it('uses the dates given', () => {
    expect(
      resolveWindow({ ...SPAN, range: 'custom', from: '2026-03-01', to: '2026-04-15' }),
    ).toEqual({ from: '2026-03-01', to: '2026-04-15' })
  })

  it('defaults each unset end to the data extent', () => {
    expect(resolveWindow({ ...SPAN, range: 'custom', to: '2026-04-15' })).toEqual({
      from: '2026-01-01',
      to: '2026-04-15',
    })
    expect(resolveWindow({ ...SPAN, range: 'custom', from: '2026-04-15' })).toEqual({
      from: '2026-04-15',
      to: '2026-12-31',
    })
  })

  it('swaps an inverted range rather than showing nothing', () => {
    expect(
      resolveWindow({ ...SPAN, range: 'custom', from: '2026-08-01', to: '2026-02-01' }),
    ).toEqual({ from: '2026-02-01', to: '2026-08-01' })
  })

  it('permits a single-day window', () => {
    expect(
      resolveWindow({ ...SPAN, range: 'custom', from: '2026-05-05', to: '2026-05-05' }),
    ).toEqual({ from: '2026-05-05', to: '2026-05-05' })
  })

  it('allows a range that reaches beyond the data on either side', () => {
    expect(
      resolveWindow({ ...SPAN, range: 'custom', from: '2020-01-01', to: '2030-01-01' }),
    ).toEqual({ from: '2020-01-01', to: '2030-01-01' })
  })
})

describe('windowHasData', () => {
  it('is true when the window overlaps the data', () => {
    expect(windowHasData(SPAN, { from: '2026-06-01', to: '2026-07-01' })).toBe(true)
    expect(windowHasData(SPAN, { from: '2020-01-01', to: '2026-01-01' })).toBe(true)
    expect(windowHasData(SPAN, { from: '2026-12-31', to: '2030-01-01' })).toBe(true)
  })

  it('is false for a window entirely outside the data', () => {
    expect(windowHasData(SPAN, { from: '2020-01-01', to: '2020-12-31' })).toBe(false)
    expect(windowHasData(SPAN, { from: '2027-01-01', to: '2027-12-31' })).toBe(false)
  })

  it('is false when there is no data or no window', () => {
    expect(windowHasData({ first: null, last: null }, { from: 'a', to: 'b' })).toBe(false)
    expect(windowHasData(SPAN, { from: null, to: null })).toBe(false)
  })
})
