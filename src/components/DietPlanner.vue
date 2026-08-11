<script setup>
/**
 * The diet calculator from the book's Losing Weight chapter: pick two of
 * {goal weight, daily calorie balance, target date} and it solves for the third.
 */
import { computed, ref, watch } from 'vue'
import { fromKg, toKg, fromCalories, toCalories, UNIT_LABEL, DELTA_UNIT } from '../lib/units.js'
import { coerceNumber, coerceWeight } from '../lib/coerce.js'
import { solveGoalDate, solveDailyCalories, assessPlan } from '../lib/planner.js'
import { formatDate, today, addDays } from '../lib/dates.js'
import { settings, overallStats, plan, updatePlan, updateSettings } from '../stores/useDiary.js'

const unit = computed(() => settings.value.weightUnit)
const energyUnit = computed(() => settings.value.energyUnit)

const mode = ref(plan.value.mode ?? 'calories')
const startDate = ref(plan.value.startDate ?? today())
const startWeight = ref('')
const goalWeight = ref('')
const balance = ref('')
const targetDate = ref(plan.value.targetDate ?? addDays(today(), 90))

/** Seed the form from the saved plan, or from where the user actually is now. */
function seed() {
  const startKg = plan.value.startKg ?? overallStats.value.currentTrend
  startWeight.value = Number.isFinite(startKg) ? fromKg(startKg, unit.value).toFixed(1) : ''

  const goalKg = plan.value.goalKg ?? settings.value.goalKg
  goalWeight.value = Number.isFinite(goalKg) && goalKg !== null ? fromKg(goalKg, unit.value).toFixed(1) : ''

  const cal = plan.value.dailyCalories ?? -500
  balance.value = String(Math.round(fromCalories(cal, energyUnit.value)))
}

seed()
watch([unit, energyUnit], seed)

// These read from number inputs, so the value may be a number, a string, or ''.
const startKg = computed(() => {
  const v = coerceWeight(startWeight.value)
  return v === null ? NaN : toKg(v, unit.value)
})
const goalKg = computed(() => {
  const v = coerceWeight(goalWeight.value)
  return v === null ? NaN : toKg(v, unit.value)
})
const balanceCal = computed(() =>
  toCalories(coerceNumber(balance.value) ?? 0, energyUnit.value),
)

const inputsValid = computed(
  () => Number.isFinite(startKg.value) && Number.isFinite(goalKg.value),
)

const result = computed(() => {
  if (!inputsValid.value) return null

  if (mode.value === 'calories') {
    const r = solveGoalDate({
      startDate: startDate.value,
      startKg: startKg.value,
      goalKg: goalKg.value,
      dailyCalories: balanceCal.value,
    })
    return r ? { ...r, dailyCalories: balanceCal.value } : null
  }

  const r = solveDailyCalories({
    startDate: startDate.value,
    endDate: targetDate.value,
    startKg: startKg.value,
    goalKg: goalKg.value,
  })
  return r ? { ...r, endDate: targetDate.value } : null
})

const verdict = computed(() => (result.value ? assessPlan(result.value.weeklyRateKg) : null))

const problem = computed(() => {
  if (!inputsValid.value) return 'Enter a starting weight and a goal weight.'
  if (result.value) return null

  const change = goalKg.value - startKg.value
  if (mode.value === 'calories') {
    if (balanceCal.value === 0) return 'A balance of zero never reaches a different weight.'
    if (Math.sign(balanceCal.value) !== Math.sign(change)) {
      return change < 0
        ? 'To lose weight the daily balance has to be negative — a deficit, not a surplus.'
        : 'To gain weight the daily balance has to be positive.'
    }
  } else if (targetDate.value <= startDate.value) {
    return 'The target date has to fall after the start date.'
  }
  return 'That combination has no solution.'
})

const verdictClass = computed(
  () =>
    ({
      ok: 'text-goal',
      brisk: 'text-scale',
      aggressive: 'text-red-600 dark:text-red-400',
    })[verdict.value?.level] ?? '',
)

const weeklyDisplay = computed(() => {
  if (!result.value) return null
  const deltaUnit = DELTA_UNIT[unit.value]
  return `${fromKg(result.value.weeklyRateKg, deltaUnit).toFixed(2)} ${deltaUnit}/wk`
})

const dailyDisplay = computed(() => {
  if (!result.value) return null
  return `${Math.round(fromCalories(result.value.dailyCalories, energyUnit.value))} ${energyUnit.value}/day`
})

