/**
 * Date helpers. Dates are ISO `YYYY-MM-DD` strings throughout, treated as
 * calendar days with no timezone — the day you stepped on the scale.
 */

const MS_PER_DAY = 86400000

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/

/** True when `s` looks like a strict ISO calendar date. */
export function isIsoDate(s) {
  if (typeof s !== 'string' || !ISO_RE.test(s)) return false
  const [y, m, d] = s.split('-').map(Number)
  if (m < 1 || m > 12) return false
  return d >= 1 && d <= daysInMonth(y, m)
}

/** Days in the given month. `month` is 1-based. */
export function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/** Today's date as an ISO string, in the user's local timezone. */
export function today() {
  return toIso(new Date())
}

/** Format a JS Date as an ISO calendar date using its *local* components. */
export function toIso(date) {
  const y = String(date.getFullYear()).padStart(4, '0')
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Parse an ISO date to a UTC-midnight Date, for arithmetic only. */
export function parseIso(iso) {
  const m = ISO_RE.exec(iso)
  if (!m) return null
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
}

/** Whole days from `a` to `b` (negative when `b` precedes `a`). */
export function daysBetween(a, b) {
  const da = parseIso(a)
  const db = parseIso(b)
  if (!da || !db) return NaN
  return Math.round((db - da) / MS_PER_DAY)
}

/** The ISO date `n` days after `iso` (n may be negative). */
export function addDays(iso, n) {
  const d = parseIso(iso)
  if (!d) return null
  d.setUTCDate(d.getUTCDate() + n)
  return toIso(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
}

/** Every ISO date from `start` to `end`, inclusive. */
export function dateRange(start, end) {
  const out = []
  const n = daysBetween(start, end)
  if (!Number.isFinite(n) || n < 0) return out
  for (let i = 0; i <= n; i++) out.push(addDays(start, i))
  return out
}

/** Short weekday name, e.g. `Mon`. */
export function dayName(iso) {
  const d = parseIso(iso)
  return d ? DAY_NAMES[d.getUTCDay()] : ''
}

/** Day of the month as a number. */
export function dayOfMonth(iso) {
  return Number(iso.slice(8, 10))
}

/** `YYYY-MM` key for the month containing `iso`. */
export function monthKey(iso) {
  return iso.slice(0, 7)
}

/** Human month label, e.g. `August 2026`. */
export function monthLabel(key) {
  const [y, m] = key.split('-').map(Number)
  return `${MONTH_NAMES[m - 1]} ${y}`
}

/** First day of the month containing `iso`. */
export function startOfMonth(iso) {
  return `${iso.slice(0, 7)}-01`
}

/** Last day of the month containing `iso`. */
export function endOfMonth(iso) {
  const [y, m] = iso.split('-').map(Number)
  return `${iso.slice(0, 7)}-${String(daysInMonth(y, m)).padStart(2, '0')}`
}

/** Shift a `YYYY-MM` key by `n` months. */
export function addMonths(key, n) {
  const [y, m] = key.split('-').map(Number)
  const total = y * 12 + (m - 1) + n
  const ny = Math.floor(total / 12)
  const nm = (total % 12) + 1
  return `${String(ny).padStart(4, '0')}-${String(nm).padStart(2, '0')}`
}

/** Compact display date, e.g. `10 Aug 2026`. */
export function formatDate(iso) {
  const d = parseIso(iso)
  if (!d) return iso
  return `${d.getUTCDate()} ${MONTH_NAMES[d.getUTCMonth()].slice(0, 3)} ${d.getUTCFullYear()}`
}
