'use client'

import React from 'react'

interface GreenScoreGaugeProps {
  score: number          // 0-100
  title?: string
  description?: string
}

function getScoreColor(score: number): { stroke: string; text: string; label: string } {
  if (score >= 75) return { stroke: '#22c55e', text: 'text-green-400', label: 'Excellent' }
  if (score >= 50) return { stroke: '#84cc16', text: 'text-lime-400', label: 'Good' }
  if (score >= 25) return { stroke: '#f59e0b', text: 'text-amber-400', label: 'Fair' }
  return { stroke: '#ef4444', text: 'text-red-400', label: 'Poor' }
}

export function GreenScoreGauge({ score, title = 'Green Score', description }: GreenScoreGaugeProps) {
  const clampedScore = Math.max(0, Math.min(100, score))
  const { stroke, text, label } = getScoreColor(clampedScore)

  // SVG arc parameters
  const cx = 110
  const cy = 100
  const r = 80
  // Arc spans 180° (semi-circle), from 180° to 0° (left to right)
  const startAngle = 180
  const endAngle = 0
  const totalDegrees = 180

  const toRad = (deg: number) => (deg * Math.PI) / 180

  // Background arc path (full 180°)
  const bgStart = { x: cx + r * Math.cos(toRad(startAngle)), y: cy + r * Math.sin(toRad(startAngle)) }
  const bgEnd = { x: cx + r * Math.cos(toRad(endAngle)), y: cy + r * Math.sin(toRad(endAngle)) }
  const bgPath = `M ${bgStart.x} ${bgStart.y} A ${r} ${r} 0 0 1 ${bgEnd.x} ${bgEnd.y}`

  // Score arc path (proportional)
  const scoreAngle = startAngle - (clampedScore / 100) * totalDegrees
  const scoreEnd = {
    x: cx + r * Math.cos(toRad(scoreAngle)),
    y: cy + r * Math.sin(toRad(scoreAngle)),
  }
  const largeArc = clampedScore > 50 ? 1 : 0
  const scorePath = `M ${bgStart.x} ${bgStart.y} A ${r} ${r} 0 ${largeArc} 1 ${scoreEnd.x} ${scoreEnd.y}`

  // Needle tip position
  const needleAngle = startAngle - (clampedScore / 100) * totalDegrees
  const needleTipX = cx + (r - 8) * Math.cos(toRad(needleAngle))
  const needleTipY = cy + (r - 8) * Math.sin(toRad(needleAngle))

  return (
    <div className="bg-slate-800 border border-slate-700 rounded-xl p-6">
      <div className="mb-4">
        <h3 className="text-slate-100 font-semibold text-lg">{title}</h3>
        {description && <p className="text-slate-400 text-sm mt-1">{description}</p>}
      </div>

      <div className="flex flex-col md:flex-row items-center gap-6">
        {/* SVG Gauge */}
        <div className="flex-shrink-0">
          <svg width="220" height="130" viewBox="0 0 220 130" aria-label={`Green score: ${clampedScore}`}>
            {/* Tick marks */}
            {[0, 25, 50, 75, 100].map((tick) => {
              const tickAngle = startAngle - (tick / 100) * totalDegrees
              const inner = r - 14
              const outer = r + 2
              const x1 = cx + inner * Math.cos(toRad(tickAngle))
              const y1 = cy + inner * Math.sin(toRad(tickAngle))
              const x2 = cx + outer * Math.cos(toRad(tickAngle))
              const y2 = cy + outer * Math.sin(toRad(tickAngle))
              const lx = cx + (r + 16) * Math.cos(toRad(tickAngle))
              const ly = cy + (r + 16) * Math.sin(toRad(tickAngle))
              return (
                <g key={tick}>
                  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#475569" strokeWidth="1.5" />
                  <text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" fill="#64748b" fontSize="9">
                    {tick}
                  </text>
                </g>
              )
            })}

            {/* Background arc track */}
            <path d={bgPath} fill="none" stroke="#1e293b" strokeWidth="14" strokeLinecap="round" />

            {/* Colored score arc */}
            <path
              d={scorePath}
              fill="none"
              stroke={stroke}
              strokeWidth="14"
              strokeLinecap="round"
              style={{ filter: `drop-shadow(0 0 6px ${stroke}66)` }}
            />

            {/* Needle */}
            <line
              x1={cx}
              y1={cy}
              x2={needleTipX}
              y2={needleTipY}
              stroke="#f1f5f9"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <circle cx={cx} cy={cy} r="5" fill="#f1f5f9" />
            <circle cx={cx} cy={cy} r="3" fill="#0f172a" />

            {/* Score text */}
            <text x={cx} y={cy + 22} textAnchor="middle" fill="#f1f5f9" fontSize="28" fontWeight="700">
              {Math.round(clampedScore)}
            </text>
            <text x={cx} y={cy + 36} textAnchor="middle" fill="#94a3b8" fontSize="11">
              out of 100
            </text>
          </svg>
        </div>

        {/* Score details */}
        <div className="flex-1 space-y-3">
          <div className="flex items-center gap-3">
            <span className={`text-2xl font-bold ${text}`}>{label}</span>
            <span className="text-slate-400 text-sm">efficiency rating</span>
          </div>

          {/* Band labels */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            {[
              { range: '75–100', label: 'Excellent', color: 'text-green-400', bg: 'bg-green-950/40 border-green-800/40' },
              { range: '50–74', label: 'Good', color: 'text-lime-400', bg: 'bg-lime-950/40 border-lime-800/40' },
              { range: '25–49', label: 'Fair', color: 'text-amber-400', bg: 'bg-amber-950/40 border-amber-800/40' },
              { range: '0–24', label: 'Poor', color: 'text-red-400', bg: 'bg-red-950/40 border-red-800/40' },
            ].map((band) => (
              <div
                key={band.range}
                className={`rounded-lg px-3 py-2 border ${band.bg} ${clampedScore >= parseInt(band.range) && clampedScore <= parseInt(band.range.split('–')[1]) ? 'ring-1 ring-white/10' : ''}`}
              >
                <span className={`font-semibold ${band.color}`}>{band.label}</span>
                <span className="text-slate-500 ml-1">{band.range}</span>
              </div>
            ))}
          </div>

          <p className="text-xs text-slate-500">
            Formula: (1 − Carbon kg / Usage hrs) × 100. Higher = lower emissions per unit of work.
          </p>
        </div>
      </div>
    </div>
  )
}