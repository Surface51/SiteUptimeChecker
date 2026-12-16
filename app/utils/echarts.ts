import { reactive } from 'vue'
import * as echarts from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import {
  BarChart,
  BoxplotChart,
  CustomChart,
  FunnelChart,
  GaugeChart,
  HeatmapChart,
  LineChart,
  MapChart,
  ParallelChart,
  PieChart,
  RadarChart,
  SankeyChart,
  ScatterChart,
  SunburstChart,
  ThemeRiverChart,
  TreemapChart,
} from 'echarts/charts'
import {
  CalendarComponent,
  DataZoomComponent,
  GeoComponent,
  GridComponent,
  LegendComponent,
  MarkAreaComponent,
  MarkLineComponent,
  ParallelComponent,
  SingleAxisComponent,
  TitleComponent,
  TooltipComponent,
  VisualMapComponent,
} from 'echarts/components'
import type { CheckStatus } from '#shared/types'
import type { SiteState } from './fleetStats'

echarts.use([
  CanvasRenderer,
  LineChart,
  BarChart,
  PieChart,
  HeatmapChart,
  RadarChart,
  GaugeChart,
  ScatterChart,
  BoxplotChart,
  SankeyChart,
  TreemapChart,
  SunburstChart,
  ThemeRiverChart,
  FunnelChart,
  ParallelChart,
  CustomChart,
  MapChart,
  GeoComponent,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  DataZoomComponent,
  CalendarComponent,
  VisualMapComponent,
  MarkLineComponent,
  MarkAreaComponent,
  ParallelComponent,
  SingleAxisComponent,
  TitleComponent,
])

// Surface 51 chart palettes. These hex values are hand-synced to the CSS tokens
// in app/assets/css/main.css — canvas can't read custom properties, and resolving
// them from JS isn't reliable during SSR. Keep the two maps in step.
type ChartPalette = {
  bg: string
  axisLine: string
  splitLine: string
  text: string
  textStrong: string
  /** Main series color — black in light, white in dark. */
  primary: string
  accent: string
  up: string
  degraded: string
  down: string
  maint: string
  neutral: string
  /** Extra multi-series colors for comparisons. */
  extra1: string
  extra2: string
  /**
   * Second categorical slot for the log charts, paired with `down`. A distinct blue rather
   * than the `maint` blue, which sits just under the chroma floor and reads gray as a series
   * fill. See logSeriesPalette() for why this pairing specifically.
   */
  logAlt: string
  /**
   * Single-hue sequential ramp (low → high magnitude) for heatmaps of "more is worse" metrics
   * like latency. One hue, stepped in lightness — light mode runs pale → deep, dark mode runs
   * dim → bright so high values always pop against the surface.
   */
  seq: string[]
  /**
   * Validated categorical order for many-series charts (≥3 named entities that aren't statuses,
   * e.g. crawler bands). Checked with the dataviz palette validator against each surface: all
   * pass lightness/chroma/CVD/normal-vision; light mode warns on surface contrast for four slots,
   * so charts using these must pair with direct labels or a table. Assign in fixed order; fold
   * anything past the last slot into a neutral "Other".
   */
  categorical: string[]
  /** The card background charts sit on — used to cut gaps between stacked segments. */
  surface: string
  tooltipBg: string
  tooltipBorder: string
}

const LIGHT_PALETTE: ChartPalette = {
  bg: 'transparent',
  axisLine: '#dcdcdc', // gray-200
  splitLine: '#ededed', // gray-100
  text: '#8f8f8f', // gray-400
  textStrong: '#000000',
  primary: '#000000',
  accent: '#e4312b', // red-500
  up: '#2f8f4e',
  degraded: '#a86a0e',
  down: '#e4312b',
  maint: '#4a70a8',
  neutral: '#8f8f8f', // gray-400
  extra1: '#5c5c5c', // gray-600
  extra2: '#b8b8b8', // gray-300
  logAlt: '#3a6fb5',
  seq: ['#fbe4e2', '#f2a09b', '#e4312b', '#8f1813'],
  categorical: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2'],
  surface: '#ffffff',
  tooltipBg: '#ffffff',
  tooltipBorder: '#dcdcdc',
}

const DARK_PALETTE: ChartPalette = {
  bg: 'transparent',
  axisLine: '#262626', // gray-800
  splitLine: '#262626',
  text: '#5c5c5c', // gray-600
  textStrong: '#ffffff',
  primary: '#ffffff',
  accent: '#f0473f',
  up: '#48b06c',
  degraded: '#d98f1f',
  down: '#f0473f',
  maint: '#7d9cc4',
  neutral: '#5c5c5c',
  extra1: '#b8b8b8', // gray-300
  extra2: '#5c5c5c', // gray-600
  logAlt: '#5f8fd0',
  seq: ['#3b1614', '#86302b', '#f0473f', '#ffb8b3'],
  categorical: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef'],
  surface: '#0a0a0a',
  tooltipBg: '#0a0a0a',
  tooltipBorder: '#262626',
}

