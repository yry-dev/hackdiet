<script setup>
/**
 * The monthly log, laid out like the paper log sheet from the book: every day
 * of the month gets a row whether or not you weighed yourself, so the gaps are
 * as visible as the entries.
 */
import { computed, ref, watch } from 'vue'
import {
  fromKg,
  toKg,
  deltaFromKg,
  formatVariance,
  UNIT_LABEL,
  DELTA_UNIT,
  unitPrecision,
} from '../lib/units.js'
import { variance, varianceBand } from '../lib/stats.js'
import { coerceNumber } from '../lib/coerce.js'
import {
  daysInMonth,
  dayName,
  monthKey,
  monthLabel,
  addMonths,
  today,
} from '../lib/dates.js'
import {
  entries,
  settings,
  trendSeries,
  monthsWithData,
  setEntry,
  deleteEntry,
} from '../stores/useDiary.js'

const current = ref(monthKey(today()))
const editing = ref(null)
const draft = ref({ weight: '', rung: '', flag: false, comment: '' })

const unit = computed(() => settings.value.weightUnit)

const trendByDate = computed(() => {
  const map = new Map()
  for (const p of trendSeries.value) map.set(p.date, p.trend)
  return map
})

const rows = computed(() => {
  const [y, m] = current.value.split('-').map(Number)
  const n = daysInMonth(y, m)
  const out = []
  for (let d = 1; d <= n; d++) {
    const date = `${current.value}-${String(d).padStart(2, '0')}`
    const e = entries.value[date]
    const weightKg = e?.weightKg ?? null
    const trendKg = trendByDate.value.get(date) ?? null
    out.push({
      date,
      day: d,
      dayName: dayName(date),
      weightKg,
      trendKg,
      // Computed in kilograms, then converted, so the column agrees with the
      // weight and trend beside it however the display unit is set.
      varianceKg: variance(weightKg, trendKg),
      rung: e?.rung ?? null,
      flag: Boolean(e?.flag),
      comment: e?.comment ?? '',
      isFuture: date > today(),
      isToday: date === today(),
    })
  }
  return out
})

const monthOptions = computed(() => {
  const set = new Set(monthsWithData.value)
  set.add(monthKey(today()))
  set.add(current.value)
  return [...set].sort().reverse()
})

const monthTotals = computed(() => {
  const weighed = rows.value.filter((r) => r.weightKg !== null)
  return { weighed: weighed.length, days: rows.value.length }
})

function shift(n) {
  current.value = addMonths(current.value, n)
}

function startEdit(row) {
  if (row.isFuture) return
  editing.value = row.date
  draft.value = {
    weight:
      row.weightKg !== null ? fromKg(row.weightKg, unit.value).toFixed(unitPrecision(unit.value)) : '',
    rung: row.rung !== null ? String(row.rung) : '',
    flag: row.flag,
    comment: row.comment,
  }
}

function cancelEdit() {
  editing.value = null
}

function commitEdit(date) {
  // `draft.weight` is a number once the user types into the number input and
  // the empty string when they clear it, so it must not be treated as a string.
  const w = coerceNumber(draft.value.weight)

  setEntry(date, {
    weightKg: w === null ? null : toKg(w, unit.value),
    rung: draft.value.rung,
    flag: draft.value.flag,
    comment: draft.value.comment,
  })
  editing.value = null
}

function remove(date) {
  deleteEntry(date)
  if (editing.value === date) editing.value = null
}

// Leaving the month mid-edit should not strand an open row.
watch(current, () => (editing.value = null))

function fmt(kg, digits = unitPrecision(unit.value)) {
  return kg === null || !Number.isFinite(kg) ? '' : fromKg(kg, unit.value).toFixed(digits)
}

/** The variance, converted to the display unit's delta unit and signed. */
function fmtVar(kg) {
  return kg === null ? '' : formatVariance(deltaFromKg(kg, unit.value))
}

/** Green below the trend, red above it, neutral when it rounds to zero. */
function varClass(kg) {
  if (kg === null) return ''
  const band = varianceBand(deltaFromKg(kg, unit.value))
  return (
    {
      below: 'text-goal',
      above: 'text-red-600 dark:text-red-400',
      level: 'text-ink-400 dark:text-ink-500',
    }[band] ?? ''
  )
}
</script>

