<script setup>
/**
 * The Hacker's Diet chart: daily weights as loose points, the trend as a firm
 * line through them, and — the whole point of the book — the eye drawn to the
 * line rather than to the scatter.
 *
 * Hand-rolled SVG. A charting library would be a large dependency for one
 * chart, and drawing it directly gives exact control over the trend/scale
 * distinction that makes this chart worth looking at.
 */
import { computed, ref } from 'vue'
import { fromKg, deltaFromKg, formatVariance, UNIT_LABEL, DELTA_UNIT } from '../lib/units.js'
import { variance, varianceBand } from '../lib/stats.js'
import { formatDate, daysBetween, addDays } from '../lib/dates.js'
import { axisTicks } from '../lib/ticks.js'

const props = defineProps({
  series: { type: Array, required: true }, // {date, weight, trend, rung, flag}
  unit: { type: String, default: 'lb' },
  goalKg: { type: Number, default: null },
  showRungs: { type: Boolean, default: true },
  from: { type: String, default: null },
  to: { type: String, default: null },
})

const W = 800
const H = 300
const M = { top: 16, right: 52, bottom: 34, left: 52 }
const plotW = W - M.left - M.right
const plotH = H - M.top - M.bottom

const hover = ref(null)
const svgEl = ref(null)

const visible = computed(() =>
  props.series.filter(
    (p) => (!props.from || p.date >= props.from) && (!props.to || p.date <= props.to),
  ),
)

const hasData = computed(() => visible.value.length > 0)

const xDomain = computed(() => {
  if (!hasData.value) return { start: null, days: 1 }
  const start = visible.value[0].date
  const end = visible.value[visible.value.length - 1].date
  return { start, days: Math.max(1, daysBetween(start, end)) }
})

const yDomain = computed(() => {
  if (!hasData.value) return { min: 0, max: 1 }

  const values = []
  for (const p of visible.value) {
    if (p.weight !== null) values.push(fromKg(p.weight, props.unit))
    values.push(fromKg(p.trend, props.unit))
  }
  if (props.goalKg !== null && Number.isFinite(props.goalKg)) {
    values.push(fromKg(props.goalKg, props.unit))
  }

  let min = Math.min(...values)
  let max = Math.max(...values)
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: 0, max: 1 }

  // A flat line still deserves a sensible axis rather than a divide by zero.
  if (max - min < 1e-6) {
    min -= 1
    max += 1
  }
  const pad = (max - min) * 0.1
  return { min: min - pad, max: max + pad }
})

function x(date) {
  const { start, days } = xDomain.value
  if (!start) return M.left
  return M.left + (daysBetween(start, date) / days) * plotW
}

function y(kg) {
  const { min, max } = yDomain.value
  const v = fromKg(kg, props.unit)
  return M.top + plotH - ((v - min) / (max - min)) * plotH
}

function rungY(rung) {
  // Rungs occupy the bottom third on their own scale, 0..48 (RUNG_MAX).
  return M.top + plotH - (rung / 48) * (plotH * 0.32)
}