// Reactive so chart components — which all read these inside computed() — re-render
// when the theme flips. Mutated in place; never destructure it at a call site.
export const chartColors = reactive<ChartPalette>({
  ...LIGHT_PALETTE,
  seq: [...LIGHT_PALETTE.seq],
  categorical: [...LIGHT_PALETTE.categorical],
})

export function setChartMode(mode: 'light' | 'dark') {
  const p = mode === 'dark' ? DARK_PALETTE : LIGHT_PALETTE
  Object.assign(chartColors, p, { seq: [...p.seq], categorical: [...p.categorical] })
}

// The DB stores "YYYY-MM-DD HH:MM:SS" (UTC, no offset) — normalize to a real timestamp.
export function parseDbTime(iso: string): number {
  return new Date(`${iso.replace(' ', 'T')}Z`).getTime()
}

export function statusColor(status: CheckStatus | null | undefined): string {
  switch (status) {
    case 'down':
      return chartColors.down
    case 'degraded':
      return chartColors.degraded
    case 'up':
      return chartColors.up
    default:
      return chartColors.neutral
  }
}

export function stateColor(state: SiteState): string {
  if (state === 'maintenance') return chartColors.maint
  if (state === 'paused' || state === 'unknown') return chartColors.neutral
  return statusColor(state)
}

// Series colors for multi-site comparisons (up to 6). Call it inside a computed —
// returning a fresh array each time keeps it reactive to theme changes.
export function comparePalette(): string[] {
  return [
    chartColors.primary,
    chartColors.accent,
    chartColors.up,
    chartColors.maint,
    chartColors.degraded,
    chartColors.extra1,
  ]
}

/**
 * The two-series palette for log analytics charts (4xx vs 5xx, bot vs human, and so on).
 *
 * Blue + red rather than the semantically tempting amber + red: checked with the dataviz
 * palette validator, amber `degraded` against red `down` separates by only ΔE 2.9 under
 * deuteranopia and 14.7 with normal vision — indistinguishable stacked next to each other.
 * This pairing clears every check in both themes (ΔE 20+ under CVD). Green `up` is likewise
 * kept out of these charts: green against red is the classic red-green collision (ΔE 7.0
 * light, 5.8 dark), so where a third series is unavoidable, prefer small multiples or a
 * lightness split against `primary` over adding a hue.
 *
 * Call inside a computed() so it re-resolves when the theme flips.
 */
export function logSeriesPalette(): string[] {
  return [chartColors.logAlt, chartColors.down]
}

const FONT = 'Barlow, sans-serif'

function makeTheme(p: ChartPalette) {
  const axis = {
    axisLine: { lineStyle: { color: p.axisLine } },
    axisTick: { lineStyle: { color: p.axisLine } },
    axisLabel: { color: p.text, fontSize: 10, fontFamily: FONT },
    splitLine: { lineStyle: { color: p.splitLine } },
  }
  return {
    backgroundColor: p.bg,
    textStyle: { color: p.text, fontFamily: FONT },
    title: {
      textStyle: { color: p.textStrong, fontFamily: FONT },
      subtextStyle: { color: p.text, fontFamily: FONT },
    },
    legend: { textStyle: { color: p.text, fontFamily: FONT } },
    tooltip: {
      backgroundColor: p.tooltipBg,
      borderColor: p.tooltipBorder,
      textStyle: { color: p.textStrong, fontSize: 12, fontFamily: FONT },
      // Flat by design — the S51 system uses borders, never shadows.
      extraCssText: 'border-radius: 8px;',
    },
    categoryAxis: axis,
    valueAxis: axis,
    timeAxis: axis,
    logAxis: axis,
    singleAxis: axis,
    parallelAxis: { ...axis, nameTextStyle: { color: p.text, fontSize: 11, fontFamily: FONT } },
    line: { itemStyle: { color: p.accent }, lineStyle: { color: p.accent } },
    color: [p.primary, p.accent, p.extra1, p.extra2, p.up, p.maint],
  }
}

echarts.registerTheme('uptime-light', makeTheme(LIGHT_PALETTE))
echarts.registerTheme('uptime-dark', makeTheme(DARK_PALETTE))

// Loosely-typed option object — full ComposeOption typing across this many chart/component
// types adds more friction than value here; call sites still get autocomplete via literals.
export type EChartsOption = Record<string, any>

let worldMap: Promise<void> | null = null

/**
 * Loads and registers the `world` map once per page load. Regions are keyed by ISO 3166-1
 * alpha-2 code (the `iso` property), matching the `country` column of the access logs.
 * The shapes are Natural Earth 1:50m (public domain), rounded to 0.1 degrees.
 */
export function ensureWorldMap(): Promise<void> {
  worldMap ??= fetch('/geo/world.json')
    .then((res) => {
      if (!res.ok) throw new Error(`world map: HTTP ${res.status}`)
      return res.json()
    })
    .then((geoJson) => echarts.registerMap('world', geoJson))
    .catch((err) => {
      worldMap = null
      throw err
    })
  return worldMap
}

export { echarts }
