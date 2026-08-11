<script setup>
import { computed, ref, watch } from 'vue'
import { fromKg, toKg, UNIT_LABEL, WEIGHT_UNITS, ENERGY_UNITS } from '../lib/units.js'
// `coerceWeight` is the right rule for height too: a positive number or nothing.
import { coerceWeight } from '../lib/coerce.js'
import { settings, updateSettings, persistenceAvailable } from '../stores/useDiary.js'

const unit = computed(() => settings.value.weightUnit)

const height = ref(settings.value.heightCm !== null ? String(settings.value.heightCm) : '')
const goal = ref('')

function seedGoal() {
  const g = settings.value.goalKg
  goal.value = Number.isFinite(g) && g !== null ? fromKg(g, unit.value).toFixed(1) : ''
}
seedGoal()
watch(unit, seedGoal)
watch(() => settings.value.goalKg, seedGoal)

function setUnit(u) {
  updateSettings({ weightUnit: u })
}

function commitHeight() {
  updateSettings({ heightCm: coerceWeight(height.value) })
}

function commitGoal() {
  const v = coerceWeight(goal.value)
  updateSettings({ goalKg: v === null ? null : toKg(v, unit.value) })
}
</script>

<template>
  <section class="card">
    <h2 class="mb-4 text-sm font-semibold text-ink-700 dark:text-ink-200">Settings</h2>

    <div class="grid gap-4 sm:grid-cols-2">
      <fieldset>
        <legend class="label">Weight unit</legend>
        <div class="flex gap-2">
          <label v-for="u in WEIGHT_UNITS" :key="u" class="cursor-pointer">
            <input
              type="radio"
              name="weight-unit"
              :value="u"
              :checked="settings.weightUnit === u"
              class="peer sr-only"
              @change="setUnit(u)"
            />
            <span
              class="btn-ghost peer-checked:border-trend peer-checked:bg-trend/10 peer-checked:text-trend"
            >
              {{ UNIT_LABEL[u] }}
            </span>
          </label>
        </div>
        <p class="mt-1 text-xs text-ink-500 dark:text-ink-400">
          Display only — your log is stored in kilograms, so switching is lossless.
        </p>
      </fieldset>

      <fieldset>
        <legend class="label">Energy unit</legend>
        <div class="flex gap-2">
          <label v-for="u in ENERGY_UNITS" :key="u" class="cursor-pointer">
            <input
              type="radio"
              name="energy-unit"
              :value="u"
              :checked="settings.energyUnit === u"
              class="peer sr-only"
              @change="updateSettings({ energyUnit: u })"
            />
            <span
              class="btn-ghost peer-checked:border-trend peer-checked:bg-trend/10 peer-checked:text-trend"
            >
              {{ u }}
            </span>
          </label>
        </div>
      </fieldset>

      <div>
        <label class="label" for="setting-goal">Goal weight ({{ UNIT_LABEL[unit] }})</label>
        <input
          id="setting-goal"
          v-model="goal"
          type="number"
          step="0.1"
          min="0"
          class="input tnum"
          placeholder="None"
          @change="commitGoal"
        />
        <p class="mt-1 text-xs text-ink-500 dark:text-ink-400">Drawn on the chart as a goal line.</p>
      </div>

      <div>
        <label class="label" for="setting-height">Height (cm)</label>
        <input
          id="setting-height"
          v-model="height"
          type="number"
          step="0.5"
          min="0"
          class="input tnum"
          placeholder="Not set"
          @change="commitHeight"
        />
        <p class="mt-1 text-xs text-ink-500 dark:text-ink-400">Needed for body mass index.</p>
      </div>

      <label class="flex cursor-pointer items-center gap-2 text-sm sm:col-span-2">
        <input
          type="checkbox"
          :checked="settings.showRungs"
          class="size-4 accent-[var(--color-rung)]"
          @change="updateSettings({ showRungs: $event.target.checked })"
        />
        Show exercise rungs on the chart
      </label>
    </div>

    <p
      v-if="!persistenceAvailable"
      class="mt-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
    >
      This browser is blocking local storage, so nothing you enter will survive a reload. Private
      browsing is the usual cause. Export a backup before you close the tab.
    </p>
  </section>
</template>
