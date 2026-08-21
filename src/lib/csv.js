/**
 * The one interchange format.
 *
 * Everything this app imports or exports is a single CSV document laid out like
 * the Fourmilab Hacker's Diet Online whole-database export:
 *
 *     Epoch,2026-08-10T21:35:25Z
 *     User,1.0,fls,,,,someone@example.com,2023-10-15T17:19:34Z
 *     Preferences,1.0,pound,pound,calorie,0,.
 *     Diet-Plan,1.0,-500,0,0,1970-01-01T00:00:00Z,0
 *     Date,Weight,Rung,Flag,Comment
 *     StartTrend,0,1,1698771440,1698771440,1.0
 *     2023-10-01,378.4,,0,
 *     ...
 *
 * A record is identified by its first field, and the day rows are the ones that
 * start with an ISO date. The reference restarts the `Date`/`StartTrend` pair
 * for every month and writes every day of that month, blank or not; so does
 * this, which keeps a file from here readable by a reader written for there.
 *
 * The fields this app needs that the reference has no slot for are *appended*
 * to the `Preferences` and `Diet-Plan` records rather than inserted, so a
 * reference file still parses and a file from here still opens elsewhere —
 * anything past the last field a reader knows about is simply not read.
 *
 * Import is deliberately forgiving in the same way the reference is
 * (`monthlog::importCSV`, hdiet.w:2936): an unrecognised line is skipped, not
 * an error. That is what lets a bare month of day rows import unchanged.
 */

import { isIsoDate, daysInMonth, monthKey, addDays } from './dates.js'
import { toKg, fromKg, WEIGHT_UNITS, ENERGY_UNITS } from './units.js'

export const CSV_HEADER = 'Date,Weight,Rung,Flag,Comment'
export const CSV_FORMAT_VERSION = '1.0'

/** The reference spells its units out; we store them abbreviated. */
const WEIGHT_UNIT_NAME = { kg: 'kilogram', lb: 'pound', st: 'stone' }
const ENERGY_UNIT_NAME = { cal: 'calorie', kJ: 'kilojoule' }

/** `StartTrend` field 2 in a reference file is a unit code, not a name. */
const WEIGHT_UNIT_CODE = { kg: 0, lb: 1, st: 2 }

/** The reference's stand-in for "no date set". */
const UNSET_TIMESTAMP = '1970-01-01T00:00:00Z'

function lookupUnit(raw, table, units) {
  const s = String(raw ?? '')
    .trim()
    .toLowerCase()
  if (!s) return null
  const byName = Object.keys(table).find((k) => table[k].toLowerCase() === s)
  if (byName) return byName
  const byCode = units.find((u) => u.toLowerCase() === s)
  return byCode ?? null
}

/**
 * Parse one CSV record into its fields, honouring quoted fields and the
 * doubled-quote escape.
 */
export function parseCsvLine(line) {
  const fields = []
  let cur = ''
  let inQuotes = false

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        cur += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      fields.push(cur)
      cur = ''
    } else {
      cur += ch
    }
  }
  fields.push(cur)
  return fields
}

/** Encode a list of fields as one CSV record. */
export function encodeCsvLine(fields) {
  return fields
    .map((f) => {
      const s = f === null || f === undefined ? '' : String(f)
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
    })
    .join(',')
}

