/**
 * Versioned localStorage persistence.
 *
 * Everything lives under one key so backup and restore are a single blob.
 * Weights are stored in kilograms; the display unit is only a presentation
 * setting, so switching it can never corrupt the log.
 */

import { coerceRung, coerceWeight } from './coerce.js'

export const STORAGE_KEY = 'hackdiet.v1'
export const SCHEMA_VERSION = 1

export const DEFAULT_SETTINGS = {
  weightUnit: 'lb',
  energyUnit: 'cal',
  heightCm: null,
  goalKg: null,
  showRungs: true,
  chartRange: 90,
  chartFrom: null,
  chartTo: null,
}

export const DEFAULT_PLAN = {
  startDate: null,
  startKg: null,
  goalKg: null,
  dailyCalories: -500,
  mode: 'calories',
  targetDate: null,
}

/** A pristine, empty database. */
export function emptyState() {
  return {
    version: SCHEMA_VERSION,
    entries: {},
    settings: { ...DEFAULT_SETTINGS },
    plan: { ...DEFAULT_PLAN },
  }
}

function storage() {
  try {
    if (typeof localStorage === 'undefined') return null
    // Safari in private mode exposes localStorage but throws on write.
    const probe = '__hackdiet_probe__'
    localStorage.setItem(probe, '1')
    localStorage.removeItem(probe)
    return localStorage
  } catch {
    return null
  }
}

/** True when this browser will actually keep what we save. */
export function isPersistenceAvailable() {
  return storage() !== null
}

/**
 * Migrate a decoded blob to the current schema and drop anything malformed.
 * A corrupt file should cost you the bad rows, not the whole log.
 */
export function migrate(raw) {
  const state = emptyState()
  if (!raw || typeof raw !== 'object') return state

  if (raw.settings && typeof raw.settings === 'object') {
    state.settings = { ...DEFAULT_SETTINGS, ...raw.settings }
  }
  if (raw.plan && typeof raw.plan === 'object') {
    state.plan = { ...DEFAULT_PLAN, ...raw.plan }
  }

  if (raw.entries && typeof raw.entries === 'object') {
    for (const [date, e] of Object.entries(raw.entries)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !e || typeof e !== 'object') continue
      state.entries[date] = {
        weightKg: coerceWeight(e.weightKg),
        rung: coerceRung(e.rung),
        flag: Boolean(e.flag),
        comment: typeof e.comment === 'string' ? e.comment : '',
      }
    }
  }

  return state
}

/** Read persisted state, falling back to an empty database. */
export function load() {
  const store = storage()
  if (!store) return emptyState()
  try {
    const text = store.getItem(STORAGE_KEY)
    if (!text) return emptyState()
    return migrate(JSON.parse(text))
  } catch {
    return emptyState()
  }
}

/**
 * Persist state.
 * @returns {{ok: true}|{ok: false, error: string}}
 */
export function save(state) {
  const store = storage()
  if (!store) {
    return { ok: false, error: 'This browser is not allowing local storage, so nothing was saved.' }
  }
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(state))
    return { ok: true }
  } catch (err) {
    const quota = err && (err.name === 'QuotaExceededError' || err.code === 22)
    return {
      ok: false,
      error: quota
        ? 'Local storage is full, so this change was not saved. Export a backup and clear some space.'
        : `Could not save: ${err?.message ?? err}`,
    }
  }
}

/** Delete everything this app has stored. */
export function clear() {
  const store = storage()
  if (store) store.removeItem(STORAGE_KEY)
}
