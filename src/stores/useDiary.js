/**
 * The reactive database: entries, settings, plan, and everything derived.
 *
 * This is a module-level singleton rather than a Pinia store — the app has one
 * log and one set of settings, and there is nothing to gain from indirection.
 * Every mutation writes through to localStorage.
 */

import { computed, reactive, ref, watch } from 'vue'
import * as storage from '../lib/storage.js'
import { coerceRung, coerceText, coerceWeight, coerceNumber } from '../lib/coerce.js'
import { computeTrendSeries } from '../lib/trend.js'
import { summarise, bmi, projectGoalDate } from '../lib/stats.js'
import { addDays, monthKey, today } from '../lib/dates.js'
import { resolveWindow, windowHasData } from '../lib/window.js'
import { toKg } from '../lib/units.js'

const state = reactive(storage.load())

/** Last persistence error, surfaced in the UI so a silent data loss cannot happen. */
export const saveError = ref(null)

/** True when the browser will not keep anything we write. */
export const persistenceAvailable = ref(storage.isPersistenceAvailable())

let saveScheduled = false

function persist() {
  // Coalesce the bursts of writes that come from typing in a form.
  if (saveScheduled) return
  saveScheduled = true
  queueMicrotask(() => {
    saveScheduled = false
    const result = storage.save(state)
    saveError.value = result.ok ? null : result.error
  })
}

watch(state, persist, { deep: true })

/* ------------------------------------------------------------------ */
/* Entries                                                             */
/* ------------------------------------------------------------------ */

function blankEntry() {
  return { weightKg: null, rung: null, flag: false, comment: '' }
}

/** True when a day holds nothing worth keeping. */
function isEmpty(e) {
  return !e || (e.weightKg === null && e.rung === null && !e.flag && !e.comment)
}

/** The raw entry for a date, or null. */
export function getEntry(date) {
  return state.entries[date] ?? null
}

/**
 * Write a day. Passing only some fields leaves the rest alone.
 * A day left with nothing on it is removed rather than kept as an empty shell.
 */
export function setEntry(date, patch) {
  const existing = state.entries[date] ?? blankEntry()
  const next = { ...existing, ...patch }

  // Blank is not zero: an empty rung field means "did not record", not "rung 0".
  next.weightKg = coerceWeight(next.weightKg)
  next.rung = coerceRung(next.rung)
  next.flag = Boolean(next.flag)
  next.comment = coerceText(next.comment)

  if (isEmpty(next)) {
    delete state.entries[date]
  } else {
    state.entries[date] = next
  }
}

/** Record a weigh-in in the user's display unit. */
export function recordWeight(date, displayWeight) {
  const v = coerceNumber(displayWeight)
  setEntry(date, { weightKg: v === null ? null : toKg(v, state.settings.weightUnit) })
}

/** Remove a day entirely. */
export function deleteEntry(date) {
  delete state.entries[date]
}

/**
 * Merge imported entries.
 *
 * @param {Array} entries `{date, weightKg, rung, flag, comment}`
 * @param {'replace'|'skip'} mode what to do when a date already exists
 * @returns {{added: number, updated: number, skipped: number}}
 */
export function importEntries(entries, mode = 'replace') {
  let added = 0
  let updated = 0
  let skipped = 0

  for (const e of entries) {
    const exists = Boolean(state.entries[e.date])
    if (exists && mode === 'skip') {
      skipped++
      continue
    }
    setEntry(e.date, {
      weightKg: e.weightKg ?? null,
      rung: e.rung ?? null,
      flag: Boolean(e.flag),
      comment: e.comment ?? '',
    })
    if (exists) updated++
    else added++
  }

  return { added, updated, skipped }
}

/** Wipe the log and settings back to factory state. */
export function resetAll() {
  const fresh = storage.emptyState()
  for (const key of Object.keys(state.entries)) delete state.entries[key]
  Object.assign(state.settings, fresh.settings)
  Object.assign(state.plan, fresh.plan)
}

/* ------------------------------------------------------------------ */
/* Derived series                                                      */
/* ------------------------------------------------------------------ */

/** All entries as a sorted array, each tagged with its date. */
export const sortedEntries = computed(() =>
  Object.entries(state.entries)
    .map(([date, e]) => ({ date, ...e }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)),
)

/** Dense daily trend series across the whole log. */
export const trendSeries = computed(() => {
  const weighed = sortedEntries.value
    .filter((e) => e.weightKg !== null)
    .map((e) => ({ date: e.date, weight: e.weightKg }))
  const series = computeTrendSeries(weighed)

  // Decorate each day with its rung and flag so the chart needs one array.
  return series.map((p) => {
    const e = state.entries[p.date]
    return { ...p, rung: e?.rung ?? null, flag: Boolean(e?.flag) }
  })
})

