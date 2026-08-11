/**
 * The Hacker's Diet trend line and its slope.
 *
 * Ported from the Fourmilab reference implementation, `src/hdiet.w`:
 *   monthlog::computeTrend  (hdiet.w:1295)
 *   trendfit::addPoint      (hdiet.w:993)
 *   trendfit::fitSlope      (hdiet.w:1020)
 *
 * The book calls this the "10% rule" (Pencil and Paper chapter):
 *
 *     T_n = T_{n-1} + (W_n - T_{n-1}) / 10
 *
 * The point of the trend is to strip the day-to-day water-weight noise out of
 * the signal, so you react to where your weight is *going* rather than to a
 * meaningless two-pound jump after a salty dinner.
 */

import { addDays, daysBetween } from './dates.js'

/** The smoothing divisor: each day's weight moves the trend by 1/10 of the gap. */
export const TREND_DIVISOR = 10

/**
 * Advance the trend by one day's weight.
 *
 * @param {number} prevTrend yesterday's trend
 * @param {number} weight    today's weight
 */
export function nextTrend(prevTrend, weight) {
  return prevTrend + (weight - prevTrend) / TREND_DIVISOR
}

/**
 * Compute a dense daily trend series from sparse weight entries.
 *
 * Days without a weight carry the previous trend forward unchanged but still
 * produce a point, so the series has one entry per calendar day between the
 * first and last weigh-in. This matches `computeTrend`, which fills
 * `$self->{trend}[$i]` for every day of the month regardless of whether that
 * day had a weight.
 *
 * @param {Array<{date: string, weight: number}>} entries
 *        Entries with a usable weight. Order does not matter.
 * @param {number} [carryForward]
 *        Trend inherited from before this range. When absent (or zero), the
 *        first recorded weight seeds the trend, so the first trend value
 *        equals the first weight.
 * @returns {Array<{date: string, trend: number, weight: number|null}>}
 */
export function computeTrendSeries(entries, carryForward = 0) {
  const byDate = new Map()
  // A later entry for the same date wins, mirroring a day being overwritten.
  for (const e of entries) {
    if (Number.isFinite(e.weight) && e.weight > 0) byDate.set(e.date, e.weight)
  }

  if (byDate.size === 0) return []

  const dates = [...byDate.keys()].sort()
  const first = dates[0]
  const last = dates[dates.length - 1]

  let t =
    Number.isFinite(carryForward) && carryForward > 0 ? carryForward : byDate.get(first)

  const span = daysBetween(first, last)
  if (!Number.isFinite(span) || span < 0) return []

  const series = []
  for (let i = 0; i <= span; i++) {
    const date = addDays(first, i)
    const weight = byDate.has(date) ? byDate.get(date) : null
    if (weight !== null) t = nextTrend(t, weight)
    series.push({ date, trend: t, weight })
  }
  return series
}

/**
 * Least-squares slope of `values` against their 1-based index.
 *
 * Ported verbatim from `trendfit`, which accumulates
 * s1 = Σ(x·y), s2 = Σx, s3 = Σy, s4 = Σx², then returns
 *
 *     (n·s1 − s2·s3) / (n·s4 − s2²)
 *
 * Returns 0 when there are too few points to fit a line, as the reference does.
 *
 * @param {number[]} values one value per day, in chronological order
 * @returns {number} slope in weight units per day
 */
export function fitSlope(values) {
  let s1 = 0
  let s2 = 0
  let s3 = 0
  let s4 = 0
  let n = 0

  for (const v of values) {
    if (!Number.isFinite(v)) continue
    const x = n + 1
    s1 += x * v
    s2 += x
    s3 += v
    s4 += x * x
    n++
  }

  if (n < 2) return 0
  const denom = s4 * n - s2 * s2
  if (denom === 0) return 0
  return (s1 * n - s2 * s3) / denom
}

/** Minimum, maximum and mean of a value series. `minMaxMean`, hdiet.w:1041. */
export function minMaxMean(values) {
  let min = Infinity
  let max = -Infinity
  let sum = 0
  let n = 0
  for (const v of values) {
    if (!Number.isFinite(v)) continue
    if (v < min) min = v
    if (v > max) max = v
    sum += v
    n++
  }
  if (n === 0) return { min: NaN, max: NaN, mean: NaN, n: 0 }
  return { min, max, mean: sum / n, n }
}

/**
 * Slope of the trend restricted to a date window.
 *
 * @param {Array<{date: string, trend: number}>} series dense trend series
 * @param {string} [from] inclusive ISO start; defaults to the series start
 * @param {string} [to]   inclusive ISO end; defaults to the series end
 * @returns {number} weight units per day
 */
export function slopeOverRange(series, from, to) {
  const window = series.filter(
    (p) => (!from || p.date >= from) && (!to || p.date <= to),
  )
  return fitSlope(window.map((p) => p.trend))
}
