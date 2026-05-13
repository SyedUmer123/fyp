'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Database,
  HardDrive,
  Server,
  TriangleAlert,
} from 'lucide-react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { formatCurrency, formatNumber } from '@/lib/format'
import { isLoggedIn } from '@/lib/auth'
import { AWSInfrastructureSection } from '@/components/aws-infrastructure'

const API_BASE = 'http://localhost:8000'

interface Analysis {
  raw_data: any
  processed_data: any
  anomalies: any[]
  predictions: any
  green_score: any
  recommendations: any[]
  total_potential_savings: number
}

interface ServiceResourceRow {
  id: string
  instanceType?: string
  region?: string
  status?: string
  engine?: string
  instanceClass?: string
  storageClass?: string
  size?: string
  cost: number
}

interface TrendPoint {
  date: string
  EC2: number
  RDS: number
  S3: number
}

const SERVICE_KEYS = ['EC2', 'RDS', 'S3'] as const

function toNumber(value: unknown) {
  const parsed = Number.parseFloat(String(value ?? 0))
  return Number.isFinite(parsed) ? parsed : 0
}

function getField(row: Record<string, unknown>, keys: string[], fallback = '') {
  for (const key of keys) {
    const value = row[key]
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      return String(value)
    }
  }
  return fallback
}

function normalizeServiceName(value: unknown) {
  return String(value ?? '').trim().toUpperCase()
}

function aggregateTrend(rows: Record<string, unknown>[]): TrendPoint[] {
  const trendMap = new Map<string, TrendPoint>()
  for (const row of rows) {
    const date = getField(row, ['Date', 'date', 'UsageDate'], '')
    const service = normalizeServiceName(
      getField(row, ['Service', 'service', 'product/serviceName'], ''),
    )
    if (!date || !SERVICE_KEYS.includes(service as (typeof SERVICE_KEYS)[number])) continue
    const current = trendMap.get(date) ?? { date, EC2: 0, RDS: 0, S3: 0 }
    current[service as keyof Pick<TrendPoint, 'EC2' | 'RDS' | 'S3'>] += toNumber(
      getField(row, ['Cost', 'unblendedCost', 'lineItem/UnblendedCost'], '0'),
    )
    trendMap.set(date, current)
  }
  return Array.from(trendMap.values()).sort((l, r) => l.date.localeCompare(r.date))
}

function aggregateServiceResources(
  rows: Record<string, unknown>[],
  service: string,
): ServiceResourceRow[] {
  const grouped = new Map<string, ServiceResourceRow>()
  rows
    .filter(
      (row) =>
        normalizeServiceName(getField(row, ['Service', 'service', 'product/serviceName'], '')) ===
        service,
    )
    .forEach((row) => {
      const id = getField(row, ['ResourceId', 'resourceId', 'lineItem/ResourceId'], 'Unknown resource')
      const cost = toNumber(getField(row, ['Cost', 'unblendedCost', 'lineItem/UnblendedCost'], '0'))
      const existing = grouped.get(id) ?? { id, cost: 0 }
      existing.cost += cost
      existing.region = existing.region ?? getField(row, ['Region', 'region', 'product/region'], 'Unknown')
      existing.status = existing.status ?? getField(row, ['Status', 'status'], 'Active')
      existing.instanceType = existing.instanceType ?? getField(row, ['InstanceType', 'instanceType'], 'n/a')
      existing.engine = existing.engine ?? getField(row, ['Engine', 'engine'], 'n/a')
      existing.instanceClass = existing.instanceClass ?? getField(row, ['DBInstanceClass', 'dbInstanceClass'], 'n/a')
      existing.storageClass = existing.storageClass ?? getField(row, ['StorageClass', 'storageClass'], 'n/a')
      existing.size = existing.size ?? getField(row, ['SizeGB', 'sizeGB', 'Usage'], 'n/a')
      grouped.set(id, existing)
    })
  return Array.from(grouped.values()).sort((l, r) => r.cost - l.cost).slice(0, 5)
}

function buildAnomalyMessage(service: string, anomaly: any) {
  const deviation = toNumber(anomaly?.deviation)
  const direction = deviation >= 0 ? 'above' : 'below'
  return `${service} spend is ${Math.abs(deviation).toFixed(1)}% ${direction} the service average.`
}

