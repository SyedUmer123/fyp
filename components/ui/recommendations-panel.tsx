'use client'

import React, { useState } from 'react'
import { Zap, AlertTriangle, CheckCircle2, Clock, ChevronDown, ChevronUp, Loader2, Lock } from 'lucide-react'
import { Button } from '@/components/ui/button'

const API_BASE = 'http://localhost:8000'

interface Recommendation {
  id: string
  service: string
  issue: string
  title: string
  description: string
  savings: string
  savings_percentage: number
  implementation_complexity: 'low' | 'medium' | 'high'
  risk_level: 'very_low' | 'low' | 'medium' | 'high' | 'critical'
  confidence: number
  actions: string[]
  timeframe: string
  _raw_recommendation?: {
    resource_id: string
    resource_type: string
    rec_type: string
    saving_usd: number
    saving_co2: number
    safety_tag: string
    reason: string
    z_score: number
  }
}

interface RecommendationsPanelProps {
  recommendations: Recommendation[]
  title?: string
  description?: string
}

const RISK_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  very_low: { label: 'Very Low Risk', color: 'text-green-400', bg: 'bg-green-950/40 border-green-800/40' },
  low:      { label: 'Low Risk',      color: 'text-lime-400',  bg: 'bg-lime-950/40 border-lime-800/40'  },
  medium:   { label: 'Med Risk',      color: 'text-amber-400', bg: 'bg-amber-950/40 border-amber-800/40' },
  high:     { label: 'High Risk',     color: 'text-orange-400',bg: 'bg-orange-950/40 border-orange-800/40' },
  critical: { label: 'Critical',      color: 'text-red-400',   bg: 'bg-red-950/40 border-red-800/40'    },
}

const COMPLEXITY_LABELS: Record<string, string> = {
  low: 'Easy',
  medium: 'Medium',
  high: 'Complex',
}

const SERVICE_COLORS: Record<string, string> = {
  EC2: 'text-orange-400 bg-orange-950/40 border-orange-800/40',
  S3:  'text-green-400 bg-green-950/40 border-green-800/40',
  RDS: 'text-blue-400 bg-blue-950/40 border-blue-800/40',
  Lambda: 'text-purple-400 bg-purple-950/40 border-purple-800/40',
}

