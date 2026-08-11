<script setup>
/**
 * Quick entry for one day. Defaults to today, because that is what you want
 * ninety-nine mornings out of a hundred.
 */
import { computed, ref, watch } from 'vue'
import { fromKg, UNIT_LABEL, unitPrecision } from '../lib/units.js'
import { coerceWeight, isBlank } from '../lib/coerce.js'
import { today, dayName, formatDate } from '../lib/dates.js'
import { getEntry, recordWeight, setEntry, settings } from '../stores/useDiary.js'

const date = ref(today())
const weight = ref('')
const rung = ref('')
const flag = ref(false)
const comment = ref('')
const justSaved = ref(false)

const unit = computed(() => settings.value.weightUnit)
const step = computed(() => (unit.value === 'st' ? '0.01' : '0.1'))

/** Pull the selected day's existing values into the form. */
function loadDay(d) {
  const e = getEntry(d)
  weight.value = e?.weightKg != null ? fromKg(e.weightKg, unit.value).toFixed(unitPrecision(unit.value)) : ''
  rung.value = e?.rung != null ? String(e.rung) : ''
  flag.value = Boolean(e?.flag)
  comment.value = e?.comment ?? ''
}

watch(date, loadDay, { immediate: true })
// Re-render the number when the display unit changes underneath the form.
watch(unit, () => loadDay(date.value))

const canSave = computed(() => {
  if (isBlank(weight.value)) {
    // Nothing weighed, but a note, a flag or a rung is still worth keeping.
    return Boolean(comment.value || flag.value || !isBlank(rung.value))
  }
  return coerceWeight(weight.value) !== null
})

const weightError = computed(() => {
  if (isBlank(weight.value)) return null
  return coerceWeight(weight.value) === null ? 'Enter a positive number.' : null
})

function save() {
  if (!canSave.value || weightError.value) return

  recordWeight(date.value, weight.value)
  setEntry(date.value, {
    rung: rung.value,
    flag: flag.value,
    comment: comment.value,
  })

  justSaved.value = true
  setTimeout(() => (justSaved.value = false), 1600)
}

const isToday = computed(() => date.value === today())
</script>

<template>
  <form class="card" @submit.prevent="save">
    <div class="mb-3 flex items-baseline justify-between gap-2">
      <h2 class="text-sm font-semibold text-ink-700 dark:text-ink-200">Record a weigh-in</h2>
      <span
        v-if="justSaved"
        class="text-xs font-medium text-goal"
        role="status"
      >Saved</span>
    </div>

    <div class="grid gap-3 sm:grid-cols-2">
      <div>
        <label class="label" for="entry-date">Date</label>
        <input id="entry-date" v-model="date" type="date" class="input tnum" :max="today()" />
        <p class="mt-1 text-xs text-ink-500 dark:text-ink-400">
          {{ isToday ? 'Today' : `${dayName(date)}, ${formatDate(date)}` }}
        </p>
      </div>

      <div>
        <label class="label" for="entry-weight">Weight ({{ UNIT_LABEL[unit] }})</label>
        <input
          id="entry-weight"
          v-model="weight"
          type="number"
          inputmode="decimal"
          :step="step"
          min="0"
          class="input tnum"
          :class="weightError && 'border-red-400 dark:border-red-700'"
          placeholder="—"
          :aria-invalid="Boolean(weightError)"
          aria-describedby="entry-weight-help"
        />
        <p
          id="entry-weight-help"
          class="mt-1 text-xs"
          :class="weightError ? 'text-red-600 dark:text-red-400' : 'text-ink-500 dark:text-ink-400'"
        >
          {{ weightError ?? 'Weigh yourself at the same time each morning.' }}
        </p>
      </div>

      <div>
        <label class="label" for="entry-rung">Exercise rung (0–48)</label>
        <input
          id="entry-rung"
          v-model="rung"
          type="number"
          inputmode="numeric"
          min="0"
          max="48"
          step="1"
          class="input tnum"
          placeholder="—"
        />
      </div>

      <div>
        <label class="label" for="entry-comment">Note</label>
        <input
          id="entry-comment"
          v-model="comment"
          type="text"
          class="input"
          maxlength="120"
          placeholder="Anything worth remembering"
        />
      </div>
    </div>

    <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
      <label class="flex cursor-pointer items-center gap-2 text-sm text-ink-600 dark:text-ink-300">
        <input v-model="flag" type="checkbox" class="size-4 accent-[var(--color-scale)]" />
        Flag this day
      </label>
      <button type="submit" class="btn-primary" :disabled="!canSave || Boolean(weightError)">
        Save
      </button>
    </div>
  </form>
</template>