<template>
  <section class="card">
    <header class="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-1">
        <button type="button" class="btn-ghost px-2" aria-label="Previous month" @click="shift(-1)">
          ‹
        </button>
        <select v-model="current" class="input w-auto py-1.5" aria-label="Month">
          <option v-for="k in monthOptions" :key="k" :value="k">{{ monthLabel(k) }}</option>
        </select>
        <button type="button" class="btn-ghost px-2" aria-label="Next month" @click="shift(1)">
          ›
        </button>
      </div>
      <p class="text-xs text-ink-500 dark:text-ink-400">
        {{ monthTotals.weighed }} of {{ monthTotals.days }} days logged
      </p>
    </header>

    <p class="mb-2 text-xs text-ink-500 dark:text-ink-400">
      You enter weight, rung and notes. <strong class="font-medium">Trend</strong> and
      <strong class="font-medium">Var.</strong> are calculated and cannot be edited — Var. is your
      weight minus the trend, <span class="text-goal">green below</span> it and
      <span class="text-red-600 dark:text-red-400">red above</span>.
    </p>

    <div class="-mx-4 overflow-x-auto">
      <table class="w-full min-w-[560px] border-collapse text-sm">
        <caption class="sr-only">
          Daily log for {{ monthLabel(current) }}
        </caption>
        <thead>
          <tr class="border-b border-ink-200 text-left text-xs text-ink-500 dark:border-ink-800 dark:text-ink-400">
            <th scope="col" class="px-4 py-2 font-medium">Day</th>
            <th scope="col" class="px-2 py-2 text-right font-medium">
              Weight ({{ UNIT_LABEL[unit] }})
            </th>
            <th
              scope="col"
              class="px-2 py-2 text-right font-medium"
              title="Calculated from your weights — not editable"
            >
              Trend
            </th>
            <th
              scope="col"
              class="px-2 py-2 text-right font-medium"
              :title="`Weight minus trend, in ${DELTA_UNIT[unit]} — calculated, not editable`"
            >
              Var.
            </th>
            <th scope="col" class="px-2 py-2 text-right font-medium">Rung</th>
            <th scope="col" class="px-2 py-2 font-medium">Note</th>
            <th scope="col" class="px-4 py-2 text-right font-medium">
              <span class="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in rows"
            :key="row.date"
            class="border-b border-ink-100 last:border-0 dark:border-ink-800/60"
            :class="[
              row.isToday && 'bg-trend/5',
              row.isFuture && 'opacity-40',
              row.flag && 'bg-scale/5',
            ]"
          >
            <template v-if="editing === row.date">
              <td class="px-4 py-1.5 whitespace-nowrap tnum text-ink-500 dark:text-ink-400">
                {{ row.day }} {{ row.dayName }}
              </td>
              <td class="px-2 py-1.5">
                <input
                  v-model="draft.weight"
                  type="number"
                  :step="unit === 'st' ? '0.01' : '0.1'"
                  min="0"
                  class="input tnum py-1 text-right"
                  :aria-label="`Weight for day ${row.day}`"
                  @keyup.enter="commitEdit(row.date)"
                  @keyup.esc="cancelEdit"
                />
              </td>
              <!-- Trend and Var. stay read-only while editing: both are derived. -->
              <td class="px-2 py-1.5 text-right tnum text-ink-400 dark:text-ink-500">
                {{ fmt(row.trendKg, 2) }}
              </td>
              <td
                class="px-2 py-1.5 text-right tnum opacity-60"
                :class="varClass(row.varianceKg)"
              >
                {{ fmtVar(row.varianceKg) }}
              </td>
              <td class="px-2 py-1.5">
                <input
                  v-model="draft.rung"
                  type="number"
                  min="0"
                  max="48"
                  class="input tnum py-1 text-right"
                  :aria-label="`Rung for day ${row.day}`"
                  @keyup.enter="commitEdit(row.date)"
                  @keyup.esc="cancelEdit"
                />
              </td>
              <td class="px-2 py-1.5">
                <div class="flex items-center gap-2">
                  <input
                    v-model="draft.flag"
                    type="checkbox"
                    class="size-4 shrink-0 accent-[var(--color-scale)]"
                    :aria-label="`Flag day ${row.day}`"
                  />
                  <input
                    v-model="draft.comment"
                    type="text"
                    maxlength="120"
                    class="input py-1"
                    :aria-label="`Note for day ${row.day}`"
                    @keyup.enter="commitEdit(row.date)"
                    @keyup.esc="cancelEdit"
                  />
                </div>
              </td>
              <td class="px-4 py-1.5 text-right whitespace-nowrap">
                <button type="button" class="btn-primary px-2 py-1" @click="commitEdit(row.date)">
                  Save
                </button>
                <button type="button" class="btn-ghost ml-1 px-2 py-1" @click="cancelEdit">
                  Cancel
                </button>
              </td>
            </template>

            <template v-else>
              <td class="px-4 py-1.5 whitespace-nowrap tnum">
                <span :class="row.isToday ? 'font-semibold' : 'text-ink-500 dark:text-ink-400'">
                  {{ row.day }} {{ row.dayName }}
                </span>
              </td>
              <td class="px-2 py-1.5 text-right tnum font-medium">{{ fmt(row.weightKg) }}</td>
              <td class="px-2 py-1.5 text-right tnum text-trend">{{ fmt(row.trendKg, 2) }}</td>
              <td class="px-2 py-1.5 text-right tnum" :class="varClass(row.varianceKg)">
                {{ fmtVar(row.varianceKg) }}
              </td>
              <td class="px-2 py-1.5 text-right tnum text-ink-500 dark:text-ink-400">
                {{ row.rung ?? '' }}
              </td>
              <td class="max-w-0 truncate px-2 py-1.5 text-ink-600 dark:text-ink-300">
                <span v-if="row.flag" class="mr-1 text-scale" title="Flagged">◆</span>{{ row.comment }}
              </td>
              <td class="px-4 py-1.5 text-right whitespace-nowrap">
                <button
                  type="button"
                  class="btn-ghost px-2 py-1 text-xs"
                  :disabled="row.isFuture"
                  @click="startEdit(row)"
                >
                  Edit
                </button>
                <button
                  v-if="row.weightKg !== null || row.comment || row.rung !== null || row.flag"
                  type="button"
                  class="btn-danger ml-1 px-2 py-1 text-xs"
                  :aria-label="`Delete day ${row.day}`"
                  @click="remove(row.date)"
                >
                  ✕
                </button>
              </td>
            </template>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