const SAFETY_TAG_CONFIG: Record<string, { label: string; color: string; bg: string; icon: React.ReactNode }> = {
  SAFE: { label: 'Safe ✓', color: 'text-green-400', bg: 'bg-green-950/40 border-green-800/40', icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
  CAUTION: { label: 'Caution ⚠', color: 'text-amber-400', bg: 'bg-amber-950/40 border-amber-800/40', icon: <AlertTriangle className="w-3.5 h-3.5" /> },
  MANUAL: { label: 'Manual 🔒', color: 'text-red-400', bg: 'bg-red-950/40 border-red-800/40', icon: <Lock className="w-3.5 h-3.5" /> },
}

function RecommendationCard({ rec }: { rec: Recommendation }) {
  const [expanded, setExpanded] = useState(false)
  const [executing, setExecuting] = useState(false)
  const [result, setResult] = useState<{ success: boolean; message: string } | null>(null)

  const risk = RISK_CONFIG[rec.risk_level] ?? RISK_CONFIG.medium
  const serviceColor = SERVICE_COLORS[rec.service] ?? 'text-slate-300 bg-slate-800/40 border-slate-700/40'
  const safetyTag = rec._raw_recommendation?.safety_tag ?? 'SAFE'
  const safetyConfig = SAFETY_TAG_CONFIG[safetyTag] ?? SAFETY_TAG_CONFIG.SAFE
  const reason = rec._raw_recommendation?.reason ?? rec.description

  const handleAutomate = async () => {
    if (!rec._raw_recommendation) {
      setResult({ success: false, message: '❌ Missing recommendation data' })
      return
    }

    setExecuting(true)
    setResult(null)

    try {
      const token = localStorage.getItem('cloudbuddy_token')
      if (!token) {
        setResult({ success: false, message: '❌ Authentication token not found' })
        setExecuting(false)
        return
      }

      const response = await fetch(`${API_BASE}/automate/execute-recommendation`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(rec._raw_recommendation),
      })

      const data = await response.json()

      if (response.ok) {
        setResult({
          success: true,
          message: `✅ ${data.message} | Estimated savings: $${data.estimated_saving?.toFixed(2) || '0.00'}/month`,
        })
      } else {
        setResult({
          success: false,
          message: `❌ ${data.detail || 'Failed to execute action'}`,
        })
      }
    } catch (err: any) {
      setResult({
        success: false,
        message: `❌ Backend error: ${err?.message || 'Could not reach the backend'}`,
      })
    } finally {
      setExecuting(false)
    }
  }

  return (
    <div className="bg-slate-900 border border-slate-700 rounded-xl overflow-hidden transition-all">
      {/* Card header */}
      <div className="p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className={`text-xs font-medium px-2 py-0.5 rounded-full border ${serviceColor}`}>
                {rec.service}
              </span>
              <span className={`text-xs font-medium px-2 py-0.5 rounded-full border flex items-center gap-1 ${safetyConfig.bg} ${safetyConfig.color}`}>
                {safetyConfig.icon}
                {safetyConfig.label}
              </span>
              <span className="text-xs text-slate-500">
                {COMPLEXITY_LABELS[rec.implementation_complexity]} to implement
              </span>
            </div>

            <h4 className="text-slate-100 font-semibold text-base leading-snug">{rec.title}</h4>
            <p className="text-slate-400 text-sm mt-1 line-clamp-2">{reason}</p>
            {rec._raw_recommendation?.z_score && (
              <p className="text-slate-500 text-xs mt-1">
                Z-score: {rec._raw_recommendation.z_score.toFixed(2)}σ
              </p>
            )}
          </div>

          {/* Savings badge */}
          <div className="text-right flex-shrink-0">
            <p className="text-green-400 font-bold text-lg">{rec.savings}</p>
            <p className="text-slate-500 text-xs">/month saved</p>
            <p className="text-slate-500 text-xs">{rec.savings_percentage}% reduction</p>
          </div>
        </div>

        {/* Action result */}
        {result && (
          <div className={`mt-3 flex items-start gap-2 text-sm rounded-lg px-3 py-2 ${result.success ? 'bg-green-950/40 border border-green-800/40 text-green-300' : 'bg-red-950/40 border border-red-800/40 text-red-300'}`}>
            {result.success ? <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" /> : <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />}
            <span>{result.message}</span>
          </div>
        )}

        {/* Footer row */}
        <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <Clock className="w-3.5 h-3.5" />
              <span className="capitalize">{rec.timeframe.replace('-', ' ')}</span>
            </div>
            <div className="text-xs text-slate-500">
              {Math.round(rec.confidence * 100)}% confidence
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setExpanded((e) => !e)}
              className="text-slate-400 hover:text-slate-200 text-xs h-8 px-2"
            >
              {expanded ? (
                <>Hide steps <ChevronUp className="w-3.5 h-3.5 ml-1" /></>
              ) : (
                <>View steps <ChevronDown className="w-3.5 h-3.5 ml-1" /></>
              )}
            </Button>

            <Button
              size="sm"
              onClick={handleAutomate}
              disabled={executing}
              className="bg-blue-600 hover:bg-blue-700 text-white h-8 px-3 text-xs"
            >
              {executing ? (
                <><Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />Automating…</>
              ) : (
                <><Zap className="w-3.5 h-3.5 mr-1" />Automate</>
              )}
            </Button>
          </div>
        </div>
      </div>

      {/* Expandable action steps */}
      {expanded && (
        <div className="border-t border-slate-800 bg-slate-950/50 px-5 py-4">
          <p className="text-slate-400 text-xs font-semibold uppercase tracking-wider mb-3">
            Implementation Steps
          </p>
          <ol className="space-y-2">
            {rec.actions.map((step, idx) => (
              <li key={idx} className="flex items-start gap-3 text-sm text-slate-300">
                <span className="mt-0.5 flex-shrink-0 w-5 h-5 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-xs text-slate-400 font-medium">
                  {idx + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  )
}

export function RecommendationsPanel({
  recommendations,
  title = 'Recommendations',
  description,
}: RecommendationsPanelProps) {
  if (!recommendations?.length) {
    return (
      <div className="bg-slate-800 border border-slate-700 rounded-xl p-6">
        <h3 className="text-slate-100 font-semibold text-lg mb-1">{title}</h3>
        {description && <p className="text-slate-400 text-sm mb-4">{description}</p>}
        <p className="text-slate-500 text-sm">No recommendations available yet. Sync your AWS data to generate insights.</p>
      </div>
    )
  }

  const totalSavings = recommendations.reduce((sum, r) => {
    const n = parseFloat(r.savings.replace(/[^0-9.]/g, ''))
    return sum + (isNaN(n) ? 0 : n)
  }, 0)

  return (
    <div className="bg-slate-800 border border-slate-700 rounded-xl p-6">
      <div className="flex items-start justify-between mb-6">
        <div>
          <h3 className="text-slate-100 font-semibold text-lg">{title}</h3>
          {description && <p className="text-slate-400 text-sm mt-1">{description}</p>}
        </div>
        <div className="text-right">
          <p className="text-green-400 font-bold text-xl">${totalSavings.toFixed(0)}</p>
          <p className="text-slate-500 text-xs">total potential/month</p>
        </div>
      </div>

      <div className="space-y-3">
        {recommendations.map((rec) => (
          <RecommendationCard key={rec.id} rec={rec} />
        ))}
      </div>
    </div>
  )
}