function ServiceSparkline({ data, color }: { data: { date: string; cost: number }[]; color: string }) {
  return (
    <div className="h-28 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <CartesianGrid stroke="#1e1e2e" vertical={false} />
          <XAxis dataKey="date" hide />
          <YAxis hide domain={[0, 'dataMax + 10']} />
          <Tooltip
            contentStyle={{ backgroundColor: '#111118', border: '1px solid #1e1e2e', borderRadius: 8, color: '#f1f5f9' }}
            labelStyle={{ color: '#94a3b8' }}
            formatter={(value) => formatCurrency(Number(value))}
          />
          <Line type="monotone" dataKey="cost" stroke={color} strokeWidth={2} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

function ServiceSectionCard({
  title, service, totalCost, rows, anomaly, trend, columns, icon, lineColor,
}: {
  title: string
  service: string
  totalCost: number
  rows: ServiceResourceRow[]
  anomaly?: any
  trend: TrendPoint[]
  columns: Array<{ key: keyof ServiceResourceRow; label: string }>
  icon: React.ReactNode
  lineColor: string
}) {
  return (
    <Card className="space-y-6 p-6">
      <div className="flex flex-col gap-6 xl:flex-row xl:items-start xl:justify-between">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-lg border border-border bg-[#0d0d14] text-secondary">
              {icon}
            </div>
            <div>
              <p className="text-sm tracking-[0.24em] text-white uppercase">{title}</p>
              <h2 className="text-2xl text-white">{service}</h2>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">30-day spend</p>
          <p className="text-3xl text-white">{formatCurrency(totalCost)}</p>
        </div>
        {service === 'EC2' && (
          <div className="w-full max-w-[360px] rounded-lg border border-border bg-[#0d0d14] p-3">
            <p className="mb-2 text-xs tracking-[0.24em] text-white uppercase">Sparkline</p>
            <ServiceSparkline
              data={trend.map((point) => ({ date: point.date, cost: point.EC2 }))}
              color={lineColor}
            />
          </div>
        )}
      </div>

      {anomaly && (
        <div className="flex gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-400" />
          <p>{buildAnomalyMessage(service, anomaly)}</p>
        </div>
      )}

      <div className="hidden rounded-lg border border-border bg-[#0d0d14] md:block">
        <div className="max-h-[340px] overflow-auto">
          <table className="min-w-full border-separate border-spacing-0 text-sm">
            <thead className="sticky top-0 z-10 bg-card">
              <tr>
                {columns.map((column) => (
                  <th key={String(column.key)} className="border-b border-border px-4 py-3 text-left text-xs font-medium tracking-[0.2em] text-muted-foreground uppercase">
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-border/60 last:border-b-0">
                  {columns.map((column) => {
                    const value = row[column.key]
                    return (
                      <td key={String(column.key)} className="px-4 py-3 align-top text-muted-foreground">
                        {column.key === 'cost' ? formatCurrency(Number(value ?? 0)) : String(value ?? 'n/a')}
                      </td>
                    )
                  })}
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td className="px-4 py-6 text-muted-foreground" colSpan={columns.length}>
                    No {service} resources found in this report.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="space-y-3 md:hidden">
        {rows.length > 0 ? (
          rows.map((row) => (
            <div key={row.id} className="rounded-lg border border-border bg-[#0d0d14] p-4">
              <div className="flex items-start justify-between gap-4 border-b border-border pb-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white break-words">{row.id}</p>
                  <p className="text-xs tracking-[0.2em] text-muted-foreground uppercase">{service}</p>
                </div>
                <p className="text-sm font-semibold text-emerald-400">{formatCurrency(row.cost)}</p>
              </div>
              <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {columns.filter((c) => c.key !== 'cost' && c.key !== 'id').map((column) => (
                  <div key={String(column.key)} className="space-y-1">
                    <dt className="text-xs tracking-[0.18em] text-muted-foreground uppercase">{column.label}</dt>
                    <dd className="text-sm text-white">{String(row[column.key] ?? 'n/a')}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))
        ) : (
          <div className="rounded-lg border border-border bg-[#0d0d14] p-4 text-sm text-muted-foreground">
            No {service} resources found in this report.
          </div>
        )}
      </div>
    </Card>
  )
}

export default function DashboardPage() {
  const router = useRouter()

  // ─── ALL STATE HOOKS FIRST ────────────────────────────────────────────────
  const [isChecking, setIsChecking] = useState(true)
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // ─── ALL EFFECT HOOKS SECOND ──────────────────────────────────────────────
  useEffect(() => {
    if (!isLoggedIn()) {
      router.replace('/login')
      return
    }
    setIsChecking(false)
  }, [router])

  useEffect(() => {
    if (isChecking) return

    const fetchAnalysis = async () => {
      try {
        const reportId = localStorage.getItem('reportId')

        if (!reportId) {
          // No CUR report — that's fine, the AWS Infrastructure section will show
          setLoading(false)
          return
        }

        // ✅ FIX: use absolute URL with auth token
        const token = localStorage.getItem('cloudbuddy_token')
        const response = await fetch(`${API_BASE}/api/analysis/${reportId}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })

        if (response.status === 404) {
          // ✅ FIX: cache was cleared (server restarted) — clear stale reportId
          // and redirect to upload so user can re-run the analysis
          localStorage.removeItem('reportId')
          router.push('/upload')
          return
        }

        if (!response.ok) {
          throw new Error(`Failed to fetch analysis (${response.status})`)
        }

        const data = await response.json()
        setAnalysis(data)
      } catch (fetchError) {
        setError(fetchError instanceof Error ? fetchError.message : 'An error occurred')
      } finally {
        setLoading(false)
      }
    }

    fetchAnalysis()
  }, [router, isChecking])

  // ─── useMemo THIRD — before ANY conditional returns ───────────────────────
  const dashboardModel = useMemo(() => {
    if (!analysis) return null

    const rawRows = Array.isArray(analysis.raw_data?.raw_data) ? analysis.raw_data.raw_data : []
    const trend = aggregateTrend(rawRows)
    const serviceBreakdown = analysis.processed_data?.service_breakdown ?? {}
    const anomalies = Array.isArray(analysis.anomalies) ? analysis.anomalies : []

    const serviceRows = {
      EC2: aggregateServiceResources(rawRows, 'EC2'),
      RDS: aggregateServiceResources(rawRows, 'RDS'),
      S3: aggregateServiceResources(rawRows, 'S3'),
    }

    const trendData =
      trend.length > 0
        ? trend
        : [{ date: '30 days', EC2: toNumber(serviceBreakdown.EC2), RDS: toNumber(serviceBreakdown.RDS), S3: toNumber(serviceBreakdown.S3) }]

    return {
      totalSpend: toNumber(analysis.processed_data?.total_cost),
      dailyAverage: toNumber(analysis.predictions?.daily_average ?? analysis.processed_data?.total_cost / 30),
      potentialSavings: toNumber(analysis.total_potential_savings),
      resourcesAnalyzed: Number(analysis.processed_data?.resource_count ?? rawRows.length),
      serviceTotals: {
        EC2: toNumber(serviceBreakdown.EC2),
        RDS: toNumber(serviceBreakdown.RDS),
        S3: toNumber(serviceBreakdown.S3),
      },
      serviceRows,
      anomalies,
      trendData,
    }
  }, [analysis])

  // ─── ALL CONDITIONAL RETURNS LAST ─────────────────────────────────────────
  if (isChecking) {
    return (
      <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-background">
        <div className="text-center space-y-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto" />
          <p className="text-secondary">Checking authentication...</p>
        </div>
      </main>
    )
  }

  if (loading) {
    return (
      <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-background px-4">
        <Card className="p-8 text-center space-y-4">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary mx-auto" />
          <p className="text-muted-foreground">Loading analysis...</p>
        </Card>
      </main>
    )
  }

  if (error || !analysis || !dashboardModel) {
    return (
      <main className="bg-background px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        <div className="mx-auto max-w-[1280px]">
          <AWSInfrastructureSection />

          {/* Divider */}
          <div className="border-t border-slate-700/50 my-8" />

          <Card className="w-full max-w-2xl mx-auto p-8 text-center space-y-6">
            <div>
              <h2 className="text-xl font-semibold text-white mb-2">CUR Report Analysis</h2>
              <p className="text-sm text-muted-foreground mb-4">
                {error || 'No CUR report has been uploaded yet. Upload one to see cost breakdowns and trend charts.'}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Button
                onClick={() => router.push('/upload')}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                Upload CUR Report →
              </Button>
              <Button
                onClick={() => router.push('/analytics')}
                variant="outline"
                className="border-slate-700"
              >
                View Analytics
              </Button>
            </div>
          </Card>
        </div>
      </main>
    )
  }

  const anomalyByService = Object.fromEntries(
    dashboardModel.anomalies.map((anomaly) => [normalizeServiceName(anomaly?.service), anomaly]),
  )

  return (
    <main className="bg-background px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <div className="mx-auto max-w-[1280px] space-y-8">

        <AWSInfrastructureSection />

        {/* Divider */}
        <div className="border-t border-slate-700/50" />


        <section className="space-y-4">
          <p className="text-sm font-medium tracking-[0.28em] text-white uppercase">Dashboard</p>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="space-y-3">
              <h1 className="text-4xl text-white">Cloud cost overview</h1>
              <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
                Service-level spend, resource tables, and trend lines in one focused view.
              </p>
            </div>
            <div className="flex gap-3 flex-col sm:flex-row">
              <Button
                onClick={() => router.push('/analytics')}
                className="h-11 bg-gradient-to-b from-[#7c3aed] to-[#6d28d9] px-6 text-white hover:from-[#8b5cf6] hover:to-[#6d28d9]"
              >
                View Analytics
              </Button>
              <Button
                onClick={() => router.push('/recommendations')}
                className="h-11 bg-gradient-to-b from-[#6366f1] to-[#4f46e5] px-6 text-white hover:from-[#7074f4] hover:to-[#4f46e5]"
              >
                View Recommendations
              </Button>
            </div>
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Card className="p-6">
            <p className="text-sm text-secondary">Total Spend (30 days)</p>
            <p className="mt-3 text-3xl text-white">{formatCurrency(dashboardModel.totalSpend)}</p>
          </Card>
          <Card className="p-6">
            <p className="text-sm text-secondary">Daily Average</p>
            <p className="mt-3 text-3xl text-white">{formatCurrency(dashboardModel.dailyAverage)}</p>
          </Card>
          <Card className="p-6">
            <p className="text-sm text-secondary">Potential Savings</p>
            <p className="mt-3 text-3xl text-emerald-400">{formatCurrency(dashboardModel.potentialSavings)}</p>
          </Card>
          <Card className="p-6">
            <p className="text-sm text-secondary">Resources Analyzed</p>
            <p className="mt-3 text-3xl text-white">{formatNumber(dashboardModel.resourcesAnalyzed)}</p>
          </Card>
        </section>

        <section className="space-y-6">
          <ServiceSectionCard
            title="Compute Section" service="EC2"
            totalCost={dashboardModel.serviceTotals.EC2}
            rows={dashboardModel.serviceRows.EC2}
            anomaly={anomalyByService.EC2}
            trend={dashboardModel.trendData}
            icon={<Server className="size-4 text-indigo-400" />}
            lineColor="#6366f1"
            columns={[
              { key: 'id', label: 'Instance ID' },
              { key: 'instanceType', label: 'Instance Type' },
              { key: 'region', label: 'Region' },
              { key: 'cost', label: '30-day Cost' },
              { key: 'status', label: 'Status' },
            ]}
          />
          <ServiceSectionCard
            title="Database Section" service="RDS"
            totalCost={dashboardModel.serviceTotals.RDS}
            rows={dashboardModel.serviceRows.RDS}
            anomaly={anomalyByService.RDS}
            trend={dashboardModel.trendData}
            icon={<Database className="size-4 text-amber-400" />}
            lineColor="#f59e0b"
            columns={[
              { key: 'id', label: 'DB Identifier' },
              { key: 'engine', label: 'Engine' },
              { key: 'instanceClass', label: 'Instance Class' },
              { key: 'cost', label: '30-day Cost' },
            ]}
          />
          <ServiceSectionCard
            title="Storage Section" service="S3"
            totalCost={dashboardModel.serviceTotals.S3}
            rows={dashboardModel.serviceRows.S3}
            anomaly={anomalyByService.S3}
            trend={dashboardModel.trendData}
            icon={<HardDrive className="size-4 text-emerald-400" />}
            lineColor="#10b981"
            columns={[
              { key: 'id', label: 'Bucket Name' },
              { key: 'storageClass', label: 'Storage Class' },
              { key: 'size', label: 'Size' },
              { key: 'cost', label: '30-day Cost' },
            ]}
          />
        </section>

        <Card className="space-y-6 p-6">
          <div className="flex flex-col gap-2">
            <p className="text-sm tracking-[0.24em] text-white uppercase">Cost trend</p>
            <h2 className="text-2xl text-white">30-day service comparison</h2>
          </div>
          <div className="h-[360px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={dashboardModel.trendData}>
                <CartesianGrid stroke="#1e1e2e" vertical={false} />
                <XAxis dataKey="date" stroke="#475569" tick={{ fill: '#94a3b8', fontSize: 12 }} />
                <YAxis stroke="#475569" tick={{ fill: '#94a3b8', fontSize: 12 }} tickFormatter={(v) => formatCurrency(Number(v))} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#111118', border: '1px solid #1e1e2e', borderRadius: 8, color: '#f1f5f9' }}
                  labelStyle={{ color: '#94a3b8' }}
                  formatter={(value) => formatCurrency(Number(value))}
                />
                <Line type="monotone" dataKey="EC2" stroke="#6366f1" strokeWidth={2.5} dot={false} />
                <Line type="monotone" dataKey="RDS" stroke="#f59e0b" strokeWidth={2.5} dot={false} />
                <Line type="monotone" dataKey="S3" stroke="#10b981" strokeWidth={2.5} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

      </div>
    </main>
  )
}