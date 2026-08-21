<script setup>
/**
 * The numbers that actually matter: where the trend is, which way it is going,
 * and what that implies about your daily calorie balance.
 */
import { computed } from 'vue'
import { fromKg, deltaFromKg, fromCalories, UNIT_LABEL, DELTA_UNIT } from '../lib/units.js'
import { bmiCategory } from '../lib/stats.js'
import { formatDate } from '../lib/dates.js'
import {
  windowStats,
  overallStats,
  settings,
  currentBmi,
  goalProjection,
} from '../stores/useDiary.js'

const unit = computed(() => settings.value.weightUnit)
const energyUnit = computed(() => settings.value.energyUnit)
const s = computed(() => windowStats.value)

function fmt(kg, digits = 1) {
  return Number.isFinite(kg) ? fromKg(kg, unit.value).toFixed(digits) : '—'
}

const deltaUnitLabel = computed(() => DELTA_UNIT[unit.value])

const weekly = computed(() => {
  const v = deltaFromKg(s.value.weeklyRate, unit.value)
  return Number.isFinite(v) ? v : NaN
})

const energy = computed(() => {
  const cal = s.value.dailyCalories
  return Number.isFinite(cal) ? fromCalories(cal, energyUnit.value) : NaN
})

const direction = computed(() => {
  if (!Number.isFinite(weekly.value) || Math.abs(weekly.value) < 0.005) return 'flat'
  return weekly.value < 0 ? 'losing' : 'gaining'
})

const directionClass = computed(
  () =>
    ({
      losing: 'text-goal',
      gaining: 'text-scale',
      flat: 'text-ink-500 dark:text-ink-400',
    })[direction.value],
)

const bmiValue = computed(() => currentBmi.value)
const bmiBand = computed(() => bmiCategory(bmiValue.value))
const hasBmi = computed(() => Number.isFinite(bmiValue.value))

const totalChange = computed(() => deltaFromKg(overallStats.value.totalChange, unit.value))
</script>

<template>
  <section class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Current statistics">
    <div class="card">
      <p class="label">Trend</p>
      <p class="tnum text-2xl font-semibold">
        {{ fmt(s.currentTrend, 2) }}
        <span class="text-sm font-normal text-ink-500 dark:text-ink-400">{{ UNIT_LABEL[unit] }}</span>
      </p>
      <p class="mt-1 text-xs text-ink-500 dark:text-ink-400">
        Last scale reading {{ fmt(s.currentWeight) }} {{ UNIT_LABEL[unit] }}
      </p>
    </div>

    <div class="card">
      <p class="label">Weekly rate</p>
      <p class="tnum text-2xl font-semibold" :class="directionClass">
        <template v-if="Number.isFinite(weekly)">
          {{ weekly > 0 ? '+' : '' }}{{ weekly.toFixed(2) }}
        </template>
        <template v-else>—</template>
        <span class="text-sm font-normal text-ink-500 dark:text-ink-400">
          {{ deltaUnitLabel }}/wk
        </span>
      </p>
      <p class="mt-1 text-xs text-ink-500 dark:text-ink-400">
        {{
          direction === 'flat'
            ? 'Holding steady'
            : direction === 'losing'
              ? 'Losing weight'
              : 'Gaining weight'
        }}
        over {{ s.days }} days
      </p>
    </div>

    <div class="card">
      <p class="label">Daily balance</p>
      <p class="tnum text-2xl font-semibold" :class="directionClass">
        <template v-if="Number.isFinite(energy)">
          {{ energy > 0 ? '+' : '' }}{{ Math.round(energy) }}
        </template>
        <template v-else>—</template>
        <span class="text-sm font-normal text-ink-500 dark:text-ink-400">
          {{ energyUnit }}/day
        </span>
      </p>
      <p class="mt-1 text-xs text-ink-500 dark:text-ink-400">
        {{ energy < 0 ? 'Deficit' : energy > 0 ? 'Excess' : 'In balance' }}, implied by the trend
      </p>
    </div>

    <!--
      Two readings of the same body: how far it has moved, and where it sits on
      the BMI scale. Without a height only the first is knowable, so the card
      gives the whole width to it and says what is missing.
    -->
    <div class="card">
      <div class="flex items-start justify-between gap-3">
        <div>
          <p class="label">Total change</p>
          <p class="tnum text-2xl font-semibold">
            <template v-if="Number.isFinite(totalChange)">
              {{ totalChange > 0 ? '+' : '' }}{{ totalChange.toFixed(1) }}
            </template>
            <template v-else>—</template>
            <span class="text-sm font-normal text-ink-500 dark:text-ink-400">
              {{ deltaUnitLabel }}
            </span>
          </p>
          <p v-if="!hasBmi" class="mt-1 text-xs text-ink-500 dark:text-ink-400">
            Add your height in Settings for BMI
          </p>
        </div>
        <div v-if="hasBmi" class="text-right">
          <p class="label">BMI</p>
          <p class="tnum text-2xl font-semibold">{{ bmiValue.toFixed(1) }}</p>
          <p class="mt-1 text-xs text-ink-500 capitalize dark:text-ink-400">{{ bmiBand }}</p>
        </div>
      </div>
    </div>

    <div v-if="goalProjection" class="card sm:col-span-2 lg:col-span-4">
      <p class="text-sm">
        <template v-if="goalProjection.reached">
          <span class="font-semibold text-goal">You are at your goal weight.</span>
          Now comes the part the book calls Perfect Weight Forever: keep weighing, keep watching
          the trend.
        </template>
        <template v-else>
          At this rate you reach your goal of
          <span class="tnum font-semibold">{{ fmt(settings.goalKg) }} {{ UNIT_LABEL[unit] }}</span>
          on
          <span class="font-semibold">{{ formatDate(goalProjection.date) }}</span>
          <span class="text-ink-500 dark:text-ink-400">
            — {{ goalProjection.days }} days away.
          </span>
        </template>
      </p>
    </div>
  </section>
</template>