/** Entries grouped by `YYYY-MM`, newest month first. */
export const monthsWithData = computed(() => {
  const set = new Set(sortedEntries.value.map((e) => monthKey(e.date)))
  return [...set].sort().reverse()
})

/** The full span of the log, as ISO dates. */
export const dataSpan = computed(() => {
  const series = trendSeries.value
  if (series.length === 0) return { first: null, last: null }
  return { first: series[0].date, last: series[series.length - 1].date }
})

/** The chart's visible window, driven by the range setting. */
export const chartWindow = computed(() =>
  resolveWindow({
    ...dataSpan.value,
    range: state.settings.chartRange,
    from: state.settings.chartFrom,
    to: state.settings.chartTo,
  }),
)

/** False when a custom range has been dragged clear of the logged days. */
export const chartWindowHasData = computed(() =>
  windowHasData(dataSpan.value, chartWindow.value),
)

function flaggedCount(from, to) {
  return sortedEntries.value.filter(
    (e) => e.flag && (!from || e.date >= from) && (!to || e.date <= to),
  ).length
}

/** Summary over the whole log. */
export const overallStats = computed(() =>
  summarise(trendSeries.value, {
    unit: state.settings.weightUnit,
    flaggedDays: flaggedCount(),
  }),
)

/** Summary over the chart's visible window — what the user is actually looking at. */
export const windowStats = computed(() => {
  const { from, to } = chartWindow.value
  return summarise(trendSeries.value, {
    from,
    to,
    unit: state.settings.weightUnit,
    flaggedDays: flaggedCount(from, to),
  })
})

/** Current BMI from the trend, which is steadier than a single morning's weight. */
export const currentBmi = computed(() => {
  const t = overallStats.value.currentTrend
  return bmi(t, state.settings.heightCm)
})

/** When the goal weight would be reached at the window's current rate. */
export const goalProjection = computed(() => {
  const goal = state.settings.goalKg
  const stats = windowStats.value
  if (!Number.isFinite(goal) || goal === null || !stats.lastDate) return null

  const projection = projectGoalDate(stats.currentTrend, goal, stats.slopePerDay, stats.lastDate)
  if (!projection) return null
  if (projection.reached) return { ...projection, date: stats.lastDate }
  return { ...projection, date: addDays(stats.lastDate, projection.days) }
})

/* ------------------------------------------------------------------ */
/* Accessors                                                           */
/* ------------------------------------------------------------------ */

export const entries = computed(() => state.entries)
export const settings = computed(() => state.settings)
export const plan = computed(() => state.plan)

/** Update one or more settings. */
export function updateSettings(patch) {
  Object.assign(state.settings, patch)
}

/** Update the diet plan. */
export function updatePlan(patch) {
  Object.assign(state.plan, patch)
}

/** A plain copy of the whole database, for export. */
export function snapshot() {
  return JSON.parse(JSON.stringify(state))
}

/**
 * Copy across only the keys the target actually has, so a file written by an
 * older version of the format cannot introduce junk and a file that omits a
 * field leaves the current value alone.
 */
function assignKnown(target, source, shape) {
  let touched = false
  for (const key of Object.keys(shape)) {
    if (source[key] === undefined) continue
    target[key] = source[key]
    touched = true
  }
  return touched
}

/**
 * Merge a parsed CSV database.
 *
 * Days are merged rather than replaced, so importing one month into a full log
 * does not throw the rest of it away. Settings and the plan only move when the
 * file actually carries them and the caller asked for them.
 *
 * @param {object} db `{entries, settings, plan}` from `parseCsv`
 * @param {object} [options]
 * @param {'replace'|'skip'} [options.mode] what to do when a date already exists
 * @param {boolean} [options.includeSettings] apply the settings and plan records
 */
export function importDatabase(db, options = {}) {
  const { mode = 'replace', includeSettings = true } = options
  const counts = importEntries(db?.entries ?? [], mode)

  let settingsApplied = false
  if (includeSettings && db?.settings) {
    settingsApplied = assignKnown(state.settings, db.settings, storage.DEFAULT_SETTINGS)
  }
  if (includeSettings && db?.plan) {
    settingsApplied = assignKnown(state.plan, db.plan, storage.DEFAULT_PLAN) || settingsApplied
  }

  return { ...counts, settingsApplied }
}

/** Today, as a convenience for components. */
export const todayIso = ref(today())
