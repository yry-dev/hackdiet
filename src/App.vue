<script setup>
import { computed, onMounted, ref } from 'vue'
import WeightChart from './components/WeightChart.vue'
import EntryForm from './components/EntryForm.vue'
import StatsPanel from './components/StatsPanel.vue'
import LogTable from './components/LogTable.vue'
import DietPlanner from './components/DietPlanner.vue'
import SettingsPanel from './components/SettingsPanel.vue'
import DataPanel from './components/DataPanel.vue'
import {
  trendSeries,
  chartWindow,
  chartWindowHasData,
  dataSpan,
  settings,
  updateSettings,
  saveError,
  sortedEntries,
} from './stores/useDiary.js'
import { RANGE_PRESETS } from './lib/window.js'
import { formatDate, daysBetween } from './lib/dates.js'

const TABS = [
  { id: 'log', label: 'Log' },
  { id: 'plan', label: 'Plan' },
  { id: 'settings', label: 'Settings' },
  // Named for what it does, not for what it contains — people go looking for
  // "export", not for "data".
  { id: 'data', label: 'Import / Export' },
]

const REPO_URL = 'https://github.com/yry-dev/hackdiet'

const dataPanel = ref(null)

/** Jump to the backup controls from the header shortcut. */
function goToData() {
  tab.value = 'data'
  requestAnimationFrame(() => {
    dataPanel.value?.$el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  })
}

const tab = ref('log')
/*
 * Light unless the reader has said otherwise. The OS setting is deliberately
 * not consulted: a dark desktop does not mean you want a dark weight chart, and
 * a chart that changes underneath you at sunset is worse than one that stays
 * put. The choice, once made, is remembered.
 *
 * It is bound onto the app's own root element rather than stamped on <html>.
 * Standalone those are the same element's worth of effect; embedded in someone
 * else's page it is the difference between theming the app and repainting the
 * site around it.
 */
const theme = ref('light')

function applyTheme(next) {
  theme.value = next === 'dark' ? 'dark' : 'light'
  try {
    localStorage.setItem('hackdiet.theme', theme.value)
  } catch {
    // A browser that will not remember the theme is not worth an error.
  }
}

const themeAttr = computed(() => theme.value)

onMounted(() => {
  let saved = null
  try {
    saved = localStorage.getItem('hackdiet.theme')
  } catch {
    saved = null
  }
  // Anything unrecognised — including the old `system` — settles on light.
  theme.value = saved === 'dark' ? 'dark' : 'light'
})

function cycleTheme() {
  applyTheme(theme.value === 'dark' ? 'light' : 'dark')
}

const themeIcon = computed(() => (theme.value === 'dark' ? '☾' : '☀'))
const themeLabel = computed(
  () => `Theme: ${theme.value}. Switch to ${theme.value === 'dark' ? 'light' : 'dark'}.`,
)

const hasData = computed(() => sortedEntries.value.length > 0)
const range = computed(() => settings.value.chartRange)
const isCustom = computed(() => range.value === 'custom')

/**
 * Switch range. Choosing Custom seeds the pickers from whatever is on screen,
 * so the chart does not jump the moment you select it.
 */
function selectRange(value) {
  if (value !== 'custom') {
    updateSettings({ chartRange: value })
    return
  }
  updateSettings({
    chartRange: 'custom',
    chartFrom: settings.value.chartFrom ?? chartWindow.value.from,
    chartTo: settings.value.chartTo ?? chartWindow.value.to,
  })
}

/*
 * Setting one end past the other drags the other end with it, so the two date
 * fields always describe the window actually on screen. Quietly swapping them
 * instead would leave the inputs disagreeing with the chart.
 */
function setCustomFrom(value) {
  const from = value || null
  const to = settings.value.chartTo
  updateSettings({ chartFrom: from, chartTo: from && to && from > to ? from : to })
}

function setCustomTo(value) {
  const to = value || null
  const from = settings.value.chartFrom
  updateSettings({ chartTo: to, chartFrom: to && from && from > to ? to : from })
}

/** Days covered by the visible window, inclusive. */
const windowDays = computed(() => {
  const { from, to } = chartWindow.value
  if (!from || !to) return 0
  const n = daysBetween(from, to)
  return Number.isFinite(n) ? n + 1 : 0
})
</script>