/** Persist the plan and adopt its goal weight as the chart's goal line. */
function savePlan() {
  if (!result.value) return
  updatePlan({
    mode: mode.value,
    startDate: startDate.value,
    startKg: startKg.value,
    goalKg: goalKg.value,
    dailyCalories: result.value.dailyCalories,
    targetDate: result.value.endDate,
  })
  updateSettings({ goalKg: goalKg.value })
}

function useCurrentTrend() {
  const t = overallStats.value.currentTrend
  if (Number.isFinite(t)) {
    startWeight.value = fromKg(t, unit.value).toFixed(1)
    startDate.value = overallStats.value.lastDate ?? today()
  }
}
</script>

<template>
  <section class="card">
    <h2 class="mb-1 text-sm font-semibold text-ink-700 dark:text-ink-200">Diet calculator</h2>
    <p class="mb-4 text-xs text-ink-500 dark:text-ink-400">
      A deficit of 3500 calories burns about a pound of fat; 7716 burns a kilogram. Everything
      below is that one fact, rearranged.
    </p>

    <fieldset class="mb-4">
      <legend class="label">Solve for</legend>
      <div class="flex flex-wrap gap-2">
        <label
          v-for="opt in [
            { v: 'calories', t: 'Date, from a daily balance' },
            { v: 'date', t: 'Daily balance, from a date' },
          ]"
          :key="opt.v"
          class="cursor-pointer"
        >
          <input v-model="mode" type="radio" name="planner-mode" :value="opt.v" class="peer sr-only" />
          <span
            class="btn-ghost peer-checked:border-trend peer-checked:bg-trend/10 peer-checked:text-trend"
          >
            {{ opt.t }}
          </span>
        </label>
      </div>
    </fieldset>

    <div class="grid gap-3 sm:grid-cols-2">
      <div>
        <label class="label" for="plan-start-date">Start date</label>
        <input id="plan-start-date" v-model="startDate" type="date" class="input tnum" />
      </div>

      <div>
        <label class="label" for="plan-start">Starting weight ({{ UNIT_LABEL[unit] }})</label>
        <div class="flex gap-2">
          <input
            id="plan-start"
            v-model="startWeight"
            type="number"
            step="0.1"
            min="0"
            class="input tnum"
          />
          <button
            type="button"
            class="btn-ghost shrink-0 text-xs"
            :disabled="!Number.isFinite(overallStats.currentTrend)"
            @click="useCurrentTrend"
          >
            Use trend
          </button>
        </div>
      </div>

      <div>
        <label class="label" for="plan-goal">Goal weight ({{ UNIT_LABEL[unit] }})</label>
        <input id="plan-goal" v-model="goalWeight" type="number" step="0.1" min="0" class="input tnum" />
      </div>

      <div v-if="mode === 'calories'">
        <label class="label" for="plan-balance">Daily balance ({{ energyUnit }})</label>
        <input id="plan-balance" v-model="balance" type="number" step="25" class="input tnum" />
        <p class="mt-1 text-xs text-ink-500 dark:text-ink-400">Negative for a deficit.</p>
      </div>

      <div v-else>
        <label class="label" for="plan-target">Target date</label>
        <input id="plan-target" v-model="targetDate" type="date" class="input tnum" />
      </div>
    </div>

    <div
      v-if="result"
      class="mt-4 rounded-lg border border-ink-200 bg-ink-50 p-4 dark:border-ink-800 dark:bg-ink-950"
    >
      <dl class="grid gap-3 sm:grid-cols-3">
        <div>
          <dt class="label mb-0.5">Goal reached</dt>
          <dd class="text-lg font-semibold">
            {{ result.days === 0 ? 'Already there' : formatDate(result.endDate) }}
          </dd>
          <dd v-if="result.days > 0" class="text-xs text-ink-500 tnum dark:text-ink-400">
            {{ result.days }} days
          </dd>
        </div>
        <div>
          <dt class="label mb-0.5">Rate</dt>
          <dd class="text-lg font-semibold tnum">{{ weeklyDisplay }}</dd>
        </div>
        <div>
          <dt class="label mb-0.5">Daily balance</dt>
          <dd class="text-lg font-semibold tnum">{{ dailyDisplay }}</dd>
        </div>
      </dl>

      <p v-if="verdict" class="mt-3 text-sm" :class="verdictClass">{{ verdict.message }}</p>

      <button type="button" class="btn-primary mt-3" @click="savePlan">
        Save plan and set goal line
      </button>
    </div>

    <p v-else-if="problem" class="mt-4 text-sm text-ink-500 dark:text-ink-400">{{ problem }}</p>
  </section>
</template>
