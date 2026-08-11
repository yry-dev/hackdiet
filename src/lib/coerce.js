/**
 * Coercion of user- and file-supplied values into the shapes the log stores.
 *
 * These live in their own module because both the persistence layer and the
 * form components need them, and both need them for the same reason: the value
 * arriving may be a string, a number, or nothing at all.
 *
 * Vue's `v-model` on an `<input type="number">` hands back a *number* once the
 * user types, but the empty string when they clear the field, and whatever the
 * initial binding was before either happens. Anything reading such a field has
 * to tolerate all three, which is why nothing here assumes a string.
 */

/** True for the values that mean "this field was never filled in". */
export function isBlank(v) {
  return v === null || v === undefined || v === '' || (typeof v === 'string' && v.trim() === '')
}

/**
 * Coerce to a positive finite number, or null.
 *
 * Note that `Number(null)`, `Number('')` and `Number(' ')` are all 0, so the
 * blank check has to come first — otherwise every unfilled field would read as
 * a recorded zero, which is a different claim entirely.
 */
export function coerceWeight(v) {
  if (isBlank(v)) return null
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : null
}

/** Coerce to an integer on the 0..48 exercise ladder, or null. */
export function coerceRung(v) {
  if (isBlank(v)) return null
  const n = Number(v)
  return Number.isFinite(n) ? Math.max(0, Math.min(48, Math.round(n))) : null
}

/** Coerce to a finite number, or null. Zero and negatives are kept. */
export function coerceNumber(v) {
  if (isBlank(v)) return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

/** Coerce to a trimmed string. */
export function coerceText(v) {
  if (v === null || v === undefined) return ''
  return String(v).trim()
}
