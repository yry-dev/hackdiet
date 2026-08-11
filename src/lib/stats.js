/**
 * Derived statistics: rate of change, energy balance, BMI.
 *
 * The calorie arithmetic comes from `hdiet.w:9530`, which reports
 *
 *     daily_energy = |slope_per_day| × CALORIES_PER_WEIGHT_UNIT[display_unit]
 *
 * and from the book's Pencil and Paper chapter, which derives the same thing
 * longhand: (start_trend − end_trend) × 3500 ÷ days.
 */

import { CALORIES_PER_WEIGHT_UNIT, deltaFromKg } from './units.js'
import { minMaxMean, slopeOverRange } from './trend.js'
import { daysBetween } from './dates.js'

/**
 * Daily energy imbalance implied by a rate of weight change.
 *
 * @param {number} slopeKgPerDay signed rate; negative means losing
 * @param {string} unit display weight unit, which selects the delta unit
 * @returns {number} signed calories per day (negative = deficit)
 */
export function dailyCalories(slopeKgPerDay, unit = 'kg') {
  if (!Number.isFinite(slopeKgPerDay)) return NaN
  const deltaUnit = unit === 'st' ? 'lb' : unit
  const slopeInUnit = deltaFromKg(slopeKgPerDay, unit)
  return slopeInUnit * CALORIES_PER_WEIGHT_UNIT[deltaUnit]
}

/**
 * Variance: how far a day's weight sat from the trend.
 *
 * `hdiet.w:1768`. Defined only for days that have both a weight and a trend,
 * so a skipped day shows nothing rather than a misleading zero.
 *
 * This is the number that tells you a three-pound jump was water, not fat: the
 * variance swings about wildly while the trend it is measured against barely
 * moves.
 *
 * @returns {number|null} weight minus trend, in the same unit as the inputs
 */
export function variance(weight, trend) {
  if (!Number.isFinite(weight) || !Number.isFinite(trend)) return null
  if (weight <= 0 || trend <= 0) return null
  return weight - trend
}

/**
 * Which way a variance points, once rounded for display.
 *
 * The reference colours the cell green below the trend and red above it, but
 * black when the value rounds to zero (`hdiet.w:1772`) — so the banding has to
 * use the same rounding the label does, or a cell reading "0.0" could be
 * coloured as though it were meaningfully off-trend.
 *
 * @returns {'below'|'above'|'level'|null}
 */
export function varianceBand(value, digits = 1) {
  if (value === null || !Number.isFinite(value)) return null
  const rounded = Number(value.toFixed(digits))
  if (rounded === 0) return 'level'
  return rounded < 0 ? 'below' : 'above'
}

/**
 * Body Mass Index: kg / m². `monthlog::bodyMassIndex`, hdiet.w:1341.
 *
 * @param {number} kg weight in kilograms
 * @param {number} heightCm height in centimetres
 */
export function bmi(kg, heightCm) {
  if (!Number.isFinite(kg) || !Number.isFinite(heightCm) || heightCm <= 0) return NaN
  const m = heightCm / 100
  return kg / (m * m)
}

/** Standard BMI band for a value, or null when the value is unusable. */
export function bmiCategory(value) {
  if (!Number.isFinite(value)) return null
  if (value < 18.5) return 'underweight'
  if (value < 25) return 'normal'
  if (value < 30) return 'overweight'
  return 'obese'
}

/**
 * Summarise a trend series over an optional window.
 *
 * @param {Array<{date: string, trend: number, weight: number|null}>} series
 * @param {object} [options]
 * @param {string} [options.from] inclusive ISO start
 * @param {string} [options.to] inclusive ISO end
 * @param {string} [options.unit='kg'] display unit, for the calorie figure
 * @param {number} [options.flaggedDays=0] days marked as off-plan in the window
 */
export function summarise(series, options = {}) {
  const { from, to, unit = 'kg', flaggedDays = 0 } = options

  const window = series.filter(
    (p) => (!from || p.date >= from) && (!to || p.date <= to),
  )

  const empty = {
    days: 0,
    weighInCount: 0,
    firstDate: null,
    lastDate: null,
    currentWeight: NaN,
    currentTrend: NaN,
    startTrend: NaN,
    totalChange: NaN,
    slopePerDay: 0,
    weeklyRate: 0,
    dailyCalories: NaN,
    weightMin: NaN,
    weightMax: NaN,
    weightMean: NaN,
    flaggedFraction: 0,
  }

  if (window.length === 0) return empty

  const weighed = window.filter((p) => p.weight !== null)
  const slopePerDay = slopeOverRange(window)
  const weights = weighed.map((p) => p.weight)
  const { min, max, mean } = minMaxMean(weights)

  const last = window[window.length - 1]
  const lastWeighed = weighed.length ? weighed[weighed.length - 1] : null

  return {
    days: window.length,
    weighInCount: weighed.length,
    firstDate: window[0].date,
    lastDate: last.date,
    currentWeight: lastWeighed ? lastWeighed.weight : NaN,
    currentTrend: last.trend,
    startTrend: window[0].trend,
    totalChange: last.trend - window[0].trend,
    slopePerDay,
    // Weekly rate from the fitted slope, matching `abs($tslope) * 7` at hdiet.w:9523.
    weeklyRate: slopePerDay * 7,
    dailyCalories: dailyCalories(slopePerDay, unit),
    weightMin: min,
    weightMax: max,
    weightMean: mean,
    flaggedFraction: window.length ? flaggedDays / window.length : 0,
  }
}

/**
 * Projected date of reaching `goalKg` at the current rate.
 *
 * Returns null when the goal is already met or the trend moves away from it —
 * an honest "never at this rate" rather than a date in the year 3000.
 *
 * @param {number} currentTrendKg
 * @param {number} goalKg
 * @param {number} slopeKgPerDay
 * @param {string} fromDate ISO date the projection starts from
 */
export function projectGoalDate(currentTrendKg, goalKg, slopeKgPerDay, fromDate) {
  if (![currentTrendKg, goalKg, slopeKgPerDay].every(Number.isFinite)) return null
  const remaining = goalKg - currentTrendKg
  if (Math.abs(remaining) < 1e-9) return { days: 0, date: fromDate, reached: true }
  if (slopeKgPerDay === 0 || Math.sign(remaining) !== Math.sign(slopeKgPerDay)) return null

  const days = Math.ceil(remaining / slopeKgPerDay)
  if (!Number.isFinite(days) || days < 0) return null
  return { days, reached: false }
}

/** Whole days elapsed between two ISO dates, for reporting. */
export function spanDays(from, to) {
  const d = daysBetween(from, to)
  return Number.isFinite(d) ? d + 1 : 0
}
