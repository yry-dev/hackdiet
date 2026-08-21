<script setup>
/**
 * Import, export, and the reset button.
 *
 * Everything lives in this browser, so a backup is the only thing standing
 * between the user and a cleared cache. The export options are prominent for
 * that reason, and the reset is deliberately awkward.
 */
import { computed, ref } from 'vue'
import { parseCsv, toCsv } from '../lib/csv.js'
import { UNIT_LABEL, WEIGHT_UNITS } from '../lib/units.js'
import { today } from '../lib/dates.js'
import {
  sortedEntries,
  settings,
  trendSeries,
  importDatabase,
  resetAll,
  snapshot,
} from '../stores/useDiary.js'

const importUnit = ref(settings.value.weightUnit)
const importMode = ref('replace')
const importSettings = ref(true)
const status = ref(null)
const confirmingReset = ref(false)
const fileInput = ref(null)

const entryCount = computed(() => sortedEntries.value.length)

function download(filename, text, type) {
  const blob = new Blob([text], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

function exportCsv() {
  const unit = settings.value.weightUnit
  download(
    `hackdiet-${today()}.csv`,
    toCsv(snapshot(), { unit, trend: trendSeries.value }),
    'text/csv;charset=utf-8',
  )
  status.value = {
    kind: 'ok',
    text: `Exported ${entryCount.value} days in ${UNIT_LABEL[unit]}, with your settings and plan.`,
  }
}

async function onCsvFile(event) {
  const file = event.target.files?.[0]
  if (!file) return
  try {
    const db = parseCsv(await file.text(), { unit: importUnit.value })

    if (db.entries.length === 0 && !db.settings && !db.plan) {
      status.value = {
        kind: 'error',
        text: `Nothing to import from that file. ${db.skipped} line(s) held no data.`,
      }
      return
    }

    const { added, updated, skipped, settingsApplied } = importDatabase(db, {
      mode: importMode.value,
      includeSettings: importSettings.value,
    })

    const parts = [`${added} added`, `${updated} updated`]
    if (skipped) parts.push(`${skipped} left alone`)
    if (settingsApplied) parts.push('settings and plan restored')
    if (db.errors.length) parts.push(`${db.errors.length} rejected`)

    status.value = {
      kind: db.errors.length ? 'warn' : 'ok',
      text: `Imported ${db.entries.length ? `in ${UNIT_LABEL[db.unit]}: ` : ''}${parts.join(', ')}.`,
      detail: db.errors.slice(0, 5),
    }
  } catch (err) {
    status.value = { kind: 'error', text: `Could not read that file: ${err.message}` }
  } finally {
    event.target.value = ''
  }
}

function doReset() {
  resetAll()
  confirmingReset.value = false
  status.value = { kind: 'ok', text: 'Everything has been erased.' }
}

const statusClass = computed(
  () =>
    ({
      ok: 'border-goal/40 bg-goal/10 text-ink-800 dark:text-ink-100',
      warn: 'border-scale/40 bg-scale/10 text-ink-800 dark:text-ink-100',
      error: 'border-red-300 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300',
    })[status.value?.kind] ?? '',
)
</script>

<template>
  <section class="card">
    <h2 class="mb-1 text-sm font-semibold text-ink-700 dark:text-ink-200">Import and export</h2>
    <p class="mb-4 text-xs text-ink-500 dark:text-ink-400">
      Your log lives in this browser's local storage and nowhere else. Nothing is uploaded
      anywhere — which also means clearing your browser data takes the log with it, so export a
      backup now and then. There is one file format:
      <strong class="font-medium">CSV in the Hacker's Diet Online layout</strong>, carrying every
      logged day along with your settings and plan, so the same file is both an interchange file
      and a complete backup.
    </p>

    <div class="grid gap-4 sm:grid-cols-2">
      <div>
        <h3 class="label">Export</h3>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="btn-ghost" :disabled="!entryCount" @click="exportCsv">
            Export CSV ({{ UNIT_LABEL[settings.weightUnit] }})
          </button>
        </div>
        <p class="mt-1 text-xs text-ink-500 dark:text-ink-400">
          Weights are written in your display unit, and the file says which one, so importing it
          back cannot misread them.
        </p>
      </div>

      <div>
        <h3 class="label">Import</h3>
        <div class="mb-2 flex flex-wrap gap-2">
          <label class="text-xs">
            <span class="mb-1 block text-ink-500 dark:text-ink-400">If the file omits its unit</span>
            <select v-model="importUnit" class="input w-auto py-1.5">
              <option v-for="u in WEIGHT_UNITS" :key="u" :value="u">{{ UNIT_LABEL[u] }}</option>
            </select>
          </label>
          <label class="text-xs">
            <span class="mb-1 block text-ink-500 dark:text-ink-400">On conflict</span>
            <select v-model="importMode" class="input w-auto py-1.5">
              <option value="replace">Overwrite existing days</option>
              <option value="skip">Keep existing days</option>
            </select>
          </label>
        </div>
        <label class="mb-2 flex items-center gap-2 text-xs text-ink-500 dark:text-ink-400">
          <input v-model="importSettings" type="checkbox" class="size-3.5" />
          Also take the settings and plan, when the file has them
        </label>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="btn-ghost" @click="fileInput.click()">Import CSV</button>
        </div>
        <input
          ref="fileInput"
          type="file"
          accept=".csv,text/csv,text/plain"
          class="sr-only"
          @change="onCsvFile"
        />
        <p class="mt-1 text-xs text-ink-500 dark:text-ink-400">
          Days are merged into the log rather than replacing it, so a single month imports cleanly.
        </p>
      </div>
    </div>

    <div
      v-if="status"
      class="mt-4 rounded-lg border p-3 text-sm"
      :class="statusClass"
      role="status"
    >
      {{ status.text }}
      <ul v-if="status.detail?.length" class="mt-1 list-inside list-disc text-xs opacity-80">
        <li v-for="(d, i) in status.detail" :key="i">{{ d }}</li>
      </ul>
    </div>

    <hr class="my-4 border-ink-200 dark:border-ink-800" />

    <div>
      <h3 class="label">Erase everything</h3>
      <template v-if="!confirmingReset">
        <button type="button" class="btn-danger" @click="confirmingReset = true">
          Erase all data
        </button>
      </template>
      <template v-else>
        <p class="mb-2 text-sm text-red-700 dark:text-red-400">
          This deletes all {{ entryCount }} logged days, your settings, and your plan. It cannot be
          undone. Export a backup first if you might want it back.
        </p>
        <div class="flex gap-2">
          <button type="button" class="btn-danger" @click="doReset">Yes, erase everything</button>
          <button type="button" class="btn-ghost" @click="confirmingReset = false">Cancel</button>
        </div>
      </template>
    </div>
  </section>
</template>
