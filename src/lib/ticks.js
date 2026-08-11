/**
 * Axis tick selection.
 *
 * Pulled out of the chart component because picking "nice" round numbers is
 * fiddly arithmetic that is much easier to get wrong than it looks, and much
 * easier to test here than through a rendered SVG.
 */

/**
 * Choose a step size of 1, 2, 5 or 10 times a power of ten that yields roughly
 * `target` intervals across `span`.
 *
 * 2.5 is deliberately excluded. It divides a span just as neatly, but its
 * labels need a decimal place to be honest, and rounding them produces a
 * ladder like 88, 90, 93, 95 — evenly spaced lines that read as a mistake.
 *
 * The ideal step is rounded to the *nearest* nice value rather than up to the
 * next one. Always rounding up systematically overshoots: an ideal step of 2.4
 * would jump to 5 and leave a chart with two lonely gridlines on it.
 */
export function niceStep(span, target = 5) {
  if (!Number.isFinite(span) || span <= 0) return 0
  const raw = span / target
  const mag = Math.pow(10, Math.floor(Math.log10(raw)))
  const mantissa = raw / mag

  if (mantissa < 1.5) return mag
  if (mantissa < 3) return 2 * mag
  if (mantissa < 7) return 5 * mag
  return 10 * mag
}

/** Decimal places needed to write `step` exactly. */
export function stepDecimals(step) {
  if (!Number.isFinite(step) || step <= 0) return 0
  // The epsilon keeps log10(0.1) === -1 from landing on -1.0000000000000002.
  return Math.max(0, -Math.floor(Math.log10(step) + 1e-9))
}

/**
 * Round tick values spanning [min, max].
 *
 * @returns {Array<{value: number, label: string}>}
 */
export function axisTicks(min, max, target = 5) {
  const span = max - min
  const step = niceStep(span, target)
  if (step <= 0) return []

  const decimals = stepDecimals(step)
  const ticks = []

  // Indexing by multiples of the step avoids the drift of repeated addition,
  // which otherwise shows up as a label of 92.99999999999999.
  for (let i = Math.ceil(min / step); i * step <= max; i++) {
    const value = i * step
    ticks.push({ value, label: value.toFixed(decimals) })
  }
  return ticks
}
