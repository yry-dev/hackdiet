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
  importEntries,
  resetAll,
  snapshot,
  restore,
} from '../stores/useDiary.js'

const importUnit = ref(settings.value.weightUnit)
const importMode = ref('replace')
const status = ref(null)
const confirmingReset = ref(false)
const fileInput = ref(null)
const jsonInput = ref(null)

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
    toCsv(sortedEntries.value, { unit }),
    'text/csv;charset=utf-8',
  )
  status.value = { kind: 'ok', text: `Exported ${entryCount.value} days as CSV in ${UNIT_LABEL[unit]}.` }
}

function exportJson() {
  download(
    `hackdiet-backup-${today()}.json`,
    JSON.stringify(snapshot(), null, 2),
    'application/json',
  )
  status.value = { kind: 'ok', text: 'Full backup exported, including settings and plan.' }
}

async function onCsvFile(event) {
  const file = event.target.files?.[0]
  if (!file) return
  try {
    const text = await file.text()
    const { entries, skipped, errors } = parseCsv(text, importUnit.value)

    if (entries.length === 0) {
      status.value = {
        kind: 'error',
        text: `Nothing to import from that file. ${skipped} line(s) had no ISO date.`,
      }
      return
    }

    const { added, updated, skipped: notOverwritten } = importEntries(entries, importMode.value)
    const parts = [`${added} added`, `${updated} updated`]
    if (notOverwritten) parts.push(`${notOverwritten} left alone`)
    if (errors.length) parts.push(`${errors.length} rejected`)

    status.value = {
      kind: errors.length ? 'warn' : 'ok',
      text: `Imported: ${parts.join(', ')}.`,
      detail: errors.slice(0, 5),
    }
  } catch (err) {
    status.value = { kind: 'error', text: `Could not read that file: ${err.message}` }
  } finally {
    event.target.value = ''
  }
}

async function onJsonFile(event) {
  const file = event.target.files?.[0]
  if (!file) return
  try {
    const raw = JSON.parse(await file.text())
    restore(raw)
    status.value = { kind: 'ok', text: `Backup restored — ${entryCount.value} days.` }
  } catch (err) {
    status.value = { kind: 'error', text: `That is not a valid backup file: ${err.message}` }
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
      backup now and then. <strong class="font-medium">Full backup (JSON)</strong> writes out
      everything that is stored, including your settings and plan, and
      <strong class="font-medium">Restore backup</strong> puts it all back.
    </p>

    <div class="grid gap-4 sm:grid-cols-2">
      <div>
        <h3 class="label">Export</h3>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="btn-ghost" :disabled="!entryCount" @click="exportCsv">
            CSV ({{ UNIT_LABEL[settings.weightUnit] }})
          </button>
          <button type="button" class="btn-ghost" :disabled="!entryCount" @click="exportJson">
            Full backup (JSON)
          </button>
        </div>
        <p class="mt-1 text-xs text-ink-500 dark:text-ink-400">
          The CSV matches the Hacker's Diet Online format, so other tools can read it.
        </p>
      </div>

      <div>
        <h3 class="label">Import</h3>
        <div class="mb-2 flex flex-wrap gap-2">
          <label class="text-xs">
            <span class="mb-1 block text-ink-500 dark:text-ink-400">File is in</span>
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
        <div class="flex flex-wrap gap-2">
          <button type="button" class="btn-ghost" @click="fileInput.click()">Import CSV</button>
          <button type="button" class="btn-ghost" @click="jsonInput.click()">Restore backup</button>
        </div>
        <input
          ref="fileInput"
          type="file"
          accept=".csv,text/csv,text/plain"
          class="sr-only"
          @change="onCsvFile"
        />
        <input
          ref="jsonInput"
          type="file"
          accept=".json,application/json"
          class="sr-only"
          @change="onJsonFile"
        />
        <p class="mt-1 text-xs text-ink-500 dark:text-ink-400">
          Restoring a backup replaces everything, including settings.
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
