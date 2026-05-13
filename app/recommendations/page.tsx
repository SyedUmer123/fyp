'use client'

import React, { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, AlertCircle, RefreshCw } from 'lucide-react'
import { RecommendationsPanel } from '@/components/ui/recommendations-panel'
import { Button } from '@/components/ui/button'
import { useToast } from '@/hooks/use-toast'

const API_BASE = 'http://localhost:8000'

interface DashboardData {
  recommendations: any[]
  summary: any
}

export default function RecommendationsPage() {
  const router = useRouter()
  const { toast } = useToast()

  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const fetchRecommendations = async () => {
      try {
        setLoading(true)
        setError(null)

        const token = localStorage.getItem('cloudbuddy_token')
        if (!token) {
          router.push('/login')
          return
        }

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
          const errorBody = await response.json().catch(() => ({}))
          throw new Error(errorBody?.detail || `Server error ${response.status}: ${response.statusText}`)
        }

        const result = await response.json()
        setData(result)
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error'
        setError(message)
        toast({
          title: 'Error loading recommendations',
          description: message,
          variant: 'destructive',
        })
      } finally {
        setLoading(false)
      }
    }

    fetchRecommendations()
  }, [router, toast])

  const handleRefresh = () => {
    setLoading(true)
    setError(null)
    setData(null)
    window.location.reload()
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <Loader2 className="w-12 h-12 animate-spin text-blue-500 mx-auto mb-4" />
          <p className="text-slate-400">Loading recommendations...</p>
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
                <h3 className="font-semibold text-red-300 text-lg mb-2">No Recommendations Data Available</h3>
                <p className="text-red-200 text-sm mb-4">
                  {error || 'Failed to load recommendations. The database might be empty.'}
                </p>
              </div>
            </div>

            <div className="space-y-4 bg-red-950/50 border border-red-800/50 rounded-lg p-6">
              <p className="font-semibold text-red-300">To see your real AWS recommendations, follow these steps:</p>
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
                  <span>Come back to this page and click <strong>"Retry"</strong> to see your recommendations</span>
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
            <h1 className="text-4xl font-bold text-slate-100 mb-2">Recommendations</h1>
            <p className="text-slate-400">
              Smart optimization suggestions to reduce your AWS costs and carbon footprint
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

        {/* Recommendations Panel */}
        <div>
          <RecommendationsPanel
            recommendations={data.recommendations}
            title="Cost Optimization Recommendations"
            description={`${data.recommendations?.length || 0} actionable optimization opportunities`}
          />
        </div>
      </div>
    </div>
  )
}