const trendPath = computed(() => {
  if (!hasData.value) return ''
  return visible.value
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.date).toFixed(2)},${y(p.trend).toFixed(2)}`)
    .join(' ')
})

/**
 * Green below the trend, red above it — the same reading the log table's Var.
 * column gives, so a day that shows green in the table shows green here too.
 * That means banding on the rounded delta-unit variance, not the raw kilograms.
 */
function pointBand(p) {
  const v = variance(p.weight, p.trend)
  return v === null ? null : varianceBand(deltaFromKg(v, props.unit))
}

const POINT_CLASS = {
  below: 'text-goal',
  above: 'text-red-600 dark:text-red-400',
  level: 'text-ink-400 dark:text-ink-500',
}

const weightPoints = computed(() =>
  visible.value
    .filter((p) => p.weight !== null)
    .map((p) => ({
      ...p,
      cx: x(p.date),
      cy: y(p.weight),
      cls: POINT_CLASS[pointBand(p)] ?? 'text-scale',
    })),
)

/**
 * Leaders from the trend down (or up) to each day's reading, arrow pointing at
 * the dot, so the variance the colour is talking about reads as a distance.
 *
 * They only earn their keep on a short range. Past about a month of readings
 * the leaders merge into a hedge and hide the very line they are measured from,
 * so beyond that the chart goes back to bare points.
 */
const CONNECTOR_MAX_POINTS = 30
const CONNECTOR_MIN_GAP = 6 // shorter than this and it is noise, not information
const ARROW_MIN_GAP = 12 // below this the arrowhead is bigger than the gap

const connectors = computed(() => {
  const points = weightPoints.value
  if (points.length > CONNECTOR_MAX_POINTS) return []

  const out = []
  for (const p of points) {
    const trendY = y(p.trend)
    const gap = Math.abs(p.cy - trendY)
    if (gap < CONNECTOR_MIN_GAP) continue
    const dir = Math.sign(p.cy - trendY)
    const radius = p.flag ? 3.6 : 2.4
    out.push({
      date: p.date,
      x: p.cx,
      y1: trendY,
      // Stop short of the dot so the head touches it rather than covering it.
      y2: p.cy - dir * (radius + 1.5),
      arrow: gap >= ARROW_MIN_GAP,
    })
  }
  return out
})

const rungBars = computed(() => {
  if (!props.showRungs) return []
  return visible.value
    .filter((p) => p.rung !== null && p.rung > 0)
    .map((p) => ({ ...p, cx: x(p.date), cy: rungY(p.rung) }))
})

const goalY = computed(() =>
  props.goalKg !== null && Number.isFinite(props.goalKg) ? y(props.goalKg) : null,
)

/** Roughly five horizontal gridlines on round numbers. */
const yTicks = computed(() => {
  const { min, max } = yDomain.value
  return axisTicks(min, max).map((t) => ({
    ...t,
    y: M.top + plotH - ((t.value - min) / (max - min)) * plotH,
  }))
})

/** Date labels along the bottom, thinned to whatever fits. */
const xTicks = computed(() => {
  const { start, days } = xDomain.value
  if (!start) return []
  const count = Math.min(7, Math.max(2, Math.floor(plotW / 110)))
  const ticks = []
  for (let i = 0; i < count; i++) {
    const offset = Math.round((days * i) / (count - 1))
    const date = addDays(start, offset)
    ticks.push({ date, x: x(date), label: shortDate(date) })
  }
  return ticks
})

function shortDate(iso) {
  const [, m, d] = iso.split('-')
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${Number(d)} ${months[Number(m) - 1]}`
}

function onMove(event) {
  if (!hasData.value || !svgEl.value) return
  const rect = svgEl.value.getBoundingClientRect()
  const px = ((event.clientX - rect.left) / rect.width) * W
  const { start, days } = xDomain.value
  const frac = (px - M.left) / plotW
  const idxDay = Math.round(frac * days)
  const date = addDays(start, Math.max(0, Math.min(days, idxDay)))
  hover.value = visible.value.find((p) => p.date === date) ?? null
}

function onLeave() {
  hover.value = null
}

const hoverX = computed(() => (hover.value ? x(hover.value.date) : 0))
const unitLabel = computed(() => UNIT_LABEL[props.unit])

/** How far the hovered day's weight sat from the trend, in the delta unit. */
const hoverVariance = computed(() => {
  if (!hover.value) return null
  const v = variance(hover.value.weight, hover.value.trend)
  return v === null ? null : deltaFromKg(v, props.unit)
})

/** The same banding as the points, as a fill for the tooltip and hover marker. */
const hoverVarianceFill = computed(
  () =>
    ({
      below: 'fill-goal',
      above: 'fill-red-600 dark:fill-red-400',
      level: 'fill-ink-400 dark:fill-ink-500',
    })[varianceBand(hoverVariance.value)] ?? 'fill-ink-400',
)

