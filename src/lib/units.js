/**
 * Unit constants and conversions.
 *
 * Ported from the Fourmilab reference implementation, `src/hdiet.w`:
 *   WEIGHT_CONVERSION       (hdiet.w:1123)
 *   CALORIES_PER_WEIGHT_UNIT(hdiet.w:1121)
 *   ENERGY_CONVERSION       (hdiet.w:1141)
 *
 * All weights are stored internally in KILOGRAMS. Conversion happens only at
 * the display/input edge, so changing the display unit never mutates data.
 */

/**
 * The exact international definition of the avoirdupois pound.
 *
 * The reference table (hdiet.w:1130) also carries a rounded 2.2046226 for the
 * opposite direction, which is not quite the reciprocal. Deriving one from the
 * other instead keeps unit round-trips exact, which matters here because the
 * display unit is switchable and weights are stored in kilograms.
 */
export const KG_PER_LB = 0.45359237
export const LB_PER_KG = 1 / KG_PER_LB
export const LB_PER_STONE = 14

/** Weight units the user can pick for display. */
export const WEIGHT_UNITS = ['kg', 'lb', 'st']

/** Energy units the user can pick for display. */
export const ENERGY_UNITS = ['cal', 'kJ']

/**
 * Calories liberated by burning one unit of body fat.
 *
 * Stone maps to 3500 because the reference always reports *deltas* in pounds
 * even when stones are the display unit (DELTA_WEIGHT_UNITS, hdiet.w:1118).
 */
export const CALORIES_PER_WEIGHT_UNIT = { kg: 7716, lb: 3500, st: 3500 }

/** Calories in one unit of energy. `CALORIES_PER_ENERGY_UNIT`, hdiet.w:1140. */
export const CALORIES_PER_ENERGY_UNIT = { cal: 1, kJ: 0.239045 }

/** The unit a *change* in weight is reported in, per display unit. */
export const DELTA_UNIT = { kg: 'kg', lb: 'lb', st: 'lb' }

/** Human-readable abbreviation for a display unit. */
export const UNIT_LABEL = { kg: 'kg', lb: 'lb', st: 'st' }

/** Convert kilograms to the given display unit. */
export function fromKg(kg, unit) {
  if (!Number.isFinite(kg)) return NaN
  switch (unit) {
    case 'kg':
      return kg
    case 'lb':
      return kg * LB_PER_KG
    case 'st':
      return (kg * LB_PER_KG) / LB_PER_STONE
    default:
      throw new Error(`Unknown weight unit: ${unit}`)
  }
}

/** Convert a value in the given display unit back to kilograms. */
export function toKg(value, unit) {
  if (!Number.isFinite(value)) return NaN
  switch (unit) {
    case 'kg':
      return value
    case 'lb':
      return value * KG_PER_LB
    case 'st':
      return value * LB_PER_STONE * KG_PER_LB
    default:
      throw new Error(`Unknown weight unit: ${unit}`)
  }
}

/**
 * Convert a weight *difference* in kilograms to the display unit's delta unit.
 * For stones this yields pounds, matching the reference.
 */
export function deltaFromKg(kg, unit) {
  return fromKg(kg, DELTA_UNIT[unit] ?? unit)
}

/** Convert calories to the given energy unit. */
export function fromCalories(cal, energyUnit) {
  return cal * (CALORIES_PER_ENERGY_UNIT[energyUnit] ?? 1)
}

/** Convert a value in the given energy unit to calories. */
export function toCalories(value, energyUnit) {
  return value / (CALORIES_PER_ENERGY_UNIT[energyUnit] ?? 1)
}

/**
 * Number of decimal places sensible for entering a weight in this unit.
 * Stones are entered as a decimal fraction (e.g. 12.25 st), so they need more.
 */
export function unitPrecision(unit) {
  return unit === 'st' ? 2 : 1
}

/** Format a weight (kg) for display in `unit`, without the unit suffix. */
export function formatWeight(kg, unit, digits = unitPrecision(unit)) {
  const v = fromKg(kg, unit)
  return Number.isFinite(v) ? v.toFixed(digits) : '—'
}

/**
 * Format a signed variance, following `monthlog::var` (hdiet.w:2024).
 *
 * Always carries an explicit sign so the direction is unmistakable at a glance
 * down the column — except for a value that rounds to zero, which is written
 * bare rather than as a misleading "+0.0" or "−0.0".
 *
 * Uses a real minus sign (U+2212) rather than a hyphen, matching the reference
 * and lining up under tabular figures.
 */
export function formatVariance(value, digits = 1) {
  if (value === null || value === undefined || !Number.isFinite(value)) return ''
  const rounded = Number(value.toFixed(digits))
  if (rounded === 0) return (0).toFixed(digits)
  return (rounded < 0 ? '−' : '+') + Math.abs(rounded).toFixed(digits)
}