/** A field as a finite number, or null when blank or unusable. */
function num(field) {
  const s = String(field ?? '')
    .replace(/\s/g, '')
    .replace(',', '.')
  if (s === '') return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

/** A field as a boolean, on the reference's "anything but 0" reading. */
function bool(field) {
  const s = String(field ?? '').trim()
  return s !== '' && s !== '0'
}

/** A timestamp or date field as an ISO calendar date, or null when unset. */
function isoDateField(field) {
  const s = String(field ?? '').trim()
  if (!s || s === UNSET_TIMESTAMP) return null
  const date = s.slice(0, 10)
  return isIsoDate(date) ? date : null
}

/* ------------------------------------------------------------------ */
/* Reading                                                             */
/* ------------------------------------------------------------------ */

function parsePreferences(fields, fallbackUnit) {
  const weightUnit = lookupUnit(fields[2], WEIGHT_UNIT_NAME, WEIGHT_UNITS) ?? fallbackUnit
  const energyUnit = lookupUnit(fields[4], ENERGY_UNIT_NAME, ENERGY_UNITS)

  const settings = { weightUnit }
  if (energyUnit) settings.energyUnit = energyUnit

  // Everything from here on is this app's own, appended past the reference's
  // last field — an older or foreign file simply stops short of it.
  const height = num(fields[7])
  if (height !== null && height > 0) settings.heightCm = height

  const goal = num(fields[8])
  if (goal !== null && goal > 0) settings.goalKg = toKg(goal, weightUnit)

  if (String(fields[9] ?? '').trim() !== '') settings.showRungs = bool(fields[9])

  const range = String(fields[10] ?? '').trim()
  if (range === 'custom') settings.chartRange = 'custom'
  else if (num(range) !== null) settings.chartRange = num(range)

  const from = isoDateField(fields[11])
  const to = isoDateField(fields[12])
  if (from) settings.chartFrom = from
  if (to) settings.chartTo = to

  return settings
}

function parseDietPlan(fields, unit) {
  const plan = {}

  const daily = num(fields[2])
  if (daily !== null) plan.dailyCalories = daily

  const start = num(fields[3])
  plan.startKg = start !== null && start > 0 ? toKg(start, unit) : null

  const goal = num(fields[4])
  plan.goalKg = goal !== null && goal > 0 ? toKg(goal, unit) : null

  plan.startDate = isoDateField(fields[5])

  const mode = String(fields[7] ?? '').trim()
  if (mode === 'calories' || mode === 'date') plan.mode = mode

  plan.targetDate = isoDateField(fields[8])

  return plan
}

/**
 * Parse a Hacker's Diet CSV document.
 *
 * @param {string} text file contents
 * @param {object|string} [options] `{unit}`, or the unit itself as shorthand.
 *        `unit` is only the fallback: a file carrying a `Preferences` record
 *        says what its own numbers are in, and that wins.
 * @returns {{entries: Array, settings: object|null, plan: object|null,
 *            unit: string, skipped: number, errors: string[]}}
 *          entries have `{date, weightKg, rung, flag, comment}`
 */
export function parseCsv(text, options = {}) {
  const opts = typeof options === 'string' ? { unit: options } : options
  const fallbackUnit = opts.unit ?? 'kg'

  const entries = []
  const errors = []
  let skipped = 0
  let settings = null
  let plan = null

  const lines = String(text).split(/\r\n|\n|\r/)
  const records = []

  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim() === '') continue
    records.push({ line: i + 1, fields: parseCsvLine(lines[i]) })
  }

  // The unit governs every weight in the file, so it has to be settled before
  // any of them are read — a Preferences record need not come first.
  const prefs = records.find((r) => r.fields[0] === 'Preferences')
  if (prefs) settings = parsePreferences(prefs.fields, fallbackUnit)
  const unit = settings?.weightUnit ?? fallbackUnit

  for (const { line, fields } of records) {
    const tag = (fields[0] ?? '').trim()

    if (tag === 'Preferences') continue // already read above
    if (tag === 'Diet-Plan') {
      plan = parseDietPlan(fields, unit)
      continue
    }

    // hdiet.w:2944 — anything without a strict ISO date is not a data record,
    // which skips Epoch, User, the column header, StartTrend, and blanks.
    if (!isIsoDate(tag)) {
      skipped++
      continue
    }

    const entry = { date: tag, weightKg: null, rung: null, flag: false, comment: '' }

    const rawWeight = String(fields[1] ?? '').replace(/\s/g, '')
    if (rawWeight !== '') {
      const w = num(rawWeight)
      if (w === null || w <= 0) {
        errors.push(`Line ${line}: unusable weight "${fields[1]}"`)
        continue
      }
      entry.weightKg = toKg(w, unit)
    }

    const rung = num(fields[2])
    if (rung !== null) entry.rung = Math.max(0, Math.min(48, Math.round(rung)))

    entry.flag = bool(fields[3])
    entry.comment = String(fields[4] ?? '').trim()

    // A row with nothing on it is not worth importing.
    if (entry.weightKg === null && entry.rung === null && !entry.flag && !entry.comment) {
      skipped++
      continue
    }

    entries.push(entry)
  }

  return { entries, settings, plan, unit, skipped, errors }
}

/* ------------------------------------------------------------------ */
/* Writing                                                             */
/* ------------------------------------------------------------------ */

/** Accept the store's shape, a bare entry map, or a bare array of entries. */
function normaliseDb(db) {
  if (Array.isArray(db)) return { entries: db, settings: null, plan: null }
  if (!db || typeof db !== 'object') return { entries: [], settings: null, plan: null }

  const raw = db.entries ?? {}
  const entries = Array.isArray(raw)
    ? [...raw]
    : Object.entries(raw).map(([date, e]) => ({ date, ...e }))

  entries.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  return { entries, settings: db.settings ?? null, plan: db.plan ?? null }
}

