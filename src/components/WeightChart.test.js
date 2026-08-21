import { describe, it, expect } from 'vitest'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import WeightChart from './WeightChart.vue'
import { addDays } from '../lib/dates.js'

/**
 * Build a series where every reading sits a fixed distance off the trend, so
 * each day is guaranteed to want a leader drawn to it.
 */
function series(days, { offsetKg = 1.5 } = {}) {
  const out = []
  for (let i = 0; i < days; i++) {
    const trend = 80
    out.push({
      date: addDays('2026-01-01', i),
      weight: trend + (i % 2 === 0 ? offsetKg : -offsetKg),
      trend,
      rung: null,
      flag: false,
    })
  }
  return out
}

function render(props) {
  return renderToString(createSSRApp(WeightChart, { unit: 'kg', ...props }))
}

const arrows = (html) => html.split('url(#hackdiet-variance-arrow)').length - 1

describe('WeightChart variance leaders', () => {
  it('draws an arrow from the trend to each reading on a short range', async () => {
    const html = await render({ series: series(20) })
    expect(arrows(html)).toBe(20)
  })

  it('drops them once the chart holds more than about thirty readings', async () => {
    const html = await render({ series: series(40) })
    expect(arrows(html)).toBe(0)
  })

  it('leaves a reading sitting on the trend without a leader', async () => {
    // Two wild days stretch the axis; against that scale the other eighteen sit
    // a pixel or two off the trend, which is not a distance worth drawing.
    const points = series(20, { offsetKg: 0.05 })
    points[5].weight = points[5].trend + 6
    points[15].weight = points[15].trend - 6
    const html = await render({ series: points })
    expect(arrows(html)).toBe(2)
  })

  it('counts only the readings actually in view', async () => {
    const html = await render({
      series: series(60),
      from: '2026-01-01',
      to: '2026-01-20',
    })
    expect(arrows(html)).toBe(20)
  })
})
