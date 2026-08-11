/**
 * The diet calculator.
 *
 * Ported from `user::dietPlanLimits` (hdiet.w:6301), which computes the goal
 * date as
 *
 *     jd_end = jd_start + (goal − start) / (balance / CALORIES_PER_WEIGHT_UNIT)
 *
 * and refuses the plan outright when the sign of the calorie balance disagrees
 * with the direction of travel — you cannot reach a lower goal weight while
 * running a surplus.
 */

import { CALORIES_PER_WEIGHT_UNIT, deltaFromKg, toKg } from './units.js'
import { addDays, daysBetween } from './dates.js'

/** Calories per kilogram of body fat, the internal storage unit. */
const CAL_PER_KG = CALORIES_PER_WEIGHT_UNIT.kg

/**
 * Solve for the date a goal weight is reached given a daily calorie balance.
 *
 * @param {object} plan
 * @param {string} plan.startDate ISO date the plan begins
 * @param {number} plan.startKg starting weight in kilograms
 * @param {number} plan.goalKg goal weight in kilograms
 * @param {number} plan.dailyCalories signed daily balance (negative = deficit)
 * @returns {{days: number, endDate: string, weeklyRateKg: number}|null}
 *          null when the plan is impossible or contradictory
 */
export function solveGoalDate({ startDate, startKg, goalKg, dailyCalories }) {
  if (![startKg, goalKg, dailyCalories].every(Number.isFinite)) return null
  if (startKg <= 0 || goalKg <= 0 || !startDate) return null

  const change = goalKg - startKg
  if (Math.abs(change) < 1e-9) {
    return { days: 0, endDate: startDate, weeklyRateKg: 0 }
  }
  if (dailyCalories === 0) return null
  // hdiet.w:6307 — a surplus cannot reach a lower goal, and vice versa.
  if (Math.sign(dailyCalories) !== Math.sign(change)) return null

  const kgPerDay = dailyCalories / CAL_PER_KG
  const days = Math.ceil(change / kgPerDay)
  if (!Number.isFinite(days) || days < 0) return null

  return {
    days,
    endDate: addDays(startDate, days),
    weeklyRateKg: kgPerDay * 7,
  }
}

/**
 * Solve for the daily calorie balance needed to hit a goal by a target date.
 *
 * @param {object} plan
 * @param {string} plan.startDate ISO date the plan begins
 * @param {string} plan.endDate ISO target date
 * @param {number} plan.startKg
 * @param {number} plan.goalKg
 * @returns {{days: number, dailyCalories: number, weeklyRateKg: number}|null}
 */
export function solveDailyCalories({ startDate, endDate, startKg, goalKg }) {
  if (![startKg, goalKg].every(Number.isFinite)) return null
  if (startKg <= 0 || goalKg <= 0) return null

  const days = daysBetween(startDate, endDate)
  if (!Number.isFinite(days) || days <= 0) return null

  const change = goalKg - startKg
  const kgPerDay = change / days
  return {
    days,
    dailyCalories: kgPerDay * CAL_PER_KG,
    weeklyRateKg: kgPerDay * 7,
  }
}

/**
 * A sanity check on how aggressive a plan is.
 *
 * The book's own advice is that a deficit beyond about a pound a week is where
 * most people start failing, so flag anything steeper rather than silently
 * handing back a plan that will not survive contact with real life.
 *
 * @param {number} weeklyRateKg signed weekly rate of change in kg
 * @returns {{level: 'ok'|'brisk'|'aggressive', message: string}}
 */
export function assessPlan(weeklyRateKg) {
  const perWeekLb = Math.abs(deltaFromKg(weeklyRateKg, 'lb'))
  // A hair of tolerance, so a plan that works out to exactly a pound a week is
  // not pushed over the line by floating-point dust in the kg round trip.
  const EPS = 1e-3
  if (perWeekLb <= 1.0 + EPS) {
    return { level: 'ok', message: 'A sustainable pace.' }
  }
  if (perWeekLb <= 2.0 + EPS) {
    return {
      level: 'brisk',
      message: 'Brisk. Workable, but it leaves little room for a bad week.',
    }
  }
  return {
    level: 'aggressive',
    message:
      'Steeper than about 2 lb (0.9 kg) per week. Most people cannot hold this, and it is worth discussing with a doctor.',
  }
}

/**
 * Build a straight-line plan series for charting: one point per day from the
 * start weight to the goal weight.
 *
 * @returns {Array<{date: string, weight: number}>}
 */
export function planSeries({ startDate, startKg, endDate, goalKg }, maxPoints = 400) {
  const days = daysBetween(startDate, endDate)
  if (!Number.isFinite(days) || days <= 0) return []
  const step = Math.max(1, Math.ceil(days / maxPoints))
  const out = []
  for (let i = 0; i <= days; i += step) {
    out.push({
      date: addDays(startDate, i),
      weight: startKg + ((goalKg - startKg) * i) / days,
    })
  }
  const lastDate = addDays(startDate, days)
  if (out[out.length - 1].date !== lastDate) {
    out.push({ date: lastDate, weight: goalKg })
  }
  return out
}

/** Convenience: build a plan from display-unit inputs. */
export function planFromDisplay({ startDate, start, goal, dailyCalories, unit }) {
  return solveGoalDate({
    startDate,
    startKg: toKg(start, unit),
    goalKg: toKg(goal, unit),
    dailyCalories,
  })
}