<template>
  <div class="hackdiet" :data-theme="themeAttr">
    <header
      class="sticky top-0 z-10 border-b border-ink-200 bg-ink-50/85 backdrop-blur dark:border-ink-800 dark:bg-ink-950/85"
    >
      <div class="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <div>
          <h1 class="text-lg font-semibold tracking-tight">Hacker's Diet</h1>
          <p class="text-xs text-ink-500 dark:text-ink-400">
            Watch the trend, not the scale
          </p>
        </div>
        <div class="flex items-center gap-2">
          <button
            v-if="hasData"
            type="button"
            class="btn-ghost text-xs"
            title="Export or restore your log — it lives only in this browser"
            @click="goToData"
          >
            Backup
          </button>
          <a
            class="btn-ghost px-2.5"
            :href="REPO_URL"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Source code on GitHub"
            title="Source code on GitHub"
          >
            <svg
              class="size-4"
              viewBox="0 0 16 16"
              fill="currentColor"
              aria-hidden="true"
            >
              <path
                d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.4 7.4 0 0 1 2-.27c.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"
              />
            </svg>
          </a>
          <button
            type="button"
            class="btn-ghost px-2.5"
            :aria-label="themeLabel"
            :title="themeLabel"
            @click="cycleTheme"
          >
            <span aria-hidden="true">{{ themeIcon }}</span>
          </button>
        </div>
      </div>
    </header>

    <main class="mx-auto max-w-6xl space-y-4 px-4 py-5">
      <p
        v-if="saveError"
        class="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
        role="alert"
      >
        {{ saveError }}
      </p>

      <section
        v-if="!hasData"
        class="card border-dashed bg-transparent text-sm dark:bg-transparent"
      >
        <h2 class="mb-1 font-semibold">Start here</h2>
        <p class="text-ink-600 dark:text-ink-300">
          Weigh yourself every morning and record it below. Your weight bounces around by a couple
          of pounds a day for reasons that have nothing to do with fat — the trend line filters
          that out. Give it a fortnight before you judge anything.
        </p>
      </section>

      <StatsPanel v-if="hasData" />

      <div v-if="hasData" class="space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p class="text-xs text-ink-500 dark:text-ink-400">
            <template v-if="chartWindow.from">
              {{ formatDate(chartWindow.from) }} – {{ formatDate(chartWindow.to) }}
              <span class="tnum">({{ windowDays }} {{ windowDays === 1 ? 'day' : 'days' }})</span>
            </template>
          </p>
          <fieldset class="flex flex-wrap items-center gap-1">
            <legend class="sr-only">Chart date range</legend>
            <label v-for="r in RANGE_PRESETS" :key="r.value" class="cursor-pointer">
              <input
                type="radio"
                name="chart-range"
                :value="r.value"
                :checked="range === r.value"
                class="peer sr-only"
                @change="selectRange(r.value)"
              />
              <span
                :title="r.title"
                class="btn-ghost px-2.5 py-1 text-xs peer-checked:border-trend peer-checked:bg-trend/10 peer-checked:text-trend"
              >
                {{ r.label }}
              </span>
            </label>
          </fieldset>
        </div>

        <div
          v-if="isCustom"
          class="flex flex-wrap items-end justify-end gap-3 rounded-lg border border-ink-200 bg-white p-3 dark:border-ink-800 dark:bg-ink-900"
        >
          <div>
            <label class="label" for="range-from">From</label>
            <input
              id="range-from"
              type="date"
              class="input tnum w-auto py-1.5"
              :value="settings.chartFrom ?? ''"
              :min="dataSpan.first ?? undefined"
              :max="dataSpan.last ?? undefined"
              @change="setCustomFrom($event.target.value)"
            />
          </div>
          <div>
            <label class="label" for="range-to">To</label>
            <input
              id="range-to"
              type="date"
              class="input tnum w-auto py-1.5"
              :value="settings.chartTo ?? ''"
              :min="dataSpan.first ?? undefined"
              :max="dataSpan.last ?? undefined"
              @change="setCustomTo($event.target.value)"
            />
          </div>
          <button
            type="button"
            class="btn-ghost py-1.5 text-xs"
            @click="updateSettings({ chartFrom: dataSpan.first, chartTo: dataSpan.last })"
          >
            Full span
          </button>
        </div>

        <p
          v-if="!chartWindowHasData"
          class="rounded-lg border border-scale/40 bg-scale/10 p-3 text-sm"
        >
          There are no weigh-ins between those dates. Your log runs from
          {{ formatDate(dataSpan.first) }} to {{ formatDate(dataSpan.last) }}.
        </p>
      </div>

      <WeightChart
        :series="trendSeries"
        :unit="settings.weightUnit"
        :goal-kg="settings.goalKg"
        :show-rungs="settings.showRungs"
        :from="chartWindow.from"
        :to="chartWindow.to"
      />

      <EntryForm />

      <nav class="flex flex-wrap gap-1 border-b border-ink-200 dark:border-ink-800" aria-label="Sections">
        <button
          v-for="t in TABS"
          :key="t.id"
          type="button"
          class="cursor-pointer rounded-t-lg border-b-2 px-3 py-2 text-sm font-medium transition-colors"
          :class="
            tab === t.id
              ? 'border-trend text-trend'
              : 'border-transparent text-ink-500 hover:text-ink-800 dark:text-ink-400 dark:hover:text-ink-100'
          "
          :aria-current="tab === t.id ? 'page' : undefined"
          @click="tab = t.id"
        >
          {{ t.label }}
        </button>
      </nav>

      <LogTable v-if="tab === 'log'" />
      <DietPlanner v-else-if="tab === 'plan'" />
      <SettingsPanel v-else-if="tab === 'settings'" />
      <DataPanel v-else-if="tab === 'data'" ref="dataPanel" />
    </main>

    <footer class="mx-auto max-w-6xl px-4 pt-2 pb-8 text-xs text-ink-500 dark:text-ink-400">
      <p>
        Based on
        <a
          class="underline underline-offset-2 hover:text-trend"
          href="https://www.fourmilab.ch/hackdiet/e4/"
          target="_blank"
          rel="noopener noreferrer"
          >The Hacker's Diet</a
        >
        by John Walker. The trend is an exponentially smoothed moving average that moves a tenth of
        the way toward each day's weight; the calorie figures assume 3500 calories per pound of fat.
        Everything stays in your browser.
      </p>
      <p class="mt-1">
        Not medical advice.
        <a
          class="underline underline-offset-2 hover:text-trend"
          :href="REPO_URL"
          target="_blank"
          rel="noopener noreferrer"
          >Source on GitHub</a
        >.
      </p>
    </footer>
  </div>
</template>