/** Weight in the file's unit at the given precision, or blank. */
function weightField(kg, unit, digits) {
  if (kg === null || kg === undefined || !Number.isFinite(kg)) return ''
  return fromKg(kg, unit).toFixed(digits)
}

function timestampField(iso) {
  return iso ? `${iso}T00:00:00Z` : UNSET_TIMESTAMP
}

/**
 * Serialise a database to the CSV interchange format.
 *
 * @param {object|Array} db `{entries, settings, plan}`, or just the entries
 * @param {object} [options]
 * @param {string} [options.unit] unit to write weights in; defaults to the
 *        database's own display unit
 * @param {number} [options.digits] decimal places for weights
 * @param {Array} [options.trend] `{date, trend}` series, used to fill in each
 *        month's `StartTrend` carry-in the way the reference does
 * @param {number} [options.now] epoch milliseconds, for the timestamps
 */
export function toCsv(db, options = {}) {
  const { entries, settings, plan } = normaliseDb(db)
  const unit = options.unit ?? settings?.weightUnit ?? 'kg'
  const digits = options.digits ?? (unit === 'kg' ? 2 : 1)
  const nowMs = options.now ?? Date.now()
  const stamp = new Date(nowMs).toISOString().replace(/\.\d{3}Z$/, 'Z')
  const mtime = Math.floor(nowMs / 1000)

  const trendAt = new Map((options.trend ?? []).map((p) => [p.date, p.trend]))

  const lines = [
    encodeCsvLine(['Epoch', stamp]),
    encodeCsvLine(['User', CSV_FORMAT_VERSION, 'hackdiet', '', '', '', '', stamp]),
    encodeCsvLine([
      'Preferences',
      CSV_FORMAT_VERSION,
      WEIGHT_UNIT_NAME[unit] ?? unit,
      WEIGHT_UNIT_NAME[unit] ?? unit,
      ENERGY_UNIT_NAME[settings?.energyUnit] ?? 'calorie',
      0,
      '.',
      settings?.heightCm ?? '',
      weightField(settings?.goalKg ?? null, unit, digits),
      settings?.showRungs === false ? 0 : 1,
      settings?.chartRange ?? '',
      settings?.chartFrom ?? '',
      settings?.chartTo ?? '',
    ]),
    encodeCsvLine([
      'Diet-Plan',
      CSV_FORMAT_VERSION,
      plan?.dailyCalories ?? 0,
      weightField(plan?.startKg ?? null, unit, digits) || 0,
      weightField(plan?.goalKg ?? null, unit, digits) || 0,
      timestampField(plan?.startDate ?? null),
      0,
      plan?.mode ?? 'calories',
      plan?.targetDate ?? '',
    ]),
  ]

  // Day rows, in the reference's per-month blocks: every day of every month the
  // log touches, so a gap in the middle of a month reads as a gap and not as a
  // day that was never there.
  const byMonth = new Map()
  for (const e of entries) {
    const key = monthKey(e.date)
    if (!byMonth.has(key)) byMonth.set(key, new Map())
    byMonth.get(key).set(e.date, e)
  }

  for (const key of [...byMonth.keys()].sort()) {
    const days = byMonth.get(key)
    const [year, month] = key.split('-').map(Number)
    const first = `${key}-01`
    const carry = trendAt.get(addDays(first, -1)) ?? trendAt.get(first) ?? null

    lines.push(CSV_HEADER)
    lines.push(
      encodeCsvLine([
        'StartTrend',
        // The carry-in seeds a trend, so it is written finer than the scale
        // column — but not so fine that a unit round trip shows its dust.
        carry === null ? 0 : fromKg(carry, unit).toFixed(digits + 4),
        WEIGHT_UNIT_CODE[unit] ?? 0,
        mtime,
        mtime,
        CSV_FORMAT_VERSION,
      ]),
    )

    for (let d = 1; d <= daysInMonth(year, month); d++) {
      const date = `${key}-${String(d).padStart(2, '0')}`
      const e = days.get(date)
      lines.push(
        encodeCsvLine([
          date,
          weightField(e?.weightKg ?? null, unit, digits),
          e?.rung === null || e?.rung === undefined ? '' : String(e.rung),
          e?.flag ? 1 : 0,
          e?.comment ?? '',
        ]),
      )
    }
  }

  return lines.join('\r\n') + '\r\n'
}
