/**
 * Resolving the chart's visible date window.
 *
 * Kept pure and separate from the store so the clamping rules — which are
 * where date-range logic usually goes wrong — can be tested directly.
 */

import { addDays } from './dates.js'

/** The preset ranges offered above the chart, in days. */
export const RANGE_PRESETS = [
  { value: 30, label: '1M', title: 'Last 30 days' },
  { value: 90, label: '3M', title: 'Last 90 days, about a quarter' },
  { value: 180, label: '6M', title: 'Last 180 days' },
  { value: 365, label: '1Y', title: 'Last 365 days' },
  { value: 'all', label: 'All', title: 'Everything you have logged' },
  { value: 'custom', label: 'Custom', title: 'Pick your own start and end dates' },
]

/**
 * Work out which slice of the log the chart should show.
 *
 * Preset ranges are rolling windows counted back from the last weigh-in rather
 * than from today, so a chart does not slide into empty space when you skip a
 * few days.
 *
 * @param {object} args
 * @param {string} args.first  ISO date of the earliest point in the series
 * @param {string} args.last   ISO date of the latest point in the series
 * @param {number|'all'|'custom'} args.range the selected preset
 * @param {string} [args.from] custom start, used only when range is 'custom'
 * @param {string} [args.to]   custom end, used only when range is 'custom'
 * @returns {{from: string|null, to: string|null}}
 */
export function resolveWindow({ first, last, range, from, to }) {
  if (!first || !last) return { from: null, to: null }

  if (range === 'custom') {
    // Fall back to the full span for either end the user has not chosen.
    const start = from || first
    const end = to || last
    // An inverted range is a mis-click, not a request for an empty chart.
    if (start > end) return { from: end, to: start }
    return { from: start, to: end }
  }

  if (!range || range === 'all') return { from: first, to: last }

  const days = Number(range)
  if (!Number.isFinite(days) || days <= 0) return { from: first, to: last }

  const start = addDays(last, -(days - 1))
  return { from: start < first ? first : start, to: last }
}

/**
 * Whether a resolved window overlaps the data at all.
 * Used to tell "you have logged nothing" apart from "nothing in this range".
 */
export function windowHasData({ first, last }, { from, to }) {
  if (!first || !last || !from || !to) return false
  return from <= last && to >= first
}
