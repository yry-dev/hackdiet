/**
 * CSV interchange, compatible with the Fourmilab Hacker's Diet Online export.
 *
 * The reference writes one file per month (`monthlog::exportCSV`, hdiet.w:2976):
 *
 *     Date,Weight,Rung,Flag,Comment
 *     StartTrend,<carry>,<unit>,<mtime>,<mtime>,1.0
 *     2026-08-01,171.5,12,0,a comment
 *
 * Import is deliberately forgiving in the same way the reference is
 * (`monthlog::importCSV`, hdiet.w:2936): any line whose first field is not an
 * ISO date is ignored, which skips headers, the StartTrend line, and blanks.
 *
 * Weights in a Fourmilab file are in the log's own unit, so the caller must say
 * which unit to interpret them as.
 */

import { isIsoDate } from './dates.js'
import { toKg, fromKg } from './units.js'

export const CSV_HEADER = 'Date,Weight,Rung,Flag,Comment'
export const CSV_FORMAT_VERSION = '1.0'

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

/**
 * Parse a Hacker's Diet CSV document into entries.
 *
 * @param {string} text file contents
 * @param {string} unit weight unit the file's numbers are expressed in
 * @returns {{entries: Array, skipped: number, errors: string[]}}
 *          entries have `{date, weightKg, rung, flag, comment}`
 */
export function parseCsv(text, unit = 'kg') {
  const entries = []
  const errors = []
  let skipped = 0

  const lines = String(text).split(/\r\n|\n|\r/)

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (line.trim() === '') continue

    const fields = parseCsvLine(line)
    const date = (fields[0] ?? '').trim()

    // hdiet.w:2944 — anything without a strict ISO date is not a data record.
    if (!isIsoDate(date)) {
      skipped++
      continue
    }

    const rawWeight = (fields[1] ?? '').replace(/\s/g, '').replace(',', '.')
    const rawRung = (fields[2] ?? '').replace(/\s/g, '')
    const rawFlag = (fields[3] ?? '').replace(/\s/g, '')
    const comment = (fields[4] ?? '').trim()

    const entry = { date, weightKg: null, rung: null, flag: false, comment: '' }

    if (rawWeight !== '') {
      const w = Number(rawWeight)
      if (!Number.isFinite(w) || w <= 0) {
        errors.push(`Line ${i + 1}: unusable weight "${fields[1]}"`)
        continue
      }
      entry.weightKg = toKg(w, unit)
    }

    if (rawRung !== '') {
      const r = Number(rawRung)
      if (Number.isFinite(r)) entry.rung = Math.max(0, Math.min(48, Math.round(r)))
    }

    if (rawFlag !== '' && rawFlag !== '0') entry.flag = true
    if (comment) entry.comment = comment

    // A row with nothing on it is not worth importing.
    if (entry.weightKg === null && entry.rung === null && !entry.flag && !entry.comment) {
      skipped++
      continue
    }

    entries.push(entry)
  }

  return { entries, skipped, errors }
}

/**
 * Serialise entries to a Hacker's Diet CSV document.
 *
 * The reference splits its export by month; this writes one flat file across
 * all months, which its own row-level importer accepts unchanged since it keys
 * every row on a full ISO date.
 *
 * @param {Array} entries `{date, weightKg, rung, flag, comment}`
 * @param {object} [options]
 * @param {string} [options.unit='kg'] unit to write weights in
 * @param {number} [options.digits] decimal places for weights
 */
export function toCsv(entries, options = {}) {
  const { unit = 'kg', digits = unit === 'kg' ? 2 : 1 } = options

  const sorted = [...entries].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))

  const lines = [
    CSV_HEADER,
    encodeCsvLine(['StartTrend', '0', unit, '', '', CSV_FORMAT_VERSION]),
  ]

  for (const e of sorted) {
    lines.push(
      encodeCsvLine([
        e.date,
        Number.isFinite(e.weightKg) && e.weightKg !== null
          ? fromKg(e.weightKg, unit).toFixed(digits)
          : '',
        e.rung === null || e.rung === undefined ? '' : String(e.rung),
        e.flag ? '1' : '0',
        e.comment ?? '',
      ]),
    )
  }

  return lines.join('\r\n') + '\r\n'
}