/** Keep the tooltip inside the plot instead of letting it run off the edge. */
const tooltipX = computed(() => Math.min(Math.max(hoverX.value - 70, M.left), W - M.right - 140))
</script>

<template>
  <figure class="card">
    <figcaption class="mb-2 flex items-baseline justify-between gap-2">
      <h2 class="text-sm font-semibold text-ink-700 dark:text-ink-200">Weight and trend</h2>
      <div class="flex items-center gap-3 text-xs text-ink-500 dark:text-ink-400">
        <span class="inline-flex items-center gap-1">
          <span class="inline-block size-2 rounded-full bg-goal"></span>below trend
        </span>
        <span class="inline-flex items-center gap-1">
          <span class="inline-block size-2 rounded-full bg-red-600 dark:bg-red-400"></span>above
          trend
        </span>
        <span class="inline-flex items-center gap-1">
          <span class="inline-block h-0.5 w-4 rounded bg-trend"></span>trend
        </span>
        <span v-if="goalY !== null" class="inline-flex items-center gap-1">
          <span class="inline-block h-0.5 w-4 rounded bg-goal"></span>goal
        </span>
        <span v-if="rungBars.length" class="inline-flex items-center gap-1">
          <span class="inline-block h-3 w-0.5 rounded bg-rung"></span>rung
        </span>
      </div>
    </figcaption>

    <div v-if="!hasData" class="grid h-64 place-items-center text-center">
      <p class="max-w-xs text-sm text-ink-500 dark:text-ink-400">
        <template v-if="series.length">
          Nothing logged in this date range. Widen it, or pick another preset.
        </template>
        <template v-else>
          No weigh-ins yet. Record one and the trend line will start to appear — it needs about a
          fortnight before it means much.
        </template>
      </p>
    </div>

    <div v-else class="overflow-x-auto">
      <svg
        ref="svgEl"
        :viewBox="`0 0 ${W} ${H}`"
        class="h-auto w-full min-w-[560px] touch-none select-none"
        role="img"
        :aria-label="`Weight and trend from ${formatDate(visible[0].date)} to ${formatDate(
          visible[visible.length - 1].date,
        )}`"
        @mousemove="onMove"
        @mouseleave="onLeave"
      >
        <defs>
          <marker
            id="hackdiet-variance-arrow"
            viewBox="0 0 8 8"
            refX="7"
            refY="4"
            markerWidth="5"
            markerHeight="5"
            orient="auto"
          >
            <path d="M0,0 L8,4 L0,8 Z" class="fill-ink-400 dark:fill-ink-500" />
          </marker>
        </defs>

        <!-- horizontal gridlines -->
        <g class="text-ink-200 dark:text-ink-800">
          <line
            v-for="t in yTicks"
            :key="`g${t.value}`"
            :x1="M.left"
            :x2="W - M.right"
            :y1="t.y"
            :y2="t.y"
            stroke="currentColor"
            stroke-width="1"
          />
        </g>

        <!-- y axis labels -->
        <g class="fill-ink-500 text-[11px] tnum dark:fill-ink-400">
          <text
            v-for="t in yTicks"
            :key="`y${t.value}`"
            :x="M.left - 8"
            :y="t.y + 4"
            text-anchor="end"
          >
            {{ t.label }}
          </text>
        </g>

        <!-- x axis labels -->
        <g class="fill-ink-500 text-[11px] dark:fill-ink-400">
          <text
            v-for="t in xTicks"
            :key="t.date"
            :x="t.x"
            :y="H - 12"
            text-anchor="middle"
          >
            {{ t.label }}
          </text>
        </g>

        <!-- exercise rungs, on their own scale at the foot of the chart -->
        <g v-if="rungBars.length" class="text-rung" opacity="0.55">
          <line
            v-for="r in rungBars"
            :key="`r${r.date}`"
            :x1="r.cx"
            :x2="r.cx"
            :y1="M.top + plotH"
            :y2="r.cy"
            stroke="currentColor"
            stroke-width="2.5"
            stroke-linecap="round"
          />
        </g>

        <!-- goal line -->
        <g v-if="goalY !== null" class="text-goal">
          <line
            :x1="M.left"
            :x2="W - M.right"
            :y1="goalY"
            :y2="goalY"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-dasharray="6 4"
          />
          <text
            :x="W - M.right + 6"
            :y="goalY + 4"
            class="fill-goal text-[11px] tnum"
          >
            goal
          </text>
        </g>

        <!-- leaders from the trend to each reading, on ranges short enough to read -->
        <g v-if="connectors.length" class="text-ink-400 dark:text-ink-500" opacity="0.6">
          <line
            v-for="c in connectors"
            :key="`c${c.date}`"
            :x1="c.x"
            :x2="c.x"
            :y1="c.y1"
            :y2="c.y2"
            stroke="currentColor"
            stroke-width="1"
            :marker-end="c.arrow ? 'url(#hackdiet-variance-arrow)' : null"
          />
        </g>

        <!-- daily scale readings, coloured by which side of the trend they fell -->
        <g>
          <circle
            v-for="p in weightPoints"
            :key="p.date"
            :class="p.cls"
            :cx="p.cx"
            :cy="p.cy"
            :r="p.flag ? 3.6 : 2.4"
            :fill="p.flag ? 'none' : 'currentColor'"
            :stroke="p.flag ? 'currentColor' : 'none'"
            stroke-width="1.6"
            opacity="0.85"
          />
        </g>

        <!-- the trend -->
        <path
          :d="trendPath"
          fill="none"
          class="text-trend"
          stroke="currentColor"
          stroke-width="2.5"
          stroke-linejoin="round"
          stroke-linecap="round"
        />

        <!-- hover readout -->
        <g v-if="hover">
          <line
            :x1="hoverX"
            :x2="hoverX"
            :y1="M.top"
            :y2="M.top + plotH"
            class="text-ink-400 dark:text-ink-600"
            stroke="currentColor"
            stroke-width="1"
            stroke-dasharray="3 3"
          />
          <circle
            :cx="hoverX"
            :cy="y(hover.trend)"
            r="4"
            class="fill-trend"
            stroke="white"
            stroke-width="1.5"
          />
          <circle
            v-if="hover.weight !== null"
            :cx="hoverX"
            :cy="y(hover.weight)"
            r="4"
            :class="hoverVarianceFill"
            stroke="white"
            stroke-width="1.5"
          />
          <g :transform="`translate(${tooltipX}, ${M.top + 4})`">
            <rect
              width="140"
              :height="hoverVariance === null ? 62 : 79"
              rx="6"
              class="fill-ink-900/92 dark:fill-ink-950/95"
            />
            <text x="10" y="18" class="fill-ink-200 text-[11px]">
              {{ formatDate(hover.date) }}
            </text>
            <text x="10" y="35" class="fill-ink-200 text-[11px] tnum">
              scale
              <tspan x="130" text-anchor="end">
                {{ hover.weight === null ? '—' : fromKg(hover.weight, unit).toFixed(1) }}
                {{ unitLabel }}
              </tspan>
            </text>
            <text x="10" y="52" class="fill-trend text-[11px] tnum">
              trend
              <tspan x="130" text-anchor="end">
                {{ fromKg(hover.trend, unit).toFixed(2) }} {{ unitLabel }}
              </tspan>
            </text>
            <text
              v-if="hoverVariance !== null"
              x="10"
              y="69"
              class="text-[11px] tnum"
              :class="hoverVarianceFill"
            >
              var
              <tspan x="130" text-anchor="end">
                {{ formatVariance(hoverVariance) }} {{ DELTA_UNIT[unit] }}
              </tspan>
            </text>
          </g>
        </g>
      </svg>
    </div>
  </figure>
</template>
