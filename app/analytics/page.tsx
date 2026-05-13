'use client'

import React, { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, AlertCircle, RefreshCw, Info, AlertTriangle, ShieldCheck } from 'lucide-react'
import { UnifiedChart } from '@/components/ui/unified-chart'
import { GreenScoreGauge } from '@/components/ui/green-score-gauge'
import { RecommendationsPanel } from '@/components/ui/recommendations-panel'
import { Button } from '@/components/ui/button'
import { useToast } from '@/hooks/use-toast'

const API_BASE = 'http://localhost:8000'

interface DashboardData {
  history: any[]
  forecast: any[]
  green_score: number
  recommendations: any[]
  summary: any
  sync_status?: {
    has_credentials: boolean
    has_data: boolean
    data_points: number
    forecast_points: number
    last_credential_update: string | null
  }
}

export default function AnalyticsPage() {
  const router = useRouter()
  const { toast } = useToast()

  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [metric, setMetric] = useState<'cost' | 'carbon' | 'usage'>('cost')

  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        setLoading(true)
        setError(null)

        // ✅ FIX: read token from localStorage (set during login)
        const token = localStorage.getItem('cloudbuddy_token')
        if (!token) {
          router.push('/login')
          return
        }

        // ✅ FIX: use absolute URL pointing to FastAPI backend, not Next.js
        const response = await fetch(`${API_BASE}/api/analytics/unified-dashboard`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        })

        if (!response.ok) {
          if (response.status === 401) {
            localStorage.removeItem('cloudbuddy_token')
            router.push('/login')
            return
          }
          // ✅ FIX: show the actual error from the backend
          const errorBody = await response.json().catch(() => ({}))
          throw new Error(errorBody?.detail || `Server error ${response.status}: ${response.statusText}`)
        }

        const result = await response.json()
        setData(result)
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error'
        setError(message)
        toast({
          title: 'Error loading dashboard',
          description: message,
          variant: 'destructive',
        })
      } finally {
        setLoading(false)
      }
    }

    fetchDashboardData()
  }, [router, toast])

  const handleRefresh = () => {
    setLoading(true)
    setError(null)
    setData(null)
    // Re-trigger the effect by incrementing a counter would be cleaner,
    // but reload is fine for a refresh button
    window.location.reload()
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <Loader2 className="w-12 h-12 animate-spin text-blue-500 mx-auto mb-4" />
          <p className="text-slate-400">Loading analytics dashboard...</p>
        </div>
      </div>
    )
  }

  if (error || !data) {
    return (
      <main className="min-h-screen bg-gradient-to-br from-slate-950 to-slate-900 px-4 py-8">
        <div className="max-w-4xl mx-auto">
          <div className="bg-red-950 border border-red-800 rounded-lg p-8 space-y-6">
            <div className="flex items-start gap-4">
              <AlertCircle className="w-8 h-8 text-red-500 shrink-0 mt-1" />
              <div className="flex-1">
                <h3 className="font-semibold text-red-300 text-lg mb-2">No Analytics Data Available</h3>
                <p className="text-red-200 text-sm mb-4">
                  {error || 'Failed to load analytics data. The database might be empty.'}
                </p>
              </div>
            </div>

            <div className="space-y-4 bg-red-950/50 border border-red-800/50 rounded-lg p-6">
              <p className="font-semibold text-red-300">To see your real AWS data, follow these steps:</p>
              <ol className="space-y-3 text-red-200 text-sm">
                <li className="flex gap-3">
                  <span className="font-bold text-red-400">1.</span>
                  <span>Go to <strong>Profile</strong> from the top navigation menu</span>
                </li>
                <li className="flex gap-3">
                  <span className="font-bold text-red-400">2.</span>
                  <span>Scroll to <strong>"AWS Credentials"</strong> section and enter your AWS Access Key ID and Secret Access Key, then click <strong>"Save Credentials"</strong></span>
                </li>
                <li className="flex gap-3">
                  <span className="font-bold text-red-400">3.</span>
                  <span>After credentials are saved, scroll down to <strong>"Sync AWS Data"</strong> section</span>
                </li>
                <li className="flex gap-3">
                  <span className="font-bold text-red-400">4.</span>
                  <span>Click <strong>"Sync AWS Data Now"</strong> button and wait for it to complete (takes 10-30 seconds)</span>
                </li>
                <li className="flex gap-3">
                  <span className="font-bold text-red-400">5.</span>
                  <span>Come back to this page and click <strong>"Retry"</strong> to see your data</span>
                </li>
              </ol>
            </div>

            <div className="flex gap-3">
              <Button onClick={handleRefresh} variant="default" className="bg-red-600 hover:bg-red-700">
                <RefreshCw className="w-4 h-4 mr-2" />
                Retry
              </Button>
              <Button onClick={() => window.location.href = '/profile'} variant="outline" className="border-red-800 hover:bg-red-900/30">
                Go to Profile →
              </Button>
            </div>
          </div>
        </div>
      </main>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 to-slate-900">
      <div className="max-w-7xl mx-auto px-4 py-8">

        {/* Header */}
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-bold text-slate-100 mb-2">Analytics Dashboard</h1>
            <p className="text-slate-400">
              Unified view of your cloud usage, costs, and sustainability metrics
            </p>
          </div>
          <Button
            onClick={handleRefresh}
            variant="outline"
            size="sm"
            className="border-slate-700 hover:bg-slate-800"
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            Refresh
          </Button>
        </div>

        {/* Status Banners */}
        {data.sync_status && !data.sync_status.has_credentials && (
          <div className="mb-6 bg-amber-950/60 border border-amber-700/50 rounded-lg p-5 flex items-start gap-4">
            <AlertTriangle className="w-6 h-6 text-amber-400 shrink-0 mt-0.5" />
            <div className="flex-1">
              <h3 className="font-semibold text-amber-200 mb-1">AWS Credentials Not Configured</h3>
              <p className="text-amber-300/80 text-sm mb-3">
                Add your AWS Access Key and Secret Key on the Profile page to enable data syncing.
              </p>
              <Button
                onClick={() => window.location.href = '/profile'}
                variant="outline"
                size="sm"
                className="border-amber-700 text-amber-200 hover:bg-amber-900/40"
              >
                Go to Profile →
              </Button>
            </div>
          </div>
        )}

        {data.sync_status && data.sync_status.has_credentials && !data.sync_status.has_data && (
          <div className="mb-6 bg-blue-950/60 border border-blue-700/50 rounded-lg p-5 flex items-start gap-4">
            <Info className="w-6 h-6 text-blue-400 shrink-0 mt-0.5" />
            <div className="flex-1">
              <h3 className="font-semibold text-blue-200 mb-1">No Data Synced Yet</h3>
              <p className="text-blue-300/80 text-sm mb-1">
                Your AWS credentials are saved, but no usage data has been synced. This could mean:
              </p>
              <ul className="text-blue-300/80 text-sm list-disc list-inside space-y-1 mb-3">
                <li>You haven&apos;t synced yet — go to <strong>Profile → Sync AWS Data</strong></li>
                <li>AWS Cost Explorer isn&apos;t enabled — enable it from the <strong>AWS Billing console</strong> (root account required, takes up to 24 hours)</li>
                <li>Your IAM user lacks <code className="bg-blue-900/50 px-1 rounded">ce:GetCostAndUsage</code> permission</li>
                <li>Your AWS account is new and has no cost/usage history yet</li>
              </ul>
              <Button
                onClick={() => window.location.href = '/profile'}
                variant="outline"
                size="sm"
                className="border-blue-700 text-blue-200 hover:bg-blue-900/40"
              >
                Go to Profile to Sync →
              </Button>
            </div>
          </div>
        )}

        {/* Summary Stats */}
        {data.summary && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
            <div className="bg-slate-800 border border-slate-700 rounded-lg p-4">
              <p className="text-slate-400 text-sm mb-1">Total Cost (14d)</p>
              <p className="text-2xl font-bold text-green-400">
                ${data.summary.total_cost?.toFixed(2) || '0.00'}
              </p>
            </div>
            <div className="bg-slate-800 border border-slate-700 rounded-lg p-4">
              <p className="text-slate-400 text-sm mb-1">Total Usage (14d)</p>
              <p className="text-2xl font-bold text-blue-400">
                {data.summary.total_usage_hours?.toFixed(0) || '0'} hrs
              </p>
            </div>
            <div className="bg-slate-800 border border-slate-700 rounded-lg p-4">
              <p className="text-slate-400 text-sm mb-1">Carbon Emissions (14d)</p>
              <p className="text-2xl font-bold text-orange-400">
                {data.summary.total_carbon_kg?.toFixed(2) || '0'} kg
              </p>
            </div>
            <div className="bg-slate-800 border border-slate-700 rounded-lg p-4">
              <p className="text-slate-400 text-sm mb-1">Services</p>
              <p className="text-2xl font-bold text-purple-400">
                {data.summary.services?.length || 0}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                {data.summary.services?.join(', ') || 'None'}
              </p>
            </div>
          </div>
        )}

        {/* Green Score Gauge */}
        <div className="mb-8">
          <GreenScoreGauge
            score={data.green_score}
            title="Sustainability Score"
            description={`Carbon efficiency: ${data.summary?.total_carbon_kg?.toFixed(2) || '0'} kg per ${data.summary?.total_usage_hours?.toFixed(0) || '1'} hours`}
          />
        </div>

        {/* Metric Selection Tabs */}
        <div className="flex gap-2 mb-6">
          {(['cost', 'carbon', 'usage'] as const).map((m) => (
            <Button
              key={m}
              onClick={() => setMetric(m)}
              variant={metric === m ? 'default' : 'outline'}
              className={metric === m ? 'bg-blue-600 hover:bg-blue-700' : 'border-slate-700'}
            >
              {m === 'cost' && 'Cost Trends'}
              {m === 'carbon' && 'Carbon Trends'}
              {m === 'usage' && 'Usage Trends'}
            </Button>
          ))}
        </div>

        {/* Multi-layer Chart */}
        <div className="mb-8">
          <UnifiedChart
            history={data.history}
            forecast={data.forecast}
            metric={metric}
            title={
              metric === 'cost'
                ? 'Cost Trends: History & Forecast'
                : metric === 'carbon'
                ? 'Carbon Emissions: History & Forecast'
                : 'Service Usage: History & Forecast'
            }
            description="14 days of historical data (solid line) with 7 days forecast (dotted line) and confidence band"
          />
        </div>

        {/* Recommendations Panel */}
        <div className="mb-8">
          <RecommendationsPanel
            recommendations={data.recommendations}
            title="Cost Optimization Recommendations"
            description={`${data.recommendations?.length || 0} actionable optimization opportunities`}
          />
        </div>

        {/* Forecast Confidence */}
        {data.summary?.prediction_confidence && (
          <div className="bg-slate-800 border border-slate-700 rounded-lg p-4 text-sm text-slate-300">
            <p className="font-semibold mb-2">📊 Forecast Confidence</p>
            <p>
              Forecast data confidence:{' '}
              <strong className="capitalize text-slate-100">
                {data.summary.prediction_confidence}
              </strong>
              {data.summary.prediction_confidence === 'high' &&
                ' - Very reliable for decision-making'}
              {data.summary.prediction_confidence === 'medium' &&
                ' - Reliable with some variance'}
              {data.summary.prediction_confidence === 'low' &&
                ' - Use with caution, limited historical data'}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}