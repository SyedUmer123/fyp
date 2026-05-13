'use client'

import React, { useMemo } from 'react'
import {
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts'

interface HistoryPoint {
  date: string
  service: string
  cost: number
  usage: number
  usage_units: string
  carbon_kg: number
  region: string
}

interface ForecastPoint {
  date: string
  service: string
  mean_value: number
  lower_bound: number
  upper_bound: number
  region: string
}

interface UnifiedChartProps {
  history: HistoryPoint[]
  forecast: ForecastPoint[]
  metric: 'cost' | 'carbon' | 'usage'
  title?: string
  description?: string
}

type ChartDataPoint = {
  date: string
  history_value?: number
  forecast_value?: number
  lower_bound?: number
  upper_bound?: number
  confidence_band?: [number, number]
  isForecast: boolean
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00')
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function formatValue(value: number, metric: 'cost' | 'carbon' | 'usage'): string {
  if (metric === 'cost') return `$${value.toFixed(2)}`
  if (metric === 'carbon') return `${value.toFixed(3)} kg`
  return `${value.toFixed(1)} hrs`
}

const CustomTooltip = ({
  active,
  payload,
  label,
  metric,
}: {
  active?: boolean
  payload?: any[]
  label?: string
  metric: 'cost' | 'carbon' | 'usage'
}) => {
  if (!active || !payload?.length) return null

  return (
    <div className="bg-slate-900 border border-slate-700 rounded-lg p-3 shadow-xl text-sm">
      <p className="text-slate-300 font-semibold mb-2">{label}</p>
      {payload.map((entry: any, i: number) => {
        if (entry.name === 'confidence_band' || entry.value == null) return null
        return (
          <div key={i} className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
            <span className="text-slate-400">{entry.name}:</span>
            <span className="text-slate-100 font-medium">{formatValue(entry.value, metric)}</span>
          </div>
        )
      })}
    </div>
  )
}

export function UnifiedChart({
  history,
  forecast,
  metric,
  title = 'Trends',
  description,
}: UnifiedChartProps) {
  // Aggregate history by date (sum across services)
  const aggregatedHistory = useMemo(() => {
    const byDate: Record<string, { cost: number; carbon: number; usage: number }> = {}
    for (const h of history) {
      if (!byDate[h.date]) byDate[h.date] = { cost: 0, carbon: 0, usage: 0 }
      byDate[h.date].cost += h.cost
      byDate[h.date].carbon += h.carbon_kg
      byDate[h.date].usage += h.usage
    }
    return byDate
  }, [history])

  // Aggregate forecast by date (sum across services)
  const aggregatedForecast = useMemo(() => {
    const byDate: Record<string, { mean: number; lower: number; upper: number }> = {}
    for (const f of forecast) {
      if (!byDate[f.date]) byDate[f.date] = { mean: 0, lower: 0, upper: 0 }
      byDate[f.date].mean += f.mean_value
      byDate[f.date].lower += f.lower_bound
      byDate[f.date].upper += f.upper_bound
    }
    return byDate
  }, [forecast])

  const chartData: ChartDataPoint[] = useMemo(() => {
    const allDates = Array.from(
      new Set([...Object.keys(aggregatedHistory), ...Object.keys(aggregatedForecast)])
    ).sort()

    return allDates.map((date) => {
      const h = aggregatedHistory[date]
      const f = aggregatedForecast[date]
      const isForecast = !!f && !h

      const historyValue = h
        ? metric === 'cost' ? h.cost : metric === 'carbon' ? h.carbon : h.usage
        : undefined

      const forecastValue = f ? f.mean : undefined
      const lower = f ? f.lower : undefined
      const upper = f ? f.upper : undefined

      return {
        date: formatDate(date),
        history_value: historyValue,
        forecast_value: forecastValue,
        lower_bound: lower,
        upper_bound: upper,
        // Recharts Area needs [lower, upper] as a two-element array
        confidence_band: lower != null && upper != null ? [lower, upper] : undefined,
        isForecast,
      }
    })
  }, [aggregatedHistory, aggregatedForecast, metric])

  // Find the index where forecast starts (for reference line)
  const forecastStartIndex = chartData.findIndex((d) => d.isForecast)
  const forecastStartLabel =
    forecastStartIndex >= 0 ? chartData[forecastStartIndex]?.date : undefined

  const isEmpty = chartData.length === 0

  if (isEmpty) {
    return (
      <div className="bg-slate-800 border border-slate-700 rounded-xl p-6">
        <h3 className="text-slate-100 font-semibold text-lg mb-1">{title}</h3>
        {description && <p className="text-slate-400 text-sm mb-4">{description}</p>}
        <div className="flex items-center justify-center h-64 text-slate-500 text-sm">
          No data available — sync your AWS account to populate this chart.
        </div>
      </div>
    )
  }

  const metricLabel =
    metric === 'cost' ? 'Cost (USD)' : metric === 'carbon' ? 'Carbon (kg CO₂)' : 'Usage (hrs)'

  return (
    <div className="bg-slate-800 border border-slate-700 rounded-xl p-6">
      <div className="mb-6">
        <h3 className="text-slate-100 font-semibold text-lg">{title}</h3>
        {description && <p className="text-slate-400 text-sm mt-1">{description}</p>}
      </div>

      <ResponsiveContainer width="100%" height={320}>
        <ComposedChart data={chartData} margin={{ top: 8, right: 24, left: 8, bottom: 8 }}>
          <defs>
            <linearGradient id="confidenceFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.25} />
              <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.05} />
            </linearGradient>
          </defs>

          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />

          <XAxis
            dataKey="date"
            tick={{ fill: '#94a3b8', fontSize: 11 }}
            axisLine={{ stroke: '#334155' }}
            tickLine={false}
            interval="preserveStartEnd"
          />
          <YAxis
            tick={{ fill: '#94a3b8', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            label={{
              value: metricLabel,
              angle: -90,
              position: 'insideLeft',
              fill: '#64748b',
              fontSize: 11,
              dx: -4,
            }}
          />

          <Tooltip content={<CustomTooltip metric={metric} />} />

          <Legend
            wrapperStyle={{ color: '#94a3b8', fontSize: 12, paddingTop: 16 }}
            formatter={(value) => {
              if (value === 'history_value') return 'History (actual)'
              if (value === 'forecast_value') return 'Forecast (predicted)'
              if (value === 'confidence_band') return '80% Confidence Band'
              return value
            }}
          />

          {/* Confidence band — shaded area around forecast */}
          {metric === 'cost' && (
            <Area
              type="monotone"
              dataKey="confidence_band"
              name="confidence_band"
              fill="url(#confidenceFill)"
              stroke="none"
              activeDot={false}
              legendType="none"
            />
          )}

          {/* Reference line separating history from forecast */}
          {forecastStartLabel && (
            <ReferenceLine
              x={forecastStartLabel}
              stroke="#475569"
              strokeDasharray="4 4"
              label={{ value: 'Forecast →', fill: '#64748b', fontSize: 10, position: 'insideTopRight' }}
            />
          )}

          {/* Solid blue line for historical data */}
          <Line
            type="monotone"
            dataKey="history_value"
            name="history_value"
            stroke="#3b82f6"
            strokeWidth={2.5}
            dot={false}
            activeDot={{ r: 4, fill: '#3b82f6' }}
            connectNulls={false}
          />

          {/* Dotted amber line for forecast */}
          <Line
            type="monotone"
            dataKey="forecast_value"
            name="forecast_value"
            stroke="#f59e0b"
            strokeWidth={2}
            strokeDasharray="6 4"
            dot={{ r: 3, fill: '#f59e0b', strokeWidth: 0 }}
            activeDot={{ r: 4, fill: '#f59e0b' }}
            connectNulls={false}
          />
        </ComposedChart>
      </ResponsiveContainer>

      {/* Legend annotation */}
      <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-400">
        <div className="flex items-center gap-1.5">
          <div className="w-5 h-0.5 bg-blue-500 rounded" />
          <span>Historical (solid)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-5 h-0.5 border-t-2 border-dashed border-amber-400" />
          <span>Forecast (dotted)</span>
        </div>
        {metric === 'cost' && (
          <div className="flex items-center gap-1.5">
            <div className="w-4 h-3 rounded-sm bg-amber-400/20 border border-amber-400/30" />
            <span>80% Confidence Band</span>
          </div>
        )}
      </div>
    </div>
  )
}